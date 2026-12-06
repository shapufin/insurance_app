import importlib.util
import io
import json
from pathlib import Path
from typing import Any, Self
from urllib.error import URLError

import pytest
import yaml

REPO_ROOT = Path(__file__).resolve().parents[2]


def _load_compose() -> dict[str, Any]:
    path = REPO_ROOT / "docker-compose.yml"
    assert path.exists(), "docker-compose.yml is missing"
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    assert isinstance(data, dict)
    return data


def test_dockerfile_security_and_multistage_structure() -> None:
    dockerfile = REPO_ROOT / "Dockerfile"
    assert dockerfile.exists(), "Dockerfile is missing"
    text = dockerfile.read_text(encoding="utf-8")

    for stage in ("AS frontend-builder", "AS backend", "AS proxy"):
        assert stage in text
    assert "FROM node:24.15-alpine" in text
    assert "FROM python:3.14-slim" in text
    assert "ghcr.io/astral-sh/uv:0.12.23" in text
    assert "FROM nginxinc/nginx-unprivileged:1.27-alpine" in text
    assert "ARG PUBLIC_HOSTNAME=app.example.com" in text
    assert "sed \"s|__PUBLIC_HOSTNAME__|$PUBLIC_HOSTNAME|g\"" in text
    assert "PUBLIC_HOSTNAME must be a DNS hostname" in text
    assert "npm ci" in text
    assert "npm run build" in text
    assert "uv sync --frozen --no-dev" in text
    for pkg in (
        "libpango-1.0-0",
        "libpangoft2-1.0-0",
        "libharfbuzz0b",
        "libcairo2",
        "libgdk-pixbuf-2.0-0",
        "libffi8",
        "shared-mime-info",
        "fonts-dejavu-core",
    ):
        assert pkg in text
    assert "USER app" in text
    assert "uvicorn" in text
    assert "config.asgi:application" in text
    assert "--proxy-headers" in text
    assert "--no-server-header" in text
    assert "runserver" not in text
    assert "HEALTHCHECK" in text
    assert "/app/docker/healthcheck.py" in text
    assert "change-me" not in text.lower()
    # Web container CMD must not run migrations per replica (exclude indented HEALTHCHECK CMD).
    cmd_lines = [line for line in text.splitlines() if line.startswith("CMD ")]
    assert len(cmd_lines) == 1
    assert "migrate" not in cmd_lines[0]


def test_dockerignore_excludes_sensitive_and_dev_artifacts() -> None:
    dockerignore = REPO_ROOT / ".dockerignore"
    assert dockerignore.exists(), ".dockerignore is missing"
    entries = {
        line.strip()
        for line in dockerignore.read_text(encoding="utf-8").splitlines()
        if line.strip() and not line.strip().startswith("#")
    }
    for required in (
        ".env",
        ".git",
        "*.sqlite3",
        "frontend/node_modules",
        "backend/.venv",
        "deploy/secrets/",
    ):
        assert required in entries


def test_compose_production_topology_and_hardening() -> None:
    compose = _load_compose()
    services = compose["services"]
    assert set(services.keys()) == {"db", "migrate", "web", "proxy"}

    db = services["db"]
    assert db["image"].startswith("postgres:18")
    assert "ports" not in db
    assert "pgdata:/var/lib/postgresql" in db["volumes"]
    assert "pg_isready" in " ".join(db["healthcheck"]["test"])
    assert db["environment"]["POSTGRES_PASSWORD_FILE"] == "/run/secrets/postgres_password"
    assert "postgres_password" in db["secrets"]
    assert db["networks"] == ["internal"]

    migrate = services["migrate"]
    assert migrate["restart"] == "no"
    assert migrate["depends_on"]["db"]["condition"] == "service_healthy"
    assert migrate["command"] == ["/app/docker/migrate-and-bootstrap.sh"]
    assert migrate["user"] == "10001:10001"
    assert migrate["read_only"] is True
    assert "ALL" in migrate["cap_drop"]
    assert "no-new-privileges:true" in migrate["security_opt"]
    assert migrate["networks"] == ["internal"]

    web = services["web"]
    assert web["restart"] == "unless-stopped"
    assert web["depends_on"]["db"]["condition"] == "service_healthy"
    assert web["depends_on"]["migrate"]["condition"] == "service_completed_successfully"
    assert "ports" not in web
    assert web["user"] == "10001:10001"
    assert web["read_only"] is True
    assert "ALL" in web["cap_drop"]
    assert "no-new-privileges:true" in web["security_opt"]
    assert "healthcheck.py" in " ".join(web["healthcheck"]["test"])
    assert set(web["networks"]) == {"internal", "smtp_egress"}
    assert web["environment"]["SECRET_KEY_FILE"] == "/run/secrets/django_secret_key"
    assert web["environment"]["FIELD_ENCRYPTION_KEY_FILE"] == "/run/secrets/field_encryption_key"
    assert web["environment"]["DATABASE_URL_FILE"] == "/run/secrets/database_url"
    assert {"django_secret_key", "field_encryption_key", "database_url"}.issubset(
        set(web["secrets"])
    )
    for key in ("ALLOWED_HOSTS", "CSRF_TRUSTED_ORIGINS"):
        assert ":?" in web["environment"][key]

    proxy = services["proxy"]
    assert proxy["restart"] == "unless-stopped"
    assert proxy["depends_on"]["web"]["condition"] == "service_healthy"
    assert set(proxy["ports"]) == {"80:8080", "443:8443"}
    assert proxy["read_only"] is True
    assert "ALL" in proxy["cap_drop"]
    assert "no-new-privileges:true" in proxy["security_opt"]
    assert any(":ro" in str(v) for v in proxy["volumes"])
    assert "/healthz" in " ".join(proxy["healthcheck"]["test"])
    assert set(proxy["networks"]) == {"edge", "internal"}
    assert proxy["build"]["args"]["PUBLIC_HOSTNAME"] == "${PUBLIC_HOSTNAME:?PUBLIC_HOSTNAME must be set}"

    assert compose["networks"]["internal"]["internal"] is True
    assert compose["networks"]["smtp_egress"].get("internal", False) is False
    assert "smtp_egress" not in db["networks"]
    assert "smtp_egress" not in migrate["networks"]
    assert {"django_secret_key", "field_encryption_key", "database_url", "postgres_password"}.issubset(
        set(compose["secrets"])
    )
    assert "pgdata" in compose["volumes"]


