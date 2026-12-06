"""Local development: DEBUG on, SQLite, permissive to localhost only."""

import os

from .base import *
from .base import BASE_DIR

DEBUG = True
CLAIM_ADMIN_ENABLED = True

# Development-only key. Production never falls back to this value.
SECRET_KEY = "dev-only-not-a-secret"

ALLOWED_HOSTS = ["localhost", "127.0.0.1"]

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        # The Playwright run points this at its own file so it never touches the working dev data.
        "NAME": os.environ.get("APP_DEV_DB", BASE_DIR / "db.sqlite3"),
    }
}

# Vite dev server (5173) sends Origin headers through its proxy; Django must trust them for session POSTs.
CSRF_TRUSTED_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:5200",
    "http://127.0.0.1:5200",
]

# Development-only 32-byte key (urlsafe base64). Production requires its own (prod.py).
FIELD_ENCRYPTION_KEY = "ZGV2LW9ubHktZmllbGQta2V5LTAxMjM0NTY3ODlhYmM="
