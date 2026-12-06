import json
from pathlib import Path
from typing import Any

from django.core.management.base import BaseCommand

from apps.core.backup import export_backup


class Command(BaseCommand):
    help = "Export site settings, email templates, and forms/versions to a JSON backup file."

    def add_arguments(self, parser: Any) -> None:
        parser.add_argument("--output", "-o", required=True, help="Output JSON file path.")

    def handle(self, *args: Any, **options: Any) -> None:
        bundle = export_backup()
        dest = Path(options["output"])
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(json.dumps(bundle, indent=2, ensure_ascii=False), encoding="utf-8")
        self.stdout.write(
            self.style.SUCCESS(
                f"Exported {len(bundle['forms'])} form(s) and {len(bundle['email_templates'])} template(s) to {dest}."
            )
        )
