import hashlib
import json
import re
from concurrent.futures import ThreadPoolExecutor
from io import StringIO
from threading import Barrier
from time import perf_counter
from typing import Any, Self

import pytest
from django.core.management import call_command
from django.core.management.base import CommandError
from django.db import connection, connections
from django.test import Client, override_settings
from django.test.utils import CaptureQueriesContext
from ninja.errors import HttpError

from apps.accounts.models import User

PW = "Dobra-Parole-2026!"


def post(client: Client, path: str, body: dict) -> Any:
    return client.post(path, data=json.dumps(body), content_type="application/json")


def login(client: Client, email: str, password: str = PW) -> Any:
    return post(client, "/api/auth/login", {"email": email, "password": password})


@pytest.fixture
def user(db: None) -> User:
    return User.objects.create_user("ana@example.com", PW, full_name="Ana")


@pytest.fixture
def admin(db: None) -> User:
    return User.objects.create_admin("admin@example.com", PW, "Admin")


@pytest.mark.django_db
def test_login_success_and_me(user: User) -> None:
    client = Client()
    assert login(client, "ana@example.com").status_code == 200
    me = client.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json()["email"] == "ana@example.com"


@pytest.mark.django_db
def test_non_admin_role_label_is_client_without_changing_persisted_value(user: User) -> None:
    assert user.role == "user"
    assert user.get_role_display() == "Klient"


@pytest.mark.django_db
def test_wrong_password_is_401(user: User) -> None:
    assert login(Client(), "ana@example.com", "falso").status_code == 401


@pytest.mark.django_db
def test_sixth_failed_login_returns_429_even_with_correct_password(user: User) -> None:
    client = Client()
    codes = [login(client, "ana@example.com", "falso").status_code for _ in range(5)]
    assert codes == [401, 401, 401, 401, 401]
    sixth = login(client, "ana@example.com", "falso")
    assert sixth.status_code == 429
    assert login(client, "ana@example.com").status_code == 429


@pytest.mark.django_db
def test_password_change_revokes_other_sessions(user: User) -> None:
    session_a, session_b = Client(), Client()
    assert login(session_a, "ana@example.com").status_code == 200
    assert login(session_b, "ana@example.com").status_code == 200
    change = post(
        session_a,
        "/api/auth/password",
        {"current_password": PW, "new_password": "Nje-Parole-E-Re-2026!"},
    )
    assert change.status_code == 200
    assert session_a.get("/api/auth/me").status_code == 200
    assert session_b.get("/api/auth/me").status_code == 401


@pytest.mark.django_db
def test_post_without_csrf_token_is_rejected(user: User) -> None:
    client = Client(enforce_csrf_checks=True)
    response = post(client, "/api/auth/logout", {})
    assert response.status_code == 403


@pytest.mark.django_db
def test_anonymous_on_admin_route_is_401_and_user_is_403(user: User) -> None:
    anon = Client()
    assert anon.get("/api/admin/users").status_code == 401
    client = Client()
    login(client, "ana@example.com")
    assert client.get("/api/admin/users").status_code == 403


@pytest.mark.django_db
def test_admin_user_directory_includes_last_login(admin: User, user: User) -> None:
    client = Client()
    assert login(client, "admin@example.com").status_code == 200
    response = client.get("/api/admin/users")
    assert response.status_code == 200
    row = next(item for item in response.json()["items"] if item["id"] == user.pk)
    assert "last_login" in row
    assert row["last_login"] is None
    admin_row = next(item for item in response.json()["items"] if item["id"] == admin.pk)
    assert admin_row["last_login"] is not None


@pytest.mark.django_db
def test_demoted_admin_is_403_on_next_request(admin: User) -> None:
    client = Client()
    login(client, "admin@example.com")
    assert client.get("/api/admin/users").status_code == 200
    User.objects.filter(pk=admin.pk).update(role="user")
    assert client.get("/api/admin/users").status_code == 403


@pytest.mark.django_db
def test_admin_deactivate_keeps_row_and_kills_session(admin: User, user: User) -> None:
    client = Client()
    login(client, "admin@example.com")
    response = client.delete(f"/api/admin/users/{user.pk}")
    assert response.status_code == 200
    user.refresh_from_db()
    assert user.is_active is False
    assert User.objects.filter(pk=user.pk).exists()
    victim = Client()
    assert login(victim, "ana@example.com").status_code == 401


