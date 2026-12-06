import json
from pathlib import Path
from typing import Any

from django.core.management.base import BaseCommand, CommandError
from ninja.errors import HttpError

from apps.core.backup import restore_backup


class Command(BaseCommand):
    help = "Restore site settings, email templates, and forms/versions from a JSON backup file."

    def add_arguments(self, parser: Any) -> None:
        parser.add_argument("input", help="Input JSON backup file path.")
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Validate and report planned changes without modifying the database.",
        )

    def handle(self, *args: Any, **options: Any) -> None:
        src = Path(options["input"])
        if not src.exists():
            raise CommandError(f"Backup file not found: {src}")
        try:
            bundle = json.loads(src.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            raise CommandError(f"Invalid JSON in {src}: {exc}") from exc

        try:
            summary = restore_backup(bundle, dry_run=bool(options["dry_run"]))
        except HttpError as exc:
            raise CommandError(exc.message) from exc

        prefix = "[DRY RUN] " if summary["dry_run"] else ""
        self.stdout.write(
            self.style.SUCCESS(
                f"{prefix}forms_created={summary['forms_created']} "
                f"forms_updated={summary['forms_updated']} "
                f"versions_added={summary['versions_added']} "
                f"templates_updated={summary['templates_updated']} "
                f"settings_updated={summary['settings_updated']}"
            )
        )
        for warning in summary["warnings"]:
            self.stdout.write(self.style.WARNING(warning))
