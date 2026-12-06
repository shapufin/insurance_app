# DevOps and environment

last_verified: 2026-12-02
verified_by: uv sync -> installed; npm install -> 0 vulnerabilities; manage.py check --deploy with prod dummy env -> no issues

- Backend dev: `uv run python manage.py runserver 127.0.0.1:8100`. Frontend dev: `npm run dev` (port 5173).
- Port 8000 is taken on this machine by another project. Our default is 8100. Override the proxy with the VITE_API_TARGET variable if needed.
- Mockup preview: copy original mockup to a scratch folder without data/, patch the bind to 127.0.0.1, run on port 3111. Never port data/.
- Environment variables: see `.env.example`. Never commit real values. Phase 4 needs FIELD_ENCRYPTION_KEY only (32-byte urlsafe base64, encrypts the SMTP password). No EMAIL_FROM: the From address lives in SmtpSettings. dev.py carries a dev-only key; prod requires its own.
- Production check: set DJANGO_SETTINGS_MODULE=config.settings.prod with dummy values, then run `manage.py check --deploy`.
- Production container manifests: `Dockerfile` (multi-stage `frontend-builder` Node 24.15, `backend` Python 3.14-slim with pinned `uv 0.12.23`, WeasyPrint libs, non-root `app` uid `10001`, Uvicorn ASGI, and `proxy` `nginxinc/nginx-unprivileged:1.27-alpine`), `.dockerignore`, `docker-compose.yml` (`db` Postgres 18 on `pgdata:/var/lib/postgresql`, one-shot `migrate`, read-only `web`, TLS `proxy`, isolated DB network plus web SMTP egress), `deploy/secrets/` file-backed secrets, build-time canonical `PUBLIC_HOSTNAME`, and `docs/deployment.md`.
- Docker, Compose, PostgreSQL persistence/concurrency and the WeasyPrint render are implemented but runtime validation is deferred until production preparation, as requested. The Docker CLI is absent on this Windows workspace. Static config validation runs in `backend/tests/test_docker_config.py`. Before exposure, restrict `smtp_egress` at the host/cloud firewall to the approved relay and DNS, and run the deployment/backup checks in `docs/deployment.md`. WeasyPrint cannot load on Windows without GTK/Pango.
- Line endings: `*.sh` files must be LF (see .gitattributes).