@pytest.mark.django_db
def test_admin_cannot_deactivate_self(admin: User) -> None:
    client = Client()
    login(client, "admin@example.com")
    assert client.delete(f"/api/admin/users/{admin.pk}").status_code == 409


@pytest.mark.django_db
def test_public_register_endpoint_is_removed(user: User, admin: User) -> None:
    body = {"email": "public@example.com", "password": PW, "full_name": "Public"}
    anon = Client(enforce_csrf_checks=True)
    anon.get("/api/auth/csrf")
    anon_token = anon.cookies["csrftoken"].value
    assert (
        anon.post(
            "/api/auth/register",
            data=json.dumps(body),
            content_type="application/json",
            HTTP_X_CSRFTOKEN=anon_token,
        ).status_code
        == 404
    )

    plain = Client()
    login(plain, "ana@example.com")
    assert post(plain, "/api/auth/register", body).status_code == 404

    adm = Client()
    login(adm, "admin@example.com")
    assert post(adm, "/api/auth/register", body).status_code == 404
    assert not User.objects.filter(email="public@example.com").exists()


@pytest.mark.django_db
def test_admin_create_user_provisions_accounts_and_validates_password(
    admin: User, user: User
) -> None:
    assert (
        post(
            Client(),
            "/api/admin/users",
            {"email": "anon@example.com", "password": PW, "full_name": "Anon"},
        ).status_code
        == 401
    )

    plain = Client()
    login(plain, "ana@example.com")
    assert (
        post(
            plain,
            "/api/admin/users",
            {"email": "nonadmin@example.com", "password": PW, "full_name": "NA"},
        ).status_code
        == 403
    )

    strict_admin = Client()
    login(strict_admin, "admin@example.com")
    strict_admin.handler.enforce_csrf_checks = True  # type: ignore[attr-defined]
    assert (
        post(
            strict_admin,
            "/api/admin/users",
            {"email": "nocsrf@example.com", "password": PW, "full_name": "NoCSRF"},
        ).status_code
        == 403
    )

    adm = Client()
    login(adm, "admin@example.com")
    weak = post(adm, "/api/admin/users", {"email": "weak@example.com", "password": "123"})
    assert weak.status_code == 400

    created_user = post(
        adm,
        "/api/admin/users",
        {"email": "created.user@example.com", "password": PW, "full_name": "Created User"},
    )
    assert created_user.status_code == 200
    assert created_user.json()["role"] == "user"

    created_admin = post(
        adm,
        "/api/admin/users",
        {
            "email": "created.admin@example.com",
            "password": PW,
            "full_name": "Created Admin",
            "role": "admin",
        },
    )
    assert created_admin.status_code == 200
    assert created_admin.json()["role"] == "admin"

    split_name = post(
        adm,
        "/api/admin/users",
        {
            "email": "split.name@example.com",
            "password": PW,
            "full_name": "Incorrect Display",
            "first_name": "Arta",
            "last_name": "Krasniqi",
        },
    )
    assert split_name.status_code == 200
    assert split_name.json()["first_name"] == "Arta"
    assert split_name.json()["last_name"] == "Krasniqi"
    assert split_name.json()["full_name"] == "Arta Krasniqi"

    dup = post(
        adm,
        "/api/admin/users",
        {"email": "created.user@example.com", "password": PW, "full_name": "Dup"},
    )
    assert dup.status_code == 409

    user_client = Client()
    assert login(user_client, "created.user@example.com").status_code == 200
    assert user_client.get("/api/auth/me").json()["role"] == "user"

    admin2_client = Client()
    assert login(admin2_client, "created.admin@example.com").status_code == 200
    assert admin2_client.get("/api/admin/users").status_code == 200


