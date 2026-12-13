import re
import threading
import unicodedata
from collections.abc import Iterator
from contextlib import contextmanager
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from typing import Any, Literal

from django.db import IntegrityError, connection, transaction
from django.utils import timezone
from ninja.errors import HttpError

from apps.accounts.models import User
from apps.audit.services import record

from .models import FormDesign, FormField, FormSchema, SchemaVersion

DEFAULT_SCHEMA_KEY = "default"
FORM_KEY_RE = re.compile(r"^[a-z][a-z0-9_-]{0,39}$")
FIELD_KEY_RE = re.compile(r"^[a-z][a-z0-9_]{0,39}$")
PLAIN_DECIMAL_RE = re.compile(r"^-?\d{1,8}(\.\d{1,2})?$")
PLAIN_MULTIPLIER_RE = re.compile(r"^\d{1,4}(\.\d{1,6})?$")
OPTION_FIELD_TYPES = ("select", "radio", "price_tier")
CENT = Decimal("0.01")
MAX_MONEY_ABS = Decimal("99999999.99")
MAX_MULTIPLIER = Decimal(1000)
MAX_FIELDS_PER_FORM = 500
MAX_OPTIONS_PER_FIELD = 100
MAX_OPTION_DURATION_DAYS = 365
MAX_LABEL_LENGTH = 150
MAX_TITLE_LENGTH = 150
MAX_DESCRIPTION_LENGTH = 500
MAX_OPTION_VALUE_LENGTH = 80
MAX_OPTION_LABEL_LENGTH = 150
MAX_DRAFT_PAYLOAD_BYTES = 512 * 1024
DESIGN_VALUES = tuple(FormSchema.Design.values)
BUILTIN_DESIGN_TOKENS: dict[str, dict[str, str]] = {
    "classic": {"surface": "paper", "accent": "blue", "density": "comfortable", "corners": "soft"},
    "compact": {"surface": "mist", "accent": "teal", "density": "compact", "corners": "soft"},
    "editorial": {"surface": "paper", "accent": "amber", "density": "comfortable", "corners": "square"},
}
MAX_ROW_KEY_LENGTH = 20
ROW_KEY_RE = re.compile(r"^[a-z0-9][a-z0-9-]{0,19}$")

RETIRED_FORM_MESSAGE = "Ky formular është arkivuar dhe nuk mund të ndryshohet."
CONFLICT_DRAFT_MESSAGE = (
    "Drafti u ndryshua ndërkohë nga një tjetër sesion. "
    "Rifreskoni ose rishikoni ndryshimet para ruajtjes."
)
CONFLICT_PUBLISH_MESSAGE = (
    "Gjendja e formularit ndryshoi para publikimit. Rifreskoni formularin dhe provoni përsëri."
)

DRAFT_COLUMNS = [
    "label",
    "field_type",
    "required",
    "position",
    "is_active",
    "row_key",
    "col_span",
    "price_delta",
    "options",
    "config",
    "translations",
    "visibility_rule",
    "pricing_rule",
]

_SQLITE_FORM_LOCK = threading.RLock()


@contextmanager
def _sqlite_or_tx() -> Iterator[None]:
    if connection.vendor == "sqlite":
        with _SQLITE_FORM_LOCK, transaction.atomic():
            yield
        return
    with transaction.atomic():
        yield


@contextmanager
def lock_form_schema(key: str) -> Iterator[FormSchema]:
    """Serialize draft save, metadata patch, publish, retire, and submissions per form."""
    with _sqlite_or_tx():
        locked = FormSchema.objects.select_for_update().filter(key=key).first()
        if locked is None:
            raise HttpError(404, "Formulari nuk u gjet.")
        yield locked


def normalize_design(raw: str | None, fallback: str = "classic") -> str:
    if raw is None or raw == "":
        return fallback
    if raw not in DESIGN_VALUES and not FormDesign.objects.filter(key=raw).exists():
        raise HttpError(422, "Modeli i formularit nuk është i vlefshëm.")
    return raw


def design_tokens_for(key: str) -> dict[str, str]:
    if key in BUILTIN_DESIGN_TOKENS:
        return BUILTIN_DESIGN_TOKENS[key].copy()
    design = FormDesign.objects.filter(key=key).first()
    if design is None:
        raise HttpError(422, "Invalid form design.")
    return dict(design.tokens)


def validate_design_tokens(raw: dict[str, Any] | None, fallback_key: str) -> dict[str, str]:
    tokens = design_tokens_for(fallback_key) if raw is None else raw
    allowed = {
        "surface": {"paper", "mist", "night"},
        "accent": {"blue", "teal", "amber", "violet"},
        "density": {"comfortable", "compact"},
        "corners": {"soft", "square"},
    }
    if not isinstance(tokens, dict) or set(tokens) != set(allowed):
        raise HttpError(422, "Invalid form design tokens.")
    if any(tokens.get(field) not in values for field, values in allowed.items()):
        raise HttpError(422, "Unsupported form design token.")
    return dict(tokens)


