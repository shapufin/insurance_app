import json
from datetime import timedelta
from typing import Any

import pytest
from django.core.management import call_command
from django.test import Client
from django.utils import timezone

from apps.accounts.models import User
from apps.audit.models import SystemLog
from apps.comms import tasks as comms_tasks
from apps.comms.crypto import SecretDecryptError, decrypt, encrypt
from apps.comms.models import EmailLog, EmailTemplate, SmtpSettings
from apps.comms.sending import send_submission_template
from apps.comms.templating import render_body_html, render_subject
from apps.submissions.models import Submission
from tests.test_submissions import PACKAGE_SNAPSHOT, PW, call, login, make_version

SMTP_PASSWORD = "Tajne-SMTP-2026"
CLOSED_PORT = 1  # nothing listens here, so the connection is refused at once


@pytest.fixture
def admin(db: None) -> User:
    return User.objects.create_admin("admin@example.com", PW, "Admin")


@pytest.fixture
def applicant(db: None) -> User:
    return User.objects.create_user("ana@example.com", PW, full_name="Ana")


@pytest.fixture
def ana(applicant: User) -> Client:
    client = Client()
    login(client, "ana@example.com")
    return client


@pytest.fixture
def bob(db: None) -> Client:
    User.objects.create_user("bob@example.com", PW, full_name="Bob")
    client = Client()
    login(client, "bob@example.com")
    return client


@pytest.fixture
def admin_client(admin: User) -> Client:
    client = Client()
    login(client, "admin@example.com")
    return client


@pytest.fixture
def configured_smtp(db: None) -> SmtpSettings:
    return SmtpSettings.objects.create(
        pk=1,
        host="127.0.0.1",
        port=CLOSED_PORT,
        security=SmtpSettings.Security.NONE,
        from_email="noreply@example.com",
        admin_notify_email="office@example.com",
        password_encrypted=encrypt(SMTP_PASSWORD),
    )


def submit(client: Client, capture: Any) -> Any:
    version = make_version(PACKAGE_SNAPSHOT)
    body = {"schema_version_id": version.pk, "values": {"paketa": "plus"}}
    with capture(execute=True):
        return call(client, "post", "/api/submissions", body)


# ---- rendering (HANDOVER 14.8) ----


def test_body_escapes_literal_text_and_values() -> None:
    rendered = render_body_html("Hi {{name}}\n<b>x</b>", {"name": "<script>alert(1)</script>"})
    assert rendered == "Hi &lt;script&gt;alert(1)&lt;/script&gt;<br>&lt;b&gt;x&lt;/b&gt;"


def test_subject_cannot_inject_headers() -> None:
    subject = render_subject("Aplikim {{ref}}", {"ref": "APP-1\r\nBcc: evil@example.com"})
    assert "\n" not in subject and "\r" not in subject


def test_unknown_placeholder_renders_empty() -> None:
    assert render_body_html("A{{missing}}B", {}) == "AB"


@pytest.mark.django_db
def test_label_with_script_renders_escaped_in_stored_email(applicant: User) -> None:
    version = make_version(PACKAGE_SNAPSHOT)
    submission = Submission.objects.create(
        schema_version=version,
        user=applicant,
        reference_code="VC-COMMS-ESCAPE",
        values={"emri": "<script>alert(1)</script>"},
    )
    EmailTemplate.objects.filter(key="status_update").update(
        body_template="Emri: {{emri}}", subject_template="Test"
    )
    log = send_submission_template("status_update", applicant.email, "client", submission)
    assert "&lt;script&gt;alert(1)&lt;/script&gt;" in log.rendered_body
    assert "<script>" not in log.rendered_body


# ---- encryption (HANDOVER 14.3) ----


def test_decrypt_round_trip() -> None:
    assert decrypt(encrypt("fjalekalimi")) == "fjalekalimi"


def test_decrypt_garbage_raises() -> None:
    with pytest.raises(SecretDecryptError):
        decrypt("not-valid-ciphertext!!")


def test_decrypt_with_other_key_raises(settings: Any) -> None:
    token = encrypt("fjalekalimi")
    settings.FIELD_ENCRYPTION_KEY = (
        "YWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWE="  # another 32-byte key
    )
    with pytest.raises(SecretDecryptError):
        decrypt(token)


