"""Who may read or manage the form schema. Views call these; they never check roles inline.

Built on apps/accounts/access.py, the single place that decides roles.
"""

from django.http import HttpRequest

from apps.accounts.access import current_user, require_admin
from apps.accounts.models import User


def can_read_published(request: HttpRequest) -> User:
    """Any logged-in user may read the latest published form (the portal)."""
    return current_user(request)


def can_manage_schema(request: HttpRequest) -> User:
    """Only admins read the draft or publish."""
    return require_admin(request)
