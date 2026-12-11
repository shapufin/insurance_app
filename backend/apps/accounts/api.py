import re
from datetime import datetime
from typing import Literal

from axes.exceptions import AxesBackendPermissionDenied
from django.conf import settings
from django.contrib.auth import authenticate, login, logout, update_session_auth_hash
from django.db.models import Count, Q, Window
from django.http import HttpRequest
from django.middleware.csrf import get_token
from ninja import Query, Router, Schema, Status
from ninja.errors import HttpError

from .access import SESSION_BACKEND, current_user, enforce_csrf, require_admin
from .models import User
from .services import (
    PASSWORD_RESET_GENERIC,
    active_admin_exists,
    claim_initial_admin,
    confirm_password_reset,
    create_user_account,
    deactivate_user_by_admin,
    request_password_reset,
    reset_user_password_by_admin,
    update_user_by_admin,
    validate_user_password,
)

router = Router(tags=["accounts"])


class UserOut(Schema):
    id: int
    email: str
    full_name: str
    first_name: str
    last_name: str
    phone: str
    country: str
    role: str
    is_active: bool
    last_login: datetime | None

    @staticmethod
    def of(user: User) -> UserOut:
        return UserOut(
            id=user.pk,
            email=user.email,
            full_name=user.full_name,
            first_name=user.first_name,
            last_name=user.last_name,
            phone=user.phone,
            country=user.country,
            role=user.role,
            is_active=user.is_active,
            last_login=user.last_login,
        )


class LoginIn(Schema):
    email: str
    password: str


class ClaimAdminIn(Schema):
    email: str
    password: str
    full_name: str = ""


class PasswordChangeIn(Schema):
    current_password: str
    new_password: str


class PasswordResetRequestIn(Schema):
    email: str


class PasswordResetConfirmIn(Schema):
    token: str
    new_password: str


class ProfileIn(Schema):
    full_name: str | None = None
    first_name: str | None = None
    last_name: str | None = None
    phone: str | None = None
    country: str | None = None


class AdminUserCreateIn(Schema):
    email: str
    password: str
    full_name: str = ""
    first_name: str = ""
    last_name: str = ""
    role: Literal["user", "admin"] = "user"


class AdminUserPatchIn(Schema):
    full_name: str | None = None
    first_name: str | None = None
    last_name: str | None = None
    role: Literal["user", "admin"] | None = None
    is_active: bool | None = None


class AdminUserResetPasswordIn(Schema):
    new_password: str


class AdminUserPageOut(Schema):
    items: list[UserOut]
    total_count: int
    admin_count: int
    active_admin_count: int
    has_more: bool


# ---- session auth -------------------------------------------------------


@router.post("/auth/login", response={200: UserOut, 401: dict, 429: dict})
def login_view(request: HttpRequest, payload: LoginIn):
    enforce_csrf(request)
    try:
        user = authenticate(
            request, username=payload.email, email=payload.email, password=payload.password
        )
    except AxesBackendPermissionDenied:
        return 429, {"detail": "Shumë përpjekje. Provo përsëri më vonë."}
    if user is None:
        return 401, {"detail": "Email ose fjalëkalim i pabarabartë."}
    login(request, user, backend=SESSION_BACKEND)
    return UserOut.of(user)


@router.post("/auth/logout")
def logout_view(request: HttpRequest):
    enforce_csrf(request)
    current_user(request)
    logout(request)
    return {"ok": True}


@router.get("/auth/csrf")
def csrf_view(request: HttpRequest):
    # Sets the csrftoken cookie for the SPA. Mutating routes refuse requests without it.
    get_token(request)
    return {"ok": True}


@router.get("/auth/me", response=UserOut)
def me_view(request: HttpRequest):
    return UserOut.of(current_user(request))


@router.get("/auth/bootstrap-status")
def bootstrap_status_view(request: HttpRequest):
    return {"hasAdmin": active_admin_exists(), "claimEnabled": settings.CLAIM_ADMIN_ENABLED}


@router.post("/auth/claim-admin", response={200: UserOut})
def claim_admin_view(request: HttpRequest, payload: ClaimAdminIn):
    enforce_csrf(request)
    if not settings.CLAIM_ADMIN_ENABLED:
        raise HttpError(404, "Nuk gjendet.")
    user = claim_initial_admin(payload.email, payload.password, payload.full_name)
    login(request, user, backend=SESSION_BACKEND)
    return UserOut.of(user)


@router.post("/auth/password")
def password_change_view(request: HttpRequest, payload: PasswordChangeIn):
    enforce_csrf(request)
    user = current_user(request)
    if not user.check_password(payload.current_password):
        raise HttpError(400, "Fjalëkalimi aktual është i pasaktë.")
    validate_user_password(payload.new_password, user=user)
    user.set_password(payload.new_password)
    user.save(update_fields=["password"])
    # Cycles the session auth hash: every other session for this user is now invalid (HANDOVER 14.4).
    update_session_auth_hash(request, user)
    return {"ok": True}


@router.post("/auth/password-reset/request", response={200: dict, 403: dict, 422: dict, 503: dict})
def password_reset_request_view(request: HttpRequest, payload: PasswordResetRequestIn):
    enforce_csrf(request)
    origin = request.build_absolute_uri("/").rstrip("/")
    request_password_reset(payload.email, origin)
    return {"detail": PASSWORD_RESET_GENERIC}


