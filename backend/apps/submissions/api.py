from datetime import datetime, timedelta
from typing import Any, Literal

from django.http import HttpRequest
from django.utils import timezone
from ninja import Query, Router, Schema
from ninja.errors import HttpError
from pydantic import Field

from apps.accounts.access import current_user, enforce_csrf, require_admin
from apps.comms.models import EmailLog, EmailTemplate
from apps.comms.sending import send_submission_template

from .access import editable_submission, is_admin, listable_submissions, readable_submission
from .models import Submission
from .services.submissions import (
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


class QuoteOut(Schema):
    form_key: str
    schema_version_id: int
    total: str
    breakdown: list[dict[str, str]]


class SubmissionEditIn(Schema):
    values: dict[str, Any] = Field(default_factory=dict)


class AdminReviewIn(Schema):
    status: Literal["approved", "rejected"] | None = None
    admin_notes: str | None = None


class FieldValueOut(Schema):
    key: str
    label: str
    field_type: str
    value: Any = None
    display_value: str = ""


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
        options = field.get("options") or []
        rows.append(
            FieldValueOut(
                key=key,
                label=str(field.get("label", key)),
                field_type=field_type,
                value=value,
                display_value=_display_value(field_type, value, options),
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


def _out(
    submission: Submission, include_admin_notes: bool, include_field_values: bool = False
) -> SubmissionOut:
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
        values=submission.values,
        field_values=_field_values(submission) if include_field_values else [],
        admin_notes=submission.admin_notes if include_admin_notes else None,
        created_at=submission.created_at,
    )


@router.post("/quote", response={200: QuoteOut, 401: dict, 404: dict, 409: dict, 422: dict})
def post_quote(request: HttpRequest, payload: QuoteIn):
    _check_answer_payload_size(request)
    current_user(request)
    version = current_version_or_409(payload.schema_version_id, form_key=payload.form_key)
    quote = quote_for(version, payload.values)
    return QuoteOut(
        form_key=version.schema.key,
        schema_version_id=version.pk,
        total=str(quote.total),
        breakdown=quote.breakdown,
    )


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
    return [_out(s, admin_view) for s in rows]


@router.post(
    "/submissions", response={200: SubmissionOut, 401: dict, 404: dict, 409: dict, 422: dict}
)
def post_submission(request: HttpRequest, payload: QuoteIn):
    enforce_csrf(request)
    _check_answer_payload_size(request)
    user = current_user(request)
    submission = create_submission(
        user, payload.schema_version_id, payload.values, form_key=payload.form_key
    )
    return _out(submission, include_admin_notes=False)


@router.get("/submissions/{submission_id}", response={200: SubmissionOut, 401: dict, 404: dict})
def get_submission(request: HttpRequest, submission_id: int):
    submission = readable_submission(request, submission_id)
    return _out(submission, include_admin_notes=is_admin(request), include_field_values=True)


@router.patch(
    "/submissions/{submission_id}",
    response={200: SubmissionOut, 401: dict, 404: dict, 409: dict, 422: dict},
)
def patch_submission(request: HttpRequest, submission_id: int, payload: SubmissionEditIn):
    enforce_csrf(request)
    _check_answer_payload_size(request)
    submission = editable_submission(request, submission_id)
    updated = update_pending_values(current_user(request), submission.pk, payload.values)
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
    return ApprovalEmailDeliveryOut(id=log.pk, status=log.status, error_message=log.error_message)


@router.delete(
    "/admin/submissions/{submission_id}",
    response={200: dict, 401: dict, 403: dict, 404: dict},
)
def admin_delete_submission(request: HttpRequest, submission_id: int):
    enforce_csrf(request)
    admin = require_admin(request)
    soft_delete_submission(admin, submission_id)
    return {"deleted": True}