def normalize_layout(items: list[dict[str, Any]]) -> list[tuple[str, int]]:
    """Validate row spans in draft order and return one (row_key, col_span) pair per item."""
    layout: list[tuple[str, int]] = []
    active_key = ""
    active_span = 0
    completed: set[str] = set()
    for item in items:
        raw_key = str(item.get("row_key") or "").strip().lower()
        if raw_key and (len(raw_key) > MAX_ROW_KEY_LENGTH or not ROW_KEY_RE.match(raw_key)):
            raise HttpError(422, "Çelësi i rreshtit nuk është i vlefshëm.")
        span = item.get("col_span", 12)
        if isinstance(span, bool) or not isinstance(span, int) or not 1 <= span <= 12:
            raise HttpError(422, "Gjerësia e fushës duhet të jetë numër i plotë nga 1 deri në 12.")
        if raw_key == "":
            if span != 12:
                raise HttpError(422, "Një fushë pa rresht duhet të zërë gjithë gjerësinë.")
            if active_key:
                completed.add(active_key)
                active_key = ""
                active_span = 0
            layout.append(("", 12))
            continue
        if raw_key in completed:
            raise HttpError(422, "Rreshtat me të njëjtin çelës duhet të jenë të njëpasnjëshëm.")
        if raw_key != active_key:
            if active_key:
                completed.add(active_key)
            active_key = raw_key
            active_span = 0
        active_span += span
        if active_span > 12:
            raise HttpError(422, "Fushat e një rreshti kalojnë 12 kolona.")
        layout.append((raw_key, span))
    return layout


def form_status(
    is_retired: bool, latest_version_num: int | None
) -> Literal["draft", "published", "retired"]:
    if is_retired:
        return "retired"
    if latest_version_num is not None:
        return "published"
    return "draft"


def normalize_title(raw: str) -> str:
    title = raw.strip()
    if not title:
        raise HttpError(422, "Titulli i formularit është i detyrueshëm.")
    if len(title) > MAX_TITLE_LENGTH:
        raise HttpError(422, f"Titulli nuk mund të kalojë {MAX_TITLE_LENGTH} karaktere.")
    return title


def normalize_description(raw: str) -> str:
    description = raw.strip()
    if len(description) > MAX_DESCRIPTION_LENGTH:
        raise HttpError(
            422, f"Përshkrimi nuk mund të kalojë {MAX_DESCRIPTION_LENGTH} karaktere."
        )
    return description


def normalize_form_key(raw: str | None, fallback_title: str) -> str:
    if raw is not None and raw.strip() != "":
        candidate = raw.strip().lower()
        if not FORM_KEY_RE.match(candidate):
            raise HttpError(
                422,
                "Çelësi i formularit duhet të fillojë me shkronjë dhe të përmbajë vetëm a-z, 0-9, '-' ose '_'.",
            )
        return candidate

    folded = unicodedata.normalize("NFKD", fallback_title).encode("ascii", "ignore").decode("ascii")
    slug = re.sub(r"[^a-z0-9]+", "-", folded.lower()).strip("-")
    if not slug:
        raise HttpError(422, "Titulli ose çelësi duhet të përmbajë të paktën një shkronjë ose numër.")
    if not slug[0].isalpha():
        slug = f"f-{slug}"
    slug = slug[:40].rstrip("-")
    if not FORM_KEY_RE.match(slug):
        raise HttpError(422, "Çelësi i gjeneruar i formularit nuk është i vlefshëm.")
    return slug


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
    """Parse a bounded money string to a 2 dp Decimal. Empty means no price. Garbage is 422."""
    if value in (None, ""):
        return None
    raw = str(value).strip()
    if raw == "":
        return None
    if not PLAIN_DECIMAL_RE.match(raw):
        raise HttpError(422, "Çmimi nuk është një shumë e vlefshme.")
    try:
        amount = Decimal(raw)
    except InvalidOperation as exc:
        raise HttpError(422, "Çmimi nuk është një shumë e vlefshme.") from exc
    if not amount.is_finite() or abs(amount) > MAX_MONEY_ABS:
        raise HttpError(422, "Çmimi tejkalon kufirin e lejuar.")
    return amount.quantize(CENT, rounding=ROUND_HALF_UP)


