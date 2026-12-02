"""Submission workflow: quote, create, edit while pending, review, soft delete. Every write is audited (D3).

Price arithmetic lives only in pricing.py. This module calls it and never computes a price itself.
"""

import secrets
from decimal import Decimal
from typing import Any

from django.db import transaction
from django.db.models import QuerySet
from django.utils import timezone
from ninja.errors import HttpError

from apps.accounts.models import User
from apps.audit.services import record
from apps.comms.tasks import EVENT_CREATED, EVENT_STATUS_CHANGED, schedule_submission_emails
from apps.core.services import get_settings
from apps.forms.models import SchemaVersion
from apps.forms.services import get_default_schema, latest_version
from apps.submissions.models import Submission

from .pricing import Quote, calculate_quote

STALE_MESSAGE = "Formulari u ndryshua. Rifreskoni faqen dhe provoni përsëri."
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


def current_version_or_409(version_id: int) -> SchemaVersion:
    """The latest published version, or 409 when the client priced against an older one (O11)."""
    latest = latest_version(get_default_schema())
    if latest is None or latest.pk != version_id:
        raise HttpError(409, STALE_MESSAGE)
    return latest


def _new_reference(prefix: str) -> str:
    return f"{prefix}-{secrets.token_hex(4).upper()}"


def create_submission(user: User, version_id: int, values: dict[str, Any]) -> Submission:
    """Re-check the version under the schema row lock, price it server-side, and store it."""
    with transaction.atomic():
        schema = get_default_schema()
        type(schema).objects.select_for_update().get(pk=schema.pk)
        version = current_version_or_409(version_id)
        quote = quote_for(version, values)
        submission = Submission.objects.create(
            schema_version=version,
            user=user,
            reference_code=_new_reference(get_settings().reference_prefix),
            values=values,
            calculated_price=quote.total,
            price_breakdown=quote.breakdown,
        )
        record(
            user,
            "submissions",
            "submission.created",
            {"reference_code": submission.reference_code, "total": str(quote.total)},
        )
        schedule_submission_emails(submission.pk, EVENT_CREATED)
    return submission


def update_pending_values(user: User, submission_id: int, values: dict[str, Any]) -> Submission:
    """Owner edits a pending submission. Repriced against its own pinned version, never the latest."""
    with transaction.atomic():
        locked = _or_404(
            Submission.objects.select_for_update()
            .select_related("schema_version")
            .filter(pk=submission_id, deleted_at__isnull=True)
        )
        if locked.status != Submission.Status.PENDING:
            raise HttpError(409, NOT_PENDING_MESSAGE)
        quote = quote_for(locked.schema_version, values)
        locked.values = values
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
            .select_related("schema_version")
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
