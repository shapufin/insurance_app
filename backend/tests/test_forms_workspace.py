import importlib
import json
from typing import Any

import pytest
from django.test import Client

from apps.accounts.models import User
from apps.audit.models import SystemLog
from apps.forms.models import FormField, FormSchema, SchemaVersion
from apps.submissions.models import Submission

PW = "Dobra-Parole-2026!"


def call(client: Client, method: str, path: str, body: dict[str, Any] | None = None) -> Any:
    data = json.dumps(body) if body is not None else ""
    return getattr(client, method)(path, data=data, content_type="application/json")


def login(client: Client, email: str) -> None:
    resp = call(client, "post", "/api/auth/login", {"email": email, "password": PW})
    assert resp.status_code == 200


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


@pytest.fixture
def user_client(applicant: User) -> Client:
    client = Client()
    login(client, "ana@example.com")
    return client


def create_form(
    client: Client,
    title: str,
    key: str | None = None,
    description: str = "",
) -> Any:
    body: dict[str, Any] = {"title": title, "description": description}
    if key is not None:
        body["key"] = key
    return call(client, "post", "/api/admin/forms", body)


@pytest.mark.django_db
def test_migration_0004_is_strictly_additive_and_preserves_default(
    admin_client: Client, applicant: User
) -> None:
    mig = importlib.import_module("apps.forms.migrations.0004_formschema_workspace_fields")
    op_names = {type(op).__name__ for op in mig.Migration.operations}
    assert op_names == {"AddField"}

    default_form = FormSchema.objects.get(key="default")
    assert default_form.draft_revision == 1
    assert default_form.retired_at is None
    v1 = SchemaVersion.objects.create(
        schema=default_form,
        number=1,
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
    sub = Submission.objects.create(
        schema_version=v1,
        user=applicant,
        reference_code="VC-FORM-WORKSPACE",
        values={"emri": "Ana"},
    )

    # Creating another form does not alter default, its version, or existing submissions.
    created = create_form(admin_client, "Sigurimi Auto", key="auto-kasko")
    assert created.status_code == 200
    default_form.refresh_from_db()
    sub.refresh_from_db()
    assert default_form.versions.count() == 1
    assert sub.schema_version_id == v1.pk
    assert sub.schema_version.number == 1


@pytest.mark.django_db
def test_published_metadata_changes_only_on_publish_and_stays_historical(
    admin_client: Client, user_client: Client
) -> None:
    created = create_form(
        admin_client, "Titulli i publikuar", key="metadata-test", description="Përshkrimi live"
    )
    assert created.status_code == 200
    draft = call(
        admin_client,
        "put",
        "/api/admin/forms/metadata-test/draft",
        {
            "draft_revision": created.json()["draft_revision"],
            "title": "Titulli i publikuar",
            "description": "Përshkrimi live",
            "fields": [{"label": "Pyetja", "field_type": "text"}],
        },
    ).json()
    published = call(
        admin_client,
        "post",
        "/api/admin/forms/metadata-test/publish",
        {"draft_revision": draft["draft_revision"], "expected_latest_version": None},
    ).json()
    version_id = published["schema_version_id"]

    submission = call(
        user_client,
        "post",
        "/api/submissions",
        {"form_key": "metadata-test", "schema_version_id": version_id, "values": {}},
    ).json()
    assert submission["form_title"] == "Titulli i publikuar"

    changed = call(
        admin_client,
        "put",
        "/api/admin/forms/metadata-test/draft",
        {
            "draft_revision": draft["draft_revision"],
            "title": "Titulli i draftit",
            "description": "Përshkrimi i draftit",
            "fields": [
                {
                    "id": draft["fields"][0]["id"],
                    "label": "Pyetja",
                    "field_type": "text",
                }
            ],
        },
    ).json()

    listed = user_client.get("/api/forms").json()["items"][0]
    detail = user_client.get("/api/forms/metadata-test").json()
    history = user_client.get(f"/api/submissions/{submission['id']}").json()
    assert listed["title"] == "Titulli i publikuar"
    assert detail["title"] == "Titulli i publikuar"
    assert detail["description"] == "Përshkrimi live"
    assert history["form_title"] == "Titulli i publikuar"

    republished = call(
        admin_client,
        "post",
        "/api/admin/forms/metadata-test/publish",
        {"draft_revision": changed["draft_revision"], "expected_latest_version": 1},
    )
    assert republished.status_code == 200
    assert user_client.get("/api/forms/metadata-test").json()["title"] == "Titulli i draftit"
    assert user_client.get(f"/api/submissions/{submission['id']}").json()["form_title"] == "Titulli i publikuar"


@pytest.mark.django_db
def test_workspace_auth_csrf_and_no_public_signup(
    admin: User, applicant: User, admin_client: Client, user_client: Client
) -> None:
    create_form(admin_client, "Auto", key="auto")
    anon = Client()
    assert anon.get("/api/admin/forms").status_code == 401
    assert anon.get("/api/admin/forms/auto").status_code == 401
    assert anon.get("/api/forms").status_code == 401
    assert anon.get("/api/forms/auto").status_code == 401
    assert call(anon, "post", "/api/auth/register", {"email": "x@example.com"}).status_code == 404

    assert user_client.get("/api/admin/forms").status_code == 403
    assert call(user_client, "post", "/api/admin/forms", {"title": "X"}).status_code == 403
    assert user_client.get("/api/admin/forms/auto").status_code == 403
    assert call(user_client, "patch", "/api/admin/forms/auto", {"draft_revision": 1, "title": "X"}).status_code == 403
    assert (
        call(user_client, "put", "/api/admin/forms/auto/draft", {"draft_revision": 1, "fields": []}).status_code
        == 403
    )
    assert (
        call(
            user_client,
            "post",
            "/api/admin/forms/auto/publish",
            {"draft_revision": 1, "expected_latest_version": None},
        ).status_code
        == 403
    )
    assert call(user_client, "post", "/api/admin/forms/auto/retire", {"draft_revision": 1}).status_code == 403

    strict = Client(enforce_csrf_checks=True)
    strict.cookies = admin_client.cookies
    assert call(strict, "post", "/api/admin/forms", {"title": "No CSRF"}).status_code == 403
    assert call(strict, "patch", "/api/admin/forms/auto", {"draft_revision": 1, "title": "X"}).status_code == 403
    assert call(strict, "put", "/api/admin/forms/auto/draft", {"draft_revision": 1, "fields": []}).status_code == 403
    assert (
        call(
            strict,
            "post",
            "/api/admin/forms/auto/publish",
            {"draft_revision": 1, "expected_latest_version": None},
        ).status_code
        == 403
    )
    assert call(strict, "post", "/api/admin/forms/auto/retire", {"draft_revision": 1}).status_code == 403
    assert strict.delete("/api/admin/forms/auto?draft_revision=1").status_code == 403


@pytest.mark.django_db
def test_admin_can_delete_only_a_never_published_draft_and_audits_it(admin_client: Client) -> None:
    created = create_form(admin_client, "Draft për fshirje", key="draft-delete")
    saved = call(
        admin_client,
        "put",
        "/api/admin/forms/draft-delete/draft",
        {
            "draft_revision": created.json()["draft_revision"],
            "fields": [{"label": "Emri", "field_type": "text"}],
        },
    )
    assert saved.status_code == 200
    revision = saved.json()["draft_revision"]
    assert FormField.objects.filter(schema__key="draft-delete").count() == 1

    deleted = admin_client.delete(f"/api/admin/forms/draft-delete?draft_revision={revision}")

    assert deleted.status_code == 204
    assert not FormSchema.objects.filter(key="draft-delete").exists()
    assert not FormField.objects.filter(schema__key="draft-delete").exists()
    entry = SystemLog.objects.get(action="form.deleted", details__form_key="draft-delete")
    assert entry.actor_email == "admin@example.com"
    assert entry.details["draft_revision"] == revision


@pytest.mark.django_db
def test_draft_delete_rejects_unknown_default_and_stale_forms(admin_client: Client) -> None:
    assert admin_client.delete("/api/admin/forms/missing?draft_revision=1").status_code == 404
    assert admin_client.delete("/api/admin/forms/default?draft_revision=1").status_code == 409
    created = create_form(admin_client, "Draft me revision të vjetër", key="stale-delete")

    stale = admin_client.delete("/api/admin/forms/stale-delete?draft_revision=2")

    assert stale.status_code == 409
    assert FormSchema.objects.filter(key="stale-delete").exists()
    assert created.json()["draft_revision"] == 1


@pytest.mark.django_db
def test_published_and_retired_forms_are_never_hard_deleted(
    admin_client: Client, user_client: Client
) -> None:
    created = create_form(admin_client, "Formë historike", key="history-delete")
    draft = call(
        admin_client,
        "put",
        "/api/admin/forms/history-delete/draft",
        {
            "draft_revision": created.json()["draft_revision"],
            "fields": [{"label": "Emri", "field_type": "text"}],
        },
    ).json()
    published = call(
        admin_client,
        "post",
        "/api/admin/forms/history-delete/publish",
        {"draft_revision": draft["draft_revision"], "expected_latest_version": None},
    )
    assert published.status_code == 200
    submission = call(
        user_client,
        "post",
        "/api/submissions",
        {
            "form_key": "history-delete",
            "schema_version_id": published.json()["schema_version_id"],
            "values": {"emri": "Ana"},
        },
    )
    assert submission.status_code == 200

    retired = call(
        admin_client,
        "post",
        "/api/admin/forms/history-delete/retire",
        {"draft_revision": published.json()["draft_revision"]},
    )
    assert retired.status_code == 200
    deleted = admin_client.delete(
        f"/api/admin/forms/history-delete?draft_revision={published.json()['draft_revision']}"
    )

    assert deleted.status_code == 409
    assert SchemaVersion.objects.filter(pk=published.json()["schema_version_id"]).exists()
    assert user_client.get(f"/api/submissions/{submission.json()['id']}").status_code == 200


@pytest.mark.django_db
def test_create_slug_duplicate_titles_allowed_unique_key_immutable(admin_client: Client) -> None:
    r1 = create_form(admin_client, "Sigurimi Shëndetësor", description="Mbulim familjar")
    assert r1.status_code == 200
    b1 = r1.json()
    assert b1["key"] == "sigurimi-shendetesor"
    assert b1["title"] == "Sigurimi Shëndetësor"
    assert b1["description"] == "Mbulim familjar"
    assert b1["status"] == "draft"
    assert b1["draft_revision"] == 1

    # Duplicate display title is allowed when key is distinct.
    r2 = create_form(admin_client, "Sigurimi Shëndetësor", key="shendeti-2")
    assert r2.status_code == 200
    assert r2.json()["key"] == "shendeti-2"
    assert r2.json()["title"] == "Sigurimi Shëndetësor"

    # Duplicate normalized key (including uppercase variant) is rejected 409 without overwriting.
    dup = create_form(admin_client, "Emër tjetër", key="SHEndeti-2")
    assert dup.status_code == 409
    assert FormSchema.objects.get(key="shendeti-2").title == "Sigurimi Shëndetësor"

    # Invalid key / empty title / oversized description return 422.
    assert create_form(admin_client, "   ").status_code == 422
    assert create_form(admin_client, "Valid", key="bad key!").status_code == 422
    assert create_form(admin_client, "Valid", description="x" * 501).status_code == 422

    # Metadata patch increments revision and rejects stale revision with 409.
    meta_ok = call(
        admin_client,
        "patch",
        "/api/admin/forms/shendeti-2",
        {"draft_revision": 1, "title": "Sigurimi Shëndetësor Plus", "description": "Përditësuar"},
    )
    assert meta_ok.status_code == 200
    assert meta_ok.json()["draft_revision"] == 2
    assert meta_ok.json()["title"] == "Sigurimi Shëndetësor Plus"
    assert (
        call(
            admin_client,
            "patch",
            "/api/admin/forms/shendeti-2",
            {"draft_revision": 1, "title": "Stale"},
        ).status_code
        == 409
    )

    # Key cannot be changed on metadata patch (extra fields rejected).
    bad_patch = call(
        admin_client,
        "patch",
        "/api/admin/forms/shendeti-2",
        {"draft_revision": 2, "title": "Updated", "key": "hacked"},
    )
    assert bad_patch.status_code == 422
    assert FormSchema.objects.filter(key="hacked").count() == 0


@pytest.mark.django_db
def test_draft_concurrency_foreign_duplicate_ids_and_validation_bounds(
    admin_client: Client,
) -> None:
    create_form(admin_client, "Form A", key="form-a")
    create_form(admin_client, "Form B", key="form-b")

    save_a = call(
        admin_client,
        "put",
        "/api/admin/forms/form-a/draft",
        {
            "draft_revision": 1,
            "fields": [
                {
                    "label": "Paketa",
                    "field_type": "select",
                    "required": True,
                    "is_active": True,
                    "options": [
                        {
                            "value": "pro",
                            "label": "Pro",
                            "price_delta": "120.50",
                            "price_multiplier": "1.15",
                            "duration_days": 5,
                        }
                    ],
                },
                {
                    "label": "Opsion i fshehur",
                    "field_type": "checkbox",
                    "is_active": False,
                    "price_delta": "40.00",
                },
            ],
        },
    )
    assert save_a.status_code == 200
    body_a = save_a.json()
    assert body_a["draft_revision"] == 2
    assert body_a["fields"][0]["options"][0]["price_multiplier"] == "1.15"
    assert body_a["fields"][0]["options"][0]["duration_days"] == 5
    assert body_a["fields"][1]["is_active"] is False
    field_a_id = body_a["fields"][0]["id"]

    # Stale draft_revision conflicts (409) and preserves server state.
    stale_save = call(
        admin_client,
        "put",
        "/api/admin/forms/form-a/draft",
        {"draft_revision": 1, "fields": []},
    )
    assert stale_save.status_code == 409
    assert FormField.objects.filter(schema__key="form-a").count() == 2

    # Foreign field id on form-b is rejected (422) without mutating form-b.
    foreign = call(
        admin_client,
        "put",
        "/api/admin/forms/form-b/draft",
        {
            "draft_revision": 1,
            "fields": [{"id": field_a_id, "label": "Stolen", "field_type": "text"}],
        },
    )
    assert foreign.status_code == 422

    # Duplicate field id in one payload is rejected (422) without deleting existing draft.
    dup_id = call(
        admin_client,
        "put",
        "/api/admin/forms/form-a/draft",
        {
            "draft_revision": 2,
            "fields": [
                {"id": field_a_id, "label": "One", "field_type": "text"},
                {"id": field_a_id, "label": "Two", "field_type": "text"},
            ],
        },
    )
    assert dup_id.status_code == 422
    assert FormField.objects.filter(schema__key="form-a").count() == 2

    # Mutating an existing field's field_key is rejected (422).
    bad_key_change = call(
        admin_client,
        "put",
        "/api/admin/forms/form-a/draft",
        {
            "draft_revision": 2,
            "fields": [
                {"id": field_a_id, "field_key": "other_key", "label": "Paketa", "field_type": "text"}
            ],
        },
    )
    assert bad_key_change.status_code == 422

    # An unknown field type is a 400; arbitrary extra keys are rejected (422).
    assert (
        call(
            admin_client,
            "put",
            "/api/admin/forms/form-a/draft",
            {
                "draft_revision": 2,
                "fields": [{"label": "Bio", "field_type": "textarea"}],
            },
        ).status_code
        == 400
    )
    assert (
        call(
            admin_client,
            "put",
            "/api/admin/forms/form-a/draft",
            {
                "draft_revision": 2,
                "fields": [{"label": "X", "field_type": "text", "placeholder": "abc"}],
            },
        ).status_code
        == 422
    )
    assert (
        call(
            admin_client,
            "put",
            "/api/admin/forms/form-a/draft",
            {"draft_revision": 2, "fields": [], "sql": "DROP TABLE forms_formschema"},
        ).status_code
        == 422
    )

    # Money and multiplier bounds (422).
    for bad_money in ["100000000.00", "1e10", "12.345", "abc"]:
        resp = call(
            admin_client,
            "put",
            "/api/admin/forms/form-b/draft",
            {
                "draft_revision": 1,
                "fields": [{"label": "Shtesë", "field_type": "checkbox", "price_delta": bad_money}],
            },
        )
        assert resp.status_code == 422, bad_money

    for bad_mult in ["0", "-1", "1001", "1.1234567", "NaN"]:
        resp = call(
            admin_client,
            "put",
            "/api/admin/forms/form-b/draft",
            {
                "draft_revision": 1,
                "fields": [
                    {
                        "label": "Nivel",
                        "field_type": "price_tier",
                        "options": [{"value": "a", "label": "A", "price_multiplier": bad_mult}],
                    }
                ],
            },
        )
        assert resp.status_code == 422, bad_mult

    for bad_duration in [0, -1, 366]:
        resp = call(
            admin_client,
            "put",
            "/api/admin/forms/form-b/draft",
            {
                "draft_revision": 1,
                "fields": [
                    {
                        "label": "Paketa",
                        "field_type": "select",
                        "options": [
                            {"value": "a", "label": "A", "duration_days": bad_duration}
                        ],
                    }
                ],
            },
        )
        assert resp.status_code == 422, bad_duration

    # >100 options on one field -> 422.
    too_many_opts = [{"value": f"v{i}", "label": f"Opt {i}"} for i in range(101)]
    assert (
        call(
            admin_client,
            "put",
            "/api/admin/forms/form-b/draft",
            {
                "draft_revision": 1,
                "fields": [{"label": "Shumë", "field_type": "select", "options": too_many_opts}],
            },
        ).status_code
        == 422
    )


@pytest.mark.django_db
def test_publish_concurrency_draft_removal_and_portal_availability(
    admin_client: Client, user_client: Client
) -> None:
    create_form(admin_client, "Shtëpia", key="shtepia")
    create_form(admin_client, "Draft Vetëm", key="draft-only")

    # Portal sees neither form while both are unpublished drafts.
    portal_list = user_client.get("/api/forms")
    assert portal_list.status_code == 200
    assert portal_list.json()["items"] == []
    assert user_client.get("/api/forms/shtepia").status_code == 404

    # Save draft with one inactive and two active fields.
    saved = call(
        admin_client,
        "put",
        "/api/admin/forms/shtepia/draft",
        {
            "draft_revision": 1,
            "fields": [
                {"label": "Sipërfaqja", "field_type": "number", "required": True},
                {
                    "label": "Paketa",
                    "field_type": "price_tier",
                    "required": True,
                    "options": [{"value": "gold", "label": "Gold", "price_delta": "300.00"}],
                },
                {
                    "label": "E fshehur",
                    "field_type": "checkbox",
                    "is_active": False,
                    "price_delta": "999.00",
                },
            ],
        },
    )
    assert saved.status_code == 200
    rev = saved.json()["draft_revision"]
    assert rev == 2

    # Stale draft_revision or wrong expected_latest_version on publish -> 409.
    assert (
        call(
            admin_client,
            "post",
            "/api/admin/forms/shtepia/publish",
            {"draft_revision": 1, "expected_latest_version": None},
        ).status_code
        == 409
    )
    assert (
        call(
            admin_client,
            "post",
            "/api/admin/forms/shtepia/publish",
            {"draft_revision": rev, "expected_latest_version": 1},
        ).status_code
        == 409
    )

    # Publish v1.
    pub = call(
        admin_client,
        "post",
        "/api/admin/forms/shtepia/publish",
        {"draft_revision": rev, "expected_latest_version": None},
    )
    assert pub.status_code == 200
    v1_id = pub.json()["schema_version_id"]
    assert pub.json()["version"] == 1

    # Portal sees only published non-draft form, and inactive field is excluded.
    listed = user_client.get("/api/forms").json()
    assert [row["key"] for row in listed["items"]] == ["shtepia"]
    detail = user_client.get("/api/forms/shtepia").json()
    assert [f["field_key"] for f in detail["fields"]] == ["siperfaqja", "paketa"]

    # Deleting a field from draft only removes draft FormField; published v1 stays live & intact.
    p_field_id = saved.json()["fields"][1]["id"]
    after_remove = call(
        admin_client,
        "put",
        "/api/admin/forms/shtepia/draft",
        {
            "draft_revision": rev,
            "fields": [{"id": p_field_id, "label": "Paketa", "field_type": "price_tier", "options": [{"value": "gold", "label": "Gold", "price_delta": "400.00"}]}],
        },
    )
    assert after_remove.status_code == 200
    assert FormField.objects.filter(schema__key="shtepia").count() == 1
    still_live = user_client.get("/api/forms/shtepia").json()
    assert still_live["schema_version_id"] == v1_id
    assert [f["field_key"] for f in still_live["fields"]] == ["siperfaqja", "paketa"]


@pytest.mark.django_db
def test_form_scoped_quote_submit_and_immediate_retirement(
    admin_client: Client, user_client: Client
) -> None:
    create_form(admin_client, "Shëndeti", key="shendeti")
    s1 = call(
        admin_client,
        "put",
        "/api/admin/forms/shendeti/draft",
        {
            "draft_revision": 1,
            "fields": [
                {
                    "label": "Plani",
                    "field_type": "select",
                    "required": True,
                    "options": [
                        {"value": "base", "label": "Bazë", "price_delta": "150.00"},
                        {"value": "vip", "label": "VIP", "price_delta": "300.00", "price_multiplier": "1.2"},
                    ],
                }
            ],
        },
    ).json()
    p1 = call(
        admin_client,
        "post",
        "/api/admin/forms/shendeti/publish",
        {"draft_revision": s1["draft_revision"], "expected_latest_version": None},
    ).json()
    v1_id = p1["schema_version_id"]

    # Create a second published form so we can test wrong form_key / schema_version_id mismatch.
    create_form(admin_client, "Udhëtimi", key="udhetimi")
    s2 = call(
        admin_client,
        "put",
        "/api/admin/forms/udhetimi/draft",
        {"draft_revision": 1, "fields": [{"label": "Destinacioni", "field_type": "text"}]},
    ).json()
    p2 = call(
        admin_client,
        "post",
        "/api/admin/forms/udhetimi/publish",
        {"draft_revision": s2["draft_revision"], "expected_latest_version": None},
    ).json()
    v2_other_form_id = p2["schema_version_id"]

    # Wrong form identity rejected 422 on both quote and submit.
    assert (
        call(
            user_client,
            "post",
            "/api/quote",
            {"form_key": "shendeti", "schema_version_id": v2_other_form_id, "values": {}},
        ).status_code
        == 422
    )
    assert (
        call(
            user_client,
            "post",
            "/api/submissions",
            {"form_key": "shendeti", "schema_version_id": v2_other_form_id, "values": {}},
        ).status_code
        == 422
    )

    # Correct form-scoped quote & submit succeed and ignore client-sent prices.
    quote = call(
        user_client,
        "post",
        "/api/quote",
        {"form_key": "shendeti", "schema_version_id": v1_id, "values": {"plani": "vip"}},
    )
    assert quote.status_code == 200
    assert quote.json()["form_key"] == "shendeti"
    assert quote.json()["total"] == "360.00"

    created = call(
        user_client,
        "post",
        "/api/submissions",
        {
            "form_key": "shendeti",
            "schema_version_id": v1_id,
            "values": {"plani": "vip"},
            "calculated_price": "1.00",
        },
    )
    assert created.status_code == 200
    sub_body = created.json()
    assert sub_body["form_key"] == "shendeti"
    assert sub_body["form_title"] == "Shëndeti"
    assert sub_body["schema_version_id"] == v1_id
    assert sub_body["calculated_price"] == "360.00"

    # Admin retires form.
    retired = call(
        admin_client,
        "post",
        "/api/admin/forms/shendeti/retire",
        {"draft_revision": s1["draft_revision"]},
    )
    assert retired.status_code == 200
    assert retired.json()["is_retired"] is True
    assert retired.json()["status"] == "retired"

    # Second retire & draft/meta/publish mutations return 409; no reactivation path exists.
    assert (
        call(
            admin_client,
            "post",
            "/api/admin/forms/shendeti/retire",
            {"draft_revision": s1["draft_revision"]},
        ).status_code
        == 409
    )
    assert (
        call(
            admin_client,
            "put",
            "/api/admin/forms/shendeti/draft",
            {"draft_revision": s1["draft_revision"], "fields": []},
        ).status_code
        == 409
    )
    assert (
        call(
            admin_client,
            "patch",
            "/api/admin/forms/shendeti",
            {"draft_revision": s1["draft_revision"], "title": "Nope"},
        ).status_code
        == 409
    )
    assert (
        call(
            admin_client,
            "post",
            "/api/admin/forms/shendeti/publish",
            {"draft_revision": s1["draft_revision"], "expected_latest_version": 1},
        ).status_code
        == 409
    )

    # Retired form leaves portal catalogue and stale tab quote/submit are rejected 409.
    portal_keys = [row["key"] for row in user_client.get("/api/forms").json()["items"]]
    assert portal_keys == ["udhetimi"]
    assert user_client.get("/api/forms/shendeti").status_code == 404
    assert (
        call(
            user_client,
            "post",
            "/api/quote",
            {"form_key": "shendeti", "schema_version_id": v1_id, "values": {"plani": "base"}},
        ).status_code
        == 409
    )
    assert (
        call(
            user_client,
            "post",
            "/api/submissions",
            {"form_key": "shendeti", "schema_version_id": v1_id, "values": {"plani": "base"}},
        ).status_code
        == 409
    )

    # Historical submission stays readable; a pending owner edit on the retired
    # form is refused 409, while admin review still works.
    fetched = user_client.get(f"/api/submissions/{sub_body['id']}")
    assert fetched.status_code == 200
    assert fetched.json()["form_key"] == "shendeti"
    edited = call(user_client, "patch", f"/api/submissions/{sub_body['id']}", {"values": {"plani": "base"}})
    assert edited.status_code == 409
    reviewed = call(
        admin_client,
        "patch",
        f"/api/admin/submissions/{sub_body['id']}",
        {"status": "approved", "admin_notes": "Miratuar pas arkivimit"},
    )
    assert reviewed.status_code == 200
    assert reviewed.json()["status"] == "approved"

    actions = set(SystemLog.objects.values_list("action", flat=True))
    assert {"form.created", "form.draft_saved", "form.published", "form.retired", "submission.created"} <= actions


@pytest.mark.django_db
def test_catalogue_and_editor_query_bounds_and_payload_limits(
    admin_client: Client, user_client: Client, django_assert_num_queries: Any
) -> None:
    # Seed 200 forms (covering >20 admin pagination page and >50 portal pagination page).
    schemas = [
        FormSchema(key=f"form-{i:03d}", title=f"Form {i:03d}", description=f"Desc {i}")
        for i in range(200)
    ]
    created_schemas = FormSchema.objects.bulk_create(schemas)
    SchemaVersion.objects.bulk_create(
        [
            SchemaVersion(
                schema=s,
                number=1,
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
            for s in created_schemas[:180]
        ]
    )

    with django_assert_num_queries(4):
        admin_page = admin_client.get("/api/admin/forms?limit=20&offset=0")
    assert admin_page.status_code == 200
    admin_body = admin_page.json()
    assert len(admin_body["items"]) == 20
    assert admin_body["has_more"] is True
    assert admin_body["total_count"] == 201  # 200 seeded + default
    assert all("fields" not in item and "snapshot" not in item for item in admin_body["items"])

    # Status and search filters work server-side.
    draft_only = admin_client.get("/api/admin/forms?status=draft&limit=20&offset=0").json()
    assert draft_only["total_count"] == 21  # 20 seeded drafts + default (unpublished)
    search_hit = admin_client.get("/api/admin/forms?search=form-042").json()
    assert [i["key"] for i in search_hit["items"]] == ["form-042"]

    with django_assert_num_queries(4):
        portal_page = user_client.get("/api/forms?limit=50&offset=0")
    assert portal_page.status_code == 200
    portal_body = portal_page.json()
    assert len(portal_body["items"]) == 50
    assert portal_body["has_more"] is True
    assert portal_body["total_count"] == 180
    assert all("fields" not in item and "snapshot" not in item for item in portal_body["items"])
    assert portal_body["items"][0]["field_count"] == 1
    assert portal_body["items"][0]["base_fee"] == "0.00"

    # 500 fields succeeds in O(1) queries; 501 fails with 422.
    fields_500 = [{"label": f"Fusha {i}", "field_type": "text"} for i in range(500)]
    save_500 = call(
        admin_client,
        "put",
        "/api/admin/forms/form-000/draft",
        {"draft_revision": 1, "fields": fields_500},
    )
    assert save_500.status_code == 200
    with django_assert_num_queries(5):
        get_500 = admin_client.get("/api/admin/forms/form-000")
    assert get_500.status_code == 200
    assert len(get_500.json()["fields"]) == 500

    fields_501 = [{"label": f"Fusha {i}", "field_type": "text"} for i in range(501)]
    assert (
        call(
            admin_client,
            "put",
            "/api/admin/forms/form-001/draft",
            {"draft_revision": 1, "fields": fields_501},
        ).status_code
        == 422
    )

    # Oversized JSON payload > 512 KiB -> 422.
    huge_payload = json.dumps(
        {
            "draft_revision": 2,
            "fields": [{"label": "A", "field_type": "text"}],
            "pad": "x" * (520 * 1024),
        }
    )
    huge_resp = admin_client.put(
        "/api/admin/forms/form-000/draft", data=huge_payload, content_type="application/json"
    )
    assert huge_resp.status_code == 422

    version_id = SchemaVersion.objects.get(schema__key="form-000").pk
    huge_answers = json.dumps(
        {
            "form_key": "form-000",
            "schema_version_id": version_id,
            "values": {"emri": "x" * (520 * 1024)},
        }
    )
    for path in ("/api/quote", "/api/submissions"):
        response = user_client.post(path, data=huge_answers, content_type="application/json")
        assert response.status_code == 422


@pytest.mark.django_db
def test_admin_form_design_tokens_are_pinned_to_published_version(
    admin_client: Client,
) -> None:
    design = call(
        admin_client,
        "post",
        "/api/admin/form-designs",
        {
            "key": "calm",
            "name": "Qetë",
            "tokens": {
                "surface": "mist",
                "accent": "teal",
                "density": "comfortable",
                "corners": "soft",
            },
        },
    )
    assert design.status_code == 201

    created = call(
        admin_client,
        "post",
        "/api/admin/forms",
        {
            "key": "design-test",
            "title": "Design test",
            "design": "calm",
            "fields": [{"label": "Name", "field_type": "text"}],
        },
    )
    assert created.status_code == 200
    saved = call(
        admin_client,
        "put",
        "/api/admin/forms/design-test/draft",
        {
            "draft_revision": created.json()["draft_revision"],
            "design": "calm",
            "fields": [{"label": "Name", "field_type": "text"}],
        },
    )
    assert saved.status_code == 200
    published = call(
        admin_client,
        "post",
        "/api/admin/forms/design-test/publish",
        {"draft_revision": saved.json()["draft_revision"], "expected_latest_version": None},
    )
    assert published.status_code == 200

    version = SchemaVersion.objects.get(pk=published.json()["schema_version_id"])
    assert version.design_tokens == design.json()["tokens"]
    portal = call(admin_client, "get", "/api/forms/design-test")
    assert portal.status_code == 200
    assert portal.json()["design_tokens"] == design.json()["tokens"]

    changed = call(
        admin_client,
        "put",
        "/api/admin/form-designs/calm",
        {
            "name": "Qetë",
            "tokens": {
                "surface": "paper",
                "accent": "blue",
                "density": "compact",
                "corners": "square",
            },
        },
    )
    assert changed.status_code == 200
    version.refresh_from_db()
    assert version.design_tokens["surface"] == "mist"


@pytest.mark.django_db
def test_admin_form_design_duplicate_key_is_a_conflict(admin_client: Client) -> None:
    body = {
        "key": "calm-dup",
        "name": "Qetë",
        "tokens": {
            "surface": "mist",
            "accent": "teal",
            "density": "comfortable",
            "corners": "soft",
        },
    }
    first = call(admin_client, "post", "/api/admin/form-designs", body)
    second = call(admin_client, "post", "/api/admin/form-designs", body)

    assert first.status_code == 201
    assert second.status_code == 409
    assert "ekziston" in second.json()["detail"]

@pytest.mark.django_db
def test_admin_form_design_changes_are_audited(admin_client: Client) -> None:
    created = call(
        admin_client,
        "post",
        "/api/admin/form-designs",
        {
            "key": "audited",
            "name": "I auditueshëm",
            "tokens": {
                "surface": "paper",
                "accent": "blue",
                "density": "comfortable",
                "corners": "soft",
            },
        },
    )
    assert created.status_code == 201
    updated = call(
        admin_client,
        "put",
        "/api/admin/form-designs/audited",
        {
            "name": "I auditueshëm 2",
            "tokens": {
                "surface": "mist",
                "accent": "violet",
                "density": "compact",
                "corners": "square",
            },
        },
    )
    assert updated.status_code == 200

    entries = SystemLog.objects.filter(category="forms", action__startswith="form_design.")
    assert sorted(entries.values_list("action", flat=True)) == [
        "form_design.created",
        "form_design.updated",
    ]
    assert entries.get(action="form_design.created").details["design_key"] == "audited"
