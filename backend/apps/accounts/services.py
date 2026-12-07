import hashlib
import secrets
import threading
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import timedelta

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.db import IntegrityError, connection, transaction
from django.db.models import Q
from django.utils import timezone
from ninja.errors import HttpError

from apps.audit.services import record

from .models import PasswordResetToken, User

# Fixed 64-bit key for PostgreSQL transaction-scoped advisory locking.
ADMIN_MUTATION_LOCK_KEY = 0x5643_4144_4D49_4E01
_SQLITE_ADMIN_LOCK = threading.RLock()
PASSWORD_RESET_TOKEN_TTL = timedelta(minutes=30)
# A request is an outbound email: cap repeats per account so a stuck or hostile
# caller cannot mail-bomb an address or churn SMTP. Failed sends skip the short
# cooldown (the user must be able to retry) but still consume an hourly slot.
PASSWORD_RESET_COOLDOWN = timedelta(minutes=1)
PASSWORD_RESET_HOURLY_CAP = 5
PASSWORD_RESET_UNAVAILABLE = "Rivendosja e fjalëkalimit nuk është e disponueshme sepse SMTP nuk është konfiguruar."
PASSWORD_RESET_INVALID = "Lidhja e rivendosjes është e pavlefshme ose ka skaduar."
PASSWORD_RESET_GENERIC = "Nëse llogaria ekziston dhe emaili dërgohet, do të merrni udhëzimet për rivendosjen e fjalëkalimit."


@contextmanager
def _admin_mutation_lock() -> Iterator[None]:
    """Serialize admin role, activation, and bootstrap mutations across concurrent callers.

    PostgreSQL uses pg_advisory_xact_lock inside the transaction so concurrent requests cannot
    interleave active-admin counts or deadlock on row-lock order. SQLite acquires an in-process
    RLock outside transaction.atomic() so threads serialize before taking SQLite's write lock.
    """
    if connection.vendor == "sqlite":
        with _SQLITE_ADMIN_LOCK, transaction.atomic():
            yield
        return

    with transaction.atomic():
        if connection.vendor == "postgresql":
            with connection.cursor() as cursor:
                cursor.execute("SELECT pg_advisory_xact_lock(%s)", [ADMIN_MUTATION_LOCK_KEY])
        yield


def validate_user_password(password: str, user: User | None = None) -> None:
    try:
        validate_password(password, user=user)
    except ValidationError as exc:
        raise HttpError(400, " ".join(exc.messages)) from exc


def request_password_reset(email: str, site_origin: str) -> None:
    from apps.comms.models import EmailLog
    from apps.comms.sending import send_logged
    from apps.comms.services import get_smtp, smtp_is_configured

    if not smtp_is_configured(get_smtp()):
        raise HttpError(503, PASSWORD_RESET_UNAVAILABLE)

    user = User.objects.filter(email__iexact=email.strip(), is_active=True).first()
    if user is None:
        return

    now = timezone.now()
    recent = EmailLog.objects.filter(
        recipient_email__iexact=user.email,
        template_key="password_reset",
        created_at__gte=now - timedelta(hours=1),
    )
    if recent.count() >= PASSWORD_RESET_HOURLY_CAP:
        return
    if (
        recent.exclude(status=EmailLog.Status.FAILED)
        .filter(created_at__gte=now - PASSWORD_RESET_COOLDOWN)
        .exists()
    ):
        return

    raw_token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
    with transaction.atomic():
        PasswordResetToken.objects.filter(user=user, used_at__isnull=True).update(used_at=now)
        PasswordResetToken.objects.create(
            user=user,
            token_hash=token_hash,
            expires_at=now + PASSWORD_RESET_TOKEN_TTL,
        )

    reset_url = f"{site_origin.rstrip('/')}/reset-password?token={raw_token}"
    body = (
        "<p>Kërkuat rivendosjen e fjalëkalimit.</p>"
        f'<p><a href="{reset_url}">Vendosni një fjalëkalim të ri</a></p>'
        "<p>Lidhja skadon pas 30 minutash. Nëse nuk e keni bërë këtë kërkesë, shpërfilleni këtë email.</p>"
    )
    send_logged(
        recipient_email=user.email,
        recipient_role=EmailLog.Role.CLIENT,
        template_key="password_reset",
        subject="Rivendosni fjalëkalimin",
        body_html=body,
        log_body_html="<p>Body omitted because this email contains a one-time password reset link.</p>",
    )


def confirm_password_reset(raw_token: str, new_password: str) -> None:
    token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
    now = timezone.now()
    with transaction.atomic():
        reset = (
            PasswordResetToken.objects.select_for_update()
            .select_related("user")
            .filter(token_hash=token_hash)
            .first()
        )
        if (
            reset is None
            or reset.used_at is not None
            or reset.expires_at <= now
            or not reset.user.is_active
        ):
            raise HttpError(400, PASSWORD_RESET_INVALID)
        validate_user_password(new_password, user=reset.user)
        reset.user.set_password(new_password)
        reset.user.save(update_fields=["password"])
        PasswordResetToken.objects.filter(user=reset.user, used_at__isnull=True).update(used_at=now)


