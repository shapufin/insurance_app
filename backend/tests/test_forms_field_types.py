import json
from typing import Any

import pytest
from django.test import Client

from apps.accounts.models import User
from apps.forms.models import FormField, FormSchema, SchemaVersion

PW = "Dobra-Parole-2026!"
NEW_TYPES = ["country", "phone", "signature"]


def call(client: Client, method: str, path: str, body: dict[str, Any] | None = None) -> Any:
    data = json.dumps(body) if body is not None else ""
    return getattr(client, method)(path, data=data, content_type="application/json")


@pytest.fixture
def admin(db: None) -> User:
    return User.objects.create_admin("admin@example.com", PW, "Admin")


@pytest.fixture
def admin_client(admin: User) -> Client:
    client = Client()
    resp = call(client, "post", "/api/auth/login", {"email": "admin@example.com", "password": PW})
    assert resp.status_code == 200
    return client


@pytest.mark.django_db
@pytest.mark.parametrize("field_type", NEW_TYPES)
def test_new_field_type_round_trip_draft_and_publish(admin_client: Client, field_type: str) -> None:
    key = f"tipi-{field_type}"
    created = call(
        admin_client,
        "post",
        "/api/admin/forms",
        {"title": f"Formulari {field_type}", "key": key, "fields": [{"label": "Fusha", "field_type": field_type}]},
    )
    assert created.status_code == 200
    detail = created.json()
    assert [f["field_type"] for f in detail["fields"]] == [field_type]

    fetched = call(admin_client, "get", f"/api/admin/forms/{key}")
    assert fetched.status_code == 200
    assert [f["field_type"] for f in fetched.json()["fields"]] == [field_type]

    published = call(
        admin_client,
        "post",
        f"/api/admin/forms/{key}/publish",
        {"draft_revision": detail["draft_revision"], "expected_latest_version": None},
    )
    assert published.status_code == 200

    live = call(admin_client, "get", f"/api/forms/{key}")
    assert live.status_code == 200
    assert [f["field_type"] for f in live.json()["fields"]] == [field_type]


@pytest.mark.django_db
def test_mockup_field_contract_round_trips_through_draft_and_published_snapshot(
    admin_client: Client,
) -> None:
    key = "travel-v2"
    fields = [
        {
            "field_key": "trip_section",
            "label": "Trip details",
            "field_type": "section_divider",
            "translations": {
                "sq": {"label": "Detajet e udhëtimit"},
                "en": {"label": "Trip details"},
            },
            "config": {"heading": {"sq": "Udhëtimi", "en": "Travel"}},
        },
        {
            "field_key": "travel_dates",
            "label": "Travel dates",
            "field_type": "date_range",
            "config": {"max_days": 30},
            "pricing_rule": {"mode": "per_day_flat", "rate": "2.50"},
        },
        {
            "field_key": "traveler_count",
            "label": "Travelers",
            "field_type": "number_stepper",
            "config": {"min": "1", "max": "8", "step": "1", "default": "1"},
        },
        {
            "field_key": "quote_total",
            "label": "Estimated premium",
            "field_type": "formula_display",
            "config": {"source": "quote_total"},
            "visibility_rule": {
                "source_field_key": "travel_dates",
                "operator": "is_filled",
            },
        },
        {
            "field_key": "travelers",
            "label": "Traveler list",
            "field_type": "repeatable_group",
            "config": {
                "min_items": 1,
                "max_items": 8,
                "children": [
                    {"field_key": "name", "field_type": "text", "label": "Full name", "required": True}
                ],
            },
            "translations": {
                "sq": {"label": "Udhëtarët"},
                "en": {"label": "Travelers"},
            },
        },
    ]
    created = call(
        admin_client,
        "post",
        "/api/admin/forms",
        {
            "title": "Travel cover",
            "key": key,
            "base_fee": "12.00",
            "pricing_version": 2,
            "translations": {
                "sq": {"title": "Mbulimi i udhëtimit", "description": "Udhëtoni të sigurt."},
                "en": {"title": "Travel cover", "description": "Travel with confidence."},
            },
            "fields": fields,
        },
    )
    assert created.status_code == 200, created.content
    detail = created.json()
    assert detail["base_fee"] == "12.00"
    assert detail["pricing_version"] == 2
    assert detail["translations"]["sq"]["title"] == "Mbulimi i udhëtimit"
    for actual, expected in zip(detail["fields"], fields, strict=True):
        for attr_key in ("field_key", "label", "field_type", "config", "translations", "visibility_rule", "pricing_rule"):
            if attr_key in expected:
                assert actual[attr_key] == expected[attr_key]

    published = call(
        admin_client,
        "post",
        f"/api/admin/forms/{key}/publish",
        {"draft_revision": detail["draft_revision"], "expected_latest_version": None},
    )
    assert published.status_code == 200, published.content

    live = call(admin_client, "get", f"/api/forms/{key}")
    assert live.status_code == 200
    assert live.json()["base_fee"] == "12.00"
    assert live.json()["pricing_version"] == 2
    assert live.json()["translations"]["en"]["title"] == "Travel cover"
    assert [field["field_type"] for field in live.json()["fields"]] == [
        "section_divider",
        "date_range",
        "number_stepper",
        "formula_display",
        "repeatable_group",
    ]
    for actual, expected in zip(live.json()["fields"], fields, strict=True):
        for attr_key in ("field_key", "label", "field_type", "config", "translations", "visibility_rule", "pricing_rule"):
            if attr_key in expected:
                assert actual[attr_key] == expected[attr_key]


