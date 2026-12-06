import json
from typing import Any

import pytest
from django.core.management import call_command
from django.test import Client

from apps.accounts.models import User
from apps.forms.models import SchemaVersion

PW = "Dobra-Parole-2026!"


def post(client: Client, path: str, body: dict[str, Any] | None = None) -> Any:
    return client.post(path, data=json.dumps(body or {}), content_type="application/json")


def put(client: Client, path: str, body: dict[str, Any]) -> Any:
    return client.put(path, data=json.dumps(body), content_type="application/json")


@pytest.mark.django_db
def test_csrf_endpoint_sets_cookie_for_spa() -> None:
    client = Client(enforce_csrf_checks=True)
    response = client.get("/api/auth/csrf")
    assert response.status_code == 200
    assert "csrftoken" in response.cookies


@pytest.mark.django_db
def test_login_and_admin_provision_work_after_csrf_bootstrap() -> None:
    User.objects.create_admin("admin@example.com", PW, "Admin")
    client = Client(enforce_csrf_checks=True)
    client.get("/api/auth/csrf")
    token = client.cookies["csrftoken"].value

    # Public signup is removed even with valid CSRF token.
    reg_resp = client.post(
        "/api/auth/register",
        data=json.dumps({"email": "portal@example.com", "password": PW, "full_name": "Test"}),
        content_type="application/json",
        HTTP_X_CSRFTOKEN=token,
    )
    assert reg_resp.status_code == 404

    login_resp = client.post(
        "/api/auth/login",
        data=json.dumps({"email": "admin@example.com", "password": PW}),
        content_type="application/json",
        HTTP_X_CSRFTOKEN=token,
    )
    assert login_resp.status_code == 200
    assert login_resp.json()["role"] == "admin"

    rotated_token = client.cookies["csrftoken"].value
    created = client.post(
        "/api/admin/users",
        data=json.dumps({"email": "portal@example.com", "password": PW, "full_name": "Test"}),
        content_type="application/json",
        HTTP_X_CSRFTOKEN=rotated_token,
    )
    assert created.status_code == 200
    assert created.json()["role"] == "user"


def test_openapi_export_writes_schema(tmp_path) -> None:
    out = tmp_path / "openapi.json"
    call_command("export_openapi", out=str(out))
    text = out.read_text(encoding="utf-8")
    assert "/api/auth/csrf" in text
    assert "/api/auth/register" not in text


@pytest.mark.django_db
def test_published_schema_returns_version_id_for_quote() -> None:
    User.objects.create_admin("admin@example.com", PW, "Admin")
    User.objects.create_user("ana@example.com", PW, full_name="Ana")
    admin = Client()
    post(admin, "/api/auth/login", {"email": "admin@example.com", "password": PW})
    put(
        admin,
        "/api/schema/manage",
        {"fields": [{"label": "Emri", "field_type": "text", "required": False}]},
    )
    assert post(admin, "/api/schema/manage/publish").status_code == 200
    applicant = Client()
    post(applicant, "/api/auth/login", {"email": "ana@example.com", "password": PW})
    body = applicant.get("/api/schema").json()
    assert body["schema_version_id"] == SchemaVersion.objects.get(number=1).pk
    assert body["version"] == 1
