"""Fail-closed private upload storage and ClamAV scanning."""

import hashlib
import os
import socket
import struct
import uuid
from datetime import timedelta
from pathlib import PurePosixPath
from typing import BinaryIO

from django.conf import settings
from django.core.files.storage import FileSystemStorage
from django.utils import timezone
from ninja.errors import HttpError

from apps.accounts.models import User
from apps.forms.models import SchemaVersion
from apps.submissions.models import SubmissionUpload

MAX_UPLOAD_BYTES = 5 * 1024 * 1024
ALLOWED_SIGNATURES = {
    ".pdf": (b"%PDF-", "application/pdf"),
    ".jpg": (b"\xff\xd8\xff", "image/jpeg"),
    ".jpeg": (b"\xff\xd8\xff", "image/jpeg"),
    ".png": (b"\x89PNG\r\n\x1a\n", "image/png"),
}


def upload_policy_configured() -> bool:
    return bool(settings.PRIVATE_UPLOAD_ROOT and settings.CLAMD_HOST and settings.CLAMD_PORT)


def private_storage() -> FileSystemStorage:
    if not settings.PRIVATE_UPLOAD_ROOT:
        raise HttpError(503, "Private upload storage is not configured.")
    return FileSystemStorage(location=settings.PRIVATE_UPLOAD_ROOT, base_url=None)


def _scan_with_clamd(source: BinaryIO) -> None:
    if not settings.CLAMD_HOST or not settings.CLAMD_PORT:
        raise HttpError(503, "The private file scanner is not configured.")
    try:
        with socket.create_connection((settings.CLAMD_HOST, settings.CLAMD_PORT), timeout=10) as connection:
            connection.settimeout(30)
            connection.sendall(b"zINSTREAM\0")
            source.seek(0)
            while chunk := source.read(64 * 1024):
                connection.sendall(struct.pack("!I", len(chunk)) + chunk)
            connection.sendall(struct.pack("!I", 0))
            response = bytearray()
            while not response.endswith(b"\0"):
                chunk = connection.recv(1024)
                if not chunk:
                    raise OSError("ClamAV closed the scan response")
                response.extend(chunk)
    except OSError as exc:
        raise HttpError(503, "The private file scanner is unavailable; the upload was rejected.") from exc
    result = bytes(response).decode("ascii", errors="replace").strip("\0")
    if result.endswith(" FOUND"):
        raise HttpError(422, "The uploaded file did not pass the malware scan.")
    if not result.endswith(" OK"):
        raise HttpError(503, "The private file scanner returned an invalid result; the upload was rejected.")


def stage_upload(
    *,
    owner: User,
    version: SchemaVersion,
    field_key: str,
    uploaded_file,
) -> SubmissionUpload:
    size = int(getattr(uploaded_file, "size", 0))
    if size <= 0 or size > MAX_UPLOAD_BYTES:
        raise HttpError(422, "Files must be between 1 byte and 5 MB.")
    supplied_name = str(getattr(uploaded_file, "name", "upload"))
    name = PurePosixPath(supplied_name.replace("\\", "/")).name
    suffix = os.path.splitext(name)[1].lower()
    signature = ALLOWED_SIGNATURES.get(suffix)
    if signature is None:
        raise HttpError(422, "Only PDF, JPG, and PNG files are allowed.")
    uploaded_file.seek(0)
    header = uploaded_file.read(16)
    uploaded_file.seek(0)
    expected, content_type = signature
    if not header.startswith(expected):
        raise HttpError(422, "The file content does not match its filename type.")

    _scan_with_clamd(uploaded_file)
    uploaded_file.seek(0)
    digest = hashlib.sha256()
    for chunk in uploaded_file.chunks():
        digest.update(chunk)
    uploaded_file.seek(0)
    token = uuid.uuid4()
    storage_key = f"staged/{token.hex}{suffix}"
    storage = private_storage()
    try:
        saved_key = storage.save(storage_key, uploaded_file)
        return SubmissionUpload.objects.create(
            token=token,
            owner=owner,
            schema_version=version,
            field_key=field_key,
            storage_key=saved_key,
            original_name=name[:180],
            content_type=content_type,
            size_bytes=size,
            sha256=digest.hexdigest(),
            expires_at=timezone.now() + timedelta(hours=2),
        )
    except Exception:
        storage.delete(storage_key)
        raise
