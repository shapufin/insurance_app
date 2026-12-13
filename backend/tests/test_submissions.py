import json
from typing import Any

import pytest
from django.db import connection
from django.db.models import ProtectedError
from django.test import Client
from django.utils import timezone

from apps.accounts.models import User
from apps.audit.models import SystemLog, SystemLogImmutable
from apps.comms.models import EmailLog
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


def make_version(snapshot: list[dict[str, Any]], number: int = 1, base_fee: str = "0.00") -> SchemaVersion:
    return SchemaVersion.objects.create(
        schema=FormSchema.objects.get(key="default"), number=number, snapshot=snapshot, base_fee=base_fee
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
    if name == "unknown_option_value":
        assert quote.status_code == 422
        assert submit.status_code == 422
    else:
        assert quote.status_code == 200
        assert quote.json()["total"] == expected
        assert submit.status_code == 200
        assert submit.json()["calculated_price"] == quote.json()["total"]


@pytest.mark.django_db
def test_versioned_base_fee_and_daily_rule_quote_matches_submission(ana: Client) -> None:
    version = make_version(
        [
            {
                "field_key": "travel_dates",
                "label": "Travel dates",
                "field_type": "date_range",
                "required": True,
                "position": 0,
                "is_active": True,
                "config": {"max_days": 14},
                "pricing_rule": {"mode": "per_day_flat", "amount": "2.50"},
            }
        ],
        base_fee="12.00",
    )
    body = {
        "schema_version_id": version.pk,
        "values": {"travel_dates": {"start": "2026-12-10", "end": "2026-12-11"}},
    }
    quote = call(ana, "post", "/api/quote", body)
    submitted = call(ana, "post", "/api/submissions", body)
    assert quote.status_code == submitted.status_code == 200
    assert quote.json()["total"] == submitted.json()["calculated_price"] == "17.00"
    assert [line["kind"] for line in quote.json()["breakdown"]] == ["base", "addon"]


@pytest.mark.django_db
def test_draft_quote_prices_the_live_draft_and_matches_the_published_quote(
    admin_client: Client, ana: Client
) -> None:
    created = call(
        admin_client,
        "post",
        "/api/admin/forms",
        {
            "title": "Kuota draft",
            "key": "kuota-draft",
            "fields": [
                {
                    "field_key": "travel_dates",
                    "label": "Travel dates",
                    "field_type": "date_range",
                    "required": True,
                    "config": {"max_days": 14},
                    "pricing_rule": {"mode": "per_day_flat", "amount": "2.50"},
                }
            ],
            "base_fee": "12.00",
            "pricing_version": 2,
        },
    )
    assert created.status_code == 200
    detail = created.json()
    values = {"travel_dates": {"start": "2026-12-10", "end": "2026-12-11"}}

    # The preview prices the draft itself and does not enforce required fields.
    preview = call(admin_client, "post", "/api/admin/forms/kuota-draft/draft-quote", {"values": values})
    assert preview.status_code == 200
    assert preview.json()["total"] == "17.00"
    empty = call(admin_client, "post", "/api/admin/forms/kuota-draft/draft-quote", {"values": {}})
    assert empty.status_code == 200
    assert empty.json()["total"] == "12.00"

    published = call(
        admin_client,
        "post",
        "/api/admin/forms/kuota-draft/publish",
        {"draft_revision": detail["draft_revision"], "expected_latest_version": None},
    )
    assert published.status_code == 200
    live = call(admin_client, "get", "/api/forms/kuota-draft").json()
    real = call(
        ana,
        "post",
        "/api/quote",
        {"form_key": "kuota-draft", "schema_version_id": live["schema_version_id"], "values": values},
    )
    assert real.status_code == 200
    assert real.json()["total"] == preview.json()["total"]

    # Draft pricing is admin-only, and an unknown form is a 404.
    assert call(ana, "post", "/api/admin/forms/kuota-draft/draft-quote", {"values": values}).status_code == 403
    assert call(admin_client, "post", "/api/admin/forms/nuk-ekziston/draft-quote", {"values": {}}).status_code == 404


@pytest.mark.django_db
def test_hidden_required_field_is_not_validated_or_stored(ana: Client) -> None:
    version = make_version(
        [
            {
                "field_key": "has_addon",
                "label": "Add addon",
                "field_type": "boolean",
                "position": 0,
                "is_active": True,
            },
            {
                "field_key": "addon_details",
                "label": "Addon details",
                "field_type": "text",
                "required": True,
                "position": 1,
                "is_active": True,
                "visibility_rule": {
                    "source_field_key": "has_addon",
                    "operator": "equals",
                    "value": "true",
                },
            },
        ]
    )
    response = call(
        ana,
        "post",
        "/api/submissions",
        {"schema_version_id": version.pk, "values": {"has_addon": False, "addon_details": "ignored"}},
    )
    assert response.status_code == 200
    assert "addon_details" not in response.json()["values"]


@pytest.mark.django_db
def test_inactive_required_field_is_skipped_and_unknown_option_rejected(ana: Client) -> None:
    version = make_version(
        [
            {
                "field_key": "hidden_req",
                "label": "Hidden",
                "field_type": "text",
                "required": True,
                "position": 0,
                "is_active": False,
                "price_delta": None,
                "options": [],
            },
            {
                "field_key": "tier",
                "label": "Tier",
                "field_type": "price_tier",
                "required": True,
                "position": 1,
                "is_active": True,
                "price_delta": None,
                "options": [{"value": "basic", "label": "Basic", "price_delta": "100.00"}],
            },
        ]
    )
    ok_res = call(ana, "post", "/api/submissions", {"schema_version_id": version.pk, "values": {"tier": "basic"}})
    assert ok_res.status_code == 200
    assert ok_res.json()["calculated_price"] == "100.00"

    bad_res = call(ana, "post", "/api/submissions", {"schema_version_id": version.pk, "values": {"tier": "crafted"}})
    assert bad_res.status_code == 422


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
def test_owner_list_paginates_newest_first_and_preserves_unbounded_default(
    ana: Client, bob: Client
) -> None:
    version = make_version(PACKAGE_SNAPSHOT)
    for _ in range(5):
        call(ana, "post", "/api/submissions", {"schema_version_id": version.pk, "values": {}})
    for _ in range(2):
        call(bob, "post", "/api/submissions", {"schema_version_id": version.pk, "values": {}})

    page1 = call(ana, "get", "/api/submissions?scope=own&limit=2&offset=0").json()
    page2 = call(ana, "get", "/api/submissions?scope=own&limit=2&offset=2").json()
    page3 = call(ana, "get", "/api/submissions?scope=own&limit=2&offset=4").json()
    assert len(page1) == 2 and len(page2) == 2 and len(page3) == 1
    combined_ids = [row["id"] for row in [*page1, *page2, *page3]]
    assert len(set(combined_ids)) == 5
    assert combined_ids == sorted(combined_ids, reverse=True)

    full = call(ana, "get", "/api/submissions?scope=own").json()
    assert [row["id"] for row in full] == combined_ids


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
def test_approval_email_resend_renders_current_template_without_original_log(
    admin: User, applicant: User, admin_client: Client
) -> None:
    version = make_version(PACKAGE_SNAPSHOT)
    submission = Submission.objects.create(
        schema_version=version,
        user=applicant,
        reference_code="VC-RESEND-1",
        status=Submission.Status.APPROVED,
        calculated_price="125.00",
        values={"paketa": "basic"},
    )

    response = call(
        admin_client,
        "post",
        f"/api/admin/submissions/{submission.pk}/approval-email/resend",
        {},
    )

    assert response.status_code == 200
    delivery = response.json()
    assert delivery["status"] == "captured"
    assert delivery["id"]
    assert delivery["error_message"] == ""
    log = EmailLog.objects.get(pk=delivery["id"])
    assert log.submission_id == submission.pk
    assert log.recipient_email == applicant.email
    assert log.template_key == "status_update"
    assert log.created_by_id == admin.pk
    assert "Miratuar" in log.rendered_body
    assert not EmailLog.objects.exclude(pk=log.pk).exists()
    submission.refresh_from_db()
    assert submission.status == Submission.Status.APPROVED
    assert str(submission.calculated_price) == "125.00"
    assert submission.schema_version_id == version.pk


@pytest.mark.django_db
def test_approval_email_resend_rejects_nonapproved_deleted_and_nonadmin(
    ana: Client, admin_client: Client, applicant: User
) -> None:
    version = make_version(PACKAGE_SNAPSHOT)
    pending = Submission.objects.create(
        schema_version=version,
        user=applicant,
        reference_code="VC-PENDING-RESEND",
    )
    path = f"/api/admin/submissions/{pending.pk}/approval-email/resend"
    assert call(admin_client, "post", path, {}).status_code == 409
    assert call(ana, "post", path, {}).status_code == 403
    pending.status = Submission.Status.APPROVED
    pending.deleted_at = timezone.now()
    pending.save(update_fields=["status", "deleted_at"])
    assert call(admin_client, "post", path, {}).status_code == 404
    assert Client().post(path, data="{}", content_type="application/json").status_code == 401


@pytest.mark.django_db
def test_approval_email_resend_reports_delivery_failure(
    admin_client: Client, applicant: User, monkeypatch: pytest.MonkeyPatch
) -> None:
    from apps.comms import sending

    version = make_version(PACKAGE_SNAPSHOT)
    submission = Submission.objects.create(
        schema_version=version,
        user=applicant,
        reference_code="VC-FAILED-RESEND",
        status=Submission.Status.APPROVED,
    )
    monkeypatch.setattr(sending, "_deliver", lambda *_args: (EmailLog.Status.FAILED, "smtp down"))

    response = call(
        admin_client,
        "post",
        f"/api/admin/submissions/{submission.pk}/approval-email/resend",
        {},
    )

    assert response.status_code == 200
    assert response.json()["status"] == "failed"
    assert response.json()["error_message"] == "smtp down"
    assert EmailLog.objects.get().status == EmailLog.Status.FAILED


@pytest.mark.django_db
def test_approval_email_resend_reports_sent_delivery(
    admin_client: Client, applicant: User, monkeypatch: pytest.MonkeyPatch
) -> None:
    from apps.comms import sending

    version = make_version(PACKAGE_SNAPSHOT)
    submission = Submission.objects.create(
        schema_version=version,
        user=applicant,
        reference_code="VC-SENT-RESEND",
        status=Submission.Status.APPROVED,
    )
    monkeypatch.setattr(sending, "_deliver", lambda *_args: (EmailLog.Status.SENT, ""))

    response = call(
        admin_client,
        "post",
        f"/api/admin/submissions/{submission.pk}/approval-email/resend",
        {},
    )

    assert response.status_code == 200
    assert response.json()["status"] == "sent"
    assert response.json()["error_message"] == ""
    assert EmailLog.objects.get().status == EmailLog.Status.SENT


@pytest.mark.django_db
def test_approval_email_resend_is_rate_limited(admin_client: Client, applicant: User) -> None:
    version = make_version(PACKAGE_SNAPSHOT)
    submission = Submission.objects.create(
        schema_version=version,
        user=applicant,
        reference_code="VC-RATELIMIT-RESEND",
        status=Submission.Status.APPROVED,
    )
    path = f"/api/admin/submissions/{submission.pk}/approval-email/resend"

    first = call(admin_client, "post", path, {})
    assert first.status_code == 200
    second = call(admin_client, "post", path, {})
    assert second.status_code == 429
    assert EmailLog.objects.filter(submission=submission).count() == 1


@pytest.mark.django_db
def test_approval_email_resend_failed_attempt_does_not_start_cooldown(
    admin_client: Client, applicant: User, monkeypatch: pytest.MonkeyPatch
) -> None:
    from apps.comms import sending

    version = make_version(PACKAGE_SNAPSHOT)
    submission = Submission.objects.create(
        schema_version=version,
        user=applicant,
        reference_code="VC-FAILED-NO-COOLDOWN",
        status=Submission.Status.APPROVED,
    )
    path = f"/api/admin/submissions/{submission.pk}/approval-email/resend"
    monkeypatch.setattr(sending, "_deliver", lambda *_args: (EmailLog.Status.FAILED, "smtp down"))

    first = call(admin_client, "post", path, {})
    assert first.status_code == 200
    assert first.json()["status"] == "failed"

    # The admin UI invites a retry after a failure, so FAILED rows must not
    # count toward the resend cooldown; the next successful send does.
    monkeypatch.setattr(sending, "_deliver", lambda *_args: (EmailLog.Status.SENT, ""))
    second = call(admin_client, "post", path, {})
    assert second.status_code == 200
    assert second.json()["status"] == "sent"

    third = call(admin_client, "post", path, {})
    assert third.status_code == 429
    assert EmailLog.objects.filter(submission=submission).count() == 2


@pytest.mark.django_db
def test_approval_email_resend_total_attempts_are_capped(
    admin_client: Client, applicant: User, monkeypatch: pytest.MonkeyPatch
) -> None:
    from apps.comms import sending

    version = make_version(PACKAGE_SNAPSHOT)
    submission = Submission.objects.create(
        schema_version=version,
        user=applicant,
        reference_code="VC-RESEND-CAP",
        status=Submission.Status.APPROVED,
    )
    path = f"/api/admin/submissions/{submission.pk}/approval-email/resend"
    # FAILED rows skip the cooldown but still consume an attempt slot, so a
    # stuck SMTP cannot churn EmailLog rows forever.
    monkeypatch.setattr(sending, "_deliver", lambda *_args: (EmailLog.Status.FAILED, "smtp down"))

    for _ in range(5):
        response = call(admin_client, "post", path, {})
        assert response.status_code == 200
    capped = call(admin_client, "post", path, {})
    assert capped.status_code == 409
    assert EmailLog.objects.filter(submission=submission).count() == 5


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
def test_system_log_has_index_for_latest_first_admin_page() -> None:
    assert any(
        index.fields == ["-created_at", "-id"]
        for index in SystemLog._meta.indexes
    )
    if connection.vendor == "sqlite":
        plan = SystemLog.objects.all()[:200].explain()
        assert "audit_sys_created_id_idx" in plan


@pytest.mark.django_db
def test_active_submission_lists_have_ordering_indexes() -> None:
    indexes = {index.name: index for index in Submission._meta.indexes}
    assert indexes["sub_live_created_id_idx"].fields == ["-created_at", "-id"]
    assert indexes["sub_live_user_created_idx"].fields == ["user", "-created_at", "-id"]
    assert indexes["sub_live_created_id_idx"].condition is not None
    assert indexes["sub_live_user_created_idx"].condition is not None

    if connection.vendor == "sqlite":
        admin_page = Submission.objects.filter(deleted_at__isnull=True).order_by(
            "-created_at", "-id"
        )[:101]
        own_page = Submission.objects.filter(
            deleted_at__isnull=True, user_id=1
        ).order_by("-created_at", "-id")[:101]
        assert "sub_live_created_id_idx" in admin_page.explain()
        assert "sub_live_user_created_idx" in own_page.explain()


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
        {"site_name": "App", "reference_prefix": "APP", "currency_code": "EUR"},
    )
    assert saved.status_code == 200
    assert call(admin_client, "get", "/api/admin/site-settings").json()["reference_prefix"] == "APP"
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
def test_signature_answer_allows_long_payload_while_text_keeps_cap(ana: Client) -> None:
    version = make_version([fld("nsh", "signature"), fld("shenime", "text")])
    signature = "data:image/jpeg;base64," + "A" * 20000
    ok = call(
        ana,
        "post",
        "/api/submissions",
        {"schema_version_id": version.pk, "values": {"nsh": signature, "shenime": "short"}},
    )
    assert ok.status_code == 200
    stored = Submission.objects.get().values
    assert stored["nsh"] == signature

    long_text = call(
        ana,
        "post",
        "/api/submissions",
        {
            "schema_version_id": version.pk,
            "values": {"nsh": signature, "shenime": "x" * 6000},
        },
    )
    assert long_text.status_code == 422

    long_signature = call(
        ana,
        "post",
        "/api/submissions",
        {"schema_version_id": version.pk, "values": {"nsh": "x" * 60001}},
    )
    assert long_signature.status_code == 422


