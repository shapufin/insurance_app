import json
from datetime import datetime, timedelta
from types import SimpleNamespace
from typing import Any, Literal, cast

from django.http import FileResponse, HttpRequest, HttpResponse
from django.utils import timezone
from ninja import Query, Router, Schema
from ninja.errors import HttpError
from pydantic import Field

from apps.accounts.access import current_user, enforce_csrf, require_admin
from apps.comms.models import EmailLog, EmailTemplate
from apps.comms.sending import send_submission_template
from apps.forms.services import field_to_dict, get_schema_by_key

from .access import editable_submission, is_admin, listable_submissions, readable_submission
from .models import Submission, SubmissionUpload
from .services.pdf import render_quote_pdf
from .services.pricing import _visible, calculate_quote
from .services.private_uploads import MAX_UPLOAD_BYTES, private_storage, stage_upload
from .services.submissions import (
    _validate_and_filter_values,
    create_submission,
    current_version_or_409,
    quote_for,
    review_submission,
    soft_delete_submission,
    update_pending_values,
)

router = Router(tags=["submissions"])
MAX_ANSWER_PAYLOAD_BYTES = 512 * 1024
APPROVAL_EMAIL_RESEND_COOLDOWN = timedelta(minutes=5)
APPROVAL_EMAIL_RESEND_MAX_ATTEMPTS = 5


def _check_answer_payload_size(request: HttpRequest) -> None:
    if len(request.body) > MAX_ANSWER_PAYLOAD_BYTES:
        raise HttpError(422, "Përgjigjet e formularit tejkalojnë kufirin e lejuar prej 512 KB.")


class QuoteIn(Schema):
    """Quote and submit take the same body. Any price the client sends is ignored (HANDOVER 9.2)."""

    schema_version_id: int
    values: dict[str, Any] = Field(default_factory=dict)
    form_key: str | None = None
    locale: Literal["sq", "en"] = "sq"


class QuoteOut(Schema):
    form_key: str
    schema_version_id: int
    total: str
    breakdown: list[dict[str, str]]


class DraftQuoteIn(Schema):
    values: dict[str, Any] = Field(default_factory=dict)


class DraftQuoteOut(Schema):
    total: str
    breakdown: list[dict[str, str]]


class SubmissionEditIn(Schema):
    values: dict[str, Any] = Field(default_factory=dict)
    locale: Literal["sq", "en"] = "sq"


class AdminReviewIn(Schema):
    status: Literal["approved", "rejected"] | None = None
    admin_notes: str | None = None


class FieldValueOut(Schema):
    key: str
    label: str
    field_type: str
    value: Any = None
    display_value: str = ""
    config: dict[str, Any] = Field(default_factory=dict)
    translations: dict[str, Any] = Field(default_factory=dict)
    options: list[dict[str, Any]] = Field(default_factory=list)


class SubmissionAttachmentOut(Schema):
    id: int
    field_key: str
    name: str
    size_bytes: int
    content_type: str
    created_at: datetime


class ConsentEvidenceOut(Schema):
    field_key: str
    accepted_text: str
    locale: Literal["sq", "en"]
    schema_version_id: int
    schema_version: int
    accepted_at: datetime


class SubmissionOut(Schema):
    id: int
    reference_code: str
    status: str
    owner_id: int
    owner_email: str
    owner_name: str
    form_key: str
    form_title: str
    schema_version_id: int
    schema_version: int
    calculated_price: str
    price_breakdown: list[dict[str, str]]
    values: dict[str, Any]
    consent_evidence: list[ConsentEvidenceOut] = Field(default_factory=list)
    attachments: list[SubmissionAttachmentOut] = Field(default_factory=list)
    field_values: list[FieldValueOut] = Field(default_factory=list)
    admin_notes: str | None = None
    created_at: datetime


class ApprovalEmailDeliveryOut(Schema):
    id: int
    status: Literal["sent", "captured", "failed"]
    error_message: str


OPTION_TYPES = ("select", "radio", "price_tier")


def _owner_name(submission: Submission) -> str:
    user = submission.user
    name = " ".join(part for part in (user.first_name, user.last_name) if part).strip()
    return name or user.full_name or user.email


def _display_value(field_type: str, value: Any, options: list[dict[str, Any]]) -> str:
    if value is None or value == "":
        return ""
    if isinstance(value, bool):
        return "Po" if value else "Jo"
    if isinstance(value, list):
        return ", ".join(_display_value(field_type, item, options) for item in value if item not in (None, ""))
    if isinstance(value, dict):
        return ", ".join(f"{k}: {v}" for k, v in value.items())
    text = str(value)
    if field_type in OPTION_TYPES:
        for option in options:
            if str(option.get("value")) == text:
                return str(option.get("label", text))
    return text


