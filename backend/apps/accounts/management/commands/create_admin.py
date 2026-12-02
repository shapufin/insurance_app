import os

from django.core.management.base import BaseCommand, CommandError

from apps.accounts.models import User


class Command(BaseCommand):
    """Seed the first admin from the environment. Never a literal password (O5, C10)."""

    help = "Creates the admin from ADMIN_EMAIL and ADMIN_PASSWORD if no active admin exists."

    def handle(self, *args, **options) -> None:
        email = os.environ.get("ADMIN_EMAIL", "").strip()
        password = os.environ.get("ADMIN_PASSWORD", "")
        if not email or not password:
            raise CommandError("ADMIN_EMAIL and ADMIN_PASSWORD must be set in the environment.")
        if User.objects.filter(role="admin", is_active=True).exists():
            self.stdout.write("An active admin already exists. Nothing done.")
            return
        User.objects.create_admin(email, password, full_name="Administrator")
        self.stdout.write("Admin created.")
