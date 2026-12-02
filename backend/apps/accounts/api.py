from typing import Literal

from axes.exceptions import AxesBackendPermissionDenied
from django.conf import settings
from django.contrib.auth import authenticate, login, logout, update_session_auth_hash
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.db import IntegrityError
from django.http import HttpRequest
from django.middleware.csrf import get_token
from ninja import Router, Schema
from ninja.errors import HttpError

from .access import SESSION_BACKEND, current_user, enforce_csrf, require_admin
from .models import User

router = Router(tags=["accounts"])


class UserOut(Schema):
    id: int
    email: str
    full_name: str
    role: str
    is_active: bool

    @staticmethod
    def of(user: User) -> UserOut:
        return UserOut(
            id=user.pk,
            email=user.email,
            full_name=user.full_name,
            role=user.role,
            is_active=user.is_active,
        )


class LoginIn(Schema):
    email: str
    password: str


class RegisterIn(Schema):
    email: str
    password: str
    full_name: str = ""


class ClaimAdminIn(RegisterIn):
    pass


class PasswordChangeIn(Schema):
    current_password: str
    new_password: str


class ProfileIn(Schema):
    full_name: str


class AdminUserCreateIn(Schema):
    email: str
    password: str
    full_name: str = ""
    role: Literal["user", "admin"] = "user"


class AdminUserPatchIn(Schema):
    full_name: str | None = None
    role: Literal["user", "admin"] | None = None
    is_active: bool | None = None


def _check_password(password: str, user: User | None = None) -> None:
    try:
        validate_password(password, user=user)
    except ValidationError as exc:
        raise HttpError(400, " ".join(exc.messages)) from exc


def _create_user(email: str, password: str, full_name: str, role: str) -> User:
    _check_password(password)
    try:
        if role == "admin":
            return User.objects.create_admin(email, password, full_name)
        return User.objects.create_user(email, password, full_name=full_name)
    except IntegrityError as exc:
        raise HttpError(409, "Ky email është i regjistruar tashmë.") from exc


def _admin_exists() -> bool:
    return User.objects.filter(role="admin", is_active=True).exists()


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


@router.post("/auth/register", response={200: UserOut})
def register_view(request: HttpRequest, payload: RegisterIn):
    enforce_csrf(request)
    user = _create_user(payload.email, payload.password, payload.full_name, "user")
    login(request, user, backend=SESSION_BACKEND)
    return UserOut.of(user)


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
    return {"hasAdmin": _admin_exists(), "claimEnabled": settings.CLAIM_ADMIN_ENABLED}


@router.post("/auth/claim-admin", response={200: UserOut})
def claim_admin_view(request: HttpRequest, payload: ClaimAdminIn):
    enforce_csrf(request)
    if not settings.CLAIM_ADMIN_ENABLED:
        raise HttpError(404, "Nuk gjendet.")
    if _admin_exists():
        raise HttpError(409, "Administratori ekziston tashmë.")
    user = _create_user(payload.email, payload.password, payload.full_name, "admin")
    login(request, user, backend=SESSION_BACKEND)
    return UserOut.of(user)


@router.post("/auth/password")
def password_change_view(request: HttpRequest, payload: PasswordChangeIn):
    enforce_csrf(request)
    user = current_user(request)
    if not user.check_password(payload.current_password):
        raise HttpError(400, "Fjalëkalimi aktual është i pasaktë.")
    _check_password(payload.new_password, user=user)
    user.set_password(payload.new_password)
    user.save(update_fields=["password"])
    # Cycles the session auth hash: every other session for this user is now invalid (HANDOVER 14.4).
    update_session_auth_hash(request, user)
    return {"ok": True}


@router.patch("/profile", response=UserOut)
def profile_view(request: HttpRequest, payload: ProfileIn):
    enforce_csrf(request)
    user = current_user(request)
    user.full_name = payload.full_name.strip()
    user.save(update_fields=["full_name"])
    return UserOut.of(user)


# ---- admin: user management (deactivate, never delete: D3) ---------------


@router.get("/admin/users", response=list[UserOut])
def admin_list_users(request: HttpRequest):
    require_admin(request)
    return [UserOut.of(u) for u in User.objects.order_by("email")]


@router.post("/admin/users", response={200: UserOut})
def admin_create_user(request: HttpRequest, payload: AdminUserCreateIn):
    enforce_csrf(request)
    require_admin(request)
    return UserOut.of(
        _create_user(payload.email, payload.password, payload.full_name, payload.role)
    )


@router.patch("/admin/users/{user_id}", response=UserOut)
def admin_patch_user(request: HttpRequest, user_id: int, payload: AdminUserPatchIn):
    enforce_csrf(request)
    actor = require_admin(request)
    target = User.objects.filter(pk=user_id).first()
    if target is None:
        raise HttpError(404, "Përdoruesi nuk u gjet.")
    if target.pk == actor.pk and (payload.is_active is False or payload.role == "user"):
        raise HttpError(409, "Nuk mund ta çaktivizoni ose ulni rolin tuaj.")
    if payload.full_name is not None:
        target.full_name = payload.full_name.strip()
    if payload.role is not None:
        target.role = payload.role
    if payload.is_active is not None:
        target.is_active = payload.is_active
    target.save()
    return UserOut.of(target)


@router.delete("/admin/users/{user_id}")
def admin_deactivate_user(request: HttpRequest, user_id: int):
    enforce_csrf(request)
    actor = require_admin(request)
    target = User.objects.filter(pk=user_id).first()
    if target is None:
        raise HttpError(404, "Përdoruesi nuk u gjet.")
    if target.pk == actor.pk:
        raise HttpError(409, "Nuk mund ta çaktivizoni llogarinë tuaj.")
    target.is_active = False
    target.save(update_fields=["is_active"])
    return {"ok": True}