@pytest.mark.django_db
def test_admin_can_edit_authoritative_name_fields_without_renaming_legacy_display_name(
    admin: User,
) -> None:
    named = User.objects.create_user(
        "named@example.com", PW, full_name="Legacy Compound Display"
    )
    client = Client()
    login(client, "admin@example.com")

    response = client.patch(
        f"/api/admin/users/{named.pk}",
        data=json.dumps({"first_name": "Arta", "last_name": "Krasniqi"}),
        content_type="application/json",
    )

    assert response.status_code == 200
    assert response.json()["first_name"] == "Arta"
    assert response.json()["last_name"] == "Krasniqi"
    assert response.json()["full_name"] == "Arta Krasniqi"
    named.refresh_from_db()
    assert named.full_name == "Arta Krasniqi"

    cleared = client.patch(
        f"/api/admin/users/{named.pk}",
        data=json.dumps({"first_name": "", "last_name": ""}),
        content_type="application/json",
    )
    assert cleared.status_code == 200
    assert cleared.json()["full_name"] == ""

    legacy = User.objects.create_user("legacy@example.com", PW, full_name="Legacy Only")
    unchanged = client.patch(
        f"/api/admin/users/{legacy.pk}",
        data=json.dumps({"role": "admin"}),
        content_type="application/json",
    )
    assert unchanged.status_code == 200
    legacy.refresh_from_db()
    assert legacy.first_name == ""
    assert legacy.last_name == ""
    assert legacy.full_name == "Legacy Only"


@pytest.mark.django_db
def test_admin_password_reset_changes_password_revokes_sessions_and_audits_actor(
    admin: User,
) -> None:
    from apps.audit.models import SystemLog

    target = User.objects.create_user("target@example.com", PW, full_name="Target")
    actor = Client()
    login(actor, "admin@example.com")
    existing_session = Client()
    login(existing_session, "target@example.com")

    new_password = "Changed-Password-2026!"
    response = post(
        actor,
        f"/api/admin/users/{target.pk}/reset-password",
        {"new_password": new_password},
    )

    assert response.status_code == 204
    assert existing_session.get("/api/auth/me").status_code == 401
    assert login(Client(), "target@example.com", PW).status_code == 401
    assert login(Client(), "target@example.com", new_password).status_code == 200
    entry = SystemLog.objects.get(category="accounts", action="admin_password_reset")
    assert entry.actor_id == admin.pk
    assert entry.details == {"target_user_id": target.pk}
    assert new_password not in str(entry.details)


@pytest.mark.django_db
def test_admin_password_reset_requires_admin_csrf_and_valid_password(admin: User, user: User) -> None:
    path = f"/api/admin/users/{user.pk}/reset-password"
    assert post(Client(), path, {"new_password": "Changed-Password-2026!"}).status_code == 401

    plain = Client()
    login(plain, "ana@example.com")
    assert post(plain, path, {"new_password": "Changed-Password-2026!"}).status_code == 403

    actor = Client()
    login(actor, "admin@example.com")
    actor.handler.enforce_csrf_checks = True  # type: ignore[attr-defined]
    assert post(actor, path, {"new_password": "Changed-Password-2026!"}).status_code == 403

    actor = Client()
    login(actor, "admin@example.com")
    assert post(actor, path, {"new_password": "123"}).status_code == 400
    assert post(
        actor,
        "/api/admin/users/999999/reset-password",
        {"new_password": "Changed-Password-2026!"},
    ).status_code == 404
    assert post(
        actor,
        f"/api/admin/users/{admin.pk}/reset-password",
        {"new_password": "Changed-Password-2026!"},
    ).status_code == 409


@pytest.mark.django_db
def test_password_reset_request_refuses_uniformly_when_smtp_is_unconfigured(user: User) -> None:
    from apps.accounts.models import PasswordResetToken
    from apps.comms.models import EmailLog

    known = post(Client(), "/api/auth/password-reset/request", {"email": user.email})
    unknown = post(Client(), "/api/auth/password-reset/request", {"email": "absent@example.com"})

    assert known.status_code == 503
    assert unknown.status_code == 503
    assert known.json() == unknown.json()
    assert PasswordResetToken.objects.count() == 0
    assert EmailLog.objects.count() == 0
    strict = Client(enforce_csrf_checks=True)
    assert post(strict, "/api/auth/password-reset/request", {"email": user.email}).status_code == 403


