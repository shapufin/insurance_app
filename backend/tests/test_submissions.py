import json
from typing import Any

import pytest
from django.db.models import ProtectedError
from django.test import Client

from apps.accounts.models import User
from apps.audit.models import SystemLog, SystemLogImmutable
from apps.core.models import SiteSettings
from apps.forms.models import FormSchema, SchemaVersion
from apps.submissions.models import Submission
from tests.pricing_cases import CASES, fld, opt

PW = "Dobra-Parole-2026!"


def call(client: Client, method: str, path: str, body: dict[str, Any] | None = None) -> Any:
    data = json.dumps(body) if body is not None else ""
    return getattr(client, method)(path, data=data, content_type="application/json")


def login(client: Client, email: str) -> None:
    call(client, "post", "/api/auth/login", {"email": email, "password": PW})


def make_version(snapshot: list[dict[str, Any]], number: int = 1) -> SchemaVersion:
    return SchemaVersion.objects.create(
        schema=FormSchema.objects.get(key="default"), number=number, snapshot=snapshot
    )


@pytest.fixture
def admin(db: None) -> User:
    return User.objects.create_admin("admin@example.com", PW, "Admin")


@pytest.fixture
def applicant(db: None) -> User:
    return User.objects.create_user("ana@example.com", PW, full_name="Ana")


@pytest.fixture
def other(db: None) -> User:
    return User.objects.create_user("bob@example.com", PW, full_name="Bob")


@pytest.fixture
def ana(applicant: User) -> Client:
    client = Client()
    login(client, "ana@example.com")
    return client


@pytest.fixture
def bob(other: User) -> Client:
    client = Client()
    login(client, "bob@example.com")
    return client


@pytest.fixture
def admin_client(admin: User) -> Client:
    client = Client()
    login(client, "admin@example.com")
    return client


PACKAGE_SNAPSHOT = [
    fld(
        "paketa",
        "select",
        0,
        options=[opt("basic", "Baze", "100.00"), opt("plus", "Plus", "250.00")],
    ),
    fld("ch", "checkbox", 1, price_delta="30.00"),
]


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("name", "fields", "values", "expected"), CASES, ids=[case[0] for case in CASES]
)
def test_quote_and_submit_agree_on_twenty_cases(
    ana: Client, name: str, fields: list[dict[str, Any]], values: dict[str, Any], expected: str
) -> None:
    version = make_version(fields)
    body = {"schema_version_id": version.pk, "values": values}
    quote = call(ana, "post", "/api/quote", body)
    submit = call(ana, "post", "/api/submissions", body)
    assert quote.status_code == 200
    assert submit.status_code == 200
    assert quote.json()["total"] == expected
    assert submit.json()["calculated_price"] == quote.json()["total"]


@pytest.mark.django_db
def test_client_sent_price_is_ignored(ana: Client) -> None:
    version = make_version(PACKAGE_SNAPSHOT)
    body = {
        "schema_version_id": version.pk,
        "values": {"paketa": "plus"},
        "calculated_price": "1.00",
        "total": "1.00",
        "price_breakdown": [],
    }
    response = call(ana, "post", "/api/submissions", body)
    assert response.status_code == 200
    assert response.json()["calculated_price"] == "250.00"
    stored = Submission.objects.get()
    assert str(stored.calculated_price) == "250.00"


@pytest.mark.django_db
def test_stale_schema_version_returns_409_for_quote_and_submit(ana: Client) -> None:
    old = make_version(PACKAGE_SNAPSHOT, number=1)
    make_version(PACKAGE_SNAPSHOT, number=2)
    body = {"schema_version_id": old.pk, "values": {"paketa": "plus"}}
    assert call(ana, "post", "/api/quote", body).status_code == 409
    assert call(ana, "post", "/api/submissions", body).status_code == 409
    assert Submission.objects.count() == 0


@pytest.mark.django_db
def test_quote_requires_login(db: None) -> None:
    version = make_version(PACKAGE_SNAPSHOT)
    response = call(Client(), "post", "/api/quote", {"schema_version_id": version.pk, "values": {}})
    assert response.status_code == 401