def _multiplier(value: Any) -> Decimal | None:
    """A multiplier is a bounded positive factor, not money: up to 6 decimals, (0, 1000]."""
    if value in (None, ""):
        return None
    raw = str(value).strip()
    if raw == "":
        return None
    if not PLAIN_MULTIPLIER_RE.match(raw):
        raise HttpError(422, "Shumëzuesi nuk është një numër i vlefshëm.")
    try:
        factor = Decimal(raw)
    except InvalidOperation as exc:
        raise HttpError(422, "Shumëzuesi nuk është një numër i vlefshëm.") from exc
    if not factor.is_finite() or factor <= 0 or factor > MAX_MULTIPLIER:
        raise HttpError(422, "Shumëzuesi duhet të jetë më i madh se zero dhe deri në 1000.")
    return factor


def _text(value: Decimal | None) -> str | None:
    return None if value is None else str(value)


def _normalize_options(raw_options: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Options keep their money as strings (O10). Values must be unique, bounded and non-empty."""
    if len(raw_options) > MAX_OPTIONS_PER_FIELD:
        raise HttpError(422, f"Një fushë nuk mund të ketë më shumë se {MAX_OPTIONS_PER_FIELD} opsione.")
    options: list[dict[str, Any]] = []
    seen: set[str] = set()
    for raw in raw_options:
        if not isinstance(raw, dict):
            raise HttpError(422, "Çdo opsion duhet të jetë një objekt i vlefshëm.")
        value = str(raw.get("value") or "").strip()
        if not value or len(value) > MAX_OPTION_VALUE_LENGTH or value in seen:
            raise HttpError(422, "Çdo opsion duhet të ketë vlerë unike dhe të vlefshme.")
        seen.add(value)
        label = str(raw.get("label") or "").strip()
        if not label or len(label) > MAX_OPTION_LABEL_LENGTH:
            raise HttpError(422, "Çdo opsion duhet të ketë emërtim të vlefshëm.")
        multiplier = _multiplier(raw.get("price_multiplier"))
        rate_per_day = _money(raw.get("rate_per_day"))
        if rate_per_day is not None and rate_per_day < 0:
            raise HttpError(422, "Daily rate must be non-negative.")
        duration_days = raw.get("duration_days")
        if duration_days is not None:
            if isinstance(duration_days, bool) or not isinstance(duration_days, int):
                raise HttpError(422, "Duration must be a whole number of days.")
            if not 1 <= duration_days <= MAX_OPTION_DURATION_DAYS:
                raise HttpError(
                    422,
                    f"Duration must be between 1 and {MAX_OPTION_DURATION_DAYS} days.",
                )
        options.append(
            {
                "value": value,
                "label": label,
                "price_delta": _text(_money(raw.get("price_delta"))),
                "price_multiplier": _text(multiplier),
                "rate_per_day": _text(rate_per_day),
                "duration_days": duration_days,
            }
        )
    return options


def _normalize_pricing(item: dict[str, Any]) -> dict[str, Any]:
    """Only the pricing fields a type can use are kept. Anything else is dropped, not stored."""
    field_type = item["field_type"]
    if field_type in OPTION_FIELD_TYPES:
        raw_options = item.get("options") or []
        if not isinstance(raw_options, list):
            raise HttpError(422, "Opsionet e fushës duhet të jenë listë.")
        options = _normalize_options(raw_options)
        if not options:
            raise HttpError(422, "Fusha me zgjedhje duhet të ketë të paktën një opsion.")
        return {"options": options, "price_delta": None}
    if field_type == "checkbox":
        return {"options": [], "price_delta": _money(item.get("price_delta"))}
    return {"options": [], "price_delta": None}


def _bounded_json_object(value: Any, name: str, *, nullable: bool = False) -> dict[str, Any] | None:
    if value is None and nullable:
        return None
    if not isinstance(value, dict):
        raise HttpError(422, f"{name} must be an object.")
    import json

    try:
        encoded = json.dumps(value, ensure_ascii=False, allow_nan=False)
    except (TypeError, ValueError) as exc:
        raise HttpError(422, f"{name} must contain JSON values.") from exc
    if len(encoded.encode("utf-8")) > 16 * 1024:
        raise HttpError(422, f"{name} exceeds 16 KB.")
    return value


def _normalize_localized(raw: Any) -> dict[str, Any]:
    value = _bounded_json_object(raw, "translations")
    assert value is not None
    if set(value) - {"en", "sq"}:
        raise HttpError(422, "translations supports only en and sq.")
    for content in value.values():
        if not isinstance(content, dict) or any(
            key not in {"label", "title", "description", "help_text", "placeholder", "consent_text"}
            or not isinstance(text, str)
            or len(text) > 2000
            for key, text in content.items()
        ):
            raise HttpError(422, "Each translation must contain bounded supported text fields.")
        if any(len(text) > (MAX_TITLE_LENGTH if key in {"title", "label"} else MAX_DESCRIPTION_LENGTH) for key, text in content.items()):
            raise HttpError(422, "Translated title, label, or description exceeds its length limit.")
    return value


def _normalize_form_pricing(base_fee: Any, pricing_version: Any) -> tuple[Decimal, int]:
    fee = _money(base_fee)
    if fee is None or fee < 0:
        raise HttpError(422, "Base fee must be a non-negative amount.")
    if isinstance(pricing_version, bool) or pricing_version not in {1, 2}:
        raise HttpError(422, "Unsupported pricing version.")
    return fee, int(pricing_version)


def _normalize_rules(item: dict[str, Any]) -> dict[str, Any]:
    visibility = _bounded_json_object(item.get("visibility_rule"), "visibility_rule", nullable=True)
    if visibility is not None:
        if set(visibility) - {"enabled", "source_field_key", "sourceFieldKey", "operator", "value"}:
            raise HttpError(422, "Visibility rule contains unsupported properties.")
        source = visibility.get("source_field_key", visibility.get("sourceFieldKey"))
        operator = visibility.get("operator", "is_filled")
        if not isinstance(source, str) or not FIELD_KEY_RE.fullmatch(source):
            raise HttpError(422, "Visibility rule needs a valid source field key.")
        if operator not in {"equals", "not_equals", "greater_than", "contains", "is_filled"}:
            raise HttpError(422, "Unsupported visibility operator.")
        if "enabled" in visibility and not isinstance(visibility["enabled"], bool):
            raise HttpError(422, "Visibility rule enabled must be boolean.")
        if len(str(visibility.get("value", ""))) > MAX_LABEL_LENGTH:
            raise HttpError(422, "Visibility rule value is too long.")

    pricing = _bounded_json_object(item.get("pricing_rule"), "pricing_rule", nullable=True)
    if pricing is not None:
        if set(pricing) - {"mode", "amount", "rate", "dateRangeFieldKey", "date_range_field_key", "description"}:
            raise HttpError(422, "Pricing rule contains unsupported properties.")
        mode = pricing.get("mode", "none")
        if mode not in {"none", "fixed_option", "per_day_option", "per_day_flat", "per_unit", "per_item"}:
            raise HttpError(422, "Unsupported pricing rule mode.")
        field_type = item.get("field_type")
        compatible = {
            "fixed_option": set(OPTION_FIELD_TYPES),
            "per_day_option": set(OPTION_FIELD_TYPES),
            "per_day_flat": {"date_range"},
            "per_unit": {"number_stepper"},
            "per_item": {"repeatable_group"},
            "none": set(FormField.FieldType.values),
        }
        if field_type not in compatible[mode]:
            raise HttpError(422, "Pricing rule does not match this field type.")
        amount = pricing.get("amount", pricing.get("rate"))
        if amount is not None:
            parsed_amount = _money(amount)
            if parsed_amount is None or parsed_amount < 0:
                raise HttpError(422, "Pricing rule amount must be non-negative.")
        linked_date = pricing.get("dateRangeFieldKey", pricing.get("date_range_field_key"))
        if linked_date is not None and (not isinstance(linked_date, str) or not FIELD_KEY_RE.fullmatch(linked_date)):
            raise HttpError(422, "Pricing rule date range key is invalid.")
    return {"visibility_rule": visibility, "pricing_rule": pricing}


def get_schema_by_key(key: str) -> FormSchema:
    schema = FormSchema.objects.filter(key=key).first()
    if schema is None:
        raise HttpError(404, "Formulari nuk u gjet.")
    return schema


def get_default_schema() -> FormSchema:
    return get_schema_by_key(DEFAULT_SCHEMA_KEY)


def latest_version(schema: FormSchema) -> SchemaVersion | None:
    return schema.versions.order_by("-number").first()


def create_form(
    actor: User,
    title: str,
    key: str | None = None,
    description: str = "",
    fields: list[dict[str, Any]] | None = None,
    design: str = "classic",
    design_tokens: dict[str, Any] | None = None,
    translations: dict[str, Any] | None = None,
    base_fee: Any = "0.00",
    pricing_version: int = 1,
) -> FormSchema:
    norm_title = normalize_title(title)
    norm_desc = normalize_description(description)
    norm_key = normalize_form_key(key, norm_title)
    norm_design = normalize_design(design)
    norm_translations = _normalize_localized(translations or {})
    norm_base_fee, norm_pricing_version = _normalize_form_pricing(base_fee, pricing_version)
    with _sqlite_or_tx():
        if FormSchema.objects.filter(key=norm_key).exists():
            raise HttpError(409, "Një formular me këtë çelës ekziston tashmë.")
        try:
            schema = FormSchema.objects.create(
                key=norm_key,
                title=norm_title,
                description=norm_desc,
                design=norm_design,
                design_tokens=validate_design_tokens(design_tokens, norm_design),
                translations=norm_translations,
                base_fee=norm_base_fee,
                pricing_version=norm_pricing_version,
                draft_revision=1,
            )
        except IntegrityError as exc:
            raise HttpError(409, "Një formular me këtë çelës ekziston tashmë.") from exc
        if fields:
            schema = save_draft(
                schema,
                fields,
                actor=actor,
                expected_draft_revision=1,
                title=norm_title,
                description=norm_desc,
            )
        record(
            actor,
            "forms",
            "form.created",
            {"form_key": schema.key, "title": schema.title},
        )
        return schema


def field_to_dict(field: FormField, position: int) -> dict[str, Any]:
    """Serialize a FormField into a draft/backup dict with stringified money."""
    return {
        "label": field.label,
        "field_key": field.field_key,
        "field_type": field.field_type,
        "required": field.required,
        "position": position,
        "is_active": field.is_active,
        "row_key": field.row_key,
        "col_span": field.col_span,
        "price_delta": str(field.price_delta) if field.price_delta is not None else None,
        "options": field.options,
        "config": field.config,
        "translations": field.translations,
        "visibility_rule": field.visibility_rule,
        "pricing_rule": field.pricing_rule,
    }


def _next_clone_key(source_key: str) -> str:
    existing = set(
        FormSchema.objects.filter(key__contains="-kopje").values_list("key", flat=True)
    )
    base = f"{source_key[:34]}-kopje"
    if base not in existing and not FormSchema.objects.filter(key=base).exists():
        return base
    for n in range(2, 1000):
        suffix = f"-kopje-{n}"
        candidate = f"{source_key[: 40 - len(suffix)]}{suffix}"
        if candidate not in existing:
            return candidate
    raise HttpError(409, "Nuk u arrit të gjenerohet një çelës unik për kopjen.")


def clone_form(
    actor: User,
    source_key: str,
    *,
    new_key: str | None = None,
    new_title: str | None = None,
) -> FormSchema:
    """Duplicate an existing form's metadata and draft fields into a new draft form."""
    source = get_schema_by_key(source_key)
    target_title = (
        normalize_title(new_title)
        if new_title is not None and new_title.strip() != ""
        else f"Kopje e {source.title}"[:MAX_TITLE_LENGTH]
    )
    fields = [
        field_to_dict(f, idx) for idx, f in enumerate(source.fields.order_by("position", "id"))
    ]
    if new_key is not None and new_key.strip() != "":
        return _finish_clone(
            actor, source, target_title, normalize_form_key(new_key, target_title), fields
        )
    # Auto-generated keys race on Postgres: two clones can pick the same -kopje-N
    # before either commits. Retry with a fresh candidate on the key-conflict 409.
    last_conflict: HttpError | None = None
    for _ in range(5):
        candidate = _next_clone_key(source.key)
        try:
            return _finish_clone(actor, source, target_title, candidate, fields)
        except HttpError as exc:
            if exc.status_code != 409:
                raise
            last_conflict = exc
    raise last_conflict  # type: ignore[misc]


def _finish_clone(
    actor: User,
    source: FormSchema,
    target_title: str,
    target_key: str,
    fields: list[dict[str, Any]],
) -> FormSchema:
    cloned = create_form(
        actor,
        target_title,
        key=target_key,
        description=source.description,
        fields=fields,
        design=source.design,
        design_tokens=source.design_tokens,
        translations=source.translations,
        base_fee=source.base_fee,
        pricing_version=source.pricing_version,
    )
    record(
        actor,
        "forms",
        "form.cloned",
        {"source_key": source.key, "new_key": cloned.key},
    )
    return cloned


def update_form_metadata(
    actor: User,
    key: str,
    *,
    draft_revision: int,
    title: str | None = None,
    description: str | None = None,
    design: str | None = None,
    design_tokens: dict[str, Any] | None = None,
    translations: dict[str, Any] | None = None,
    base_fee: Any | None = None,
    pricing_version: int | None = None,
) -> FormSchema:
    if all(value is None for value in (title, description, design, design_tokens, translations, base_fee, pricing_version)):
        raise HttpError(422, "Nuk ka asnjë ndryshim për të ruajtur.")
    norm_title = normalize_title(title) if title is not None else None
    norm_desc = normalize_description(description) if description is not None else None
    norm_design = normalize_design(design, fallback="classic") if design is not None else None
    norm_translations = _normalize_localized(translations) if translations is not None else None
    norm_fee = _money(base_fee) if base_fee is not None else None
    if norm_fee is not None and norm_fee < 0:
        raise HttpError(422, "Base fee must be a non-negative amount.")
    if pricing_version is not None and (isinstance(pricing_version, bool) or pricing_version not in {1, 2}):
        raise HttpError(422, "Unsupported pricing version.")

    with lock_form_schema(key) as locked:
        if locked.retired_at is not None:
            raise HttpError(409, RETIRED_FORM_MESSAGE)
        if locked.draft_revision != draft_revision:
            raise HttpError(409, CONFLICT_DRAFT_MESSAGE)
        if norm_title is not None:
            locked.title = norm_title
        if norm_desc is not None:
            locked.description = norm_desc
        if norm_design is not None:
            locked.design = norm_design
        if norm_design is not None or design_tokens is not None:
            locked.design_tokens = validate_design_tokens(design_tokens, norm_design or locked.design)
        if norm_translations is not None:
            locked.translations = norm_translations
        if base_fee is not None:
            locked.base_fee = norm_fee if norm_fee is not None else Decimal("0.00")
        if pricing_version is not None:
            locked.pricing_version = pricing_version
        locked.draft_revision += 1
        update_fields = ["title", "description", "design", "draft_revision", "updated_at"]
        if norm_design is not None or design_tokens is not None:
            update_fields.append("design_tokens")
        if norm_translations is not None:
            update_fields.append("translations")
        if base_fee is not None:
            update_fields.append("base_fee")
        if pricing_version is not None:
            update_fields.append("pricing_version")
        locked.save(update_fields=update_fields)
        record(
            actor,
            "forms",
            "form.metadata_updated",
            {"form_key": locked.key, "draft_revision": locked.draft_revision},
        )
        return locked


def validate_field_type(raw: Any) -> str:
    """An unknown field type is a client error (400) and is never persisted."""
    if raw not in FormField.FieldType.values:
        raise HttpError(400, f"Lloj fushe i pavlefshëm: '{raw}'.")
    return str(raw)


def normalize_draft_fields(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Validate and normalize a standalone list of draft field dicts (used by backup/restore)."""
    if len(items) > MAX_FIELDS_PER_FORM:
        raise HttpError(422, f"Formulari nuk mund të ketë më shumë se {MAX_FIELDS_PER_FORM} fusha.")
    layout = normalize_layout(items)
    seen_keys: set[str] = set()
    normalized: list[dict[str, Any]] = []
    for position, item in enumerate(items):
        if not isinstance(item, dict):
            raise HttpError(422, "Fushë e pavlefshme në draft.")
        ftype = validate_field_type(item.get("field_type"))
        label = str(item.get("label", "")).strip()
        if not label or len(label) > MAX_LABEL_LENGTH:
            raise HttpError(422, "Etiketa e fushës duhet të jetë 1 deri në 150 karaktere.")
        raw_key = item.get("field_key")
        if raw_key not in (None, ""):
            key = str(raw_key).strip()
            if not FIELD_KEY_RE.match(key):
                raise HttpError(422, "Çelësi i fushës nuk është i vlefshëm.")
        else:
            key = derive_field_key(label)
        if key in seen_keys:
            raise HttpError(422, "Dy fusha kanë të njëjtin çelës. Ndryshoni etiketën.")
        seen_keys.add(key)
        required = item.get("required", False)
        is_active = item.get("is_active", True)
        if not isinstance(required, bool) or not isinstance(is_active, bool):
            raise HttpError(422, f"Fushat 'required' dhe 'is_active' për '{key}' duhet të jenë boolean.")
        row_key, col_span = layout[position]
        normalized.append(
            {
                "field_key": key,
                "label": label,
                "field_type": ftype,
                "required": required,
                "position": position,
                "is_active": is_active,
                "row_key": row_key,
                "col_span": col_span,
                **_normalize_pricing(item),
                "config": _bounded_json_object(item.get("config", {}), "config") or {},
                "translations": _normalize_localized(item.get("translations", {})),
                **_normalize_rules(item),
            }
        )
    return normalized


def save_draft(
    schema: FormSchema | str,
    items: list[dict[str, Any]],
    *,
    actor: User | None = None,
    expected_draft_revision: int | None = None,
    title: str | None = None,
    description: str | None = None,
    design: str | None = None,
    design_tokens: dict[str, Any] | None = None,
    translations: dict[str, Any] | None = None,
    base_fee: Any | None = None,
    pricing_version: int | None = None,
) -> FormSchema:
    """Validate and replace mutable draft fields transactionally under the form lock."""
    target_key = schema if isinstance(schema, str) else schema.key
    if len(items) > MAX_FIELDS_PER_FORM:
        raise HttpError(422, f"Formulari nuk mund të ketë më shumë se {MAX_FIELDS_PER_FORM} fusha.")
    norm_title = normalize_title(title) if title is not None else None
    norm_desc = normalize_description(description) if description is not None else None
    norm_design = normalize_design(design, fallback="classic") if design is not None else None
    layout = normalize_layout(items)

    with lock_form_schema(target_key) as locked:
        if locked.retired_at is not None:
            raise HttpError(409, RETIRED_FORM_MESSAGE)
        if expected_draft_revision is not None and locked.draft_revision != expected_draft_revision:
            raise HttpError(409, CONFLICT_DRAFT_MESSAGE)

        existing = {f.pk: f for f in locked.fields.all()}
        norm_translations = _normalize_localized(translations) if translations is not None else None
        norm_fee = _money(base_fee) if base_fee is not None else None
        if norm_fee is not None and norm_fee < 0:
            raise HttpError(422, "Base fee must be a non-negative amount.")
        if pricing_version is not None and (isinstance(pricing_version, bool) or pricing_version not in {1, 2}):
            raise HttpError(422, "Unsupported pricing version.")
        seen_ids: set[int] = set()
        seen_keys: set[str] = set()
        kept_ids: set[int] = set()
        updates: list[FormField] = []
        creates: list[FormField] = []

        for position, item in enumerate(items):
            field_type = validate_field_type(item.get("field_type"))
            field_id = item.get("id")
            if field_id is not None:
                if field_id in seen_ids:
                    raise HttpError(422, "Fusha përsëritet në draft.")
                if field_id not in existing:
                    raise HttpError(422, "Fusha nuk i përket këtij formulari.")
                seen_ids.add(field_id)
                kept_ids.add(field_id)
                existing_row = existing[field_id]
                raw_field_key = item.get("field_key")
                if raw_field_key not in (None, "") and raw_field_key != existing_row.field_key:
                    raise HttpError(422, "Çelësi i një fushe ekzistuese nuk mund të ndryshohet.")
                key = existing_row.field_key
                row: FormField | None = existing_row
            else:
                row = None
                raw_field_key = item.get("field_key")
                if raw_field_key not in (None, ""):
                    candidate_key = str(raw_field_key).strip()
                    if not FIELD_KEY_RE.match(candidate_key):
                        raise HttpError(422, "Çelësi i fushës nuk është i vlefshëm.")
                    key = candidate_key
                else:
                    key = derive_field_key(item["label"])

            label = str(item["label"]).strip()
            if not label or len(label) > MAX_LABEL_LENGTH:
                raise HttpError(422, "Etiketa e fushës duhet të jetë 1 deri në 150 karaktere.")

            if key in seen_keys:
                raise HttpError(422, "Dy fusha kanë të njëjtin çelës. Ndryshoni etiketën.")
            seen_keys.add(key)

            values = {
                "label": label,
                "field_type": field_type,
                "required": item.get("required", False),
                "position": position,
                "is_active": item.get("is_active", True),
                "row_key": layout[position][0],
                "col_span": layout[position][1],
                **_normalize_pricing(item),
                "config": _bounded_json_object(item.get("config", {}), "config") or {},
                "translations": _normalize_localized(item.get("translations", {})),
                **_normalize_rules(item),
            }
            if row is not None:
                for attr, value in values.items():
                    setattr(row, attr, value)
                updates.append(row)
            else:
                creates.append(FormField(schema=locked, field_key=key, **values))

        FormField.objects.filter(schema=locked).exclude(pk__in=kept_ids).delete()
        FormField.objects.bulk_update(updates, DRAFT_COLUMNS)
        FormField.objects.bulk_create(creates)

        update_fields = ["draft_revision", "updated_at"]
        if norm_title is not None:
            locked.title = norm_title
            update_fields.append("title")
        if norm_desc is not None:
            locked.description = norm_desc
            update_fields.append("description")
        if norm_design is not None:
            locked.design = norm_design
            update_fields.append("design")
        if norm_design is not None or design_tokens is not None:
            locked.design_tokens = validate_design_tokens(design_tokens, norm_design or locked.design)
            update_fields.append("design_tokens")
        if norm_translations is not None:
            locked.translations = norm_translations
            update_fields.append("translations")
        if base_fee is not None:
            locked.base_fee = norm_fee if norm_fee is not None else Decimal("0.00")
            update_fields.append("base_fee")
        if pricing_version is not None:
            locked.pricing_version = pricing_version
            update_fields.append("pricing_version")
        locked.draft_revision += 1
        locked.save(update_fields=update_fields)

        if actor is not None:
            record(
                actor,
                "forms",
                "form.draft_saved",
                {
                    "form_key": locked.key,
                    "draft_revision": locked.draft_revision,
                    "field_count": len(items),
                },
            )
        return locked


def publish(
    schema: FormSchema | str,
    *,
    actor: User | None = None,
    expected_draft_revision: int | None = None,
    expected_latest_version: int | None = None,
    enforce_expected_version: bool = False,
) -> SchemaVersion:
    """Snapshot the draft as version N+1 under the form lock."""
    target_key = schema if isinstance(schema, str) else schema.key
    with lock_form_schema(target_key) as locked:
        if locked.retired_at is not None:
            raise HttpError(409, RETIRED_FORM_MESSAGE)
        if expected_draft_revision is not None and locked.draft_revision != expected_draft_revision:
            raise HttpError(409, CONFLICT_PUBLISH_MESSAGE)

        last = latest_version(locked)
        current_ver = last.number if last else None
        if enforce_expected_version and current_ver != expected_latest_version:
            raise HttpError(409, CONFLICT_PUBLISH_MESSAGE)

        fields = list(locked.fields.all())
        if not fields:
            raise HttpError(
                422, "Formulari nuk ka fusha. Shtoni të paktën një fushë para publikimit."
            )
        if not any(f.is_active for f in fields):
            raise HttpError(
                422, "Formulari duhet të ketë të paktën një fushë aktive para publikimit."
            )
        from apps.submissions.services.private_uploads import upload_policy_configured

        if any(f.is_active and f.field_type == "file_upload" for f in fields) and not upload_policy_configured():
            raise HttpError(422, "File upload cannot be published until private storage and retention policy are configured.")

        number = (current_ver + 1) if current_ver is not None else 1
        snapshot = [
            {
                "field_key": f.field_key,
                "label": f.label,
                "field_type": f.field_type,
                "required": f.required,
                "position": f.position,
                "is_active": f.is_active,
                "row_key": f.row_key,
                "col_span": f.col_span,
                "price_delta": _text(f.price_delta),
                "options": f.options,
                "config": f.config,
                "translations": f.translations,
                "visibility_rule": f.visibility_rule,
                "pricing_rule": f.pricing_rule,
            }
            for f in fields
        ]
        created = SchemaVersion.objects.create(
            schema=locked,
            number=number,
            title=locked.title,
            description=locked.description,
            design=locked.design,
            design_tokens=validate_design_tokens(locked.design_tokens, locked.design),
            translations=locked.translations,
            base_fee=locked.base_fee,
            pricing_version=locked.pricing_version,
            snapshot=snapshot,
        )
        locked.updated_at = timezone.now()
        locked.save(update_fields=["updated_at"])
        if actor is not None:
            record(
                actor,
                "forms",
                "form.published",
                {
                    "form_key": locked.key,
                    "version": created.number,
                    "schema_version_id": created.pk,
                },
            )
        return created


def retire_form(
    actor: User, key: str, *, expected_draft_revision: int | None = None
) -> FormSchema:
    """Immediately retire a form (one-way). Blocks new starts and future edits; preserves history."""
    with lock_form_schema(key) as locked:
        if locked.retired_at is not None:
            raise HttpError(409, "Ky formular është arkivuar tashmë.")
        if expected_draft_revision is not None and locked.draft_revision != expected_draft_revision:
            raise HttpError(409, CONFLICT_DRAFT_MESSAGE)
        now = timezone.now()
        locked.retired_at = now
        locked.updated_at = now
        locked.save(update_fields=["retired_at", "updated_at"])
        last = latest_version(locked)
        record(
            actor,
            "forms",
            "form.retired",
            {"form_key": locked.key, "latest_version": last.number if last else None},
            level="warn",
        )
        return locked


def delete_draft_form(actor: User, key: str, *, expected_draft_revision: int) -> None:
    """Hard-delete only an active form that has never had a published version or submission."""
    from apps.submissions.models import Submission

    with lock_form_schema(key) as locked:
        if locked.key == DEFAULT_SCHEMA_KEY:
            raise HttpError(409, "Formulari bazë nuk mund të fshihet.")
        if locked.retired_at is not None:
            raise HttpError(409, "Vetëm një draft aktiv dhe i papublikuar mund të fshihet.")
        if locked.draft_revision != expected_draft_revision:
            raise HttpError(409, CONFLICT_DRAFT_MESSAGE)
        if locked.versions.exists() or Submission.objects.filter(schema_version__schema=locked).exists():
            raise HttpError(409, "Formularët e publikuar duhet të arkivohen, jo të fshihen.")
        details = {
            "form_key": locked.key,
            "title": locked.title,
            "draft_revision": locked.draft_revision,
        }
        locked.delete()
        record(actor, "forms", "form.deleted", details, level="warn")
