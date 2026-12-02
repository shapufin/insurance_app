import re
import unicodedata
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from typing import Any

from django.db import transaction
from ninja.errors import HttpError

from .models import FormField, FormSchema, SchemaVersion

DEFAULT_SCHEMA_KEY = "default"
FIELD_KEY_RE = re.compile(r"^[a-z][a-z0-9_]{0,39}$")
OPTION_FIELD_TYPES = ("select", "radio", "price_tier")
CENT = Decimal("0.01")
DRAFT_COLUMNS = [
    "label",
    "field_type",
    "required",
    "position",
    "is_active",
    "price_delta",
    "options",
]


def derive_field_key(label: str) -> str:
    """Turn a label into a stable key: ASCII, lowercase, underscores, 1 to 40 chars.

    Albanian diacritics fold to ASCII (ë to e, ç to c). The key is derived once,
    on creation, and never recomputed from a later label.
    """
    folded = unicodedata.normalize("NFKD", label).encode("ascii", "ignore").decode("ascii")
    key = re.sub(r"[^a-z0-9]+", "_", folded.lower()).strip("_")
    if not key:
        raise HttpError(422, "Etiketa duhet të përmbajë të paktën një shkronjë ose numër.")
    if not key[0].isalpha():
        key = f"f_{key}"
    key = key[:40].rstrip("_")
    if not FIELD_KEY_RE.match(key):
        raise HttpError(422, "Çelësi i fushës nuk është i vlefshëm.")
    return key


def _money(value: Any) -> Decimal | None:
    """Parse a money string to a 2 dp Decimal. Empty means no price. Garbage is a 422."""
    if value in (None, ""):
        return None
    try:
        amount = Decimal(str(value))
    except InvalidOperation as exc:
        raise HttpError(422, "Çmimi nuk është një shumë e vlefshme.") from exc
    if not amount.is_finite():
        raise HttpError(422, "Çmimi nuk është një shumë e vlefshme.")
    return amount.quantize(CENT, rounding=ROUND_HALF_UP)


def _multiplier(value: Any) -> Decimal | None:
    """A multiplier is a factor, not money: no rounding, must be finite and above zero (HANDOVER 9.1)."""
    if value in (None, ""):
        return None
    try:
        factor = Decimal(str(value))
    except InvalidOperation as exc:
        raise HttpError(422, "Shumëzuesi nuk është një numër i vlefshëm.") from exc
    if not factor.is_finite() or factor <= 0:
        raise HttpError(422, "Shumëzuesi duhet të jetë më i madh se zero.")
    return factor


def _text(value: Decimal | None) -> str | None:
    return None if value is None else str(value)


def _normalize_options(raw_options: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Options keep their money as strings (O10). Values must be unique and non-empty."""
    options: list[dict[str, Any]] = []
    seen: set[str] = set()
    for raw in raw_options:
        value = str(raw["value"]).strip()
        if not value or value in seen:
            raise HttpError(422, "Çdo opsion duhet të ketë vlerë unike.")
        seen.add(value)
        multiplier = _multiplier(raw.get("price_multiplier"))
        if multiplier is not None and multiplier <= 0:
            raise HttpError(422, "Shumëzuesi duhet të jetë më i madh se zero.")
        options.append(
            {
                "value": value,
                "label": raw["label"],
                "price_delta": _text(_money(raw.get("price_delta"))),
                "price_multiplier": _text(multiplier),
            }
        )
    return options


def _normalize_pricing(item: dict[str, Any]) -> dict[str, Any]:
    """Only the pricing fields a type can use are kept. Anything else is dropped, not stored."""
    field_type = item["field_type"]
    if field_type in OPTION_FIELD_TYPES:
        options = _normalize_options(item.get("options") or [])
        if not options:
            raise HttpError(422, "Fusha me zgjedhje duhet të ketë të paktën një opsion.")
        return {"options": options, "price_delta": None}
    if field_type == "checkbox":
        return {"options": [], "price_delta": _money(item.get("price_delta"))}
    return {"options": [], "price_delta": None}


def get_default_schema() -> FormSchema:
    schema = FormSchema.objects.filter(key=DEFAULT_SCHEMA_KEY).first()
    if schema is None:
        raise HttpError(404, "Formulari nuk u gjet.")
    return schema


def latest_version(schema: FormSchema) -> SchemaVersion | None:
    return schema.versions.order_by("-number").first()


def save_draft(schema: FormSchema, items: list[dict[str, Any]]) -> None:
    """Apply the draft in one transaction. Rows keep their id and their key; only labels, types, order and pricing change.

    Ids stay stable across saves so the admin can send back the ids it was given.
    """
    with transaction.atomic():
        locked = FormSchema.objects.select_for_update().get(pk=schema.pk)
        existing = {f.pk: f for f in locked.fields.all()}
        kept_ids = {item["id"] for item in items if item.get("id") in existing}
        FormField.objects.filter(schema=locked).exclude(pk__in=kept_ids).delete()

        seen_keys: set[str] = set()
        updates: list[FormField] = []
        creates: list[FormField] = []
        for position, item in enumerate(items):
            field_id = item.get("id")
            if field_id in existing:
                row = existing[field_id]
                key = row.field_key
            else:
                row = None
                key = derive_field_key(item["label"])
            if key in seen_keys:
                raise HttpError(422, "Dy fusha kanë të njëjtin çelës. Ndryshoni etiketën.")
            seen_keys.add(key)
            values = {
                "label": item["label"],
                "field_type": item["field_type"],
                "required": item.get("required", False),
                "position": position,
                "is_active": item.get("is_active", True),
                **_normalize_pricing(item),
            }
            if row is not None:
                for attr, value in values.items():
                    setattr(row, attr, value)
                updates.append(row)
            else:
                creates.append(FormField(schema=locked, field_key=key, **values))
        FormField.objects.bulk_update(updates, DRAFT_COLUMNS)
        FormField.objects.bulk_create(creates)


def publish(schema: FormSchema) -> SchemaVersion:
    """Snapshot the draft as version N+1. Holds the schema row lock so numbers never collide."""
    with transaction.atomic():
        locked = FormSchema.objects.select_for_update().get(pk=schema.pk)
        fields = list(locked.fields.all())
        if not fields:
            raise HttpError(
                422, "Formulari nuk ka fusha. Shtoni të paktën një fushë para publikimit."
            )
        last = latest_version(locked)
        number = (last.number + 1) if last else 1
        snapshot = [
            {
                "field_key": f.field_key,
                "label": f.label,
                "field_type": f.field_type,
                "required": f.required,
                "position": f.position,
                "is_active": f.is_active,
                "price_delta": _text(f.price_delta),
                "options": f.options,
            }
            for f in fields
        ]
        return SchemaVersion.objects.create(schema=locked, number=number, snapshot=snapshot)
