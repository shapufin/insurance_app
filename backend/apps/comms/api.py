from datetime import datetime
from typing import Literal

from django.http import HttpRequest
from ninja import Router, Schema
from ninja.errors import HttpError
from pydantic import Field

from apps.accounts.access import enforce_csrf, require_admin

from .models import EmailLog, EmailTemplate, SmtpSettings
from .sending import resend, send_test_email
from .services import SmtpUpdate, get_smtp, update_smtp, update_template

router = Router(tags=["comms"])

MAX_LOG_ROWS = 200


class TemplateOut(Schema):
    key: str
    subject_template: str
    body_template: str
    is_active: bool
    updated_at: datetime


class TemplateIn(Schema):
    subject_template: str = Field(min_length=1, max_length=200)
    body_template: str = Field(min_length=1, max_length=5000)
    is_active: bool = True


class SmtpOut(Schema):
    """The password is never returned. has_password says only whether one is stored (HANDOVER 10)."""

    host: str
    port: int
    security: str
    username: str
    from_email: str
    admin_notify_email: str
    has_password: bool


class SmtpIn(Schema):
    host: str = Field(default="", max_length=255)
    port: int = Field(default=587, ge=1, le=65535)
    security: Literal["none", "starttls", "ssl"] = "starttls"
    username: str = Field(default="", max_length=255)
    from_email: str = Field(default="", max_length=254)
    admin_notify_email: str = Field(default="", max_length=254)
    password: str | None = Field(default=None, max_length=500)


class LogOut(Schema):
    id: int
    submission_id: int | None
    recipient_email: str
    recipient_role: str
    template_key: str
    subject: str
    rendered_body: str
    status: str
    error_message: str
    created_at: datetime


def _template_out(template: EmailTemplate) -> TemplateOut:
    return TemplateOut(
        key=template.key,
        subject_template=template.subject_template,
        body_template=template.body_template,
        is_active=template.is_active,
        updated_at=template.updated_at,
    )


def _smtp_out(smtp: SmtpSettings) -> SmtpOut:
    return SmtpOut(
        host=smtp.host,
        port=smtp.port,
        security=smtp.security,
        username=smtp.username,
        from_email=smtp.from_email,
        admin_notify_email=smtp.admin_notify_email,
        has_password=bool(smtp.password_encrypted),
    )


def _log_out(log: EmailLog) -> LogOut:
    return LogOut(
        id=log.pk,
        submission_id=log.submission_id,
        recipient_email=log.recipient_email,
        recipient_role=log.recipient_role,
        template_key=log.template_key,
        subject=log.subject,
        rendered_body=log.rendered_body,
        status=log.status,
        error_message=log.error_message,
        created_at=log.created_at,
    )


@router.get("/admin/email-templates", response={200: list[TemplateOut], 401: dict, 403: dict})
def list_templates(request: HttpRequest):
    require_admin(request)
    return [_template_out(t) for t in EmailTemplate.objects.order_by("key")]


@router.put(
    "/admin/email-templates/{key}",
    response={200: TemplateOut, 401: dict, 403: dict, 404: dict, 422: dict},
)
def put_template(request: HttpRequest, key: str, payload: TemplateIn):
    enforce_csrf(request)
    admin = require_admin(request)
    if key not in EmailTemplate.Key.values:
        raise HttpError(404, "Shablloni nuk u gjet.")
    template = update_template(
        admin, key, payload.subject_template, payload.body_template, payload.is_active
    )
    return _template_out(template)


@router.get("/admin/email-logs", response={200: list[LogOut], 401: dict, 403: dict})
def list_logs(request: HttpRequest):
    require_admin(request)
    return [_log_out(row) for row in EmailLog.objects.all()[:MAX_LOG_ROWS]]


@router.post(
    "/admin/email-logs/{log_id}/resend",
    response={200: LogOut, 401: dict, 403: dict, 404: dict},
)
def resend_log(request: HttpRequest, log_id: int):
    enforce_csrf(request)
    admin = require_admin(request)
    original = EmailLog.objects.filter(pk=log_id).first()
    if original is None:
        raise HttpError(404, "Regjistrimi nuk u gjet.")
    return _log_out(resend(admin, original))


@router.get("/admin/smtp", response={200: SmtpOut, 401: dict, 403: dict})
def get_smtp_settings(request: HttpRequest):
    require_admin(request)
    return _smtp_out(get_smtp())


@router.put("/admin/smtp", response={200: SmtpOut, 401: dict, 403: dict, 422: dict})
def put_smtp_settings(request: HttpRequest, payload: SmtpIn):
    enforce_csrf(request)
    admin = require_admin(request)
    smtp = update_smtp(
        admin,
        SmtpUpdate(
            host=payload.host,
            port=payload.port,
            security=payload.security,
            username=payload.username,
            from_email=payload.from_email,
            admin_notify_email=payload.admin_notify_email,
            password=payload.password,
        ),
    )
    return _smtp_out(smtp)


@router.post("/admin/smtp/test", response={200: LogOut, 401: dict, 403: dict})
def post_smtp_test(request: HttpRequest):
    enforce_csrf(request)
    admin = require_admin(request)
    return _log_out(send_test_email(admin))
