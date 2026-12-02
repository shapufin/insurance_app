import os

from django.core.wsgi import get_wsgi_application

# Deployed servers default to prod. Dev uses manage.py or sets DJANGO_SETTINGS_MODULE explicitly.
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.prod")

application = get_wsgi_application()