# ---- submission emails ----


@pytest.mark.django_db
def test_unconfigured_smtp_yields_captured(
    ana: Client, django_capture_on_commit_callbacks: Any
) -> None:
    response = submit(ana, django_capture_on_commit_callbacks)
    assert response.status_code == 200
    log = EmailLog.objects.get(template_key="client_confirmation")
    assert log.status == EmailLog.Status.CAPTURED
    assert log.recipient_email == "ana@example.com"
    assert log.error_message == ""


@pytest.mark.django_db
def test_configured_smtp_failure_yields_failed_and_submission_saves(
    ana: Client, configured_smtp: SmtpSettings, django_capture_on_commit_callbacks: Any
) -> None:
    response = submit(ana, django_capture_on_commit_callbacks)
    assert response.status_code == 200
    assert Submission.objects.count() == 1
    log = EmailLog.objects.get(template_key="client_confirmation")
    assert log.status == EmailLog.Status.FAILED
    assert log.error_message != ""
    assert SMTP_PASSWORD not in log.error_message


@pytest.mark.django_db
def test_admin_notification_without_recipient_is_logged_failed(
    ana: Client, django_capture_on_commit_callbacks: Any
) -> None:
    submit(ana, django_capture_on_commit_callbacks)
    log = EmailLog.objects.get(template_key="admin_notification")
    assert log.status == EmailLog.Status.FAILED
    assert log.recipient_email == ""


@pytest.mark.django_db
def test_inactive_template_is_logged_failed(
    ana: Client, django_capture_on_commit_callbacks: Any
) -> None:
    EmailTemplate.objects.filter(key="client_confirmation").update(is_active=False)
    submit(ana, django_capture_on_commit_callbacks)
    log = EmailLog.objects.get(template_key="client_confirmation")
    assert log.status == EmailLog.Status.FAILED
    assert log.error_message == "Shablloni nuk është aktiv."


@pytest.mark.django_db
def test_enqueue_failure_never_fails_submission(
    ana: Client, monkeypatch: pytest.MonkeyPatch, django_capture_on_commit_callbacks: Any
) -> None:
    class BrokenTask:
        def enqueue(self, *args: Any) -> None:
            raise RuntimeError("queue down")

    monkeypatch.setattr(comms_tasks, "send_submission_emails", BrokenTask())
    response = submit(ana, django_capture_on_commit_callbacks)
    assert response.status_code == 200
    assert Submission.objects.count() == 1


@pytest.mark.django_db
def test_status_change_sends_status_update(
    admin_client: Client, ana: Client, django_capture_on_commit_callbacks: Any
) -> None:
    submit(ana, django_capture_on_commit_callbacks)
    submission = Submission.objects.get()
    with django_capture_on_commit_callbacks(execute=True):
        response = call(
            admin_client,
            "patch",
            f"/api/admin/submissions/{submission.pk}",
            {"status": "approved"},
        )
    assert response.status_code == 200
    log = EmailLog.objects.get(template_key="status_update")
    assert log.recipient_email == "ana@example.com"
    assert "Miratuar" in log.rendered_body


# ---- admin endpoints ----


@pytest.mark.django_db
def test_smtp_get_never_returns_password(admin_client: Client) -> None:
    put = call(
        admin_client,
        "put",
        "/api/admin/smtp",
        {
            "host": "smtp.example.com",
            "port": 587,
            "security": "starttls",
            "password": SMTP_PASSWORD,
        },
    )
    assert put.status_code == 200
    assert put.json()["has_password"] is True
    assert SMTP_PASSWORD not in put.content.decode()
    get = admin_client.get("/api/admin/smtp")
    assert get.json()["has_password"] is True
    assert SMTP_PASSWORD not in get.content.decode()
    entry = SystemLog.objects.get(action="smtp.updated")
    assert SMTP_PASSWORD not in json.dumps(entry.details)
    assert "password" in entry.details["changed"]


@pytest.mark.django_db
def test_smtp_put_without_password_keeps_stored_one(
    admin_client: Client, configured_smtp: SmtpSettings
) -> None:
    response = call(
        admin_client,
        "put",
        "/api/admin/smtp",
        {"host": "127.0.0.1", "port": CLOSED_PORT, "security": "none"},
    )
    assert response.status_code == 200
    configured_smtp.refresh_from_db()
    assert decrypt(configured_smtp.password_encrypted) == SMTP_PASSWORD


