"""Submission workflow: quote, create, edit while pending, review, soft delete. Every write is audited (D3).

Price arithmetic lives only in pricing.py. This module calls it and never computes a price itself.
"""

import re
from datetime import date
from decimal import Decimal
from typing import Any

from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import validate_email
from django.db import transaction
from django.db.models import QuerySet
from django.utils import timezone
from ninja.errors import HttpError

from apps.accounts.models import User
from apps.audit.services import record
from apps.comms.tasks import EVENT_CREATED, EVENT_STATUS_CHANGED, schedule_submission_emails
from apps.core.models import SiteSettings
from apps.core.services import REFERENCE_MAX_LENGTH, format_reference, get_settings
from apps.forms.models import FormSchema, SchemaVersion
from apps.forms.services import (
    DEFAULT_SCHEMA_KEY,
    RETIRED_FORM_MESSAGE,
    get_schema_by_key,
    latest_version,
    lock_form_schema,
)
from apps.submissions.models import Submission, SubmissionUpload

from .pricing import CHECKED_VALUES, Quote, _visible, calculate_quote

STALE_MESSAGE = "Formulari u ndryshua. Rifreskoni faqen dhe provoni përsëri."
RETIRED_MESSAGE = "Ky formular është arkivuar dhe nuk pranon më aplikime të reja."
WRONG_FORM_MESSAGE = "Versioni i zgjedhur nuk i përket këtij formulari."
NOT_PENDING_MESSAGE = "Vetëm aplikimet në pritje mund të ndryshohen."


MAX_TOTAL = Decimal("99999999.99")  # matches Submission.calculated_price max_digits=10, 2 dp


def quote_for(version: SchemaVersion, values: dict[str, Any]) -> Quote:
    """The only call site of calculate_quote for submissions. Quote and submit both use it.

    Totals above the column limit are refused here, so quote and submit can never disagree (Postgres would 500).
    """
    quote = calculate_quote(version.snapshot, values, version.base_fee)
    if quote.total > MAX_TOTAL:
        raise HttpError(422, "Çmimi tejkalon kufirin maksimal. Kontrolloni zgjedhjet.")
    return quote


def _or_404(queryset: QuerySet[Submission]) -> Submission:
    """Missing and soft-deleted rows are 404, never an unhandled DoesNotExist (500)."""
    submission = queryset.first()
    if submission is None:
        raise HttpError(404, "Aplikimi nuk u gjet.")
    return submission


def resolve_current_version_locked(schema: FormSchema, version_id: int) -> SchemaVersion:
    """Verify the form is non-retired, version_id belongs to it, and version_id is the latest."""
    if schema.retired_at is not None:
        raise HttpError(409, RETIRED_MESSAGE)
    requested = SchemaVersion.objects.filter(pk=version_id).first()
    if requested is not None and requested.schema_id != schema.pk:
        raise HttpError(422, WRONG_FORM_MESSAGE)
    latest = latest_version(schema)
    if latest is None or latest.pk != version_id:
        raise HttpError(409, STALE_MESSAGE)
    latest.schema = schema
    return latest


def current_version_or_409(version_id: int, form_key: str | None = None) -> SchemaVersion:
    """Resolve an available current version for a quote using a read-only check.

    Submit repeats this check while holding the form lock, so a stale quote can never
    authorize a submission after retirement or a newer publish.
    """
    target_key = form_key if form_key is not None else DEFAULT_SCHEMA_KEY
    schema = get_schema_by_key(target_key)
    return resolve_current_version_locked(schema, version_id)