def create_user_account(
    email: str,
    password: str,
    full_name: str,
    role: str,
    *,
    first_name: str = "",
    last_name: str = "",
) -> User:
    validate_user_password(password)
    clean_first = first_name.strip()[:100]
    clean_last = last_name.strip()[:100]
    split_full = f"{clean_first} {clean_last}".strip()[:150]
    clean_full = split_full if split_full else full_name.strip()[:150]
    try:
        with transaction.atomic():
            if role == User.Role.ADMIN:
                user = User.objects.create_admin(email, password, clean_full)
            else:
                user = User.objects.create_user(email, password, full_name=clean_full)
            if clean_first or clean_last:
                user.first_name = clean_first
                user.last_name = clean_last
                user.save(update_fields=["first_name", "last_name"])
            return user
    except IntegrityError as exc:
        raise HttpError(409, "Ky email është i regjistruar tashmë.") from exc


def active_admin_exists() -> bool:
    return User.objects.filter(role=User.Role.ADMIN, is_active=True).exists()


def claim_initial_admin(email: str, password: str, full_name: str) -> User:
    validate_user_password(password)
    with _admin_mutation_lock():
        if active_admin_exists():
            raise HttpError(409, "Administratori ekziston tashmë.")
        try:
            with transaction.atomic():
                return User.objects.create_admin(email, password, full_name)
        except IntegrityError as exc:
            raise HttpError(409, "Ky email është i regjistruar tashmë.") from exc


def ensure_bootstrap_admin(email: str, password: str, full_name: str = "Administrator") -> bool:
    """Create the initial admin inside the serialized lock when no active admin exists."""
    with _admin_mutation_lock():
        if active_admin_exists():
            return False
        User.objects.create_admin(email, password, full_name=full_name)
        return True


def _lock_actor_target_and_admins(actor_id: int, target_id: int) -> tuple[User, User, list[User]]:
    """Fetch and lock actor, target, and active admins in deterministic PK order."""
    locked_rows = list(
        User.objects.select_for_update()
        .filter(Q(pk=actor_id) | Q(pk=target_id) | Q(role=User.Role.ADMIN, is_active=True))
        .order_by("pk")
    )
    by_id = {u.pk: u for u in locked_rows}
    locked_actor = by_id.get(actor_id)
    if locked_actor is None or not locked_actor.is_active:
        raise HttpError(401, "Nuk jeni i kyçur.")
    if locked_actor.role != User.Role.ADMIN:
        raise HttpError(403, "Vetëm administratorët kanë akses.")
    target = by_id.get(target_id)
    if target is None:
        raise HttpError(404, "Përdoruesi nuk u gjet.")
    active_admins = [u for u in locked_rows if u.role == User.Role.ADMIN and u.is_active]
    return locked_actor, target, active_admins


def update_user_by_admin(
    actor: User,
    user_id: int,
    *,
    full_name: str | None = None,
    first_name: str | None = None,
    last_name: str | None = None,
    role: str | None = None,
    is_active: bool | None = None,
) -> User:
    with _admin_mutation_lock():
        locked_actor, target, active_admins = _lock_actor_target_and_admins(actor.pk, user_id)
        if target.pk == locked_actor.pk and (is_active is False or role == User.Role.USER):
            raise HttpError(409, "Nuk mund ta çaktivizoni ose ulni rolin tuaj.")

        was_active_admin = target.role == User.Role.ADMIN and target.is_active
        next_role = role if role is not None else target.role
        next_active = is_active if is_active is not None else target.is_active
        will_be_active_admin = next_role == User.Role.ADMIN and next_active
        if was_active_admin and not will_be_active_admin:
            other_active_admins = [u for u in active_admins if u.pk != target.pk]
            if not other_active_admins:
                raise HttpError(
                    409, "Nuk mund të hiqet ose çaktivizohet administratori i fundit aktiv."
                )

        update_fields: list[str] = []
        had_split_name = bool(target.first_name or target.last_name)
        if first_name is not None:
            target.first_name = first_name.strip()[:100]
            update_fields.append("first_name")
        if last_name is not None:
            target.last_name = last_name.strip()[:100]
            update_fields.append("last_name")
        if first_name is not None or last_name is not None:
            combined = f"{target.first_name} {target.last_name}".strip()
            if combined or had_split_name:
                target.full_name = combined[:150]
                update_fields.append("full_name")
        elif full_name is not None:
            target.full_name = full_name.strip()[:150]
            update_fields.append("full_name")
        if role is not None:
            target.role = role
            update_fields.append("role")
        if is_active is not None:
            target.is_active = is_active
            update_fields.append("is_active")
        if update_fields:
            target.save(update_fields=update_fields)
        return target


def reset_user_password_by_admin(actor: User, user_id: int, new_password: str) -> User:
    with _admin_mutation_lock():
        locked_actor, target, _ = _lock_actor_target_and_admins(actor.pk, user_id)
        if target.pk == locked_actor.pk:
            raise HttpError(409, "Për të ndryshuar fjalëkalimin tuaj, përdorni cilësimet e llogarisë.")
        validate_user_password(new_password, user=target)
        target.set_password(new_password)
        target.save(update_fields=["password"])
        record(
            locked_actor,
            "accounts",
            "admin_password_reset",
            {"target_user_id": target.pk},
        )
        return target


def deactivate_user_by_admin(actor: User, user_id: int) -> User:
    with _admin_mutation_lock():
        locked_actor, target, active_admins = _lock_actor_target_and_admins(actor.pk, user_id)
        if target.pk == locked_actor.pk:
            raise HttpError(409, "Nuk mund ta çaktivizoni llogarinë tuaj.")
        if target.role == User.Role.ADMIN and target.is_active:
            other_active_admins = [u for u in active_admins if u.pk != target.pk]
            if not other_active_admins:
                raise HttpError(
                    409, "Nuk mund të hiqet ose çaktivizohet administratori i fundit aktiv."
                )
        target.is_active = False
        target.save(update_fields=["is_active"])
        return target
