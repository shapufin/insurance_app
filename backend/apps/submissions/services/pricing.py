"""The one pricing function (HANDOVER 9.1, corrected by C2 and O9). Pure: no database, no request.

POST /api/quote and POST /api/submissions both call calculate_quote(). Nothing else does price arithmetic.
Money is Decimal, built from strings (O10). Every rounding is ROUND_HALF_UP to 2 dp (C2).
"""

from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal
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


def calculate_quote(fields: Iterable[Mapping[str, Any]], values: Mapping[str, Any]) -> Quote:
    """Price one submission against a field list (a SchemaVersion snapshot).

    Fields are read in position order. Inactive fields are ignored. Multipliers apply after
    every base and add-on, in field order, and each step that changes the total adds an
    adjustment line.
    """
    active = sorted((f for f in fields if f.get("is_active", True)), key=lambda f: f["position"])
    subtotal = ZERO
    factors: list[tuple[Decimal, str]] = []
    breakdown: list[dict[str, str]] = []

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
            if delta not in (None, 0):
                subtotal += delta
                kind = "base" if field_type == "price_tier" else "addon"
                breakdown.append(_line(kind, delta, option["label"]))
            multiplier = _opt_money(option.get("price_multiplier"))
            if multiplier is not None and multiplier > 0 and multiplier != 1:
                factors.append((multiplier, option["label"]))
        elif field_type == "checkbox":
            checked = selected in CHECKED_VALUES
            delta = _opt_money(field.get("price_delta"))
            if checked and delta not in (None, 0):
                subtotal += delta
                breakdown.append(_line("addon", delta, "Included"))

    total = subtotal
    for factor, label in factors:
        next_total = total * factor
        diff = _cents(next_total - total)
        total = next_total
        if diff != 0:
            shown = format(factor.normalize(), "f")
            breakdown.append(_line("adjustment", diff, f"{label} ({shown}x)"))

    return Quote(total=_cents(max(total, ZERO)), breakdown=breakdown)
