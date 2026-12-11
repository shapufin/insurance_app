from typing import Any

from django.db import DatabaseError, connection, transaction
from django.http import HttpRequest
from ninja import Router, Schema, Status
from ninja.errors import HttpError

from apps.accounts.access import enforce_csrf, require_admin
from apps.audit.services import record
from apps.core.models import SiteSettings
from apps.submissions.services.private_uploads import upload_policy_configured

from .backup import MAX_BACKUP_BYTES, export_backup, restore_backup
from .schemas import (
    SETTING_FIELDS,
    SiteConfigOut,
    SiteSettingsIn,
    SiteSettingsOut,
    validate_reference_counter_does_not_decrease,
    validate_site_settings_data,
)
from .services import get_settings

router = Router(tags=["core"])


class BackupRestoreIn(Schema):
    bundle: dict[str, Any]
    dry_run: bool = False


class BackupRestoreOut(Schema):
    dry_run: bool
    forms_created: int
    forms_updated: int
    versions_added: int
    templates_updated: int
    settings_updated: bool
    warnings: list[str]


def _out(settings) -> SiteSettingsOut:
    return SiteSettingsOut(**{name: getattr(settings, name) for name in SETTING_FIELDS})


@router.get("/health", summary="Liveness check")
def health(request):
    return {"status": "ok"}


@router.get("/ready", response={200: dict, 503: dict}, summary="Readiness check")
def ready(request: HttpRequest):
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
    except DatabaseError:
        return Status(503, {"status": "unavailable", "database": "error"})
    return {"status": "ready", "database": "ok"}


@router.get("/admin/site-settings", response={200: SiteSettingsOut, 401: dict, 403: dict})
def get_site_settings(request: HttpRequest):
    require_admin(request)
    return _out(get_settings())


@router.put(
    "/admin/site-settings", response={200: SiteSettingsOut, 401: dict, 403: dict, 422: dict}
)
def put_site_settings(request: HttpRequest, payload: SiteSettingsIn):
    enforce_csrf(request)
    admin = require_admin(request)
    incoming = validate_site_settings_data(payload)
    with transaction.atomic():
        current = get_settings()
        settings = SiteSettings.objects.select_for_update().get(pk=current.pk)
        validate_reference_counter_does_not_decrease(settings.reference_next, incoming)
        changed = [name for name in SETTING_FIELDS if getattr(settings, name) != incoming[name]]
        for name in changed:
            setattr(settings, name, incoming[name])
        settings.save()
        if changed:
            record(admin, "core", "site_settings.updated", {"changed": changed})
    return _out(settings)


@router.get("/site-config", response=SiteConfigOut)
def get_public_site_config(request: HttpRequest):
    settings = get_settings()
    return SiteConfigOut(
        site_name=settings.site_name,
        site_tagline=settings.site_tagline,
        portal_headline=settings.portal_headline,
        portal_description=settings.portal_description,
        support_email=settings.support_email,
        brand_accent=settings.brand_accent,
        currency_symbol=settings.currency_symbol,
        currency_code=settings.currency_code,
        submissions_enabled=settings.submissions_enabled,
        maintenance_banner=settings.maintenance_banner,
        private_uploads_enabled=upload_policy_configured(),
    )


@router.get("/admin/backup/export", response={200: dict, 401: dict, 403: dict})
def admin_export_backup(request: HttpRequest):
    admin = require_admin(request)
    return export_backup(actor=admin)


@router.post(
    "/admin/backup/restore",
    response={200: BackupRestoreOut, 401: dict, 403: dict, 413: dict, 422: dict},
)
def admin_restore_backup(request: HttpRequest, payload: BackupRestoreIn):
    enforce_csrf(request)
    admin = require_admin(request)
    if len(request.body) > MAX_BACKUP_BYTES:
        raise HttpError(413, "Skedari i kopjes rezervë tejkalon madhësinë e lejuar.")
    return restore_backup(payload.bundle, actor=admin, dry_run=payload.dry_run)
