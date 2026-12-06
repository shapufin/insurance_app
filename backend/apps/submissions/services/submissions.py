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
    get_schema_by_key,
    latest_version,
    lock_form_schema,
)
from apps.submissions.models import Submission

from .pricing import CHECKED_VALUES, Quote, calculate_quote

STALE_MESSAGE = "Formulari u ndryshua. Rifreskoni faqen dhe provoni përsëri."
RETIRED_MESSAGE = "Ky formular është arkivuar dhe nuk pranon më aplikime të reja."
WRONG_FORM_MESSAGE = "Versioni i zgjedhur nuk i përket këtij formulari."
NOT_PENDING_MESSAGE = "Vetëm aplikimet në pritje mund të ndryshohen."


MAX_TOTAL = Decimal("99999999.99")  # matches Submission.calculated_price max_digits=10, 2 dp


def quote_for(version: SchemaVersion, values: dict[str, Any]) -> Quote:
    """The only call site of calculate_quote for submissions. Quote and submit both use it.

    Totals above the column limit are refused here, so quote and submit can never disagree (Postgres would 500).
    """
    quote = calculate_quote(version.snapshot, values)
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
MAX_TEXT_ANSWER_LENGTH = 5000


def _validate_and_filter_values(version: SchemaVersion, values: dict[str, Any]) -> dict[str, Any]:
    cleaned: dict[str, Any] = {}
    for field in version.snapshot or []:
        if not field.get("is_active", True):
            continue
        key = field.get("field_key")
        if not key:
            continue
        ftype = field.get("field_type")
        label = field.get("label") or key
        required = bool(field.get("required"))
        has_key = key in values
        raw = values.get(key)

        if ftype in ("boolean", "checkbox"):
            is_checked = raw is True or (isinstance(raw, str) and raw.strip().lower() in CHECKED_VALUES)
            if required and not is_checked:
                raise HttpError(422, f"Fusha '{label}' është e detyrueshme.")
            if has_key:
                cleaned[key] = is_checked
            continue

        text = raw.strip() if isinstance(raw, str) else ""
        if len(text) > MAX_TEXT_ANSWER_LENGTH:
            raise HttpError(422, f"Fusha '{label}' nuk mund të kalojë {MAX_TEXT_ANSWER_LENGTH} karaktere.")
        if not text:
            if required:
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


def create_submission(
    user: User, version_id: int, values: dict[str, Any], form_key: str | None = None
) -> Submission:
    """Serialize with form mutations, re-check availability and version, price server-side, and store."""
    target_key = form_key if form_key is not None else DEFAULT_SCHEMA_KEY
    site_settings = get_settings()
    if not site_settings.submissions_enabled:
        raise HttpError(503, "Aplikimet e reja janë pezulluar përkohësisht.")
    with lock_form_schema(target_key) as locked:
        version = resolve_current_version_locked(locked, version_id)
        cleaned_values = _validate_and_filter_values(version, values)
        quote = quote_for(version, cleaned_values)
        submission = Submission.objects.create(
            schema_version=version,
            user=user,
            reference_code=_next_reference_code(),
            values=cleaned_values,
            calculated_price=quote.total,
            price_breakdown=quote.breakdown,
        )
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


def update_pending_values(user: User, submission_id: int, values: dict[str, Any]) -> Submission:
    """Owner edits a pending submission. Repriced against its own pinned version, never the latest."""
    with transaction.atomic():
        locked = _or_404(
            Submission.objects.select_for_update()
            .select_related("schema_version", "schema_version__schema")
            .filter(pk=submission_id, deleted_at__isnull=True)
        )
        if locked.status != Submission.Status.PENDING:
            raise HttpError(409, NOT_PENDING_MESSAGE)
        cleaned_values = _validate_and_filter_values(locked.schema_version, values)
        quote = quote_for(locked.schema_version, cleaned_values)
        locked.values = cleaned_values
        locked.calculated_price = quote.total
        locked.price_breakdown = quote.breakdown
        locked.save(update_fields=["values", "calculated_price", "price_breakdown", "updated_at"])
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
