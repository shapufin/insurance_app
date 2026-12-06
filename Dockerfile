# syntax=docker/dockerfile:1.7

FROM node:24.15-alpine AS frontend-builder
WORKDIR /frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.14-slim AS backend
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_LINK_MODE=copy \
    PATH="/app/.venv/bin:$PATH"

RUN apt-get update && apt-get install -y --no-install-recommends \
    libpango-1.0-0 \
    libpangoft2-1.0-0 \
    libharfbuzz0b \
    libcairo2 \
    libgdk-pixbuf-2.0-0 \
    libffi8 \
    shared-mime-info \
    fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/*

COPY --from=ghcr.io/astral-sh/uv:0.12.23 /uv /uvx /usr/local/bin/

RUN groupadd --system --gid 10001 app \
    && useradd --system --uid 10001 --gid app --home /app --no-create-home app

WORKDIR /app
COPY backend/pyproject.toml backend/uv.lock backend/.python-version ./
RUN uv sync --frozen --no-dev --no-install-project

COPY backend/ ./

# Build static manifest without persisting build-time placeholders in image ENV/layers.
RUN DJANGO_SETTINGS_MODULE=config.settings.prod \
    SECRET_KEY=build-only-ephemeral-value-not-used-at-runtime \
    FIELD_ENCRYPTION_KEY=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA= \
    ALLOWED_HOSTS=localhost \
    CSRF_TRUSTED_ORIGINS=https://localhost \
    DATABASE_URL=sqlite:///:memory: \
    python manage.py collectstatic --noinput --clear \
    && chmod 0755 /app/docker/migrate-and-bootstrap.sh \
    && chown -R app:app /app

USER app
EXPOSE 8000

HEALTHCHECK --interval=15s --timeout=5s --start-period=15s --retries=3 \
    CMD ["python", "/app/docker/healthcheck.py"]

CMD ["sh", "-c", "exec uvicorn config.asgi:application --host 0.0.0.0 --port 8000 --workers ${WEB_CONCURRENCY:-3} --proxy-headers --forwarded-allow-ips ${FORWARDED_ALLOW_IPS:-172.16.0.0/12,10.0.0.0/8,192.168.0.0/16,127.0.0.1} --no-server-header"]

FROM nginxinc/nginx-unprivileged:1.27-alpine AS proxy
ARG PUBLIC_HOSTNAME=app.example.com
COPY --from=frontend-builder /frontend/dist /usr/share/nginx/html
COPY deploy/nginx/default.conf.template /tmp/default.conf.template
RUN case "$PUBLIC_HOSTNAME" in ""|*[!A-Za-z0-9.-]*) echo "PUBLIC_HOSTNAME must be a DNS hostname" >&2; exit 1 ;; esac \
    && sed "s|__PUBLIC_HOSTNAME__|$PUBLIC_HOSTNAME|g" /tmp/default.conf.template \
       > /etc/nginx/conf.d/default.conf \
    && rm /tmp/default.conf.template

EXPOSE 8080 8443

HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
    CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/healthz"]
