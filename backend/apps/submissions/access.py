"""Who may see or change a submission. The API calls these; it never checks ownership inline.

Built on apps/accounts/access.py, the single place that decides roles.
"""

from django.db.models import QuerySet
from django.http import HttpRequest
from ninja.errors import HttpError

from apps.accounts.access import current_user, require_admin
from apps.accounts.models import User

from .models import Submission


def is_admin(request: HttpRequest) -> bool:
    return current_user(request).role == User.Role.ADMIN


def readable_submission(request: HttpRequest, submission_id: int) -> Submission:
    """Owner sees their own; admin sees any. Anyone else gets 404, not 403, so ids do not leak."""
    user = current_user(request)
    qs = Submission.objects.select_related(
        "user", "schema_version", "schema_version__schema"
    ).filter(pk=submission_id, deleted_at__isnull=True)
    if user.role != User.Role.ADMIN:
        qs = qs.filter(user=user)
    submission = qs.first()
    if submission is None:
        raise HttpError(404, "Aplikimi nuk u gjet.")
    return submission


def editable_submission(request: HttpRequest, submission_id: int) -> Submission:
    """Only the owner edits, even an admin. Anyone else gets 404."""
    user = current_user(request)
    submission = (
        Submission.objects.select_related("schema_version", "schema_version__schema")
        .filter(pk=submission_id, user=user, deleted_at__isnull=True)
        .first()
    )
    if submission is None:
        raise HttpError(404, "Aplikimi nuk u gjet.")
    return submission


def listable_submissions(request: HttpRequest, scope: str) -> QuerySet[Submission]:
    """scope=own for everyone. scope=all is admin only and raises 403 for anyone else."""
    user = current_user(request)
    base = Submission.objects.select_related(
        "user", "schema_version", "schema_version__schema"
    ).filter(deleted_at__isnull=True)
    if scope == "all":
        require_admin(request)
        return base
    return base.filter(user=user)