@pytest.mark.django_db
def test_unknown_field_type_is_rejected_with_400_and_not_stored(admin_client: Client) -> None:
    created = call(
        admin_client,
        "post",
        "/api/admin/forms",
        {"title": "Formulari bazë", "key": "tipi-i-panjohur", "fields": [{"label": "Emri", "field_type": "text"}]},
    )
    assert created.status_code == 200
    detail = created.json()

    rejected = call(
        admin_client,
        "put",
        "/api/admin/forms/tipi-i-panjohur/draft",
        {
            "draft_revision": detail["draft_revision"],
            "fields": [
                {"label": "Emri", "field_type": "text"},
                {"label": "Bio", "field_type": "unknown_type"},
            ],
        },
    )
    assert rejected.status_code == 400

    form = FormField.objects.filter(schema__key="tipi-i-panjohur")
    assert list(form.values_list("field_type", flat=True)) == ["text"]
    assert list(form.values_list("label", flat=True)) == ["Emri"]

    unchanged = call(admin_client, "get", "/api/admin/forms/tipi-i-panjohur")
    assert unchanged.json()["draft_revision"] == detail["draft_revision"]

    rejected_create = call(
        admin_client,
        "post",
        "/api/admin/forms",
        {"title": "Formulari i keq", "key": "tipi-i-keq", "fields": [{"label": "Bio", "field_type": "unknown_type"}]},
    )
    assert rejected_create.status_code == 400
    assert not FormField.objects.filter(schema__key="tipi-i-keq").exists()
    assert not FormSchema.objects.filter(key="tipi-i-keq").exists()


@pytest.mark.django_db
def test_file_upload_field_cannot_be_published_without_private_storage_policy(admin_client: Client) -> None:
    created = call(
        admin_client,
        "post",
        "/api/admin/forms",
        {"title": "Identity documents", "key": "identity-documents", "fields": [{"label": "Passport", "field_type": "file_upload"}]},
    )
    assert created.status_code == 200
    detail = created.json()
    published = call(
        admin_client,
        "post",
        "/api/admin/forms/identity-documents/publish",
        {"draft_revision": detail["draft_revision"], "expected_latest_version": None},
    )
    assert published.status_code == 422
    assert "private storage and retention policy" in published.json()["detail"]
    assert SchemaVersion.objects.filter(schema__key="identity-documents").count() == 0