def _next_reference_code() -> str:
    """Allocate the next sequential code under the settings row lock.

    create_submission already runs inside the form transaction, so the counter increment
    commits or rolls back with the submission. Existing random codes are skipped, never reused.
    """
    settings = get_settings()
    locked = SiteSettings.objects.select_for_update().get(pk=settings.pk)
    for _ in range(100):
        number = locked.reference_next
        code = format_reference(
            locked.reference_prefix,
            locked.reference_separator,
            locked.reference_width,
            number,
        )
        if len(code) > REFERENCE_MAX_LENGTH:
            raise HttpError(409, "Numri i referencës është shteruar për formatin e zgjedhur.")
        locked.reference_next = number + 1
        locked.save(update_fields=["reference_next"])
        if not Submission.objects.filter(reference_code=code).exists():
            return code
    raise HttpError(409, "Nuk u gjet kod reference i lirë brenda radhës së kontrolluar.")


_PHONE_RE = re.compile(r"^[+\d][\d\s().-]{5,24}$")
_COUNTRY_RE = re.compile(r"^[A-Z]{2}$")
_NUMBER_RE = re.compile(r"^-?\d+(\.\d+)?$")
_SIGNATURE_DATA_URL_RE = re.compile(r"^data:image/(?:png|jpeg);base64,")
MAX_TEXT_ANSWER_LENGTH = 5000
MAX_SIGNATURE_ANSWER_LENGTH = 60000
MAX_SIGNATURE_TYPED_LENGTH = 150


def _validate_signature_answer(label: str, text: str) -> None:
    """A signature is a png/jpeg data URL (up to 60000 chars) or a typed name (up to 150)."""
    if text.startswith("data:"):
        if not _SIGNATURE_DATA_URL_RE.match(text):
            raise HttpError(422, f"Fusha '{label}' ka një nënshkrim me imazh të pavlefshëm.")
        if len(text) > MAX_SIGNATURE_ANSWER_LENGTH:
            raise HttpError(
                422, f"Fusha '{label}' nuk mund të kalojë {MAX_SIGNATURE_ANSWER_LENGTH} karaktere."
            )
    elif len(text) > MAX_SIGNATURE_TYPED_LENGTH:
        raise HttpError(
            422, f"Fusha '{label}' nuk mund të kalojë {MAX_SIGNATURE_TYPED_LENGTH} karaktere."
        )