def _field_values(submission: Submission) -> list[FieldValueOut]:
    """Ordered, labeled answers from the pinned snapshot, with any stale extra keys appended."""
    values = submission.values or {}
    snapshot = submission.schema_version.snapshot or []
    seen: set[str] = set()
    rows: list[FieldValueOut] = []
    ordered = sorted(
        (f for f in snapshot if isinstance(f, dict)),
        key=lambda f: (f.get("position", 0), str(f.get("field_key", ""))),
    )
    for field in ordered:
        key = str(field.get("field_key", ""))
        if not key or key in seen:
            continue
        seen.add(key)
        value = values.get(key)
        field_type = str(field.get("field_type", "text"))
        if field_type in ("section_divider", "formula_display"):
            continue
        if field_type == "file_upload":
            value = list(
                submission.uploads.filter(field_key=key, submission__isnull=False)
                .order_by("created_at", "id")
                .values_list("original_name", flat=True)
            )
        options = field.get("options") or []
        rows.append(
            FieldValueOut(
                key=key,
                label=str(field.get("label", key)),
                field_type=field_type,
                value=value,
                display_value=_display_value(field_type, value, options),
                config=field.get("config") or {},
                translations=field.get("translations") or {},
                options=options,
            )
        )
    for key in values.keys() - seen:
        value = values[key]
        rows.append(
            FieldValueOut(
                key=key,
                label=key,
                field_type="text",
                value=value,
                display_value=_display_value("text", value, []),
            )
        )
    return rows


def _signature_keys(submission: Submission) -> set[str]:
    """Field keys whose answers are signature images or typed names from the pinned snapshot."""
    return {
        str(field.get("field_key"))
        for field in submission.schema_version.snapshot or []
        if isinstance(field, dict)
        and field.get("field_type") == "signature"
        and field.get("field_key")
    }


def _out(
    submission: Submission,
    include_admin_notes: bool,
    include_field_values: bool = False,
    redact_signatures: bool = False,
) -> SubmissionOut:
    values = submission.values
    if redact_signatures:
        hidden = _signature_keys(submission)
        values = {key: value for key, value in (values or {}).items() if key not in hidden}
    return SubmissionOut(
        id=submission.pk,
        reference_code=submission.reference_code,
        status=submission.status,
        owner_id=submission.user_id,
        owner_email=submission.user.email,
        owner_name=_owner_name(submission),
        form_key=submission.schema_version.schema.key,
        form_title=submission.schema_version.title or submission.schema_version.schema.title,
        schema_version_id=submission.schema_version_id,
        schema_version=submission.schema_version.number,
        calculated_price=str(submission.calculated_price),
        price_breakdown=submission.price_breakdown,
        values=values,
        consent_evidence=submission.consent_evidence if include_field_values else [],
        attachments=(
            [
                SubmissionAttachmentOut(
                    id=upload.pk,
                    field_key=upload.field_key,
                    name=upload.original_name,
                    size_bytes=upload.size_bytes,
                    content_type=upload.content_type,
                    created_at=upload.created_at,
                )
                for upload in submission.uploads.filter(submission__isnull=False).order_by("created_at", "id")
            ]
            if include_field_values
            else []
        ),
        field_values=_field_values(submission) if include_field_values else [],
        admin_notes=submission.admin_notes if include_admin_notes else None,
        created_at=submission.created_at,
    )


@router.post("/quote", response={200: QuoteOut, 401: dict, 404: dict, 409: dict, 422: dict})
def post_quote(request: HttpRequest, payload: QuoteIn):
    _check_answer_payload_size(request)
    user = current_user(request)
    version = current_version_or_409(payload.schema_version_id, form_key=payload.form_key)
    cleaned = _validate_and_filter_values(
        version, payload.values, enforce_required=False, upload_owner=user
    )
    quote = quote_for(version, cleaned)
    return QuoteOut(
        form_key=version.schema.key,
        schema_version_id=version.pk,
        total=str(quote.total),
        breakdown=quote.breakdown,
    )


@router.post(
    "/admin/forms/{key}/draft-quote",
    response={200: DraftQuoteOut, 401: dict, 403: dict, 404: dict, 422: dict},
)
def post_draft_quote(request: HttpRequest, key: str, payload: DraftQuoteIn):
    """Price draft values against the current draft fields for the builder's live preview.

    The same validation and pricing functions as the real quote run, so the preview
    cannot drift from what a submission would charge. Nothing is stored.
    """
    admin = require_admin(request)
    _check_answer_payload_size(request)
    schema = get_schema_by_key(key)
    fields = [
        field_to_dict(field, position)
        for position, field in enumerate(schema.fields.order_by("position", "id"))
    ]
    version = cast(Any, SimpleNamespace(snapshot=fields))
    cleaned = _validate_and_filter_values(
        version, payload.values, enforce_required=False, upload_owner=admin
    )
    quote = calculate_quote(fields, cleaned, schema.base_fee)
    return DraftQuoteOut(total=str(quote.total), breakdown=quote.breakdown)