@pytest.mark.django_db
def test_signature_accepts_typed_name_and_rejects_other_payloads(ana: Client) -> None:
    version = make_version([fld("nsh", "signature")])

    def body(value: str) -> dict[str, Any]:
        return {"schema_version_id": version.pk, "values": {"nsh": value}}

    typed = call(ana, "post", "/api/submissions", body("Arbër H."))
    assert typed.status_code == 200
    assert Submission.objects.get().values["nsh"] == "Arbër H."

    assert call(ana, "post", "/api/submissions", body("x" * 150)).status_code == 200
    assert call(ana, "post", "/api/submissions", body("x" * 151)).status_code == 422

    png = "data:image/png;base64," + "A" * 50000
    assert call(ana, "post", "/api/submissions", body(png)).status_code == 200
    oversized = "data:image/png;base64," + "A" * 60000
    assert call(ana, "post", "/api/submissions", body(oversized)).status_code == 422

    for bad in ("data:image/gif;base64,AAAA", "data:text/plain;base64,AAAA", "data:whatever"):
        assert call(ana, "post", "/api/submissions", body(bad)).status_code == 422


@pytest.mark.django_db
def test_list_response_omits_signature_values_but_detail_keeps_them(ana: Client) -> None:
    version = make_version([fld("nsh", "signature"), fld("emri", "text")])
    signature = "data:image/png;base64," + "A" * 500
    created = call(
        ana,
        "post",
        "/api/submissions",
        {"schema_version_id": version.pk, "values": {"nsh": signature, "emri": "Ana"}},
    )
    assert created.status_code == 200
    submission_id = created.json()["id"]

    listed = call(ana, "get", "/api/submissions").json()
    assert len(listed) == 1
    assert "data:image" not in json.dumps(listed)
    assert "nsh" not in listed[0]["values"]
    assert listed[0]["values"]["emri"] == "Ana"

    detail = call(ana, "get", f"/api/submissions/{submission_id}").json()
    assert detail["values"]["nsh"] == signature


