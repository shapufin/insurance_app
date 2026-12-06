import json
from typing import Any

import pytest
from django.test import Client

from apps.accounts.models import User
from apps.forms.models import FormSchema, SchemaVersion
from tests.pricing_cases import fld, opt

PW = "Dobra-Parole-2026!"


def call(client: Client, method: str, path: str, body: dict[str, Any] | None = None) -> Any:
    data = json.dumps(body) if body is not None else ""
    return getattr(client, method)(path, data=data, content_type="application/json")


def login(client: Client, email: str) -> None:
    assert call(client, "post", "/api/auth/login", {"email": email, "password": PW}).status_code == 200


@pytest.fixture
def admin(db: None) -> User:
    return User.objects.create_admin("admin@example.com", PW, "Admin")


@pytest.fixture
def applicant(db: None) -> User:
    return User.objects.create_user("ana@example.com", PW, full_name="Ana Shehu")


@pytest.fixture
def admin_client(admin: User) -> Client:
    client = Client()
    login(client, "admin@example.com")
    return client


@pytest.fixture
def user_client(applicant: User) -> Client:
    client = Client()
    login(client, "ana@example.com")
    return client


def create_paired_form(client: Client) -> dict[str, Any]:
    response = call(
        client,
        "post",
        "/api/admin/forms",
        {
            "title": "Formular i çiftuar",
            "key": "cfte",
            "design": "compact",
            "fields": [
                {"label": "Emri", "field_type": "text", "row_key": "r1", "col_span": 6},
                {"label": "Mbiemri", "field_type": "text", "row_key": "r1", "col_span": 6},
                {"label": "Email", "field_type": "email"},
            ],
        },
    )
    assert response.status_code == 200, response.content
    return response.json()


@pytest.mark.django_db
def test_publish_persists_design_and_row_layout(admin_client: Client, user_client: Client) -> None:
    detail = create_paired_form(admin_client)
    publish = call(
        admin_client,
        "post",
        "/api/admin/forms/cfte/publish",
        {"draft_revision": detail["draft_revision"], "expected_latest_version": None},
    )
    assert publish.status_code == 200, publish.content

    published = user_client.get("/api/forms/cfte")
    assert published.status_code == 200
    body = published.json()
    assert body["design"] == "compact"
    assert [(f["field_key"], f["row_key"], f["col_span"]) for f in body["fields"]] == [
        ("emri", "r1", 6),
        ("mbiemri", "r1", 6),
        ("email", "", 12),
    ]


@pytest.mark.django_db
def test_draft_rejects_a_row_that_overflows_twelve_columns(admin_client: Client) -> None:
    detail = create_paired_form(admin_client)
    response = call(
        admin_client,
        "put",
        "/api/admin/forms/cfte/draft",
        {
            "draft_revision": detail["draft_revision"],
            "fields": [
                {"label": "Emri", "field_type": "text", "row_key": "r1", "col_span": 8},
                {"label": "Mbiemri", "field_type": "text", "row_key": "r1", "col_span": 6},
            ],
        },
    )
    assert response.status_code == 422


@pytest.mark.django_db
def test_draft_rejects_a_split_row_key(admin_client: Client) -> None:
    detail = create_paired_form(admin_client)
    response = call(
        admin_client,
        "put",
        "/api/admin/forms/cfte/draft",
        {
            "draft_revision": detail["draft_revision"],
            "fields": [
                {"label": "Emri", "field_type": "text", "row_key": "r1", "col_span": 6},
                {"label": "Email", "field_type": "email"},
                {"label": "Mbiemri", "field_type": "text", "row_key": "r1", "col_span": 6},
            ],
        },
    )
    assert response.status_code == 422


@pytest.mark.django_db
def test_legacy_snapshot_defaults_to_one_full_width_column(
    admin_client: Client, user_client: Client
) -> None:
    schema = FormSchema.objects.create(key="vjeter", title="I vjetër")
    SchemaVersion.objects.create(
        schema=schema,
        number=1,
        title="I vjetër",
        snapshot=[
            {
                "field_key": "emri",
                "label": "Emri",
                "field_type": "text",
                "required": True,
                "position": 0,
                "is_active": True,
                "price_delta": None,
                "options": [],
            }
        ],
    )
    body = user_client.get("/api/forms/vjeter").json()
    assert body["design"] == "classic"
    assert body["fields"][0]["row_key"] == ""
    assert body["fields"][0]["col_span"] == 12


@pytest.mark.django_db
def test_submission_detail_returns_labeled_values_and_owner(user_client: Client) -> None:
    schema = FormSchema.objects.get(key="default")
    snapshot = [
        fld("paketa", "select", 0, options=[opt("basic", "Baze", "100.00")]),
        fld("emri", "text", 1),
        fld("sigurt", "boolean", 2),
    ]
    version = SchemaVersion.objects.create(schema=schema, number=1, snapshot=snapshot)
    created = call(
        user_client,
        "post",
        "/api/submissions",
        {"schema_version_id": version.pk, "values": {"paketa": "basic", "emri": "Ana", "sigurt": True}},
    )
    assert created.status_code == 200, created.content

    detail = user_client.get(f"/api/submissions/{created.json()['id']}")
    assert detail.status_code == 200
    body = detail.json()
    assert body["owner_email"] == "ana@example.com"
    assert body["owner_name"] == "Ana Shehu"
    assert [row["label"] for row in body["field_values"]] == ["Paketa", "Emri", "Sigurt"]
    assert [row["display_value"] for row in body["field_values"]] == ["Baze", "Ana", "Po"]