def _validate_and_filter_values(
    version: SchemaVersion,
    values: dict[str, Any],
    *,
    enforce_required: bool = True,
    upload_owner: User | None = None,
    existing_submission: Submission | None = None,
) -> dict[str, Any]:
    cleaned: dict[str, Any] = {}
    for field in version.snapshot or []:
        if not field.get("is_active", True):
            continue
        key = field.get("field_key")
        if not key:
            continue
        ftype = field.get("field_type")
        if ftype == "file_upload" and key in values and values[key] not in (None, "", []) and not _visible(field, values):
            raise HttpError(422, "A hidden upload field cannot receive a file.")
        if ftype in ("section_divider", "formula_display"):
            continue
        if not _visible(field, values):
            continue
        label = field.get("label") or key
        required = bool(field.get("required"))
        has_key = key in values
        raw = values.get(key)

        if ftype == "date_range":
            if raw in (None, "", {}):
                if required and enforce_required:
                    raise HttpError(422, f"Fusha '{label}' është e detyrueshme.")
                continue
            if not isinstance(raw, dict) or not isinstance(raw.get("start"), str) or not isinstance(raw.get("end"), str):
                raise HttpError(422, f"Fusha '{label}' duhet të përmbajë datën e fillimit dhe të mbarimit.")
            try:
                start, end = date.fromisoformat(raw["start"]), date.fromisoformat(raw["end"])
            except ValueError as exc:
                raise HttpError(422, f"Fusha '{label}' nuk ka një interval të vlefshëm.") from exc
            days = (end - start).days + 1
            max_days = (field.get("config") or {}).get("max_days")
            if days < 1 or (isinstance(max_days, int) and days > max_days):
                raise HttpError(422, f"Fusha '{label}' ka një interval jashtë kufirit të lejuar.")
            cleaned[key] = {"start": start.isoformat(), "end": end.isoformat()}
            continue

        if ftype == "number_stepper":
            if raw in (None, ""):
                if required and enforce_required:
                    raise HttpError(422, f"Fusha '{label}' është e detyrueshme.")
                continue
            try:
                number = Decimal(str(raw))
            except Exception as exc:
                raise HttpError(422, f"Fusha '{label}' duhet të jetë numër i vlefshëm.") from exc
            config = field.get("config") or {}
            minimum, maximum = Decimal(str(config.get("min", 0))), Decimal(str(config.get("max", 999999)))
            step = Decimal(str(config.get("step", 1)))
            if not number.is_finite() or step <= 0 or number < minimum or number > maximum or (number - minimum) % step != 0:
                raise HttpError(422, f"Fusha '{label}' është jashtë kufijve të lejuar.")
            cleaned[key] = format(number.normalize(), "f")
            continue

        if ftype == "repeatable_group":
            if raw in (None, ""):
                raw = []
            config = field.get("config") or {}
            if not isinstance(raw, list) or len(raw) > int(config.get("max_items", 100)):
                raise HttpError(422, f"Fusha '{label}' ka një numër rreshtash të pavlefshëm.")
            if required and enforce_required and not raw:
                raise HttpError(422, f"Fusha '{label}' është e detyrueshme.")
            children = config.get("children", [])
            allowed_children = {child.get("field_key"): child for child in children if isinstance(child, dict)}
            normalized_rows = []
            for row in raw:
                if not isinstance(row, dict) or set(row) - set(allowed_children):
                    raise HttpError(422, f"Fusha '{label}' përmban kolona të pavlefshme.")
                normalized_row = {}
                for child_key, child in allowed_children.items():
                    value = row.get(child_key, "")
                    if enforce_required and child.get("required") and (value is None or str(value).strip() == ""):
                        raise HttpError(422, f"Fusha '{label}' ka rresht pa {child.get('label', child_key)}.")
                    if not isinstance(value, str) or len(value) > MAX_TEXT_ANSWER_LENGTH:
                        raise HttpError(422, f"Fusha '{label}' ka tekst tepër të gjatë.")
                    normalized_row[child_key] = value.strip()
                normalized_rows.append(normalized_row)
            cleaned[key] = normalized_rows
            continue

        if ftype == "file_upload":
            if raw not in (None, "", []):
                upload = (
                    SubmissionUpload.objects.filter(
                        token=raw,
                        owner=upload_owner,
                        schema_version=version,
                        field_key=key,
                        submission__isnull=True,
                        expires_at__gt=timezone.now(),
                    ).first()
                    if upload_owner is not None and isinstance(raw, str)
                    else None
                )
                if upload is None:
                    raise HttpError(422, "The uploaded file is invalid or expired.")
                cleaned[key] = str(upload.token)
            elif required and enforce_required:
                has_existing = existing_submission is not None and existing_submission.uploads.filter(field_key=key).exists()
                if not has_existing:
                    raise HttpError(422, "A clean scanned file is required.")
            continue

        if ftype == "consent":
            consented = raw is True or (isinstance(raw, str) and raw.strip().lower() in CHECKED_VALUES)
            if required and enforce_required and not consented:
                raise HttpError(422, f"Fusha '{label}' është e detyrueshme.")
            if has_key:
                cleaned[key] = consented
            continue

        if ftype in ("boolean", "checkbox"):
            is_checked = raw is True or (isinstance(raw, str) and raw.strip().lower() in CHECKED_VALUES)
            if required and enforce_required and not is_checked:
                raise HttpError(422, f"Fusha '{label}' është e detyrueshme.")
            if has_key:
                cleaned[key] = is_checked
            continue

        text = raw.strip() if isinstance(raw, str) else ""
        if ftype == "signature":
            _validate_signature_answer(label, text)
        elif len(text) > MAX_TEXT_ANSWER_LENGTH:
            raise HttpError(
                422, f"Fusha '{label}' nuk mund të kalojë {MAX_TEXT_ANSWER_LENGTH} karaktere."
            )
        if not text:
            if required and enforce_required:
                raise HttpError(422, f"Fusha '{label}' është e detyrueshme.")
            if has_key:
                cleaned[key] = ""
            continue

        if ftype in ("select", "radio", "price_tier"):
            allowed = {opt.get("value") for opt in (field.get("options") or []) if opt.get("value")}
            if text not in allowed:
                raise HttpError(422, f"Fusha '{label}' ka një vlerë të pavlefshme.")
        elif ftype == "number":
            if not _NUMBER_RE.fullmatch(text):
                raise HttpError(422, f"Fusha '{label}' duhet të jetë numër i vlefshëm.")
        elif ftype == "date":
            try:
                date.fromisoformat(text)
            except ValueError as exc:
                raise HttpError(422, f"Fusha '{label}' nuk ka një datë të vlefshme.") from exc
        elif ftype == "email":
            try:
                validate_email(text)
            except DjangoValidationError as exc:
                raise HttpError(422, f"Fusha '{label}' nuk ka një email të vlefshëm.") from exc
        elif ftype == "phone":
            if not _PHONE_RE.fullmatch(text):
                raise HttpError(422, f"Fusha '{label}' nuk ka një numër telefoni të vlefshëm.")
        elif ftype == "country" and not _COUNTRY_RE.fullmatch(text.upper()):
            raise HttpError(422, f"Fusha '{label}' nuk ka një kod shteti të vlefshëm.")

        cleaned[key] = raw
    return cleaned


