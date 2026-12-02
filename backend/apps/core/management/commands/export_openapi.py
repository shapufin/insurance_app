"""Write the OpenAPI schema to a file without a running server (feeds gen:api; HANDOVER 22.1 row 17)."""

import json
from pathlib import Path

from django.core.management.base import BaseCommand

from config.api import api

DEFAULT_OUT = Path(__file__).resolve().parents[5] / "frontend" / "openapi.json"


class Command(BaseCommand):
    help = "Export the API OpenAPI schema to frontend/openapi.json."

    def add_arguments(self, parser):
        parser.add_argument("--out", default=str(DEFAULT_OUT))

    def handle(self, *args, **options):
        schema = api.get_openapi_schema()
        out = Path(options["out"])
        out.write_text(json.dumps(schema, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        self.stdout.write(f"wrote {out}")
