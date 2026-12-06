from typing import Any, ClassVar

from django.conf import settings
from django.core.serializers.json import DjangoJSONEncoder
from django.db import models


class SystemLogImmutable(Exception):
    """Raised on any attempt to change or remove an audit entry (D3: append-only)."""


class SystemLogQuerySet(models.QuerySet["SystemLog"]):
    # Queryset update and delete bypass Model.save() and Model.delete(), so the guard lives here too.
    def update(self, **kwargs: Any) -> int:
        raise SystemLogImmutable("Regjistrimet e auditimit nuk ndryshohen.")

    def bulk_update(self, objs: Any, fields: Any, batch_size: Any = None) -> int:
        raise SystemLogImmutable("Regjistrimet e auditimit nuk ndryshohen.")

    def delete(self) -> tuple[int, dict[str, int]]:
        raise SystemLogImmutable("Regjistrimet e auditimit nuk fshihen.")


class SystemLog(models.Model):
    """Append-only record of who did what. Users are deactivated, never deleted (PROTECT keeps the trail)."""

    class Level(models.TextChoices):
        INFO = "info", "Info"
        WARN = "warn", "Kujdes"
        ERROR = "error", "Gabim"

    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="log_entries",
    )
    actor_email = models.CharField(max_length=254, blank=True)
    category = models.CharField(max_length=40)
    level = models.CharField(max_length=5, choices=Level.choices, default=Level.INFO)
    action = models.CharField(max_length=80)
    details = models.JSONField(default=dict, encoder=DjangoJSONEncoder)
    created_at = models.DateTimeField(auto_now_add=True)

    objects: ClassVar[SystemLogQuerySet] = SystemLogQuerySet.as_manager()  # type: ignore[assignment]

    class Meta:
        ordering: ClassVar[list[str]] = ["-created_at", "-id"]
        indexes: ClassVar[list[models.Index]] = [
            models.Index(fields=["-created_at", "-id"], name="audit_sys_created_id_idx"),
        ]

    def save(self, *args: Any, **kwargs: Any) -> None:
        if not self._state.adding:
            raise SystemLogImmutable("Regjistrimet e auditimit nuk ndryshohen.")
        super().save(*args, **kwargs)

    def delete(self, *args: Any, **kwargs: Any) -> tuple[int, dict[str, int]]:
        raise SystemLogImmutable("Regjistrimet e auditimit nuk fshihen.")
