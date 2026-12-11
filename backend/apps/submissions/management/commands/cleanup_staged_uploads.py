from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.submissions.models import SubmissionUpload
from apps.submissions.services.private_uploads import private_storage


class Command(BaseCommand):
    help = "Delete expired unclaimed staged uploads and their private blobs."

    def handle(self, *args, **options):
        expired = SubmissionUpload.objects.filter(submission__isnull=True, expires_at__lte=timezone.now())
        count = 0
        while batch := list(expired.order_by("expires_at", "id")[:100]):
            storage = private_storage()
            for upload in batch:
                storage.delete(upload.storage_key)
                upload.delete()
                count += 1
        self.stdout.write(self.style.SUCCESS(f"Deleted {count} expired staged uploads."))