@router.get("/submissions", response={200: list[SubmissionOut], 401: dict, 403: dict, 422: dict})
def list_submissions(
    request: HttpRequest,
    scope: str = "own",
    limit: int | None = Query(None, ge=1, le=100),
    offset: int = Query(0, ge=0),
):
    """Without limit the list is whole (the portal). With limit the page is newest first (the admin table)."""
    if scope not in ("own", "all"):
        raise HttpError(422, "Shtrirja duhet të jetë 'own' ose 'all'.")
    admin_view = scope == "all"
    rows = listable_submissions(request, scope)
    if limit is not None:
        rows = rows.order_by("-created_at", "-id")[offset : offset + limit]
    return [_out(s, admin_view, redact_signatures=True) for s in rows]


@router.post(
    "/submissions", response={200: SubmissionOut, 401: dict, 404: dict, 409: dict, 422: dict}
)
def post_submission(request: HttpRequest, payload: QuoteIn):
    enforce_csrf(request)
    _check_answer_payload_size(request)
    user = current_user(request)
    submission = create_submission(
        user, payload.schema_version_id, payload.values, form_key=payload.form_key, locale=payload.locale
    )
    return _out(submission, include_admin_notes=False)


@router.post("/uploads/stage", response={200: dict, 401: dict, 409: dict, 422: dict, 503: dict})
def post_stage_upload(request: HttpRequest):
    enforce_csrf(request)
    user = current_user(request)
    try:
        content_length = int(request.META.get("CONTENT_LENGTH") or 0)
    except ValueError as exc:
        raise HttpError(422, "The upload request size is invalid.") from exc
    if content_length > MAX_UPLOAD_BYTES + 1024 * 1024:
        raise HttpError(422, "The upload request is too large.")
    uploaded = request.FILES.get("file")
    if uploaded is None:
        raise HttpError(422, "Choose a file to upload.")
    form_key = str(request.POST.get("form_key", "default"))
    try:
        version_id = int(request.POST.get("schema_version_id", ""))
        values = json.loads(request.POST.get("values", "{}"))
    except (TypeError, ValueError, json.JSONDecodeError) as exc:
        raise HttpError(422, "The form version or values are invalid.") from exc
    if not isinstance(values, dict):
        raise HttpError(422, "The form values are invalid.")
    version = current_version_or_409(version_id, form_key=form_key)
    field_key = str(request.POST.get("field_key", ""))
    field = next(
        (
            candidate
            for candidate in version.snapshot or []
            if isinstance(candidate, dict)
            and candidate.get("field_key") == field_key
            and candidate.get("field_type") == "file_upload"
            and candidate.get("is_active", True)
        ),
        None,
    )
    if field is None:
        raise HttpError(422, "The upload field does not belong to this published form.")
    cleaned = _validate_and_filter_values(version, values, enforce_required=False, upload_owner=user)
    if not _visible(field, cleaned):
        raise HttpError(422, "This upload field is not currently visible.")
    staged = stage_upload(owner=user, version=version, field_key=field_key, uploaded_file=uploaded)
    return {
        "token": str(staged.token),
        "name": staged.original_name,
        "size_bytes": staged.size_bytes,
        "content_type": staged.content_type,
    }


@router.get("/submissions/{submission_id}", response={200: SubmissionOut, 401: dict, 404: dict})
def get_submission(request: HttpRequest, submission_id: int):
    submission = readable_submission(request, submission_id)
    return _out(submission, include_admin_notes=is_admin(request), include_field_values=True)


@router.get("/submissions/{submission_id}/quote.pdf", response={401: dict, 404: dict})
def get_submission_quote_pdf(
    request: HttpRequest,
    submission_id: int,
    inline: bool = Query(False),
    locale: Literal["sq", "en"] = Query("sq"),
):
    """Quote PDF for one readable submission. The total is the stored price, never a request value."""
    submission = readable_submission(request, submission_id)
    response = HttpResponse(render_quote_pdf(submission, locale), content_type="application/pdf")
    disposition = "inline" if inline else "attachment"
    response["Content-Disposition"] = f'{disposition}; filename="quote-{submission.reference_code}.pdf"'
    if inline:
        # Review sheet embeds ?inline=1 in an iframe; keep attachment downloads on DENY.
        response["X-Frame-Options"] = "SAMEORIGIN"
    return response