@pytest.mark.django_db
def test_smtp_rejects_invalid_email(admin_client: Client) -> None:
    response = call(admin_client, "put", "/api/admin/smtp", {"from_email": "not-an-email"})
    assert response.status_code == 422


@pytest.mark.django_db
def test_test_send_unconfigured_is_captured(admin_client: Client) -> None:
    response = call(admin_client, "post", "/api/admin/smtp/test")
    assert response.status_code == 200
    assert response.json()["status"] == "captured"


@pytest.mark.django_db
def test_test_send_configured_failure_is_failed(
    admin_client: Client, configured_smtp: SmtpSettings
) -> None:
    response = call(admin_client, "post", "/api/admin/smtp/test")
    assert response.status_code == 200
    assert response.json()["status"] == "failed"


@pytest.mark.django_db
def test_non_admin_is_refused_on_every_comms_route(bob: Client, applicant: User) -> None:
    log = EmailLog.objects.create(
        recipient_email="ana@example.com",
        recipient_role="client",
        template_key="status_update",
        subject="s",
        rendered_body="b",
        status="captured",
    )
    assert bob.get("/api/admin/smtp").status_code == 403
    assert call(bob, "put", "/api/admin/smtp", {"host": ""}).status_code == 403
    assert call(bob, "post", "/api/admin/smtp/test").status_code == 403
    assert bob.get("/api/admin/email-logs").status_code == 403
    assert call(bob, "post", f"/api/admin/email-logs/{log.pk}/resend").status_code == 403
    assert bob.get("/api/admin/email-templates").status_code == 403
    assert (
        call(
            bob,
            "put",
            "/api/admin/email-templates/status_update",
            {"subject_template": "x", "body_template": "y"},
        ).status_code
        == 403
    )
    assert EmailLog.objects.count() == 1


@pytest.mark.django_db
def test_anonymous_is_refused(db: None) -> None:
    assert Client().get("/api/admin/email-logs").status_code == 401


@pytest.mark.django_db
def test_resend_creates_new_log_with_stored_body(admin_client: Client) -> None:
    original = EmailLog.objects.create(
        recipient_email="ana@example.com",
        recipient_role="client",
        template_key="status_update",
        subject="Subjekt",
        rendered_body="Trupi &lt;i&gt;",
        status="failed",
    )
    response = call(admin_client, "post", f"/api/admin/email-logs/{original.pk}/resend")
    assert response.status_code == 200
    assert EmailLog.objects.count() == 2
    new = EmailLog.objects.exclude(pk=original.pk).get()
    assert new.rendered_body == "Trupi &lt;i&gt;"
    assert new.status == EmailLog.Status.CAPTURED


@pytest.mark.django_db
def test_template_update_is_audited(admin_client: Client) -> None:
    response = call(
        admin_client,
        "put",
        "/api/admin/email-templates/status_update",
        {"subject_template": "Re {{reference_code}}", "body_template": "Trupi {{status_label}}"},
    )
    assert response.status_code == 200
    assert SystemLog.objects.filter(action="template.updated").count() == 1


@pytest.mark.django_db
def test_template_put_rejects_unknown_key(admin_client: Client) -> None:
    response = call(
        admin_client,
        "put",
        "/api/admin/email-templates/nope",
        {"subject_template": "x", "body_template": "y"},
    )
    assert response.status_code == 404


@pytest.mark.django_db
def test_retention_purge_removes_only_old_rows() -> None:
    old = EmailLog.objects.create(
        recipient_email="a@example.com",
        recipient_role="client",
        template_key="x",
        subject="s",
        rendered_body="b",
        status="sent",
    )
    EmailLog.objects.create(
        recipient_email="b@example.com",
        recipient_role="client",
        template_key="x",
        subject="s",
        rendered_body="b",
        status="sent",
    )
    EmailLog.objects.filter(pk=old.pk).update(created_at=timezone.now() - timedelta(days=400))
    call_command("purge_email_logs")
    assert list(EmailLog.objects.values_list("recipient_email", flat=True)) == ["b@example.com"]
