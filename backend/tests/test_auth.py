import json
from io import StringIO
from typing import Any

import pytest
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import Client, override_settings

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
def test_register_rejects_weak_password() -> None:
    response = post(Client(), "/api/auth/register", {"email": "x@example.com", "password": "123"})
    assert response.status_code == 400


@pytest.mark.django_db
def test_claim_admin_only_when_enabled_and_no_admin_exists() -> None:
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