def _consent_evidence(
    version: SchemaVersion, values: dict[str, Any], locale: str, existing: list[dict[str, Any]] | None = None
) -> list[dict[str, Any]]:
    """Capture the accepted, version-pinned wording as immutable submission evidence."""
    evidence = list(existing or [])
    localized_locale = locale if locale in {"sq", "en"} else "sq"
    for field in version.snapshot or []:
        if not isinstance(field, dict) or field.get("field_type") != "consent":
            continue
        key = str(field.get("field_key") or "")
        if not key or values.get(key) is not True:
            continue
        translated = (field.get("translations") or {}).get(localized_locale, {})
        config = field.get("config") or {}
        text = str(translated.get("consent_text") or config.get("consent_text") or field.get("label") or "")
        if any(item.get("field_key") == key and item.get("accepted_text") == text and item.get("locale") == localized_locale for item in evidence):
            continue
        evidence.append({
            "field_key": key,
            "accepted_text": text,
            "locale": localized_locale,
            "schema_version_id": version.pk,
            "schema_version": version.number,
            "accepted_at": timezone.now().isoformat(),
        })
    return evidence


def create_submission(
    user: User, version_id: int, values: dict[str, Any], form_key: str | None = None, locale: str = "sq"
) -> Submission:
    """Serialize with form mutations, re-check availability and version, price server-side, and store."""
    target_key = form_key if form_key is not None else DEFAULT_SCHEMA_KEY
    site_settings = get_settings()
    if not site_settings.submissions_enabled:
        raise HttpError(503, "Aplikimet e reja janë pezulluar përkohësisht.")
    with lock_form_schema(target_key) as locked:
        version = resolve_current_version_locked(locked, version_id)
        cleaned_values = _validate_and_filter_values(version, values, upload_owner=user)
        quote = quote_for(version, cleaned_values)
        staged: list[SubmissionUpload] = []
        stored_values = dict(cleaned_values)
        for field in version.snapshot or []:
            if field.get("field_type") != "file_upload":
                continue
            key = str(field.get("field_key") or "")
            token = cleaned_values.get(key)
            if not token:
                continue
            upload = SubmissionUpload.objects.select_for_update().filter(
                token=token,
                owner=user,
                schema_version=version,
                field_key=key,
                submission__isnull=True,
                expires_at__gt=timezone.now(),
            ).first()
            if upload is None:
                raise HttpError(422, "The uploaded file is invalid, expired, or already used.")
            staged.append(upload)
            stored_values.pop(key, None)
        submission = Submission.objects.create(
            schema_version=version,
            user=user,
            reference_code=_next_reference_code(),
            values=stored_values,
            consent_evidence=_consent_evidence(version, cleaned_values, locale),
            calculated_price=quote.total,
            price_breakdown=quote.breakdown,
        )
        for upload in staged:
            upload.submission = submission
            upload.expires_at = None
            upload.save(update_fields=["submission", "expires_at"])
        record(
            user,
            "submissions",
            "submission.created",
            {
                "reference_code": submission.reference_code,
                "form_key": locked.key,
                "schema_version": version.number,
                "total": str(quote.total),
            },
        )
        schedule_submission_emails(submission.pk, EVENT_CREATED)
    return submission


