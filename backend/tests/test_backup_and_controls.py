import json
from io import StringIO
from pathlib import Path
from typing import Any

import pytest
from django.core.management import call_command
from django.test import Client

from apps.accounts.models import User
from apps.audit.models import SystemLog
from apps.comms.models import EmailTemplate
from apps.core.services import get_settings
from apps.forms.models import FormField, FormSchema, SchemaVersion

PW = "Dobra-Parole-2026!"


def call(client: Client, method: str, path: str, body: dict[str, Any] | None = None) -> Any:
    data = json.dumps(body) if body is not None else ""
    return getattr(client, method)(path, data=data, content_type="application/json")


@pytest.fixture
def admin(db: None) -> Client:
    User.objects.create_admin("admin-backup@example.com", PW, "Admin")
    client = Client()
    call(client, "post", "/api/auth/login", {"email": "admin-backup@example.com", "password": PW})
    return client


@pytest.fixture
def ana(db: None) -> Client:
    User.objects.create_user("ana-backup@example.com", PW, full_name="Ana")
    client = Client()
    call(client, "post", "/api/auth/login", {"email": "ana-backup@example.com", "password": PW})
    return client


@pytest.mark.django_db
def test_backup_export_is_admin_only(ana: Client, admin: Client) -> None:
    assert call(ana, "get", "/api/admin/backup/export").status_code == 403
    res = call(admin, "get", "/api/admin/backup/export")
    assert res.status_code == 200
    bundle = res.json()
    assert bundle["schema_version"] == 1
    assert "site_settings" in bundle
    assert "email_templates" in bundle
    assert "forms" in bundle
    assert SystemLog.objects.filter(action="site.backup_exported").exists()


@pytest.mark.django_db
def test_backup_restore_dry_run_and_apply(admin: Client, tmp_path: Path) -> None:
    EmailTemplate.objects.update_or_create(
        key=EmailTemplate.Key.CLIENT_CONFIRMATION,
        defaults={
            "subject_template": "Subjekti fillestar",
            "body_template": "Trupi fillestar",
            "is_active": True,
        },
    )
    bundle = call(admin, "get", "/api/admin/backup/export").json()
    bundle["site_settings"]["site_name"] = "Migrated Site"
    bundle["site_settings"]["submissions_enabled"] = False
    bundle["site_settings"]["maintenance_banner"] = "Mirëmbajtje e planifikuar"
    bundle["forms"].append(
        {
            "key": "udhetim-migruar",
            "title": "Sigurimi i Udhëtimit",
            "description": "Për udhëtime jashtë vendit",
            "retired_at": None,
            "draft_fields": [
                {
                    "label": "Destinacioni",
                    "field_key": "destinacioni",
                    "field_type": "text",
                    "required": True,
                    "position": 0,
                    "is_active": True,
                    "price_delta": None,
                    "options": [],
                }
            ],
            "versions": [
                {
                    "number": 1,
                    "title": "Sigurimi i Udhëtimit",
                    "description": "Për udhëtime jashtë vendit",
                    "snapshot": [
                        {
                            "field_key": "destinacioni",
                            "label": "Destinacioni",
                            "field_type": "text",
                            "required": True,
                            "position": 0,
                            "is_active": True,
                            "price_delta": None,
                            "options": [],
                        }
                    ],
                }
            ],
        }
    )

    dry = call(admin, "post", "/api/admin/backup/restore", {"bundle": bundle, "dry_run": True})
    assert dry.status_code == 200
    assert dry.json()["dry_run"] is True
    assert dry.json()["forms_created"] == 1
    assert dry.json()["versions_added"] >= 1
    assert dry.json()["settings_updated"] is True
    assert not FormSchema.objects.filter(key="udhetim-migruar").exists()

    applied = call(admin, "post", "/api/admin/backup/restore", {"bundle": bundle, "dry_run": False})
    assert applied.status_code == 200
    assert applied.json()["dry_run"] is False
    assert applied.json()["forms_created"] == 1

    migrated = FormSchema.objects.get(key="udhetim-migruar")
    assert migrated.fields.count() == 1
    assert migrated.versions.count() == 1
    settings = get_settings()
    assert settings.site_name == "Migrated Site"
    assert settings.submissions_enabled is False
    assert settings.maintenance_banner == "Mirëmbajtje e planifikuar"
    assert SystemLog.objects.filter(action="site.backup_restored").exists()

    # Management commands round-trip
    out_file = tmp_path / "site-backup.json"
    call_command("export_site_backup", output=str(out_file), stdout=StringIO())
    assert out_file.exists()
    exported_cli = json.loads(out_file.read_text(encoding="utf-8"))
    assert any(f["key"] == "udhetim-migruar" for f in exported_cli["forms"])

    dry_stdout = StringIO()
    call_command("import_site_backup", str(out_file), dry_run=True, stdout=dry_stdout)
    assert "[DRY RUN]" in dry_stdout.getvalue()


