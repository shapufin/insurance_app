# Production Deployment & Operations Runbook

## 1. Topology Overview

The production Compose stack ([`docker-compose.yml`](../docker-compose.yml)) runs four services across two networks (`edge` and `internal`):

1. **`db` (`postgres:18-alpine`)**: persistent storage on named volume `pgdata:/var/lib/postgresql`, bound only to `internal` (never published to the host). Healthchecked with `pg_isready`.
2. **`migrate` (`backend` target, `restart: "no"`)**: one-shot job running `backend/docker/migrate-and-bootstrap.sh` as non-root user `10001:10001` after `db` is healthy. Runs `manage.py migrate --noinput` once, and invokes `manage.py create_admin` only if both `ADMIN_EMAIL` and `ADMIN_PASSWORD` are supplied.
3. **`web` (`backend` target)**: non-root (`10001:10001`), read-only root filesystem (`tmpfs: /tmp`), dropped Linux capabilities (`ALL`), running `uvicorn config.asgi:application` with `--workers ${WEB_CONCURRENCY:-3}`, `--proxy-headers`, and `--no-server-header`. Starts only after `migrate` completes (`service_completed_successfully`). Healthchecked via `GET /api/ready` (`backend/docker/healthcheck.py`).
4. **`proxy` (`proxy` target, `nginxinc/nginx-unprivileged:1.27-alpine`)**: serves the built React SPA directly from `/usr/share/nginx/html`, terminates TLS on `443:8443`, redirects HTTP `80:8080` to HTTPS (except `/healthz`), overwrites `X-Forwarded-Proto` to `https` and `X-Forwarded-For` to `$remote_addr`, and proxies `/api/` to `http://web:8000`.

## 2. Secrets & Environment Variables

Copy `.env.example` to `.env` (outside git). The Compose stack reads Django keys and database credentials from read-only files under `deploy/secrets/`; `.env` contains only their paths. Provision these files through your secret manager or a protected host-side process, then restrict host permissions so only the deployment operator can read them. Do not put secret contents in `.env`, shell history, image build args, or source control.

- `django_secret_key`, `field_encryption_key`, and `database_url` are mounted into `migrate` and `web` and read through the corresponding `*_FILE` settings. `postgres_password` is mounted into `db` and read by the official Postgres image through `POSTGRES_PASSWORD_FILE`.
- The `database_url` file must contain a PostgreSQL URL whose password matches the `postgres_password` file, for example `postgres://app:<password>@db:5432/app`.
- Set `PUBLIC_HOSTNAME` to the canonical DNS name before building. The proxy image substitutes it into both TLS server names and the HTTP-to-HTTPS redirect; the same name must be in `ALLOWED_HOSTS` and `CSRF_TRUSTED_ORIGINS`.
- `config/settings/prod.py` fails fast if any required key, host, or origin is empty. Never reuse development keys.
- `ADMIN_EMAIL` and `ADMIN_PASSWORD` are optional, one-shot bootstrap inputs for `migrate`. Remove them from `.env` after initial provisioning; thereafter create accounts through `/admin/users` or `POST /api/admin/users`.

## 3. TLS Certificates & Proxy Assumptions

- Mount operator-managed PEM files at `${TLS_CERT_DIR:-./deploy/certs}` as `tls.crt` (full chain) and `tls.key` (private key, readable by uid `101` / `nginx` unprivileged container or mode `0644`/`0440` matching group).
- **Important proxy boundary:** `prod.py` enables `SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")` and `SECURE_SSL_REDIRECT = True`. This assumes `proxy` terminates TLS directly or receives traffic only from a trusted upstream load balancer. If another reverse proxy or CDN sits in front of `proxy` and terminates TLS itself, adjust `deploy/nginx/default.conf.template` and `FORWARDED_ALLOW_IPS` explicitly before exposing to traffic; otherwise HTTPS redirect loops or untrusted `X-Forwarded-Proto` spoofing can occur.
- `web` has outbound access on its dedicated `smtp_egress` network so configured SMTP delivery works. Restrict host/cloud egress to the approved SMTP relay and DNS; `db` and `migrate` remain on the internal-only network.
- No user-upload model fields exist in v1, so production `media/` storage routing is not configured. If future features store uploaded files, attach a dedicated object store or persistent volume before enabling uploads.

## 4. Deploy, Upgrade, and Scaling

```sh
# 1. Build images and run one-shot migrations + initial admin bootstrap, then start web + proxy
docker compose up --build -d

# 2. Verify all containers and readiness
docker compose ps
curl -fsS --resolve app.example.com:443:127.0.0.1 https://app.example.com/api/ready

# 3. Safe upgrade workflow (re-runs migrate before starting updated web workers)
docker compose build
docker compose run --rm migrate
docker compose up -d --no-deps web proxy
```

To scale `web` workers or replicas:
- Tune `WEB_CONCURRENCY` per container (stay at or below `2 * CPU + 1`).
- Keep `migrate` as a standalone one-shot step before rolling `web` replicas; never move `migrate` into the `web` entrypoint.

## 5. Scheduled Maintenance (`purge_email_logs`)

`EmailLog` stores rendered applicant email bodies (PII) with a 365-day retention policy. Run on a daily host cron or scheduler:

```sh
docker compose exec -T web python manage.py purge_email_logs --days 365
```

## 6. Backup and Restore Procedure

### Create Backup

```sh
mkdir -p backups
docker compose exec -T db pg_dump -U "${POSTGRES_USER:-app}" -d "${POSTGRES_DB:-app}" -Fc > "backups/app-$(date -u +%Y%m%dT%H%M%SZ).dump"
```

### Restore Drill (Verify on Clean Volume)

```sh
docker compose stop web migrate proxy
docker compose exec -T db pg_restore -U "${POSTGRES_USER:-app}" -d "${POSTGRES_DB:-app}" --clean --if-exists < backups/app-<timestamp>.dump
docker compose run --rm migrate
docker compose up -d
```

## 7. Pre-Production Smoke Checklist (Docker Host Required)

Run the following on a Docker-capable Linux host with valid certificates and `.env` before declaring production ready:

1. `docker compose config --quiet` (validate variable substitution and schema).
2. `docker compose build` (verify multi-stage Node 24 + Python 3.14 + WeasyPrint + Nginx build).
3. `docker compose up -d` and verify `migrate` exits `0`, `db`, `web`, and `proxy` reach `healthy`.
4. Verify `/api/ready` returns `200 {"status": "ready", "database": "ok"}` over HTTPS and `/healthz` returns `200`.
5. Render a sample PDF via WeasyPrint inside `web` containing Albanian diacritics (`e`, `c`, `E`, `C` with diacritics: `ë`, `ç`, `Ë`, `Ç`) and verify no missing glyph boxes (tofu).
6. Test persistence: create a record, run `docker compose down && docker compose up -d` (without `-v`), and confirm the record survives.
7. Run a backup + restore drill against a disposable volume.