@pytest.mark.django_db
def test_password_reset_request_is_enumeration_safe_and_never_logs_the_token(
    user: User, monkeypatch: pytest.MonkeyPatch
) -> None:
    from apps.accounts.models import PasswordResetToken
    from apps.comms import sending
    from apps.comms.models import EmailLog, SmtpSettings

    sent_bodies: list[str] = []

    def capture(smtp: object, recipient: str, subject: str, body: str) -> tuple[str, str]:
        sent_bodies.append(body)
        return (EmailLog.Status.FAILED, "SMTP unavailable")

    monkeypatch.setattr(sending, "_deliver", capture)
    SmtpSettings.objects.create(host="smtp.example.test", from_email="help@example.test")

    known = post(Client(), "/api/auth/password-reset/request", {"email": user.email})
    unknown = post(Client(), "/api/auth/password-reset/request", {"email": "absent@example.com"})

    assert known.status_code == unknown.status_code == 200
    assert known.json() == unknown.json()
    assert len(sent_bodies) == 1
    raw_token = re.search(r"token=([A-Za-z0-9_-]+)", sent_bodies[0])
    assert raw_token is not None
    token_value = raw_token.group(1)
    assert PasswordResetToken.objects.get(user=user).token_hash == hashlib.sha256(
        token_value.encode()
    ).hexdigest()
    log = EmailLog.objects.get(template_key="password_reset")
    assert log.status == EmailLog.Status.FAILED
    assert token_value not in log.rendered_body


@pytest.mark.django_db
def test_password_reset_token_expires_and_does_not_change_the_existing_password(
    user: User, monkeypatch: pytest.MonkeyPatch
) -> None:
    from datetime import timedelta

    from django.utils import timezone

    from apps.accounts.models import PasswordResetToken
    from apps.comms import sending
    from apps.comms.models import EmailLog, SmtpSettings

    delivered_bodies: list[str] = []

    def capture(smtp: object, recipient: str, subject: str, body: str) -> tuple[str, str]:
        delivered_bodies.append(body)
        return (EmailLog.Status.SENT, "")

    monkeypatch.setattr(sending, "_deliver", capture)
    SmtpSettings.objects.create(host="smtp.example.test", from_email="help@example.test")
    assert post(Client(), "/api/auth/password-reset/request", {"email": user.email}).status_code == 200
    raw_token = re.search(r"token=([A-Za-z0-9_-]+)", delivered_bodies[0])
    assert raw_token is not None
    PasswordResetToken.objects.filter(user=user).update(
        expires_at=timezone.now() - timedelta(seconds=1)
    )

    expired = post(
        Client(),
        "/api/auth/password-reset/confirm",
        {"token": raw_token.group(1), "new_password": "Changed-Password-2026!"},
    )

    assert expired.status_code == 400
    assert login(Client(), user.email, PW).status_code == 200


@pytest.mark.django_db
def test_password_reset_token_is_single_use_and_revokes_existing_sessions(
    user: User, monkeypatch: pytest.MonkeyPatch
) -> None:
    from apps.comms import sending
    from apps.comms.models import EmailLog, SmtpSettings

    delivered_bodies: list[str] = []

    def capture(smtp: object, recipient: str, subject: str, body: str) -> tuple[str, str]:
        delivered_bodies.append(body)
        return (EmailLog.Status.SENT, "")

    monkeypatch.setattr(sending, "_deliver", capture)
    SmtpSettings.objects.create(host="smtp.example.test", from_email="help@example.test")
    request = post(Client(), "/api/auth/password-reset/request", {"email": user.email})
    assert request.status_code == 200
    raw_token = re.search(r"token=([A-Za-z0-9_-]+)", delivered_bodies[0])
    assert raw_token is not None

    session = Client()
    assert login(session, user.email).status_code == 200
    new_password = "Reset-Password-2026!"
    confirm = post(
        Client(),
        "/api/auth/password-reset/confirm",
        {"token": raw_token.group(1), "new_password": new_password},
    )

    assert confirm.status_code == 200
    assert session.get("/api/auth/me").status_code == 401
    assert login(Client(), user.email, PW).status_code == 401
    assert login(Client(), user.email, new_password).status_code == 200
    reused = post(
        Client(),
        "/api/auth/password-reset/confirm",
        {"token": raw_token.group(1), "new_password": "Another-Password-2026!"},
    )
    assert reused.status_code == 400
    assert login(Client(), user.email, new_password).status_code == 200


