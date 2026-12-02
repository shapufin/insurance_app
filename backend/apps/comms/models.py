from typing import ClassVar

from django.conf import settings
from django.db import models

from apps.submissions.models import Submission


class EmailTemplate(models.Model):
    """One editable template per event. Placeholders are {{field_key}}; values are escaped at render time (HANDOVER 14.8)."""

    class Key(models.TextChoices):
        CLIENT_CONFIRMATION = "client_confirmation", "Konfirmimi për klientin"
        ADMIN_NOTIFICATION = "admin_notification", "Njoftimi për administratorin"
        STATUS_UPDATE = "status_update", "Ndryshimi i statusit"

    key = models.CharField(max_length=40, unique=True, choices=Key.choices)
    subject_template = models.CharField(max_length=200)
    body_template = models.TextField()
    is_active = models.BooleanField(default=True)
    updated_at = models.DateTimeField(auto_now=True)


class SmtpSettings(models.Model):
    """Singleton (pk=1). Read and written only through apps/comms/services.py.

    The password is stored encrypted (AES-GCM, FIELD_ENCRYPTION_KEY) and is never returned by the API.
    from_email is the single source of the From address (O7).
    """

    class Security(models.TextChoices):
        NONE = "none", "Pa enkriptim"
        STARTTLS = "starttls", "STARTTLS"
        SSL = "ssl", "SSL"

    host = models.CharField(max_length=255, blank=True, default="")
    port = models.PositiveIntegerField(default=587)
    security = models.CharField(max_length=10, choices=Security.choices, default=Security.STARTTLS)
    username = models.CharField(max_length=255, blank=True, default="")
    password_encrypted = models.TextField(blank=True, default="")
    from_email = models.EmailField(blank=True, default="")
    admin_notify_email = models.EmailField(blank=True, default="")

    def save(self, *args: object, **kwargs: object) -> None:
        self.pk = 1
        super().save(*args, **kwargs)  # type: ignore[arg-type]


class EmailLog(models.Model):
    """Every attempted email, whatever happened to it. Holds applicant PII: admin-only (HANDOVER 10).

    Retention: 365 days, then `manage.py purge_email_logs` removes rows (D3).
    """

    class Status(models.TextChoices):
        SENT = "sent", "Dërguar"
        CAPTURED = "captured", "Kapur (SMTP i pakonfiguruar)"
        FAILED = "failed", "Dështoi"

    class Role(models.TextChoices):
        CLIENT = "client", "Klienti"
        ADMIN = "admin", "Administratori"

    submission = models.ForeignKey(
        Submission, on_delete=models.SET_NULL, null=True, blank=True, related_name="email_logs"
    )
    recipient_email = models.EmailField(blank=True, default="")
    recipient_role = models.CharField(max_length=10, choices=Role.choices)
    template_key = models.CharField(max_length=40)
    subject = models.CharField(max_length=300)
    rendered_body = models.TextField()
    status = models.CharField(max_length=10, choices=Status.choices)
    error_message = models.TextField(blank=True, default="")
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering: ClassVar[list[str]] = ["-created_at", "-id"]
