"""Sends one email and always writes an EmailLog. Nothing in here raises to the caller.

Without a configured SMTP host the message is captured (MAILERS alias "captured"), never sent (HANDOVER 16.2).
With a host, the SMTP connection is built per send from SmtpSettings (O7). Failures become status "failed".
"""

from django.core.mail import EmailMessage, mailers
from django.core.mail.backends.smtp import (
    EmailBackend as SmtpBackend,
)  # per-send, built from SmtpSettings (O7)

from apps.accounts.models import User
from apps.submissions.models import Submission

from .crypto import decrypt
from .models import EmailLog, EmailTemplate, SmtpSettings
from .services import get_smtp, smtp_is_configured
from .templating import as_text, render_body_html, render_subject

SMTP_TIMEOUT_SECONDS = 10
ERROR_MAX_LENGTH = 500


def _deliver(smtp: SmtpSettings, recipient: str, subject: str, body_html: str) -> tuple[str, str]:
    """Returns (status, error_message). Never raises."""
    if not recipient:
        return EmailLog.Status.FAILED, "Nuk ka adresë marrësi."
    message = EmailMessage(
        subject=subject,
        body=body_html,
        from_email=smtp.from_email or None,
        to=[recipient],
    )
    message.content_subtype = "html"

    if not smtp_is_configured(smtp):
        try:
            mailers["captured"].send_messages([message])
        except Exception as exc:  # noqa: BLE001 - a send never raises into the caller
            return EmailLog.Status.FAILED, str(exc)[:ERROR_MAX_LENGTH]
        return EmailLog.Status.CAPTURED, ""

    if not smtp.from_email:
        return EmailLog.Status.FAILED, "Mungon adresa e dërguesit."
    try:
        password = decrypt(smtp.password_encrypted) if smtp.password_encrypted else ""
        with SmtpBackend(
            host=smtp.host,
            port=smtp.port,
            username=smtp.username,
            password=password,
            use_tls=smtp.security == SmtpSettings.Security.STARTTLS,
            use_ssl=smtp.security == SmtpSettings.Security.SSL,
            timeout=SMTP_TIMEOUT_SECONDS,
        ) as connection:
            connection.send_messages([message])
    except Exception as exc:  # noqa: BLE001 - any SMTP or decrypt failure is logged, never raised
        return EmailLog.Status.FAILED, str(exc)[:ERROR_MAX_LENGTH]
    return EmailLog.Status.SENT, ""


def send_logged(
    *,
    recipient_email: str,
    recipient_role: str,
    template_key: str,
    subject: str,
    body_html: str,
    log_body_html: str | None = None,
    submission: Submission | None = None,
    created_by: User | None = None,
) -> EmailLog:
    status, error = _deliver(get_smtp(), recipient_email, subject, body_html)
    return EmailLog.objects.create(
        submission=submission,
        recipient_email=recipient_email,
        recipient_role=recipient_role,
        template_key=template_key,
        subject=subject,
        rendered_body=log_body_html if log_body_html is not None else body_html,
        status=status,
        error_message=error,
        created_by=created_by,
    )


def submission_variables(submission: Submission) -> dict[str, str]:
    """Every submitted value, plus reserved keys that always win over a field with the same key."""
    variables = {key: as_text(value) for key, value in submission.values.items()}
    variables.update(
        {
            "reference_code": submission.reference_code,
            "status": submission.status,
            "status_label": submission.get_status_display(),
            "total": str(submission.calculated_price),
            "applicant_email": submission.user.email,
        }
    )
    return variables


def send_submission_template(
    template_key: str,
    recipient_email: str,
    recipient_role: str,
    submission: Submission,
    *,
    created_by: User | None = None,
) -> EmailLog:
    template = EmailTemplate.objects.filter(key=template_key).first()
    if template is None or not template.is_active:
        return EmailLog.objects.create(
            submission=submission,
            recipient_email=recipient_email,
            recipient_role=recipient_role,
            template_key=template_key,
            subject="",
            rendered_body="",
            status=EmailLog.Status.FAILED,
            error_message="Shablloni nuk është aktiv.",
            created_by=created_by,
        )
    variables = submission_variables(submission)
    return send_logged(
        recipient_email=recipient_email,
        recipient_role=recipient_role,
        template_key=template_key,
        subject=render_subject(template.subject_template, variables),
        body_html=render_body_html(template.body_template, variables),
        submission=submission,
        created_by=created_by,
    )


def send_test_email(admin: User) -> EmailLog:
    return send_logged(
        recipient_email=admin.email,
        recipient_role=EmailLog.Role.ADMIN,
        template_key="smtp_test",
        subject="Provë e dërgimit të emailit",
        body_html=render_body_html("Ky është një email provë nga App.", {}),
        created_by=admin,
    )


def resend(admin: User, original: EmailLog) -> EmailLog:
    """Sends the stored rendered body again. The new row is the audit trail for the resend."""
    return send_logged(
        recipient_email=original.recipient_email,
        recipient_role=original.recipient_role,
        template_key=original.template_key,
        subject=original.subject,
        body_html=original.rendered_body,
        submission=original.submission,
        created_by=admin,
    )