@pytest.mark.django_db
def test_user_gets_404_on_another_users_submission_for_get_and_patch(
    ana: Client, bob: Client, applicant: User, other: User
) -> None:
    version = make_version(PACKAGE_SNAPSHOT)
    created = call(
        bob,
        "post",
        "/api/submissions",
        {"schema_version_id": version.pk, "values": {"paketa": "basic"}},
    ).json()
    assert call(ana, "get", f"/api/submissions/{created['id']}").status_code == 404
    patched = call(
        ana, "patch", f"/api/submissions/{created['id']}", {"values": {"paketa": "plus"}}
    )
    assert patched.status_code == 404
    listed = call(ana, "get", "/api/submissions").json()
    assert all(row["id"] != created["id"] for row in listed)
    assert Submission.objects.get(pk=created["id"]).values == {"paketa": "basic"}


@pytest.mark.django_db
def test_owner_edit_reprices_on_pinned_version_only_while_pending(
    ana: Client, admin_client: Client
) -> None:
    version = make_version(PACKAGE_SNAPSHOT, number=1)
    created = call(
        ana,
        "post",
        "/api/submissions",
        {"schema_version_id": version.pk, "values": {"paketa": "basic"}},
    ).json()
    make_version([fld("paketa", "select", 0, options=[opt("plus", "Plus", "999.00")])], number=2)
    edited = call(ana, "patch", f"/api/submissions/{created['id']}", {"values": {"paketa": "plus"}})
    assert edited.status_code == 200
    assert edited.json()["calculated_price"] == "250.00"
    assert edited.json()["schema_version"] == 1

    reviewed = call(
        admin_client, "patch", f"/api/admin/submissions/{created['id']}", {"status": "approved"}
    )
    assert reviewed.status_code == 200
    late = call(ana, "patch", f"/api/submissions/{created['id']}", {"values": {"paketa": "basic"}})
    assert late.status_code == 409


@pytest.mark.django_db
def test_list_scope_all_is_admin_only_and_user_sees_only_own(
    ana: Client, admin_client: Client, applicant: User
) -> None:
    version = make_version(PACKAGE_SNAPSHOT)
    call(ana, "post", "/api/submissions", {"schema_version_id": version.pk, "values": {}})
    assert call(ana, "get", "/api/submissions?scope=all").status_code == 403
    assert len(call(ana, "get", "/api/submissions").json()) == 1
    assert len(call(admin_client, "get", "/api/submissions?scope=all").json()) == 1


@pytest.mark.django_db
def test_admin_list_pages_newest_first_and_limit_bounds_the_request(
    ana: Client, admin_client: Client
) -> None:
    version = make_version(PACKAGE_SNAPSHOT)
    for _ in range(3):
        call(ana, "post", "/api/submissions", {"schema_version_id": version.pk, "values": {}})
    first = call(admin_client, "get", "/api/submissions?scope=all&limit=2&offset=0").json()
    second = call(admin_client, "get", "/api/submissions?scope=all&limit=2&offset=2").json()
    assert [row["id"] for row in first] == sorted([row["id"] for row in first], reverse=True)
    assert len(first) == 2 and len(second) == 1
    assert {row["id"] for row in first}.isdisjoint({row["id"] for row in second})
    assert call(admin_client, "get", "/api/submissions?scope=all&limit=0").status_code == 422


@pytest.mark.django_db
def test_admin_notes_are_hidden_from_the_owner(ana: Client, admin_client: Client) -> None:
    version = make_version(PACKAGE_SNAPSHOT)
    created = call(
        ana, "post", "/api/submissions", {"schema_version_id": version.pk, "values": {}}
    ).json()
    call(
        admin_client, "patch", f"/api/admin/submissions/{created['id']}", {"admin_notes": "Interno"}
    )
    owner_view = call(ana, "get", f"/api/submissions/{created['id']}").json()
    admin_view = call(admin_client, "get", f"/api/submissions/{created['id']}").json()
    assert owner_view["admin_notes"] is None
    assert admin_view["admin_notes"] == "Interno"


@pytest.mark.django_db
def test_pending_to_approved_writes_audit_and_second_decision_is_409(
    ana: Client, admin_client: Client
) -> None:
    version = make_version(PACKAGE_SNAPSHOT)
    created = call(
        ana, "post", "/api/submissions", {"schema_version_id": version.pk, "values": {}}
    ).json()
    approved = call(
        admin_client, "patch", f"/api/admin/submissions/{created['id']}", {"status": "approved"}
    )
    assert approved.status_code == 200
    assert approved.json()["status"] == "approved"
    again = call(
        admin_client, "patch", f"/api/admin/submissions/{created['id']}", {"status": "rejected"}
    )
    assert again.status_code == 409
    actions = list(SystemLog.objects.values_list("action", flat=True))
    assert "submission.reviewed" in actions
    review = SystemLog.objects.get(action="submission.reviewed")
    assert review.details["status"] == {"from": "pending", "to": "approved"}


