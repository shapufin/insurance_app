from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.db import transaction
from django.http import HttpRequest
from ninja import Router, Schema
from ninja.errors import HttpError
from pydantic import Field

from apps.accounts.access import enforce_csrf, require_admin
from apps.audit.services import record

from .services import get_settings

router = Router(tags=["core"])

SETTING_FIELDS = (
    "site_name",
    "site_tagline",
    "portal_headline",
    "portal_description",
    "support_email",
    "currency_code",
    "reference_prefix",
    "footer_note",
)


class SiteSettingsOut(Schema):
    site_name: str
    site_tagline: str
    portal_headline: str
    portal_description: str
    support_email: str
    currency_code: str
    reference_prefix: str
    footer_note: str


class SiteSettingsIn(Schema):
    # Lengths mirror the model columns, so an over-long value is a 422 here, not a 500 on Postgres.
    site_name: str = Field(min_length=1, max_length=120)
    site_tagline: str = Field(default="", max_length=200)
    portal_headline: str = Field(default="", max_length=200)
    portal_description: str = Field(default="")
    support_email: str = Field(default="", max_length=254)
    currency_code: str = Field(default="EUR", min_length=3, max_length=3)
    reference_prefix: str = Field(default="VC", min_length=1, max_length=8)
    footer_note: str = Field(default="", max_length=300)


def _out(settings) -> SiteSettingsOut:
    return SiteSettingsOut(**{name: getattr(settings, name) for name in SETTING_FIELDS})


@router.get("/health", summary="Liveness check")
def health(request):
    return {"status": "ok"}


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
    if not payload.site_name.strip():
        raise HttpError(422, "Emri i faqes është i detyrueshëm.")
    if payload.support_email:
        try:
            validate_email(payload.support_email)
        except ValidationError as exc:
            raise HttpError(422, "Email-i i mbështetjes nuk është i vlefshëm.") from exc
    incoming = payload.model_dump()
    with transaction.atomic():
        settings = get_settings()
        changed = [name for name in SETTING_FIELDS if getattr(settings, name) != incoming[name]]
        for name in changed:
            setattr(settings, name, incoming[name])
        settings.save()
        if changed:
            record(admin, "core", "site_settings.updated", {"changed": changed})
    return _out(settings)
