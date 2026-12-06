#!/bin/sh
set -eu

python manage.py migrate --noinput

if [ -n "${ADMIN_EMAIL:-}" ] && [ -n "${ADMIN_PASSWORD:-}" ]; then
  python manage.py create_admin
fi
