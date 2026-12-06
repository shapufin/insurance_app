import json
from typing import Any

import pytest
from django.db.models import ProtectedError
from django.test import Client

from apps.accounts.models import User
from apps.forms.models import FormField, FormSchema, SchemaVersion, SchemaVersionImmutable
from apps.forms.services import derive_field_key
from apps.submissions.models import Submission

PW = "Dobra-Parole-2026!"


def post(client: Client, path: str, body: dict[str, Any] | None = None) -> Any:
    return client.post(path, data=json.dumps(body or {}), content_type="application/json")


def put(client: Client, path: str, body: dict[str, Any]) -> Any:
    return client.put(path, data=json.dumps(body), content_type="application/json")


def login(client: Client, email: str) -> None:
    post(client, "/api/auth/login", {"email": email, "password": PW})


@pytest.fixture
def admin(db: None) -> User:
    return User.objects.create_admin("admin@example.com", PW, "Admin")


@pytest.fixture
def applicant(db: None) -> User:
    return User.objects.create_user("ana@example.com", PW, full_name="Ana")


@pytest.fixture
def admin_client(admin: User) -> Client:
    client = Client()
    login(client, "admin@example.com")
    return client


def draft_with(client: Client, labels: list[str]) -> Any:
    fields = [{"label": label, "field_type": "text", "required": False} for label in labels]
    return put(client, "/api/schema/manage", {"fields": fields})


@pytest.mark.django_db
def test_publish_creates_next_version(admin_client: Client) -> None:
    draft_with(admin_client, ["Emri"])
    first = post(admin_client, "/api/schema/manage/publish")
    assert first.status_code == 200
    assert first.json() == {"version": 1}
    draft = admin_client.get("/api/schema/manage").json()
    field = draft["fields"][0]
    put(
        admin_client,
        "/api/schema/manage",
        {"fields": [{"id": field["id"], "label": "Emri i plotë", "field_type": "text"}]},
    )
    second = post(admin_client, "/api/schema/manage/publish")
    assert second.json() == {"version": 2}


@pytest.mark.django_db
def test_submission_pinned_to_v1_resolves_v1_after_v2_and_rename(
    admin_client: Client, applicant: User
) -> None:
    draft_with(admin_client, ["Emri"])
    post(admin_client, "/api/schema/manage/publish")
    v1 = SchemaVersion.objects.get(number=1)
    submission = Submission.objects.create(
        schema_version=v1,
        user=applicant,
        reference_code="VC-SCHEMA-V1",
        values={"emri": "Ana"},
    )
    draft = admin_client.get("/api/schema/manage").json()
    field = draft["fields"][0]
    put(
        admin_client,
        "/api/schema/manage",
        {"fields": [{"id": field["id"], "label": "Emri i plotë", "field_type": "text"}]},
    )
    post(admin_client, "/api/schema/manage/publish")

    submission.refresh_from_db()
    pinned = submission.schema_version.snapshot
    assert pinned[0]["label"] == "Emri"
    assert pinned[0]["field_key"] == "emri"
    assert submission.values == {"emri": "Ana"}
    current = SchemaVersion.objects.get(number=2).snapshot
    assert current[0]["field_key"] == "emri"
    assert current[0]["label"] == "Emri i plotë"


@pytest.mark.django_db
def test_duplicate_and_invalid_keys_are_rejected(admin_client: Client) -> None:
    assert draft_with(admin_client, ["Emri", "emri"]).status_code == 422
    assert draft_with(admin_client, ["!!!"]).status_code == 422
    assert draft_with(admin_client, ["1 Adresa"]).status_code == 200


@pytest.mark.django_db
def test_albanian_letters_fold_to_ascii_keys() -> None:
    assert derive_field_key("Emër i ëmbël") == "emer_i_embel"
    assert derive_field_key("Ç'është") == "c_eshte"
    assert derive_field_key("2026 vit") == "f_2026_vit"


@pytest.mark.django_db
def test_empty_draft_cannot_publish(admin_client: Client) -> None:
    assert post(admin_client, "/api/schema/manage/publish").status_code == 422


@pytest.mark.django_db
def test_portal_gets_404_until_published_then_latest(admin_client: Client, applicant: User) -> None:
    portal = Client()
    login(portal, "ana@example.com")
    assert portal.get("/api/schema").status_code == 404
    draft_with(admin_client, ["Emri"])
    post(admin_client, "/api/schema/manage/publish")
    response = portal.get("/api/schema")
    assert response.status_code == 200
    assert response.json()["version"] == 1


@pytest.mark.django_db
def test_published_versions_are_immutable(admin_client: Client) -> None:
    draft_with(admin_client, ["Emri"])
    post(admin_client, "/api/schema/manage/publish")
    version = SchemaVersion.objects.get(number=1)
    version.snapshot = []
    with pytest.raises(SchemaVersionImmutable):
        version.save()
    with pytest.raises(SchemaVersionImmutable):
        SchemaVersion.objects.filter(pk=version.pk).update(number=9)
    with pytest.raises(SchemaVersionImmutable):
        version.delete()
    with pytest.raises(SchemaVersionImmutable):
        SchemaVersion.objects.all().delete()


@pytest.mark.django_db
def test_user_with_submission_cannot_be_hard_deleted(applicant: User) -> None:
    version = SchemaVersion.objects.create(
        schema=FormSchema.objects.get(key="default"), number=1, snapshot=[]
    )
    Submission.objects.create(
        schema_version=version,
        user=applicant,
        reference_code="VC-SCHEMA-PROTECTED",
        values={},
    )
    with pytest.raises(ProtectedError):
        applicant.delete()


@pytest.mark.django_db
def test_draft_access_is_admin_only(applicant: User) -> None:
    client = Client()
    assert client.get("/api/schema/manage").status_code == 401
    login(client, "ana@example.com")
    assert client.get("/api/schema/manage").status_code == 403
    assert put(client, "/api/schema/manage", {"fields": []}).status_code == 403
    assert post(client, "/api/schema/manage/publish").status_code == 403


@pytest.mark.django_db
def test_draft_write_requires_csrf(admin: User) -> None:
    client = Client(enforce_csrf_checks=True)
    login(client, "admin@example.com")
    body = json.dumps({"fields": []})
    assert (
        client.put("/api/schema/manage", data=body, content_type="application/json").status_code
        == 403
    )


@pytest.mark.django_db
def test_draft_rows_keep_id_and_key_across_saves(admin_client: Client) -> None:
    draft_with(admin_client, ["Emri"])
    row = FormField.objects.get(label="Emri")
    put(
        admin_client,
        "/api/schema/manage",
        {"fields": [{"id": row.pk, "label": "Emri i plotë", "field_type": "text"}]},
    )
    row.refresh_from_db()
    assert row.field_key == "emri"
    assert row.label == "Emri i plotë"
