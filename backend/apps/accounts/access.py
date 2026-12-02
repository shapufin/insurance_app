"""The only place that decides who may do what in accounts. Views call these; they never check roles inline."""

from django.http import HttpRequest, HttpResponse
from ninja.errors import HttpError

from .models import User


def current_user(request: HttpRequest) -> User:
    """Return the logged-in, active user, or raise 401.

    Role is read from the database on every request, so a demoted admin loses
    admin rights on their next request (HANDOVER 14.10).
    """
    user = getattr(request, "user", None)
    if not isinstance(user, User) or not user.is_authenticated or not user.is_active:
        raise HttpError(401, "Nuk jeni i kyçur.")
    return user


def require_admin(request: HttpRequest) -> User:
    """Return the logged-in admin, raise 401 if anonymous, 403 if not an admin."""
    user = current_user(request)
    if user.role != User.Role.ADMIN:
        raise HttpError(403, "Vetëm administratorët kanë akses.")
    return user


SESSION_BACKEND = "django.contrib.auth.backends.ModelBackend"


def enforce_csrf(request: HttpRequest) -> None:
    """Ninja views are csrf_exempt, so every state-changing route must check CSRF itself (HANDOVER 10)."""
    from django.middleware.csrf import CsrfViewMiddleware

    reason = CsrfViewMiddleware(lambda _r: HttpResponse()).process_view(
        request, lambda _r: HttpResponse(), (), {}
    )
    if reason is not None:
        raise HttpError(403, "Kërkesa u refuzua (CSRF).")