@pytest.mark.django_db
def test_admin_routes_return_403_for_applicants(ana: Client) -> None:
    version = make_version(PACKAGE_SNAPSHOT)
    created = call(
        ana, "post", "/api/submissions", {"schema_version_id": version.pk, "values": {}}
    ).json()
    assert (
        call(
            ana, "patch", f"/api/admin/submissions/{created['id']}", {"status": "approved"}
        ).status_code
        == 403
    )
    assert call(ana, "delete", f"/api/admin/submissions/{created['id']}").status_code == 403
    assert call(ana, "get", "/api/admin/logs").status_code == 403


@pytest.mark.django_db
def test_soft_delete_keeps_the_row_and_hides_it(ana: Client, admin_client: Client) -> None:
    version = make_version(PACKAGE_SNAPSHOT)
    created = call(
        ana, "post", "/api/submissions", {"schema_version_id": version.pk, "values": {}}
    ).json()
    deleted = call(admin_client, "delete", f"/api/admin/submissions/{created['id']}")
    assert deleted.status_code == 200
    row = Submission.objects.get(pk=created["id"])
    assert row.deleted_at is not None
    assert call(ana, "get", f"/api/submissions/{created['id']}").status_code == 404
    assert call(ana, "get", "/api/submissions").json() == []
    assert call(admin_client, "get", "/api/submissions?scope=all").json() == []


@pytest.mark.django_db
def test_audit_log_is_admin_only_and_records_submission_created(
    ana: Client, admin_client: Client
) -> None:
    version = make_version(PACKAGE_SNAPSHOT)
    call(ana, "post", "/api/submissions", {"schema_version_id": version.pk, "values": {}})
    logs = call(admin_client, "get", "/api/admin/logs")
    assert logs.status_code == 200
    assert any(row["action"] == "submission.created" for row in logs.json())


@pytest.mark.django_db
def test_audit_entries_cannot_be_changed_or_deleted(admin: User) -> None:
    entry = SystemLog.objects.create(actor=admin, actor_email=admin.email, category="x", action="y")
    entry.action = "changed"
    with pytest.raises(SystemLogImmutable):
        entry.save()
    with pytest.raises(SystemLogImmutable):
        SystemLog.objects.update(action="changed")
    with pytest.raises(SystemLogImmutable):
        entry.delete()
    with pytest.raises(SystemLogImmutable):
        SystemLog.objects.all().delete()


@pytest.mark.django_db
def test_user_with_audit_entries_cannot_be_hard_deleted(admin: User) -> None:
    SystemLog.objects.create(actor=admin, actor_email=admin.email, category="x", action="y")
    with pytest.raises(ProtectedError):
        admin.delete()


@pytest.mark.django_db
def test_site_settings_are_admin_only_and_persist(admin_client: Client, ana: Client) -> None:
    assert call(ana, "get", "/api/admin/site-settings").status_code == 403
    assert call(ana, "put", "/api/admin/site-settings", {"site_name": "X"}).status_code == 403
    saved = call(
        admin_client,
        "put",
        "/api/admin/site-settings",
        {"site_name": "Veridian Cover", "reference_prefix": "VC", "currency_code": "EUR"},
    )
    assert saved.status_code == 200
    assert call(admin_client, "get", "/api/admin/site-settings").json()["reference_prefix"] == "VC"
    assert SiteSettings.objects.count() == 1


@pytest.mark.django_db
def test_soft_delete_row_survives_in_database_after_list_hides_it(
    ana: Client, admin_client: Client
) -> None:
    version = make_version(PACKAGE_SNAPSHOT)
    created = call(
        ana, "post", "/api/submissions", {"schema_version_id": version.pk, "values": {}}
    ).json()
    call(admin_client, "delete", f"/api/admin/submissions/{created['id']}")
    assert Submission.objects.filter(pk=created["id"]).exists()


