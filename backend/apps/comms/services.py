"""Reads and writes for templates and SMTP settings. Every write is audited in the same transaction (D3).

The SMTP password is never written to the audit log: only the names of the fields that changed.
"""

from dataclasses import dataclass
from typing import Any

from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.db import transaction
from ninja.errors import HttpError

from apps.accounts.models import User
from apps.audit.services import record

from .crypto import encrypt
from .models import EmailTemplate, SmtpSettings

RETENTION_DAYS = 365
INVALID_EMAIL_MESSAGE = "Adresa e emailit nuk është e vlefshme."
TEMPLATE_NOT_FOUND = "Shablloni nuk u gjet."
MAX_SUBJECT = 200
MAX_BODY = 5000


@dataclass(frozen=True)
class SmtpUpdate:
    host: str
    port: int
    security: str
    username: str
    from_email: str
    admin_notify_email: str
    password: str | None  # None keeps the stored password; "" clears it


def get_smtp() -> SmtpSettings:
    settings, _ = SmtpSettings.objects.get_or_create(pk=1)
    return settings


def smtp_is_configured(smtp: SmtpSettings) -> bool:
    return bool(smtp.host.strip())


def get_template(key: str) -> EmailTemplate:
    template = EmailTemplate.objects.filter(key=key).first()
    if template is None:
        raise HttpError(404, TEMPLATE_NOT_FOUND)
    return template


def _check_email(value: str) -> str:
    if not value:
        return ""
    try:
        validate_email(value)
    except ValidationError as exc:
        raise HttpError(422, INVALID_EMAIL_MESSAGE) from exc
    return value


def update_smtp(admin: User, data: SmtpUpdate) -> SmtpSettings:
    from_email = _check_email(data.from_email.strip())
    admin_notify = _check_email(data.admin_notify_email.strip())
    with transaction.atomic():
        smtp = SmtpSettings.objects.select_for_update().get(pk=get_smtp().pk)
        changed: list[str] = []
        updates: dict[str, Any] = {
            "host": data.host.strip(),
            "port": data.port,
            "security": data.security,
            "username": data.username.strip(),
            "from_email": from_email,
            "admin_notify_email": admin_notify,
        }
        for name, value in updates.items():
            if getattr(smtp, name) != value:
                setattr(smtp, name, value)
                changed.append(name)
        if data.password is not None:
            smtp.password_encrypted = encrypt(data.password) if data.password else ""
            changed.append("password")
        smtp.save()
        record(admin, "comms", "smtp.updated", {"changed": changed})
    return smtp


def update_template(
    admin: User, key: str, subject_template: str, body_template: str, is_active: bool
) -> EmailTemplate:
    if len(subject_template) > MAX_SUBJECT or len(body_template) > MAX_BODY:
        raise HttpError(422, "Teksti i shablloni është shumë i gjatë.")
    with transaction.atomic():
        template = EmailTemplate.objects.select_for_update().filter(key=key).first()
        if template is None:
            raise HttpError(404, TEMPLATE_NOT_FOUND)
        template.subject_template = subject_template
        template.body_template = body_template
        template.is_active = is_active
        template.save()
        record(admin, "comms", "template.updated", {"key": key, "is_active": is_active})
    return template
