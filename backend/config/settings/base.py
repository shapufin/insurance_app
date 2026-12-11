"""Shared settings. Environment-specific values live in dev.py and prod.py."""

import os
from datetime import timedelta
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent.parent

INSTALLED_APPS = [
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "axes",
    "apps.accounts",
    "apps.forms",
    "apps.submissions",
    "apps.audit",
    "apps.comms",
    "apps.core",
    "apps.ai",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "axes.middleware.AxesMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

# D5: EUR market, Albania time zone (observes DST, so USE_TZ is required).
LANGUAGE_CODE = "sq"
TIME_ZONE = "Europe/Tirane"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"

MEDIA_URL = "media/"
MEDIA_ROOT = BASE_DIR / "media"
PRIVATE_UPLOAD_ROOT = os.environ.get("PRIVATE_UPLOAD_ROOT", "")
CLAMD_HOST = os.environ.get("CLAMD_HOST", "")
CLAMD_PORT = int(os.environ.get("CLAMD_PORT", "3310"))
DATA_UPLOAD_MAX_MEMORY_SIZE = 6 * 1024 * 1024
FILE_UPLOAD_MAX_MEMORY_SIZE = 1024 * 1024

# Argon2 first (Phase 1 relies on it); PBKDF2 stays as a fallback for reading old hashes.
PASSWORD_HASHERS = [
    "django.contrib.auth.hashers.Argon2PasswordHasher",
    "django.contrib.auth.hashers.PBKDF2PasswordHasher",
]

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# ---- accounts (Phase 1) ----
AUTH_USER_MODEL = "accounts.User"

# AxesStandaloneBackend must come first (django-axes 9 docs). It raises when a user or IP is locked.
AUTHENTICATION_BACKENDS = [
    "axes.backends.AxesStandaloneBackend",
    "django.contrib.auth.backends.ModelBackend",
]

# Lock for the same username AND IP; 15 minute cool-off (HANDOVER 14.2).
AXES_FAILURE_LIMIT = 6  # measured: with 5 the 5th attempt already returned 429; 6 gives five 401s then 429 (HANDOVER 14.2)
AXES_COOLOFF_TIME = timedelta(minutes=15)
AXES_LOCKOUT_PARAMETERS = [["username", "ip_address"]]
AXES_HTTP_RESPONSE_CODE = 429
AXES_USERNAME_FORM_FIELD = "email"  # axes reads credentials["email"]; login passes email=... too
AXES_RESET_ON_SUCCESS = True

# First-run admin claim. Dev only; prod sets this False and seeds via create_admin (O5).
CLAIM_ADMIN_ENABLED = False

# ---- comms (Phase 4) ----
# django.tasks: call sites enqueue through apps.comms.tasks only. Swapping the backend is a settings change (HANDOVER 5.5).
TASKS = {"default": {"BACKEND": "django.tasks.backends.immediate.ImmediateBackend"}}

# MAILERS replaces EMAIL_BACKEND (HANDOVER 5.5). "captured" is the in-memory outbox used when SMTP is not configured.
# A configured SMTP host builds its connection per send from SmtpSettings (O7), so it is not listed here.
LOCMEM_MAILER = {"BACKEND": "django.core.mail.backends.locmem.EmailBackend"}
MAILERS = {
    "default": LOCMEM_MAILER,
    "captured": LOCMEM_MAILER,
}  # "default" is required by Django (mail.W001)

# ---- ai (Stage 1 Task 2) ----
# The model key comes only from the server environment and is never exposed in a response.
AI_MODEL_API_KEY = os.environ.get("AI_MODEL_API_KEY", "")
AI_MODEL_BASE_URL = os.environ.get("AI_MODEL_BASE_URL", "https://api.openai.com/v1")
AI_MODEL_NAME = os.environ.get("AI_MODEL_NAME", "gpt-4o-mini")
AI_MODEL_TIMEOUT = 30