@pytest.mark.django_db
def test_backup_restore_rejects_invalid_bundle(admin: Client) -> None:
    res = call(
        admin,
        "post",
        "/api/admin/backup/restore",
        {"bundle": {"schema_version": 99}, "dry_run": True},
    )
    assert res.status_code == 422


@pytest.mark.django_db
def test_clone_keeps_pricing_and_translations(admin: Client) -> None:
    """Audit C1: cloning a priced form must not make it free or drop its translations."""
    from decimal import Decimal

    from apps.forms.models import FormSchema

    created = call(
        admin,
        "post",
        "/api/admin/forms",
        {"title": "Priced", "key": "priced", "description": "", "fields": []},
    )
    assert created.status_code == 200
    FormSchema.objects.filter(key="priced").update(
        base_fee=Decimal("12.50"),
        pricing_version=2,
        translations={"en": {"title": "Priced EN"}},
    )

    cloned = call(admin, "post", "/api/admin/forms/priced/clone", {})
    assert cloned.status_code == 200
    copy = FormSchema.objects.get(key=cloned.json()["key"])
    assert copy.base_fee == Decimal("12.50")
    assert copy.pricing_version == 2
    assert copy.translations == {"en": {"title": "Priced EN"}}


@pytest.mark.django_db
def test_clone_form_copies_fields_and_generates_unique_keys(admin: Client) -> None:
    created = call(
        admin,
        "post",
        "/api/admin/forms",
        {
            "title": "Sigurim Shëndeti",
            "key": "shendeti",
            "description": "Mbulim bazë",
            "fields": [
                {
                    "label": "Mosha",
                    "field_key": "mosha",
                    "field_type": "number",
                    "required": True,
                    "is_active": True,
                    "price_delta": "15.00",
                    "options": [],
                }
            ],
        },
    )
    assert created.status_code == 200

    c1 = call(admin, "post", "/api/admin/forms/shendeti/clone", {})
    assert c1.status_code == 200
    assert c1.json()["key"] == "shendeti-kopje"
    assert c1.json()["title"] == "Kopje e Sigurim Shëndeti"
    assert len(c1.json()["fields"]) == 1
    assert c1.json()["fields"][0]["field_key"] == "mosha"

    c2 = call(admin, "post", "/api/admin/forms/shendeti/clone", {})
    assert c2.status_code == 200
    assert c2.json()["key"] == "shendeti-kopje-2"


@pytest.mark.django_db
def test_clone_retries_when_generated_key_collides(admin: Client, monkeypatch) -> None:
    """A concurrent clone can claim the same -kopje key first; the loser retries."""
    from apps.forms import services

    created = call(
        admin,
        "post",
        "/api/admin/forms",
        {"title": "Race Form", "key": "race", "fields": [{"label": "Fusha", "field_type": "text"}]},
    )
    assert created.status_code == 200
    real_next = services._next_clone_key
    candidates = iter(["race-kopje", "race-kopje"])
    monkeypatch.setattr(
        services,
        "_next_clone_key",
        lambda source_key: next(candidates, real_next(source_key)),
    )
    # First clone takes race-kopje; the second attempt's first candidate collides and retries.
    first = call(admin, "post", "/api/admin/forms/race/clone", {})
    assert first.status_code == 200
    assert first.json()["key"] == "race-kopje"
    second = call(admin, "post", "/api/admin/forms/race/clone", {})
    assert second.status_code == 200
    assert second.json()["key"] == "race-kopje-2"