@pytest.mark.django_db
def test_missing_or_deleted_submission_is_404_not_500(ana: Client, admin_client: Client) -> None:
    version = make_version(PACKAGE_SNAPSHOT)
    created = call(
        ana, "post", "/api/submissions", {"schema_version_id": version.pk, "values": {}}
    ).json()
    sid = created["id"]
    assert call(admin_client, "patch", f"/api/admin/submissions/{sid}", {}).status_code == 422
    assert call(admin_client, "delete", f"/api/admin/submissions/{sid}").status_code == 200
    assert call(admin_client, "delete", f"/api/admin/submissions/{sid}").status_code == 404
    assert (
        call(
            admin_client, "patch", f"/api/admin/submissions/{sid}", {"status": "approved"}
        ).status_code
        == 404
    )
    assert call(ana, "patch", f"/api/submissions/{sid}", {"values": {}}).status_code == 404
    assert call(admin_client, "delete", "/api/admin/submissions/999999").status_code == 404
    assert (
        call(
            admin_client, "patch", "/api/admin/submissions/999999", {"status": "approved"}
        ).status_code
        == 404
    )


@pytest.mark.django_db
def test_total_above_column_limit_is_422_for_quote_and_submit(ana: Client) -> None:
    fields = [
        fld("a", "select", 0, options=[opt("v", "V", "60000000.00")]),
        fld("b", "select", 1, options=[opt("v", "V", "60000000.00")]),
    ]
    version = make_version(fields)
    body = {"schema_version_id": version.pk, "values": {"a": "v", "b": "v"}}
    assert call(ana, "post", "/api/quote", body).status_code == 422
    assert call(ana, "post", "/api/submissions", body).status_code == 422
    assert Submission.objects.count() == 0


@pytest.mark.django_db
def test_multiplier_is_stored_exactly_not_rounded_to_money(admin_client: Client) -> None:
    draft = {
        "fields": [
            {
                "label": "Paketa",
                "field_type": "select",
                "required": False,
                "options": [
                    {
                        "value": "m",
                        "label": "M",
                        "price_delta": "100.00",
                        "price_multiplier": "1.075",
                    }
                ],
            }
        ]
    }
    assert call(admin_client, "put", "/api/schema/manage", draft).status_code == 200
    assert call(admin_client, "post", "/api/schema/manage/publish").status_code == 200
    latest = SchemaVersion.objects.order_by("-number").first()
    assert latest is not None
    assert latest.snapshot[0]["options"][0]["price_multiplier"] == "1.075"


@pytest.mark.django_db
def test_state_changing_routes_refuse_requests_without_csrf(
    ana: Client, admin_client: Client
) -> None:
    version = make_version(PACKAGE_SNAPSHOT)
    created = call(
        ana, "post", "/api/submissions", {"schema_version_id": version.pk, "values": {}}
    ).json()
    sid = created["id"]
    strict_user = Client(enforce_csrf_checks=True)
    strict_user.cookies = ana.cookies
    strict_admin = Client(enforce_csrf_checks=True)
    strict_admin.cookies = admin_client.cookies
    body = json.dumps({"schema_version_id": version.pk, "values": {}})
    assert (
        strict_user.post("/api/submissions", data=body, content_type="application/json").status_code
        == 403
    )
    patch_body = json.dumps({"values": {}})
    assert (
        strict_user.patch(
            f"/api/submissions/{sid}", data=patch_body, content_type="application/json"
        ).status_code
        == 403
    )
    review_body = json.dumps({"status": "approved"})
    assert (
        strict_admin.patch(
            f"/api/admin/submissions/{sid}", data=review_body, content_type="application/json"
        ).status_code
        == 403
    )
    assert strict_admin.delete(f"/api/admin/submissions/{sid}").status_code == 403
    settings_body = json.dumps({"site_name": "X"})
    assert (
        strict_admin.put(
            "/api/admin/site-settings", data=settings_body, content_type="application/json"
        ).status_code
        == 403
    )


@pytest.mark.django_db
def test_site_settings_write_is_audited_and_validated(admin_client: Client) -> None:
    ok = call(
        admin_client,
        "put",
        "/api/admin/site-settings",
        {"site_name": "Veridian", "support_email": "info@example.com"},
    )
    assert ok.status_code == 200
    assert SystemLog.objects.filter(action="site_settings.updated").exists()
    assert (
        call(admin_client, "put", "/api/admin/site-settings", {"site_name": "x" * 121}).status_code
        == 422
    )
    assert (
        call(
            admin_client,
            "put",
            "/api/admin/site-settings",
            {"site_name": "Veridian", "support_email": "nope"},
        ).status_code
        == 422
    )