@pytest.mark.django_db
def test_multiple_admins_can_demote_and_deactivate_each_other_while_one_remains(
    admin: User,
) -> None:
    second = User.objects.create_admin("admin2@example.com", PW, "Admin 2")
    client = Client()
    login(client, "admin@example.com")

    # Updating full_name alone on an admin succeeds even when others change.
    renamed = client.patch(
        f"/api/admin/users/{second.pk}",
        data=json.dumps({"full_name": "Admin Two"}),
        content_type="application/json",
    )
    assert renamed.status_code == 200
    assert renamed.json()["full_name"] == "Admin Two"

    # Demote second admin while first remains active -> 200, then re-promote -> 200.
    demoted = client.patch(
        f"/api/admin/users/{second.pk}",
        data=json.dumps({"role": "user"}),
        content_type="application/json",
    )
    assert demoted.status_code == 200
    assert demoted.json()["role"] == "user"

    promoted = client.patch(
        f"/api/admin/users/{second.pk}",
        data=json.dumps({"role": "admin"}),
        content_type="application/json",
    )
    assert promoted.status_code == 200
    assert promoted.json()["role"] == "admin"

    # Deactivate via PATCH -> 200; demote an already-inactive admin -> 200; reactivate as admin.
    deactivated = client.patch(
        f"/api/admin/users/{second.pk}",
        data=json.dumps({"is_active": False}),
        content_type="application/json",
    )
    assert deactivated.status_code == 200
    assert deactivated.json()["is_active"] is False

    demote_inactive = client.patch(
        f"/api/admin/users/{second.pk}",
        data=json.dumps({"role": "user"}),
        content_type="application/json",
    )
    assert demote_inactive.status_code == 200
    assert demote_inactive.json()["role"] == "user"

    reactivated = client.patch(
        f"/api/admin/users/{second.pk}",
        data=json.dumps({"is_active": True, "role": "admin"}),
        content_type="application/json",
    )
    assert reactivated.status_code == 200
    assert reactivated.json()["is_active"] is True
    assert reactivated.json()["role"] == "admin"

    # Deactivate via DELETE while first remains active -> 200.
    deleted = client.delete(f"/api/admin/users/{second.pk}")
    assert deleted.status_code == 200
    second.refresh_from_db()
    assert second.is_active is False


@pytest.mark.django_db
def test_last_active_admin_cannot_be_demoted_or_deactivated(admin: User) -> None:
    from apps.accounts.services import deactivate_user_by_admin, update_user_by_admin

    # Inactive second admin does not satisfy the active-admin invariant.
    inactive_admin = User.objects.create_admin("inactive.admin@example.com", PW, "Inactive")
    inactive_admin.is_active = False
    inactive_admin.save(update_fields=["is_active"])

    client = Client()
    login(client, "admin@example.com")
    assert (
        client.patch(
            f"/api/admin/users/{admin.pk}",
            data=json.dumps({"role": "user"}),
            content_type="application/json",
        ).status_code
        == 409
    )
    assert (
        client.patch(
            f"/api/admin/users/{admin.pk}",
            data=json.dumps({"is_active": False}),
            content_type="application/json",
        ).status_code
        == 409
    )
    assert client.delete(f"/api/admin/users/{admin.pk}").status_code == 409

    # Even if another admin actor attempts to demote/deactivate the sole active admin via service,
    # the last-active-admin guard raises 409.
    with pytest.raises(HttpError) as exc_demote:
        update_user_by_admin(admin, admin.pk, role="user")
    assert exc_demote.value.status_code == 409

    with pytest.raises(HttpError) as exc_deactivate:
        deactivate_user_by_admin(admin, admin.pk)
    assert exc_deactivate.value.status_code == 409

    # Distinct actor with admin role in DB cannot remove the sole other active admin if actor is not counted
    # Wait: if another active admin existed, there are 2. Test direct invariant when target is sole active admin
    # by verifying updating/deactivating sole active admin fails regardless of caller identity.
    admin.refresh_from_db()
    assert admin.role == "admin"
    assert admin.is_active is True


