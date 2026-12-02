"""Production: every secret and host comes from the environment. No fallbacks."""

import os

import dj_database_url
from django.core.exceptions import ImproperlyConfigured

from .base import *


def _required(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value:
        raise ImproperlyConfigured(f"{name} must be set in production")
    return value


DEBUG = False
CLAIM_ADMIN_ENABLED = False

SECRET_KEY = _required("SECRET_KEY")
FIELD_ENCRYPTION_KEY = _required("FIELD_ENCRYPTION_KEY")
ALLOWED_HOSTS = [h.strip() for h in _required("ALLOWED_HOSTS").split(",") if h.strip()]
CSRF_TRUSTED_ORIGINS = [
    o.strip() for o in _required("CSRF_TRUSTED_ORIGINS").split(",") if o.strip()
]

DATABASES = {"default": dj_database_url.parse(_required("DATABASE_URL"), conn_max_age=600)}

# Valid only behind a trusted TLS-terminating proxy (Phase 8 compose). Without it SECURE_SSL_REDIRECT loops.
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_SSL_REDIRECT = True
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SECURE_HSTS_SECONDS = 31536000
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True
SECURE_REFERRER_POLICY = "same-origin"
X_FRAME_OPTIONS = "DENY"

# Sends go through SmtpSettings (apps/comms), so this default is never used for mail. It exists to pass
# `check --deploy` (mail.E001 rejects locmem as default); "captured" stays the in-memory outbox.
MAILERS = {
    "default": {"BACKEND": "django.core.mail.backends.smtp.EmailBackend"},
    "captured": LOCMEM_MAILER,
}

STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage"},
}