@router.get("/submissions/{submission_id}/attachments/{attachment_id}", response={401: dict, 404: dict})
def get_submission_attachment(request: HttpRequest, submission_id: int, attachment_id: int):
    submission = readable_submission(request, submission_id)
    upload = SubmissionUpload.objects.filter(
        pk=attachment_id, submission=submission, submission__deleted_at__isnull=True
    ).first()
    if upload is None:
        raise HttpError(404, "The attachment was not found.")
    try:
        stream = private_storage().open(upload.storage_key, "rb")
    except (FileNotFoundError, OSError) as exc:
        raise HttpError(404, "The attachment file is unavailable.") from exc
    response = FileResponse(
        stream,
        as_attachment=True,
        filename=upload.original_name,
        content_type="application/octet-stream",
    )
    response["Cache-Control"] = "private, no-store"
    response["X-Content-Type-Options"] = "nosniff"
    return response


@router.patch(
    "/submissions/{submission_id}",
    response={200: SubmissionOut, 401: dict, 404: dict, 409: dict, 422: dict},
)
def patch_submission(request: HttpRequest, submission_id: int, payload: SubmissionEditIn):
    enforce_csrf(request)
    _check_answer_payload_size(request)
    submission = editable_submission(request, submission_id)
    updated = update_pending_values(current_user(request), submission.pk, payload.values, payload.locale)
    return _out(updated, include_admin_notes=False)


@router.patch(
    "/admin/submissions/{submission_id}",
    response={200: SubmissionOut, 401: dict, 403: dict, 404: dict, 409: dict},
)
def admin_review_submission(request: HttpRequest, submission_id: int, payload: AdminReviewIn):
    enforce_csrf(request)
    admin = require_admin(request)
    submission = review_submission(admin, submission_id, payload.status, payload.admin_notes)
    return _out(submission, include_admin_notes=True, include_field_values=True)


@router.post(
    "/admin/submissions/{submission_id}/approval-email/resend",
    response={200: ApprovalEmailDeliveryOut, 401: dict, 403: dict, 404: dict, 409: dict, 429: dict},
)
def resend_approval_email(request: HttpRequest, submission_id: int):
    enforce_csrf(request)
    admin = require_admin(request)
    submission = (
        Submission.objects.select_related("user", "schema_version__schema")
        .filter(pk=submission_id, deleted_at__isnull=True)
        .first()
    )
    if submission is None:
        raise HttpError(404, "Aplikimi nuk u gjet.")
    if submission.status != Submission.Status.APPROVED:
        raise HttpError(409, "Emaili mund të ridërgohet vetëm për aplikime të miratuara.")
    # Resend is a real email: cap manual resends so a stuck admin UI cannot spam
    # the applicant. System-sent status emails (created_by NULL) do not count,
    # and neither do failed attempts: the UI invites a retry after a failure.
    # Failed sends skip the cooldown so the UI's retry works, but they still
    # consume a slot: without a total cap a stuck SMTP could churn EmailLog rows.
    # The permanent cap is checked first so an exhausted submission gets 409,
    # not a misleading 429 that suggests waiting will help.
    attempts = EmailLog.objects.filter(
        submission=submission,
        template_key=EmailTemplate.Key.STATUS_UPDATE,
        created_by__isnull=False,
    ).count()
    if attempts >= APPROVAL_EMAIL_RESEND_MAX_ATTEMPTS:
        raise HttpError(409, "Kufiri i ridërgimeve manuale për këtë aplikim u arrit.")
    recent = (
        EmailLog.objects.filter(
            submission=submission,
            template_key=EmailTemplate.Key.STATUS_UPDATE,
            created_by__isnull=False,
            created_at__gte=timezone.now() - APPROVAL_EMAIL_RESEND_COOLDOWN,
        )
        .exclude(status=EmailLog.Status.FAILED)
        .exists()
    )
    if recent:
        raise HttpError(429, "Emaili u ridërgua së fundmi. Provo përsëri pas pak minutash.")
    log = send_submission_template(
        EmailTemplate.Key.STATUS_UPDATE,
        submission.user.email,
        EmailLog.Role.CLIENT,
        submission,
        created_by=admin,
    )
    return ApprovalEmailDeliveryOut(
        id=log.pk,
        status=cast(Literal["sent", "captured", "failed"], log.status),
        error_message=log.error_message,
    )


@router.delete(
    "/admin/submissions/{submission_id}",
    response={200: dict, 401: dict, 403: dict, 404: dict},
)
def admin_delete_submission(request: HttpRequest, submission_id: int):
    enforce_csrf(request)
    admin = require_admin(request)
    soft_delete_submission(admin, submission_id)
    return {"deleted": True}