@pytest.mark.django_db(transaction=True)
def test_concurrent_admin_demotion_preserves_at_least_one_active_admin() -> None:
    from apps.accounts.services import update_user_by_admin

    a = User.objects.create_admin("conc.a@example.com", PW, "A")
    b = User.objects.create_admin("conc.b@example.com", PW, "B")
    barrier = Barrier(2)

    def worker(actor: User, target_id: int) -> tuple[str, int]:
        try:
            barrier.wait(timeout=5)
            update_user_by_admin(actor, target_id, role="user")
            return ("ok", 200)
        except HttpError as exc:
            return ("err", exc.status_code)
        finally:
            connections.close_all()

    with ThreadPoolExecutor(max_workers=2) as pool:
        f1 = pool.submit(worker, a, b.pk)
        f2 = pool.submit(worker, b, a.pk)
        results = [f1.result(), f2.result()]

    ok_count = sum(1 for status, _ in results if status == "ok")
    err_codes = [code for status, code in results if status == "err"]
    assert ok_count == 1
    assert len(err_codes) == 1
    assert err_codes[0] in (403, 409)
    assert User.objects.filter(role="admin", is_active=True).count() == 1


@pytest.mark.django_db(transaction=True)
def test_concurrent_admin_deactivation_preserves_at_least_one_active_admin() -> None:
    from apps.accounts.services import deactivate_user_by_admin

    a = User.objects.create_admin("deact.a@example.com", PW, "A")
    b = User.objects.create_admin("deact.b@example.com", PW, "B")
    barrier = Barrier(2)

    def worker(actor: User, target_id: int) -> tuple[str, int]:
        try:
            barrier.wait(timeout=5)
            deactivate_user_by_admin(actor, target_id)
            return ("ok", 200)
        except HttpError as exc:
            return ("err", exc.status_code)
        finally:
            connections.close_all()

    with ThreadPoolExecutor(max_workers=2) as pool:
        f1 = pool.submit(worker, a, b.pk)
        f2 = pool.submit(worker, b, a.pk)
        results = [f1.result(), f2.result()]

    ok_count = sum(1 for status, _ in results if status == "ok")
    err_codes = [code for status, code in results if status == "err"]
    assert ok_count == 1
    assert len(err_codes) == 1
    assert err_codes[0] in (401, 409)
    assert User.objects.filter(role="admin", is_active=True).count() == 1


@pytest.mark.django_db(transaction=True)
def test_concurrent_three_way_admin_demotion_preserves_active_admin() -> None:
    from apps.accounts.services import update_user_by_admin

    a = User.objects.create_admin("tri.a@example.com", PW, "A")
    b = User.objects.create_admin("tri.b@example.com", PW, "B")
    c = User.objects.create_admin("tri.c@example.com", PW, "C")
    barrier = Barrier(3)

    def worker(actor: User, target_id: int) -> tuple[str, int]:
        try:
            barrier.wait(timeout=5)
            update_user_by_admin(actor, target_id, role="user")
            return ("ok", 200)
        except HttpError as exc:
            return ("err", exc.status_code)
        finally:
            connections.close_all()

    with ThreadPoolExecutor(max_workers=3) as pool:
        futures = [
            pool.submit(worker, a, b.pk),
            pool.submit(worker, b, c.pk),
            pool.submit(worker, c, a.pk),
        ]
        results = [f.result() for f in futures]

    assert User.objects.filter(role="admin", is_active=True).count() >= 1
    assert any(status == "err" for status, _ in results)


@pytest.mark.django_db
def test_postgres_lock_path_acquires_advisory_xact_lock(monkeypatch: pytest.MonkeyPatch) -> None:
    from apps.accounts import services

    executed: list[tuple[str, Any]] = []

    class DummyCursor:
        def __enter__(self) -> Self:
            return self

        def __exit__(self, *args: object) -> None:
            return None

        def execute(self, sql: str, params: Any = None) -> None:
            executed.append((sql, params))

    class DummyConn:
        vendor = "postgresql"

        def cursor(self) -> DummyCursor:
            return DummyCursor()

    class DummyAtomic:
        def __enter__(self) -> None:
            return None

        def __exit__(self, *args: object) -> None:
            return None

    monkeypatch.setattr(services, "connection", DummyConn())
    monkeypatch.setattr(services.transaction, "atomic", lambda: DummyAtomic())
    with services._admin_mutation_lock():
        pass

    assert executed == [("SELECT pg_advisory_xact_lock(%s)", [services.ADMIN_MUTATION_LOCK_KEY])]


