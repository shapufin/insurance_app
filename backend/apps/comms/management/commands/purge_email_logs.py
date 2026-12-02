from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.comms.models import EmailLog
from apps.comms.services import RETENTION_DAYS


class Command(BaseCommand):
    help = "Delete email log rows older than the retention window (default 365 days)."

    def add_arguments(self, parser) -> None:  # type: ignore[no-untyped-def]
        parser.add_argument("--days", type=int, default=RETENTION_DAYS)

    def handle(self, *args, **options) -> None:  # type: ignore[no-untyped-def]
        days: int = options["days"]
        cutoff = timezone.now() - timedelta(days=days)
        deleted, _ = EmailLog.objects.filter(created_at__lt=cutoff).delete()
        self.stdout.write(f"Deleted {deleted} email log rows older than {days} days.")
