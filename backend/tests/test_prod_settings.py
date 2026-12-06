import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

BACKEND = Path(__file__).resolve().parent.parent

REQUIRED = [
    "SECRET_KEY",
    "FIELD_ENCRYPTION_KEY",
    "ALLOWED_HOSTS",
    "CSRF_TRUSTED_ORIGINS",
    "DATABASE_URL",
]

SYNTHETIC_PROD_ENV = {
    "SECRET_KEY": "synthetic-test-secret-key-not-for-production",
    "FIELD_ENCRYPTION_KEY": "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
    "ALLOWED_HOSTS": "app.example.com",
    "CSRF_TRUSTED_ORIGINS": "https://app.example.com",
    "DATABASE_URL": "sqlite:///:memory:",
}


def test_prod_settings_refuse_to_load_without_secrets() -> None:
    env = {
        k: v
        for k, v in os.environ.items()
        if k not in REQUIRED and not any(k == f"{r}_FILE" for r in REQUIRED)
    }
    result = subprocess.run(
        [sys.executable, "-c", "import config.settings.prod"],
        cwd=BACKEND,
        env=env,
        capture_output=True,
        text=True,
        check=False,
    )
    assert result.returncode != 0
    assert "ImproperlyConfigured" in result.stderr
    assert "SECRET_KEY" in result.stderr


@pytest.mark.parametrize("missing_var", REQUIRED)
def test_prod_settings_fail_for_each_missing_required_var(missing_var: str) -> None:
    env = {
        k: v
        for k, v in os.environ.items()
        if k not in REQUIRED and not any(k == f"{r}_FILE" for r in REQUIRED)
    }
    env.update(SYNTHETIC_PROD_ENV)
    env.pop(missing_var)
    result = subprocess.run(
        [sys.executable, "-c", "import config.settings.prod"],
        cwd=BACKEND,
        env=env,
        capture_output=True,
        text=True,
        check=False,
    )
    assert result.returncode != 0
    assert "ImproperlyConfigured" in result.stderr
    assert missing_var in result.stderr


def test_prod_settings_support_secret_file_vars_and_hardening(tmp_path: Path) -> None:
    secret_file = tmp_path / "secret_key"
    enc_file = tmp_path / "enc_key"
    secret_file.write_text("file-based-synthetic-secret-key-1234567890\n", encoding="utf-8")
    enc_file.write_text("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=\n", encoding="utf-8")

    env = {
        k: v
        for k, v in os.environ.items()
        if k not in REQUIRED and not any(k == f"{r}_FILE" for r in REQUIRED)
    }
    env.update(
        {
            "SECRET_KEY_FILE": str(secret_file),
            "FIELD_ENCRYPTION_KEY_FILE": str(enc_file),
            "ALLOWED_HOSTS": "app.example.com",
            "CSRF_TRUSTED_ORIGINS": "https://app.example.com",
            "DATABASE_URL": "sqlite:///:memory:",
        }
    )
    probe = (
        "import json, config.settings.prod as p; "
        "print(json.dumps({"
        "'DEBUG': p.DEBUG, "
        "'CLAIM_ADMIN_ENABLED': p.CLAIM_ADMIN_ENABLED, "
        "'SECURE_SSL_REDIRECT': p.SECURE_SSL_REDIRECT, "
        "'SECURE_PROXY_SSL_HEADER': list(p.SECURE_PROXY_SSL_HEADER), "
        "'SECURE_REDIRECT_EXEMPT': p.SECURE_REDIRECT_EXEMPT, "
        "'CONN_HEALTH_CHECKS': p.DATABASES['default']['CONN_HEALTH_CHECKS'], "
        "'SESSION_COOKIE_HTTPONLY': p.SESSION_COOKIE_HTTPONLY, "
        "'SESSION_COOKIE_SECURE': p.SESSION_COOKIE_SECURE, "
        "'CSRF_COOKIE_SECURE': p.CSRF_COOKIE_SECURE"
        "}))"
    )
    result = subprocess.run(
        [sys.executable, "-c", probe],
        cwd=BACKEND,
        env=env,
        capture_output=True,
        text=True,
        check=False,
    )
    assert result.returncode == 0, result.stderr
    data = json.loads(result.stdout.strip())
    assert data["DEBUG"] is False
    assert data["CLAIM_ADMIN_ENABLED"] is False
    assert data["SECURE_SSL_REDIRECT"] is True
    assert data["SECURE_PROXY_SSL_HEADER"] == ["HTTP_X_FORWARDED_PROTO", "https"]
    assert data["SECURE_REDIRECT_EXEMPT"] == [r"^api/health$", r"^api/ready$"]
    assert data["CONN_HEALTH_CHECKS"] is True
    assert data["SESSION_COOKIE_HTTPONLY"] is True
    assert data["SESSION_COOKIE_SECURE"] is True
    assert data["CSRF_COOKIE_SECURE"] is True
