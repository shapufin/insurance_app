from django.conf import settings
from django.conf.urls.static import static
from django.urls import URLPattern, URLResolver, path

from config.api import api

urlpatterns: list[URLPattern | URLResolver] = [
    path("api/", api.urls),
]

# Media is served by Django only in dev. Production media goes through the reverse proxy (Phase 8).
if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