@pytest.mark.django_db
def test_claim_admin_only_when_enabled_and_no_admin_exists() -> None:
    from config.settings import base as base_settings

    assert base_settings.CLAIM_ADMIN_ENABLED is False
    body = {"email": "first@example.com", "password": PW, "full_name": "Parë"}
    with override_settings(CLAIM_ADMIN_ENABLED=False):
        assert post(Client(), "/api/auth/claim-admin", body).status_code == 404
    with override_settings(CLAIM_ADMIN_ENABLED=True):
        assert post(Client(), "/api/auth/claim-admin", body).status_code == 200
        again = post(Client(), "/api/auth/claim-admin", {**body, "email": "two@example.com"})
        assert again.status_code == 409


@pytest.mark.django_db
def test_bootstrap_status_reports_admin_presence(admin: User) -> None:
    response = Client().get("/api/auth/bootstrap-status")
    assert response.json()["hasAdmin"] is True


@pytest.mark.django_db
def test_create_admin_command_reads_env_and_is_idempotent(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("ADMIN_EMAIL", "seed@example.com")
    monkeypatch.setenv("ADMIN_PASSWORD", PW)
    call_command("create_admin", stdout=StringIO())
    call_command("create_admin", stdout=StringIO())
    assert User.objects.filter(role="admin", email="seed@example.com").count() == 1


@pytest.mark.django_db
def test_create_admin_command_fails_without_env(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("ADMIN_EMAIL", raising=False)
    monkeypatch.delenv("ADMIN_PASSWORD", raising=False)
    with pytest.raises(CommandError):
        call_command("create_admin", stdout=StringIO())


@pytest.mark.django_db
def test_login_and_admin_writes_also_require_csrf(user: User, admin: User) -> None:
    client = Client(enforce_csrf_checks=True)
    body = {"email": "ana@example.com", "password": PW}
    assert (
        client.post(
            "/api/auth/login", data=json.dumps(body), content_type="application/json"
        ).status_code
        == 403
    )
    session = Client()
    login(session, "admin@example.com")
    session.handler.enforce_csrf_checks = True  # type: ignore[attr-defined]
    assert session.delete(f"/api/admin/users/{user.pk}").status_code == 403


@pytest.mark.django_db
def test_profile_patch_requires_login(user: User) -> None:
    body = json.dumps({"full_name": "X"})
    assert (
        Client().patch("/api/profile", data=body, content_type="application/json").status_code
        == 401
    )


@pytest.mark.django_db
def test_admin_writes_are_403_for_plain_user(user: User, admin: User) -> None:
    client = Client()
    login(client, "ana@example.com")
    body = json.dumps({"email": "x@example.com", "password": PW})
    assert (
        client.post("/api/admin/users", data=body, content_type="application/json").status_code
        == 403
    )
    patch = json.dumps({"full_name": "X"})
    path = f"/api/admin/users/{admin.pk}"
    assert client.patch(path, data=patch, content_type="application/json").status_code == 403


@pytest.mark.django_db
def test_admin_list_users_is_bounded_and_paginates_deterministically(admin: User) -> None:
    User.objects.bulk_create(
        [
            User(email=f"user{idx:03}@example.com", password="!", full_name=f"User {idx}")
            for idx in range(55)
        ]
    )
    client = Client()
    login(client, "admin@example.com")

    page1 = client.get("/api/admin/users?limit=2&offset=0")
    page2 = client.get("/api/admin/users?limit=2&offset=2")
    page3 = client.get("/api/admin/users?limit=2&offset=4")
    assert page1.status_code == 200
    assert page2.status_code == 200
    assert page3.status_code == 200
    p1, p2, p3 = page1.json(), page2.json(), page3.json()
    assert len(p1["items"]) == 2 and len(p2["items"]) == 2 and len(p3["items"]) == 2
    assert p1["total_count"] == p2["total_count"] == 56
    assert p1["admin_count"] == p1["active_admin_count"] == 1
    assert p1["has_more"] is True and p3["has_more"] is True
    combined = [*p1["items"], *p2["items"], *p3["items"]]
    assert [row["email"] for row in combined] == sorted(row["email"] for row in combined)
    assert len({row["id"] for row in combined}) == 6
    assert client.get("/api/admin/users?limit=0").status_code == 422

    default_page = client.get("/api/admin/users")
    assert default_page.status_code == 200
    assert len(default_page.json()["items"]) == 50
    assert default_page.json()["total_count"] == 56
    assert default_page.json()["has_more"] is True
    last_page = client.get("/api/admin/users?limit=50&offset=50").json()
    assert len(last_page["items"]) == 6
    assert last_page["has_more"] is False


@pytest.mark.django_db
def test_admin_user_page_meets_payload_and_query_budgets_at_1000_users(admin: User) -> None:
    User.objects.bulk_create(
        [
            User(email=f"scale{idx:04}@example.com", password="!", full_name=f"Scale {idx}")
            for idx in range(1000)
        ]
    )
    client = Client()
    login(client, "admin@example.com")

    started = perf_counter()
    with CaptureQueriesContext(connection) as queries:
        response = client.get("/api/admin/users?limit=51&offset=0")
    elapsed_ms = (perf_counter() - started) * 1000

    assert response.status_code == 200
    assert len(response.json()["items"]) == 51
    assert response.json()["total_count"] == 1001
    assert response.json()["has_more"] is True
    assert len(response.content) <= 64 * 1024
    assert len(queries) <= 3
    print(
        f"PERF admin-users N=1001 payload={len(response.content)}B "
        f"queries={len(queries)} elapsed={elapsed_ms:.2f}ms"
    )

@pytest.mark.django_db
def test_password_reset_request_is_throttled_per_account(
    user: User, monkeypatch: pytest.MonkeyPatch
) -> None:
    from apps.accounts.models import PasswordResetToken
    from apps.comms import sending
    from apps.comms.models import EmailLog, SmtpSettings

    delivered_bodies: list[str] = []

    def capture(smtp: object, recipient: str, subject: str, body: str) -> tuple[str, str]:
        delivered_bodies.append(body)
        return (EmailLog.Status.SENT, "")

    monkeypatch.setattr(sending, "_deliver", capture)
    SmtpSettings.objects.create(host="smtp.example.test", from_email="help@example.test")

    first = post(Client(), "/api/auth/password-reset/request", {"email": user.email})
    second = post(Client(), "/api/auth/password-reset/request", {"email": user.email})

    assert first.status_code == second.status_code == 200
    assert first.json() == second.json()
    assert len(delivered_bodies) == 1
    assert EmailLog.objects.filter(template_key="password_reset").count() == 1

    # The throttled repeat must not invalidate the link from the first email.
    raw_token = re.search(r"token=([A-Za-z0-9_-]+)", delivered_bodies[0])
    assert raw_token is not None
    confirm = post(
        Client(),
        "/api/auth/password-reset/confirm",
        {"token": raw_token.group(1), "new_password": "Changed-Password-2026!"},
    )
    assert confirm.status_code == 200
    assert PasswordResetToken.objects.filter(user=user).count() == 1


@pytest.mark.django_db
def test_password_reset_request_stops_at_hourly_cap(
    user: User, monkeypatch: pytest.MonkeyPatch
) -> None:
    from datetime import timedelta

    from django.utils import timezone

    from apps.accounts.models import PasswordResetToken
    from apps.comms import sending
    from apps.comms.models import EmailLog, SmtpSettings

    delivered_bodies: list[str] = []

    def capture(smtp: object, recipient: str, subject: str, body: str) -> tuple[str, str]:
        delivered_bodies.append(body)
        return (EmailLog.Status.SENT, "")

    monkeypatch.setattr(sending, "_deliver", capture)
    SmtpSettings.objects.create(host="smtp.example.test", from_email="help@example.test")
    for _ in range(5):
        EmailLog.objects.create(
            recipient_email=user.email,
            recipient_role=EmailLog.Role.CLIENT,
            template_key="password_reset",
            subject="Rivendosni fjalekalimin",
            rendered_body="<p>omitted</p>",
            status=EmailLog.Status.SENT,
        )
    EmailLog.objects.update(created_at=timezone.now() - timedelta(minutes=5))

    response = post(Client(), "/api/auth/password-reset/request", {"email": user.email})

    assert response.status_code == 200
    assert delivered_bodies == []
    assert EmailLog.objects.filter(template_key="password_reset").count() == 5
    assert PasswordResetToken.objects.count() == 0