@router.post("/auth/password-reset/confirm", response={200: dict, 400: dict, 403: dict, 422: dict})
def password_reset_confirm_view(request: HttpRequest, payload: PasswordResetConfirmIn):
    enforce_csrf(request)
    confirm_password_reset(payload.token, payload.new_password)
    return {"ok": True}


_PHONE_RE = re.compile(r"^[+\d][\d\s().-]{5,24}$")
_COUNTRY_RE = re.compile(r"^[A-Z]{2}$")


@router.patch("/profile", response=UserOut)
def profile_view(request: HttpRequest, payload: ProfileIn):
    enforce_csrf(request)
    user = current_user(request)
    update_fields: list[str] = []

    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()[:150]
        update_fields.append("full_name")
    if payload.first_name is not None:
        user.first_name = payload.first_name.strip()[:100]
        update_fields.append("first_name")
    if payload.last_name is not None:
        user.last_name = payload.last_name.strip()[:100]
        update_fields.append("last_name")
    if payload.phone is not None:
        phone = payload.phone.strip()[:32]
        if phone and not _PHONE_RE.fullmatch(phone):
            raise HttpError(422, "Numri i telefonit nuk është i vlefshëm.")
        user.phone = phone
        update_fields.append("phone")
    if payload.country is not None:
        country = payload.country.strip().upper()[:8]
        if country and not _COUNTRY_RE.fullmatch(country):
            raise HttpError(422, "Kodi i shtetit nuk është i vlefshëm.")
        user.country = country
        update_fields.append("country")

    if (payload.first_name is not None or payload.last_name is not None) and payload.full_name is None:
        combined = f"{user.first_name} {user.last_name}".strip()
        if combined:
            user.full_name = combined[:150]
            if "full_name" not in update_fields:
                update_fields.append("full_name")

    if update_fields:
        user.save(update_fields=update_fields)
    return UserOut.of(user)


# ---- admin: user management (deactivate, never delete: D3) ---------------


@router.get("/admin/users", response={200: AdminUserPageOut, 401: dict})
def admin_list_users(
    request: HttpRequest,
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
):
    require_admin(request)
    rows = list(
        User.objects.order_by("email", "id")
        .annotate(
            page_total_count=Window(expression=Count("pk")),
            page_admin_count=Window(
                expression=Count("pk", filter=Q(role=User.Role.ADMIN))
            ),
            page_active_admin_count=Window(
                expression=Count(
                    "pk", filter=Q(role=User.Role.ADMIN, is_active=True)
                )
            ),
        )[offset : offset + limit + 1]
    )
    has_more = len(rows) > limit
    page_rows = rows[:limit]

    if page_rows:
        total_count = page_rows[0].page_total_count
        admin_count = page_rows[0].page_admin_count
        active_admin_count = page_rows[0].page_active_admin_count
    else:
        counts = User.objects.aggregate(
            total_count=Count("pk"),
            admin_count=Count("pk", filter=Q(role=User.Role.ADMIN)),
            active_admin_count=Count(
                "pk", filter=Q(role=User.Role.ADMIN, is_active=True)
            ),
        )
        total_count = counts["total_count"]
        admin_count = counts["admin_count"]
        active_admin_count = counts["active_admin_count"]

    return {
        "items": [UserOut.of(user) for user in page_rows],
        "total_count": total_count,
        "admin_count": admin_count,
        "active_admin_count": active_admin_count,
        "has_more": has_more,
    }


@router.post("/admin/users", response={200: UserOut})
def admin_create_user(request: HttpRequest, payload: AdminUserCreateIn):
    enforce_csrf(request)
    require_admin(request)
    return UserOut.of(
        create_user_account(
            payload.email,
            payload.password,
            payload.full_name,
            payload.role,
            first_name=payload.first_name,
            last_name=payload.last_name,
        )
    )


@router.patch("/admin/users/{user_id}", response=UserOut)
def admin_patch_user(request: HttpRequest, user_id: int, payload: AdminUserPatchIn):
    enforce_csrf(request)
    actor = require_admin(request)
    target = update_user_by_admin(
        actor,
        user_id,
        full_name=payload.full_name,
        first_name=payload.first_name,
        last_name=payload.last_name,
        role=payload.role,
        is_active=payload.is_active,
    )
    return UserOut.of(target)


@router.post(
    "/admin/users/{user_id}/reset-password",
    response={204: None, 400: dict, 401: dict, 403: dict, 404: dict, 409: dict, 422: dict},
)
def admin_reset_user_password(
    request: HttpRequest, user_id: int, payload: AdminUserResetPasswordIn
):
    enforce_csrf(request)
    actor = require_admin(request)
    reset_user_password_by_admin(actor, user_id, payload.new_password)
    return Status(204, None)


@router.delete("/admin/users/{user_id}")
def admin_deactivate_user(request: HttpRequest, user_id: int):
    enforce_csrf(request)
    actor = require_admin(request)
    deactivate_user_by_admin(actor, user_id)
    return {"ok": True}
