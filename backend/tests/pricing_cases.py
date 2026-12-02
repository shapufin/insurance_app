"""Twenty hand-computed pricing cases (HANDOVER 9.2). Expected totals are worked out by hand, not by the code.

Each case is (name, fields as stored in a SchemaVersion snapshot, submitted values, expected total).
"""

from typing import Any


def fld(
    key: str,
    field_type: str,
    position: int = 0,
    price_delta: str | None = None,
    options: list[dict[str, Any]] | None = None,
    is_active: bool = True,
) -> dict[str, Any]:
    return {
        "field_key": key,
        "label": key.capitalize(),
        "field_type": field_type,
        "required": False,
        "position": position,
        "is_active": is_active,
        "price_delta": price_delta,
        "options": options or [],
    }


def opt(
    value: str,
    label: str,
    price_delta: str | None = None,
    price_multiplier: str | None = None,
) -> dict[str, Any]:
    return {
        "value": value,
        "label": label,
        "price_delta": price_delta,
        "price_multiplier": price_multiplier,
    }


CASES: list[tuple[str, list[dict[str, Any]], dict[str, Any], str]] = [
    ("no_values", [fld("emri", "text")], {}, "0.00"),
    (
        "select_addon",
        [
            fld(
                "paketa",
                "select",
                0,
                options=[opt("basic", "Baze", "100.00"), opt("plus", "Plus", "250.50")],
            )
        ],
        {"paketa": "plus"},
        "250.50",
    ),
    (
        "radio_zero_delta",
        [fld("nivel", "radio", 0, options=[opt("zero", "Zero", "0.00")])],
        {"nivel": "zero"},
        "0.00",
    ),
    (
        "multiplier_one_ignored",
        [fld("x", "select", 0, options=[opt("one", "Nje", "50.00", "1")])],
        {"x": "one"},
        "50.00",
    ),
    (
        "single_multiplier",
        [fld("x", "select", 0, options=[opt("dy", "Dy", "100.00", "2")])],
        {"x": "dy"},
        "200.00",
    ),
    (
        "stacking_in_field_order",
        [
            fld("a", "select", 1, options=[opt("a1", "A", "100.00", "1.5")]),
            fld("b", "select", 2, options=[opt("b1", "B", "0.00", "2")]),
        ],
        {"a": "a1", "b": "b1"},
        "300.00",
    ),
    (
        "negative_delta_clamped",
        [fld("x", "select", 0, options=[opt("neg", "Zbritje", "-40.00")])],
        {"x": "neg"},
        "0.00",
    ),
    ("checkbox_true", [fld("ch", "checkbox", 0, price_delta="30.00")], {"ch": True}, "30.00"),
    ("checkbox_yes", [fld("ch", "checkbox", 0, price_delta="30.00")], {"ch": "yes"}, "30.00"),
    ("checkbox_one", [fld("ch", "checkbox", 0, price_delta="30.00")], {"ch": "1"}, "30.00"),
    ("checkbox_no_word", [fld("ch", "checkbox", 0, price_delta="30.00")], {"ch": "no"}, "0.00"),
    ("checkbox_false", [fld("ch", "checkbox", 0, price_delta="30.00")], {"ch": False}, "0.00"),
    (
        "checkbox_checked_without_delta",
        [fld("ch", "checkbox", 0, price_delta=None)],
        {"ch": True},
        "0.00",
    ),
    (
        "unknown_option_value",
        [fld("x", "select", 0, options=[opt("v", "V", "500.00")])],
        {"x": "zz"},
        "0.00",
    ),
    (
        "inactive_field_ignored",
        [fld("x", "select", 0, options=[opt("v", "V", "500.00")], is_active=False)],
        {"x": "v"},
        "0.00",
    ),
    (
        "empty_selection_skipped",
        [fld("x", "select", 0, options=[opt("v", "V", "500.00")])],
        {"x": ""},
        "0.00",
    ),
    (
        "price_tier_base",
        [fld("niv", "price_tier", 0, options=[opt("A", "Niveli A", "1000.00")])],
        {"niv": "A"},
        "1000.00",
    ),
    (
        "half_cent_rounds_up",
        [fld("x", "select", 0, options=[opt("c", "C", "0.01", "1.5")])],
        {"x": "c"},
        "0.02",
    ),
    (
        "negative_half_cent_clamped",
        [fld("x", "select", 0, options=[opt("n", "N", "-0.01", "1.5")])],
        {"x": "n"},
        "0.00",
    ),
    (
        "mixed_fields",
        [
            fld("emri", "text", 0),
            fld("paketa", "select", 1, options=[opt("plus", "Plus", "250.00")]),
            fld("ch", "checkbox", 2, price_delta="30.00"),
        ],
        {"emri": "Ana", "paketa": "plus", "ch": "1"},
        "280.00",
    ),
]