def update_pending_values(user: User, submission_id: int, values: dict[str, Any], locale: str = "sq") -> Submission:
    """Owner edits a pending submission. Repriced against its own pinned version, never the latest."""
    with transaction.atomic():
        locked = _or_404(
            Submission.objects.select_for_update()
            .select_related("schema_version", "schema_version__schema")
            .filter(pk=submission_id, deleted_at__isnull=True)
        )
        if locked.status != Submission.Status.PENDING:
            raise HttpError(409, NOT_PENDING_MESSAGE)
        if locked.schema_version.schema.retired_at is not None:
            raise HttpError(409, RETIRED_FORM_MESSAGE)
        cleaned_values = _validate_and_filter_values(
            locked.schema_version, values, existing_submission=locked
        )
        quote = quote_for(locked.schema_version, cleaned_values)
        locked.values = cleaned_values
        locked.consent_evidence = _consent_evidence(
            locked.schema_version, cleaned_values, locale, locked.consent_evidence
        )
        locked.calculated_price = quote.total
        locked.price_breakdown = quote.breakdown
        locked.save(update_fields=["values", "consent_evidence", "calculated_price", "price_breakdown", "updated_at"])
        record(
            user,
            "submissions",
            "submission.updated",
            {"reference_code": locked.reference_code, "total": str(quote.total)},
        )
    return locked


def review_submission(
    admin: User, submission_id: int, status: str | None, admin_notes: str | None
) -> Submission:
    """Admin decides a pending submission and/or sets notes. Each change writes one audit entry."""
    if status is None and admin_notes is None:
        raise HttpError(422, "Nuk ka asnjë ndryshim për të ruajtur.")
    with transaction.atomic():
        locked = _or_404(
            Submission.objects.select_for_update()
            .select_related("schema_version", "schema_version__schema")
            .filter(pk=submission_id, deleted_at__isnull=True)
        )
        details: dict[str, Any] = {"reference_code": locked.reference_code}
        if status is not None:
            if locked.status != Submission.Status.PENDING:
                raise HttpError(409, "Vetëm aplikimet në pritje mund të shqyrtohen.")
            details["status"] = {"from": locked.status, "to": status}
            locked.status = status
        if admin_notes is not None:
            locked.admin_notes = admin_notes
            details["notes_changed"] = True
        locked.save(update_fields=["status", "admin_notes", "updated_at"])
        record(admin, "submissions", "submission.reviewed", details)
        if status is not None:
            schedule_submission_emails(locked.pk, EVENT_STATUS_CHANGED)
    return locked


def soft_delete_submission(admin: User, submission_id: int) -> None:
    """Sets deleted_at and keeps the row (D3). Hidden from every list afterwards."""
    with transaction.atomic():
        locked = _or_404(
            Submission.objects.select_for_update().filter(pk=submission_id, deleted_at__isnull=True)
        )
        locked.deleted_at = timezone.now()
        locked.save(update_fields=["deleted_at", "updated_at"])
        record(
            admin,
            "submissions",
            "submission.deleted",
            {"reference_code": locked.reference_code},
            level="warn",
        )
