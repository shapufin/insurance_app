from datetime import datetime
from typing import Any, Literal

from django.http import HttpRequest
from ninja import Query, Router, Schema
from ninja.errors import HttpError
from pydantic import Field

from apps.accounts.access import current_user, enforce_csrf, require_admin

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


class QuoteIn(Schema):
    """Quote and submit take the same body. Any price the client sends is ignored (HANDOVER 9.2)."""

    schema_version_id: int
    values: dict[str, Any] = Field(default_factory=dict)


class QuoteOut(Schema):
    schema_version_id: int
    total: str
    breakdown: list[dict[str, str]]


class SubmissionEditIn(Schema):
    values: dict[str, Any] = Field(default_factory=dict)


class AdminReviewIn(Schema):
    status: Literal["approved", "rejected"] | None = None
    admin_notes: str | None = None


class SubmissionOut(Schema):
    id: int
    reference_code: str
    status: str
    owner_id: int
    schema_version: int
    calculated_price: str
    price_breakdown: list[dict[str, str]]
    values: dict[str, Any]
    admin_notes: str | None = None
    created_at: datetime


def _out(submission: Submission, include_admin_notes: bool) -> SubmissionOut:
    return SubmissionOut(
        id=submission.pk,
        reference_code=submission.reference_code,
        status=submission.status,
        owner_id=submission.user_id,
        schema_version=submission.schema_version.number,
        calculated_price=str(submission.calculated_price),
        price_breakdown=submission.price_breakdown,
        values=submission.values,
        admin_notes=submission.admin_notes if include_admin_notes else None,
        created_at=submission.created_at,
    )


@router.post("/quote", response={200: QuoteOut, 401: dict, 409: dict})
def post_quote(request: HttpRequest, payload: QuoteIn):
    current_user(request)
    version = current_version_or_409(payload.schema_version_id)
    quote = quote_for(version, payload.values)
    return QuoteOut(schema_version_id=version.pk, total=str(quote.total), breakdown=quote.breakdown)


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


@router.post("/submissions", response={200: SubmissionOut, 401: dict, 409: dict, 422: dict})
def post_submission(request: HttpRequest, payload: QuoteIn):
    enforce_csrf(request)
    user = current_user(request)
    submission = create_submission(user, payload.schema_version_id, payload.values)
    return _out(submission, include_admin_notes=False)


@router.get("/submissions/{submission_id}", response={200: SubmissionOut, 401: dict, 404: dict})
def get_submission(request: HttpRequest, submission_id: int):
    submission = readable_submission(request, submission_id)
    return _out(submission, include_admin_notes=is_admin(request))


@router.patch(
    "/submissions/{submission_id}",
    response={200: SubmissionOut, 401: dict, 404: dict, 409: dict, 422: dict},
)
def patch_submission(request: HttpRequest, submission_id: int, payload: SubmissionEditIn):
    enforce_csrf(request)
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
    return _out(submission, include_admin_notes=True)


@router.delete(
    "/admin/submissions/{submission_id}",
    response={200: dict, 401: dict, 403: dict, 404: dict},
)
def admin_delete_submission(request: HttpRequest, submission_id: int):
    enforce_csrf(request)
    admin = require_admin(request)
    soft_delete_submission(admin, submission_id)
    return {"deleted": True}
