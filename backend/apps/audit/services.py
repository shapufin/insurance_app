from typing import Any

from apps.accounts.models import User

from .models import SystemLog


def record(
    actor: User | None,
    category: str,
    action: str,
    details: dict[str, Any] | None = None,
    level: str = SystemLog.Level.INFO,
) -> SystemLog:
    """Append one audit entry. Called in the same transaction as the change it describes."""
    return SystemLog.objects.create(
        actor=actor,
        actor_email=actor.email if actor else "",
        category=category,
        level=level,
        action=action,
        details=details or {},
    )