def test_nginx_config_enforces_tls_and_safe_proxy_headers() -> None:
    conf = REPO_ROOT / "deploy" / "nginx" / "default.conf.template"
    assert conf.exists(), "deploy/nginx/default.conf.template is missing"
    text = conf.read_text(encoding="utf-8")

    assert "listen 8080;" in text
    assert "location = /healthz" in text
    assert "server_name __PUBLIC_HOSTNAME__;" in text
    assert "return 301 https://__PUBLIC_HOSTNAME__$request_uri;" in text
    assert "return 301 https://$host$request_uri;" not in text
    assert "listen 8443 ssl;" in text
    assert "ssl_protocols TLSv1.2 TLSv1.3;" in text
    assert "server_tokens off;" in text
    assert "proxy_set_header X-Forwarded-Proto https;" in text
    assert "$http_x_forwarded_proto" not in text
    assert "proxy_pass http://web:8000;" in text
    assert "try_files $uri /index.html;" in text


def test_migrate_script_uses_lf_and_has_no_literal_secrets() -> None:
    script = REPO_ROOT / "backend" / "docker" / "migrate-and-bootstrap.sh"
    assert script.exists(), "backend/docker/migrate-and-bootstrap.sh is missing"
    raw = script.read_bytes()
    assert b"\r\n" not in raw
    text = raw.decode("utf-8")
    assert text.startswith("#!/bin/sh\n")
    assert "manage.py migrate --noinput" in text
    assert "manage.py create_admin" in text
    assert "ADMIN_EMAIL" in text
    assert "ADMIN_PASSWORD" in text
    assert "change-me" not in text.lower()


def test_healthcheck_script_checks_ready_endpoint(monkeypatch: pytest.MonkeyPatch) -> None:
    script = REPO_ROOT / "backend" / "docker" / "healthcheck.py"
    assert script.exists(), "backend/docker/healthcheck.py is missing"
    spec = importlib.util.spec_from_file_location("app_docker_healthcheck", script)
    assert spec is not None and spec.loader is not None
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)

    seen_headers: dict[str, str] = {}

    class DummyResp(io.BytesIO):
        status = 200

        def __enter__(self) -> Self:
            return self

        def __exit__(self, *args: object) -> None:
            return None

    def ok_urlopen(req: Any, timeout: float = 3.0) -> DummyResp:
        seen_headers.update(dict(req.header_items()))
        return DummyResp(json.dumps({"status": "ready", "database": "ok"}).encode("utf-8"))

    monkeypatch.setenv("ALLOWED_HOSTS", "app.app.example.com,localhost")
    monkeypatch.setattr(mod.urllib.request, "urlopen", ok_urlopen)
    assert mod.main() == 0
    assert seen_headers.get("Host") == "app.app.example.com"
    assert seen_headers.get("X-forwarded-proto") == "https"

    def fail_urlopen(req: Any, timeout: float = 3.0) -> DummyResp:
        raise URLError("connection refused")

    monkeypatch.setattr(mod.urllib.request, "urlopen", fail_urlopen)
    assert mod.main() == 1


def test_env_example_uses_secret_file_paths_without_values() -> None:
    env_example = REPO_ROOT / ".env.example"
    assert env_example.exists()
    parsed: dict[str, str] = {}
    for line in env_example.read_text(encoding="utf-8").splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("#") or "=" not in stripped:
            continue
        key, value = stripped.split("=", 1)
        parsed[key.strip()] = value.strip()

    assert parsed.get("ADMIN_PASSWORD") == ""
    for secret_key in ("SECRET_KEY", "FIELD_ENCRYPTION_KEY", "DATABASE_URL", "POSTGRES_PASSWORD"):
        assert secret_key not in parsed, f"Secret value {secret_key} must not appear in .env.example"
    for path_key in (
        "SECRET_KEY_FILE",
        "FIELD_ENCRYPTION_KEY_FILE",
        "DATABASE_URL_FILE",
        "POSTGRES_PASSWORD_FILE",
    ):
        assert path_key in parsed
        assert parsed[path_key]
    assert parsed["PUBLIC_HOSTNAME"] == "app.example.com"
    for non_secret in (
        "PUBLIC_HOSTNAME",
        "ALLOWED_HOSTS",
        "CSRF_TRUSTED_ORIGINS",
        "WEB_CONCURRENCY",
    ):
        assert non_secret in parsed
