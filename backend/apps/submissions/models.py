import secrets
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