@pytest.mark.django_db
def test_pending_edit_on_a_retired_form_is_refused_with_409(ana: Client) -> None:
    version = make_version(PACKAGE_SNAPSHOT)
    created = call(
        ana,
        "post",
        "/api/submissions",
        {"schema_version_id": version.pk, "values": {"paketa": "basic"}},
    ).json()
    schema = FormSchema.objects.get(key="default")
    schema.retired_at = timezone.now()
    schema.save(update_fields=["retired_at"])

    patched = call(
        ana, "patch", f"/api/submissions/{created['id']}", {"values": {"paketa": "plus"}}
    )
    assert patched.status_code == 409
    stored = Submission.objects.get(pk=created["id"])
    assert stored.values == {"paketa": "basic"}
    assert str(stored.calculated_price) == "100.00"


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
    assert strict_admin.post(
        f"/api/admin/submissions/{sid}/approval-email/resend",
        data="{}",
        content_type="application/json",
    ).status_code == 403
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
        {"site_name": "App", "support_email": "info@example.com"},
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
            {"site_name": "App", "support_email": "nope"},
        ).status_code
        == 422
    )


@pytest.mark.django_db
def test_consent_evidence_records_accepted_copy_locale_version_and_time(ana: Client) -> None:
    version = make_version(
        [
            {
                "field_key": "declaration",
                "label": "Policyholder declaration",
                "field_type": "consent",
                "required": True,
                "position": 0,
                "is_active": True,
                "config": {"consent_text": "I accept the policy terms."},
                "translations": {"en": {"consent_text": "I accept the policy terms in English."}},
            }
        ]
    )
    result = call(
        ana,
        "post",
        "/api/submissions",
        {"schema_version_id": version.pk, "locale": "en", "values": {"declaration": True}},
    )
    assert result.status_code == 200
    detail = ana.get(f"/api/submissions/{result.json()['id']}")
    assert detail.status_code == 200
    evidence = detail.json()["consent_evidence"]
    assert len(evidence) == 1
    assert evidence[0]["accepted_text"] == "I accept the policy terms in English."
    assert evidence[0]["locale"] == "en"
    assert evidence[0]["schema_version_id"] == version.pk
    assert evidence[0]["schema_version"] == version.number
    assert evidence[0]["accepted_at"]

    from tests.test_submission_pdf import pdf_text

    rendered_text = pdf_text(ana, result.json()["id"])
    assert "declaration" in rendered_text
    assert "I accept the policy terms in English." in rendered_text
