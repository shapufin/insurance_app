"""The one pricing function (HANDOVER 9.1, corrected by C2 and O9). Pure: no database, no request.

POST /api/quote and POST /api/submissions both call calculate_quote(). Nothing else does price arithmetic.
Money is Decimal, built from strings (O10). Every rounding is ROUND_HALF_UP to 2 dp (C2).
"""

from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from typing import Any

CENT = Decimal("0.01")
CHECKED_VALUES = ("true", "yes", "1")
OPTION_TYPES = ("select", "radio", "price_tier")
ZERO = Decimal(0)


@dataclass(frozen=True)
class Quote:
    total: Decimal
    breakdown: list[dict[str, str]]


def _cents(value: Decimal) -> Decimal:
    return value.quantize(CENT, rounding=ROUND_HALF_UP)


def _opt_money(value: Any) -> Decimal | None:
    if value in (None, ""):
        return None
    return Decimal(str(value))


def _raw(values: Mapping[str, Any], key: str) -> str:
    """The submitted value as the text the rules compare: "true"/"false" for booleans, "" when absent."""
    raw = values.get(key)
    if raw is None:
        return ""
    if isinstance(raw, bool):
        return "true" if raw else "false"
    return str(raw).strip()


def _line(kind: str, amount: Decimal, selection: str) -> dict[str, str]:
    return {"kind": kind, "amount": str(_cents(amount)), "selection": selection}


def _add(total: Decimal, delta: Decimal) -> tuple[Decimal, Decimal]:
    """Add one delta to the running total and return (new total, displayed line amount).

    The line amount is the rounded difference of the running total, so every printed
    breakdown line adds up to the printed total instead of drifting a cent apart.
    """
    new_total = _cents(total + delta)
    return new_total, new_total - total


def _visible(field: Mapping[str, Any], values: Mapping[str, Any]) -> bool:
    rule = field.get("visibility_rule") or {}
    if not rule or rule.get("enabled") is False:
        return True
    source = rule.get("source_field_key", rule.get("sourceFieldKey"))
    if not source:
        return True
    raw = values.get(source)
    target = str(rule.get("value", "")).strip().lower()
    actual = _raw(values, source).lower()
    operator = rule.get("operator", "is_filled")
    if operator == "is_filled":
        return raw not in (None, "", [], {})
    if operator == "equals":
        return actual == target
    if operator == "not_equals":
        return actual != target
    if operator == "contains":
        return target in actual
    if operator == "greater_than":
        try:
            return Decimal(str(len(raw) if isinstance(raw, list) else raw)) > Decimal(str(rule.get("value", "")))
        except (InvalidOperation, TypeError, ValueError):
            return False
    return True


def _days(value: Any) -> int:
    if not isinstance(value, Mapping):
        return 0
    try:
        from datetime import date

        start = date.fromisoformat(str(value.get("start", "")))
        end = date.fromisoformat(str(value.get("end", "")))
    except ValueError:
        return 0
    return max(0, (end - start).days + 1)


def calculate_quote(
    fields: Iterable[Mapping[str, Any]], values: Mapping[str, Any], base_fee: Decimal = ZERO
) -> Quote:
    """Price one submission against a field list (a SchemaVersion snapshot).

    Fields are read in position order. Inactive fields are ignored. Multipliers apply after
    every base and add-on, in field order, and each step that changes the total adds an
    adjustment line.
    """
    active = sorted((f for f in fields if f.get("is_active", True) and _visible(f, values)), key=lambda f: f["position"])
    subtotal = _cents(base_fee)
    factors: list[tuple[Decimal, str]] = []
    breakdown: list[dict[str, str]] = []
    if subtotal > 0:
        breakdown.append(_line("base", subtotal, "Policy base issuance"))

    date_ranges = {f["field_key"]: _days(values.get(f["field_key"])) for f in active if f.get("field_type") == "date_range"}

    for field in active:
        selected = _raw(values, field["field_key"])
        field_type = field["field_type"]
        if field_type in OPTION_TYPES:
            if selected == "":
                continue
            option = next((o for o in field.get("options", []) if o["value"] == selected), None)
            if option is None:
                continue
            delta = _opt_money(option.get("price_delta"))
            rule = field.get("pricing_rule") or {}
            daily_rate = _opt_money(option.get("rate_per_day")) or _opt_money(rule.get("amount", rule.get("rate")))
            if delta not in (None, 0) and not (rule.get("mode") == "per_day_option" and daily_rate is not None):
                subtotal, shown = _add(subtotal, delta)
                kind = "base" if field_type == "price_tier" else "addon"
                breakdown.append(_line(kind, shown, option["label"]))
            if rule.get("mode") == "per_day_option":
                day_count = date_ranges.get(rule.get("dateRangeFieldKey"), 0) or next(iter(date_ranges.values()), 0)
                rate = daily_rate
                delta = (rate or ZERO) * day_count
                if delta > 0:
                    subtotal, shown = _add(subtotal, delta)
                    breakdown.append(_line("addon", shown, f"{option['label']} ({day_count} days)"))
            multiplier = _opt_money(option.get("price_multiplier"))
            if multiplier is not None and multiplier > 0 and multiplier != 1:
                factors.append((multiplier, option["label"]))
        elif field_type == "checkbox":
            checked = selected in CHECKED_VALUES
            delta = _opt_money(field.get("price_delta"))
            if checked and delta not in (None, 0):
                subtotal, shown = _add(subtotal, delta)
                breakdown.append(_line("addon", shown, "Included"))

        rule = field.get("pricing_rule") or {}
        mode = rule.get("mode")
        amount = _opt_money(rule.get("amount", rule.get("rate"))) or ZERO
        if amount <= 0:
            continue
        units = ZERO
        detail = ""
        if mode == "per_day_flat" and field_type == "date_range":
            days = date_ranges.get(field["field_key"], 0)
            units, detail = Decimal(days), f"{days} days"
        elif mode == "per_unit" and field_type == "number_stepper":
            try:
                units = Decimal(_raw(values, field["field_key"]))
                detail = f"{units} units"
            except (InvalidOperation, TypeError, ValueError):
                units = ZERO
        elif mode == "per_item" and field_type == "repeatable_group":
            items = values.get(field["field_key"])
            units = Decimal(len(items)) if isinstance(items, list) else ZERO
            linked_days = date_ranges.get(rule.get("dateRangeFieldKey"), 0)
            if linked_days:
                units *= Decimal(linked_days)
                detail = f"{len(items) if isinstance(items, list) else 0} items x {linked_days} days"
            else:
                detail = f"{len(items) if isinstance(items, list) else 0} items"
        if units > 0:
            delta = amount * units
            subtotal, shown = _add(subtotal, delta)
            breakdown.append(_line("addon", shown, f"{field.get('label', field['field_key'])} ({detail})"))

    total = subtotal
    for factor, label in factors:
        next_total = _cents(total * factor)
        diff = next_total - total
        total = next_total
        if diff != 0:
            shown_factor = format(factor.normalize(), "f")
            breakdown.append(_line("adjustment", diff, f"{label} ({shown_factor}x)"))

    return Quote(total=_cents(max(total, ZERO)), breakdown=breakdown)
