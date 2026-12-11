import re
from typing import Any

from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from ninja import Schema
from ninja.errors import HttpError
from pydantic import Field
from pydantic import ValidationError as PydanticValidationError

from .services import REFERENCE_MAX_LENGTH, reference_length

SETTING_FIELDS = (
    "site_name",
    "site_tagline",
    "portal_headline",
    "portal_description",
    "support_email",
    "brand_accent",
    "currency_symbol",
    "currency_code",
    "reference_prefix",
    "reference_separator",
    "reference_width",
    "reference_next",
    "footer_note",
    "submissions_enabled",
    "maintenance_banner",
)


class SiteSettingsOut(Schema):
    site_name: str
    site_tagline: str
    portal_headline: str
    portal_description: str
    support_email: str
    brand_accent: str
    currency_symbol: str
    currency_code: str
    reference_prefix: str
    reference_separator: str
    reference_width: int
    reference_next: int
    footer_note: str
    submissions_enabled: bool
    maintenance_banner: str


class SiteConfigOut(Schema):
    site_name: str
    site_tagline: str
    portal_headline: str
    portal_description: str
    support_email: str
    brand_accent: str
    currency_symbol: str
    currency_code: str
    submissions_enabled: bool
    maintenance_banner: str
    private_uploads_enabled: bool = False


class SiteSettingsIn(Schema):
    # Lengths mirror the model columns, so an over-long value is a 422 here, not a 500 on Postgres.
    site_name: str = Field(min_length=1, max_length=120)
    site_tagline: str = Field(default="", max_length=200)
    portal_headline: str = Field(default="", max_length=200)
    portal_description: str = Field(default="")
    support_email: str = Field(default="", max_length=254)
    brand_accent: str = Field(default="#0F766E", pattern=r"^#(?:0F766E|047857|1E3A5F|3730A3)$")
    currency_symbol: str = Field(default="€", min_length=1, max_length=8)
    currency_code: str = Field(default="EUR", min_length=3, max_length=3)
    reference_prefix: str = Field(default="APP", min_length=1, max_length=8)
    reference_separator: str = Field(default="-", pattern=r"^[-/.]?$")
    reference_width: int = Field(default=7, ge=4, le=10)
    reference_next: int = Field(default=0, ge=0, le=9999999999)
    footer_note: str = Field(default="", max_length=300)
    submissions_enabled: bool = True
    maintenance_banner: str = Field(default="", max_length=300)


def validate_site_settings_data(raw: Any) -> dict[str, Any]:
    """Validate incoming site settings dict or schema payload identically for API and backup."""
    if not isinstance(raw, (dict, SiteSettingsIn)):
        raise HttpError(422, "Seksioni 'site_settings' mungon ose është i pavlefshëm.")
    try:
        parsed = raw if isinstance(raw, SiteSettingsIn) else SiteSettingsIn.model_validate(raw)
    except PydanticValidationError as exc:
        raise HttpError(422, "Cilësimet e faqes janë të pavlefshme.") from exc
    if not parsed.site_name.strip():
        raise HttpError(422, "Emri i faqes është i detyrueshëm.")
    if parsed.support_email:
        try:
            validate_email(parsed.support_email)
        except ValidationError as exc:
            raise HttpError(422, "Email-i i mbështetjes nuk është i vlefshëm.") from exc
    currency = parsed.currency_code.strip().upper()
    if not re.fullmatch(r"[A-Z]{3}", currency):
        raise HttpError(422, "Monedha e shfaqjes duhet të jetë kod ISO 4217 me 3 shkronja.")
    if not parsed.currency_symbol.strip():
        raise HttpError(422, "Currency symbol is required.")
    prefix = parsed.reference_prefix.strip()
    if not prefix:
        raise HttpError(422, "Prefiksi i kodit të referencës është i detyrueshëm.")
    if reference_length(
        prefix, parsed.reference_separator, parsed.reference_width, parsed.reference_next
    ) > REFERENCE_MAX_LENGTH:
        raise HttpError(
            422,
            "Prefiksi, ndarësi dhe gjerësia e numrit tejkalojnë 20 karaktere për kodin e referencës.",
        )
    data = parsed.model_dump()
    data["reference_prefix"] = prefix
    data["currency_code"] = currency
    data["currency_symbol"] = parsed.currency_symbol.strip()
    return data


def validate_reference_counter_does_not_decrease(current: int, incoming: dict[str, Any]) -> None:
    if incoming["reference_next"] < current:
        raise HttpError(422, "Numri i ardhshëm i referencës nuk mund të ulet ose të ripërdoret.")
