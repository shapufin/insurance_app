import secrets
import uuid
from decimal import Decimal
from typing import ClassVar

from django.conf import settings
from django.core.serializers.json import DjangoJSONEncoder
from django.db import models

from apps.forms.models import SchemaVersion


def default_reference_code() -> str:
    return f"APP-{secrets.token_hex(4).upper()}"


class Submission(models.Model):
    """An applicant's answers, pinned to the exact version they were given (D1).

    The price is calculated on the server only (O1, HANDOVER 9.2). Values stay in JSONB (D9).
    Soft delete only (D3): deleted_at is set and the row stays.
    """

    class Status(models.TextChoices):
        PENDING = "pending", "Në pritje"
        APPROVED = "approved", "Miratuar"
        REJECTED = "rejected", "Refuzuar"

    schema_version = models.ForeignKey(
        SchemaVersion, on_delete=models.PROTECT, related_name="submissions"
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="submissions"
    )
    reference_code = models.CharField(max_length=20, unique=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING)
    calculated_price = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    price_breakdown = models.JSONField(default=list, encoder=DjangoJSONEncoder)
    values = models.JSONField(default=dict)
    consent_evidence = models.JSONField(default=list, encoder=DjangoJSONEncoder)
    admin_notes = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    deleted_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering: ClassVar[list[str]] = ["-created_at", "-id"]
        indexes: ClassVar[list[models.Index]] = [
            models.Index(
                fields=["-created_at", "-id"],
                condition=models.Q(deleted_at__isnull=True),
                name="sub_live_created_id_idx",
            ),
            models.Index(
                fields=["user", "-created_at", "-id"],
                condition=models.Q(deleted_at__isnull=True),
                name="sub_live_user_created_idx",
            ),
        ]
        constraints: ClassVar[list[models.BaseConstraint]] = [
            models.CheckConstraint(
                condition=~models.Q(reference_code=""),
                name="submission_reference_not_empty",
            ),
        ]


class SubmissionUpload(models.Model):
    """Scanned private file staged for a pinned form version, then retained with its submission."""

    token = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="staged_uploads")
    schema_version = models.ForeignKey(SchemaVersion, on_delete=models.PROTECT, related_name="uploads")
    submission = models.ForeignKey(
        Submission, on_delete=models.PROTECT, null=True, blank=True, related_name="uploads"
    )
    field_key = models.CharField(max_length=40)
    storage_key = models.CharField(max_length=255, unique=True)
    original_name = models.CharField(max_length=180)
    content_type = models.CharField(max_length=80)
    size_bytes = models.PositiveIntegerField()
    sha256 = models.CharField(max_length=64)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField(null=True, blank=True, db_index=True)

    class Meta:
        ordering: ClassVar[list[str]] = ["created_at", "id"]