@pytest.mark.django_db
def test_site_settings_rejects_invalid_currency_and_normalizes_case(admin: Client) -> None:
    current = call(admin, "get", "/api/admin/site-settings").json()

    bad = {**current, "currency_code": "EURO"}
    assert call(admin, "put", "/api/admin/site-settings", bad).status_code == 422
    empty = {**current, "currency_code": ""}
    assert call(admin, "put", "/api/admin/site-settings", empty).status_code == 422

    lower = {**current, "currency_code": "usd"}
    put = call(admin, "put", "/api/admin/site-settings", lower)
    assert put.status_code == 200
    assert put.json()["currency_code"] == "USD"


@pytest.mark.django_db
def test_submissions_paused_blocks_new_submission_and_public_config(
    admin: Client, ana: Client
) -> None:
    schema = FormSchema.objects.get(key="default")
    FormField.objects.create(
        schema=schema, label="Emri", field_key="emri", field_type="text", required=False, position=0
    )
    ver = SchemaVersion.objects.create(
        schema=schema,
        number=(schema.versions.order_by("-number").first().number + 1 if schema.versions.exists() else 1),
        title=schema.title,
        description=schema.description,
        snapshot=[{"field_key": "emri", "label": "Emri", "field_type": "text", "required": False, "is_active": True}],
    )

    current = call(admin, "get", "/api/admin/site-settings").json()
    current["submissions_enabled"] = False
    current["maintenance_banner"] = "Sistemi në mirëmbajtje"
    put = call(admin, "put", "/api/admin/site-settings", current)
    assert put.status_code == 200

    pub = ana.get("/api/site-config")
    assert pub.status_code == 200
    assert pub.json()["submissions_enabled"] is False
    assert pub.json()["maintenance_banner"] == "Sistemi në mirëmbajtje"

    blocked = call(
        ana,
        "post",
        "/api/submissions",
        {"schema_version_id": ver.pk, "values": {"emri": "Ana"}},
    )
    assert blocked.status_code == 503


@pytest.mark.django_db
def test_backup_restore_rejects_bad_snapshot_and_preserves_retired_forms(admin: Client) -> None:
    from django.utils import timezone

    retired_schema = FormSchema.objects.create(
        key="i-arkivuar",
        title="Formular i Arkivuar",
        retired_at=timezone.now(),
    )
    FormField.objects.create(
        schema=retired_schema, label="Origjinal", field_key="origjinal", field_type="text", position=0
    )

    bundle = call(admin, "get", "/api/admin/backup/export").json()
    for form in bundle["forms"]:
        if form["key"] == "i-arkivuar":
            form["retired_at"] = None
            form["draft_fields"] = [
                {
                    "label": "Ndryshuar",
                    "field_key": "ndryshuar",
                    "field_type": "text",
                    "required": False,
                    "position": 0,
                    "is_active": True,
                    "price_delta": None,
                    "options": [],
                }
            ]

    res = call(admin, "post", "/api/admin/backup/restore", {"bundle": bundle, "dry_run": False})
    assert res.status_code == 200
    assert any("i-arkivuar" in w for w in res.json()["warnings"])
    retired_schema.refresh_from_db()
    assert retired_schema.retired_at is not None
    assert list(retired_schema.fields.values_list("field_key", flat=True)) == ["origjinal"]

    bad_bundle = call(admin, "get", "/api/admin/backup/export").json()
    bad_bundle["forms"].append(
        {
            "key": "keq-snapshot",
            "title": "Keq",
            "description": "",
            "retired_at": None,
            "draft_fields": [],
            "versions": [
                {
                    "number": 1,
                    "title": "Keq",
                    "description": "",
                    "snapshot": [{"field_key": "x", "label": "X", "field_type": "unknown_type"}],
                }
            ],
        }
    )
    bad = call(admin, "post", "/api/admin/backup/restore", {"bundle": bad_bundle, "dry_run": True})
    # An unknown field type is a client error (400), same as save_draft.
    assert bad.status_code == 400


@pytest.mark.django_db
def test_backup_restore_cannot_lower_the_reference_counter(admin: Client) -> None:
    bundle = call(admin, "get", "/api/admin/backup/export").json()
    settings = get_settings()
    settings.reference_next = 100
    settings.save(update_fields=["reference_next"])
    bundle["site_settings"]["reference_next"] = 99

    response = call(admin, "post", "/api/admin/backup/restore", {"bundle": bundle, "dry_run": True})

    assert response.status_code == 422
    assert get_settings().reference_next == 100
