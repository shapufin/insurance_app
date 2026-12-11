import json
from pathlib import Path

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client, override_settings

from apps.accounts.models import User
from apps.forms.models import FormSchema, SchemaVersion
from apps.submissions.models import SubmissionUpload
from apps.submissions.services import private_uploads

PASSWORD = "Upload-Test-Password-2026!"


def login_with_csrf(client: Client, email: str) -> str:
    client.get("/api/auth/csrf")
    csrf = client.cookies["csrftoken"].value
    response = client.post(
        "/api/auth/login",
        data=json.dumps({"email": email, "password": PASSWORD}),
        content_type="application/json",
        HTTP_X_CSRFTOKEN=csrf,
    )
    assert response.status_code == 200
    client.get("/api/auth/csrf")
    return client.cookies["csrftoken"].value


def make_upload_version(*, conditional: bool = False) -> SchemaVersion:
    schema = FormSchema.objects.get(key="default")
    number = (SchemaVersion.objects.filter(schema=schema).order_by("-number").values_list("number", flat=True).first() or 0) + 1
    snapshot = []
    if conditional:
        snapshot.append({
            "field_key": "needs_id",
            "label": "Needs ID",
            "field_type": "boolean",
            "required": False,
            "position": 0,
            "is_active": True,
        })
    snapshot.append({
        "field_key": "id_scan",
        "label": "Identity document",
        "field_type": "file_upload",
        "required": True,
        "position": len(snapshot),
        "is_active": True,
        "config": {"accepted_files": ".pdf,.jpg,.png"},
        "visibility_rule": {"enabled": True, "source_field_key": "needs_id", "operator": "equals", "value": "true"} if conditional else None,
    })
    return SchemaVersion.objects.create(schema=schema, number=number, snapshot=snapshot)


@pytest.mark.django_db
@override_settings(CLAMD_HOST="127.0.0.1", CLAMD_PORT=3310)
def test_clean_scanned_upload_is_bound_to_submission_and_owner_only_download(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(private_uploads, "_scan_with_clamd", lambda _source: None)
    with override_settings(PRIVATE_UPLOAD_ROOT=str(tmp_path)):
        User.objects.create_admin("admin@example.test", PASSWORD, "Admin")
        User.objects.create_user("owner@example.test", PASSWORD, full_name="Owner")
        User.objects.create_user("other@example.test", PASSWORD, full_name="Other")
        version = make_upload_version()

        owner_client = Client()
        token = login_with_csrf(owner_client, "owner@example.test")
        staged = owner_client.post(
            "/api/uploads/stage",
            data={
                "form_key": "default",
                "schema_version_id": str(version.pk),
                "field_key": "id_scan",
                "values": "{}",
                "file": SimpleUploadedFile("passport.pdf", b"%PDF-1.7\nclean", content_type="application/pdf"),
            },
            HTTP_X_CSRFTOKEN=token,
        )
        assert staged.status_code == 200, staged.content
        upload_token = staged.json()["token"]
        stored = SubmissionUpload.objects.get(token=upload_token)
        assert stored.submission_id is None
        assert Path(tmp_path, stored.storage_key).is_file()
        assert stored.content_type == "application/pdf"

        token = login_with_csrf(owner_client, "owner@example.test")
        submitted = owner_client.post(
            "/api/submissions",
            data=json.dumps({"form_key": "default", "schema_version_id": version.pk, "values": {"id_scan": upload_token}}),
            content_type="application/json",
            HTTP_X_CSRFTOKEN=token,
        )
        assert submitted.status_code == 200, submitted.content
        submission_id = submitted.json()["id"]
        stored.refresh_from_db()
        assert stored.submission_id == submission_id
        assert stored.expires_at is None
        assert "id_scan" not in submitted.json()["values"]

        detail = owner_client.get(f"/api/submissions/{submission_id}")
        assert detail.status_code == 200
        assert detail.json()["attachments"][0]["name"] == "passport.pdf"
        download = owner_client.get(f"/api/submissions/{submission_id}/attachments/{stored.pk}")
        assert download.status_code == 200
        assert download["Cache-Control"] == "private, no-store"
        assert b"".join(download.streaming_content) == b"%PDF-1.7\nclean"

        other_client = Client()
        login_with_csrf(other_client, "other@example.test")
        denied = other_client.get(f"/api/submissions/{submission_id}/attachments/{stored.pk}")
        assert denied.status_code == 404


@pytest.mark.django_db
@override_settings(PRIVATE_UPLOAD_ROOT="", CLAMD_HOST="", CLAMD_PORT=3310)
def test_upload_storage_fails_closed_when_private_storage_or_scanner_is_missing() -> None:
    assert not private_uploads.upload_policy_configured()
