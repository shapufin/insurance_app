from datetime import datetime
from typing import Any

from django.http import HttpRequest
from ninja import Router, Schema

from apps.accounts.access import require_admin

from .models import SystemLog

router = Router(tags=["audit"])

MAX_LOG_ROWS = 200


class LogOut(Schema):
    id: int
    actor_email: str
    category: str
    level: str
    action: str
    details: dict[str, Any]
    created_at: datetime


@router.get("/admin/logs", response=list[LogOut])
def admin_logs(request: HttpRequest):
    require_admin(request)
    rows = SystemLog.objects.all()[:MAX_LOG_ROWS]
    return [
        LogOut(
            id=row.pk,
            actor_email=row.actor_email,
            category=row.category,
            level=row.level,
            action=row.action,
            details=row.details,
            created_at=row.created_at,
        )
        for row in rows
    ]
