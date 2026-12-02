"""Submission emails, run through django.tasks after the transaction commits.

Call sites use schedule_submission_emails only. The TASKS backend is a settings choice (HANDOVER 5.5).
"""

import logging
from functools import partial

from django.db import transaction
from django.tasks import task

from apps.submissions.models import Submission

from .models import EmailLog, EmailTemplate
from .sending import send_submission_template
from .services import get_smtp

logger = logging.getLogger(__name__)

EVENT_CREATED = "created"
EVENT_STATUS_CHANGED = "status_changed"


@task
def send_submission_emails(submission_id: int, event: str) -> None:
    """Takes ids only, so the arguments stay serialisable for any backend."""
    submission = Submission.objects.select_related("user").filter(pk=submission_id).first()
    if submission is None:
        return
    if event == EVENT_CREATED:
        send_submission_template(
            EmailTemplate.Key.CLIENT_CONFIRMATION,
            submission.user.email,
            EmailLog.Role.CLIENT,
            submission,
        )
        send_submission_template(
            EmailTemplate.Key.ADMIN_NOTIFICATION,
            get_smtp().admin_notify_email,
            EmailLog.Role.ADMIN,
            submission,
        )
    elif event == EVENT_STATUS_CHANGED:
        send_submission_template(
            EmailTemplate.Key.STATUS_UPDATE,
            submission.user.email,
            EmailLog.Role.CLIENT,
            submission,
        )
    else:
        logger.error("Unknown submission email event", extra={"event": event})


def _enqueue(submission_id: int, event: str) -> None:
    try:
        send_submission_emails.enqueue(submission_id, event)
    except Exception:
        # A failed enqueue must never fail the submission (HANDOVER 16.2). Ids only, no PII in logs.
        logger.exception(
            "Submission email could not be enqueued",
            extra={"submission_id": submission_id, "event": event},
        )


def schedule_submission_emails(submission_id: int, event: str) -> None:
    """Enqueues once the surrounding transaction has committed, so no email describes a rolled-back change."""
    transaction.on_commit(partial(_enqueue, submission_id, event))
