from decimal import Decimal
from typing import Any

import pytest

from apps.submissions.services.pricing import calculate_quote
from tests.pricing_cases import CASES, fld, opt


@pytest.mark.parametrize(
    ("name", "fields", "values", "expected"), CASES, ids=[case[0] for case in CASES]
)
def test_twenty_fixture_cases(
    name: str, fields: list[dict[str, Any]], values: dict[str, Any], expected: str
) -> None:
    quote = calculate_quote(fields, values)
    assert str(quote.total) == expected


def test_stacking_breakdown_lists_base_then_adjustments_in_order() -> None:
    fields = [
        fld("a", "select", 1, options=[opt("a1", "A", "100.00", "1.5")]),
        fld("b", "select", 2, options=[opt("b1", "B", "0.00", "2")]),
    ]
    quote = calculate_quote(fields, {"a": "a1", "b": "b1"})
    assert quote.breakdown == [
        {"kind": "addon", "amount": "100.00", "selection": "A"},
        {"kind": "adjustment", "amount": "50.00", "selection": "A (1.5x)"},
        {"kind": "adjustment", "amount": "150.00", "selection": "B (2x)"},
    ]


def test_fields_are_read_in_position_order_not_list_order() -> None:
    fields = [
        fld("b", "select", 2, options=[opt("b1", "B", "0.00", "2")]),
        fld("a", "select", 1, options=[opt("a1", "A", "100.00", "1.5")]),
    ]
    quote = calculate_quote(fields, {"a": "a1", "b": "b1"})
    assert [line["selection"] for line in quote.breakdown] == ["A", "A (1.5x)", "B (2x)"]


def test_price_tier_is_a_base_and_select_is_an_addon() -> None:
    fields = [
        fld("niv", "price_tier", 0, options=[opt("A", "Niveli A", "1000.00")]),
        fld("x", "select", 1, options=[opt("v", "Shto", "20.00")]),
    ]
    quote = calculate_quote(fields, {"niv": "A", "x": "v"})
    assert [line["kind"] for line in quote.breakdown] == ["base", "addon"]
    assert str(quote.total) == "1020.00"


def test_negative_delta_shows_in_breakdown_and_total_stays_zero() -> None:
    fields = [fld("x", "select", 0, options=[opt("neg", "Zbritje", "-40.00")])]
    quote = calculate_quote(fields, {"x": "neg"})
    assert quote.breakdown == [{"kind": "addon", "amount": "-40.00", "selection": "Zbritje"}]
    assert quote.total == Decimal("0.00")


def test_option_with_no_price_and_no_multiplier_adds_nothing() -> None:
    fields = [fld("x", "select", 0, options=[opt("n", "N")])]
    quote = calculate_quote(fields, {"x": "n"})
    assert quote.breakdown == []
    assert str(quote.total) == "0.00"


@pytest.mark.parametrize("multiplier", ["0", "-2"])
def test_non_positive_multiplier_is_ignored(multiplier: str) -> None:
    fields = [fld("x", "select", 0, options=[opt("m", "M", "10.00", multiplier)])]
    quote = calculate_quote(fields, {"x": "m"})
    assert str(quote.total) == "10.00"
    assert all(line["kind"] != "adjustment" for line in quote.breakdown)


def test_multiplier_without_price_multiplies_zero() -> None:
    fields = [fld("x", "select", 0, options=[opt("m", "M", None, "3")])]
    quote = calculate_quote(fields, {"x": "m"})
    assert str(quote.total) == "0.00"
    assert quote.breakdown == []


def test_empty_string_price_counts_as_no_price() -> None:
    fields = [fld("x", "select", 0, options=[opt("e", "E", "", "")])]
    quote = calculate_quote(fields, {"x": "e"})
    assert quote.breakdown == []
    assert str(quote.total) == "0.00"


@pytest.mark.parametrize(
    ("raw", "checked"),
    [("  yes  ", True), (" TRUE", False), ("true", True), (None, False), (True, True)],
)
def test_checkbox_value_matching(raw: Any, checked: bool) -> None:
    fields = [fld("ch", "checkbox", 0, price_delta="30.00")]
    quote = calculate_quote(fields, {"ch": raw})
    assert str(quote.total) == ("30.00" if checked else "0.00")


def test_field_dict_without_is_active_is_treated_as_active() -> None:
    field = {
        "field_key": "x",
        "field_type": "select",
        "position": 0,
        "options": [opt("v", "V", "15.00")],
    }
    quote = calculate_quote([field], {"x": "v"})
    assert str(quote.total) == "15.00"


def test_field_dict_without_options_key_prices_nothing() -> None:
    field = {"field_key": "x", "field_type": "select", "position": 0, "is_active": True}
    quote = calculate_quote([field], {"x": "v"})
    assert str(quote.total) == "0.00"


def test_text_and_date_fields_never_change_the_price() -> None:
    fields = [fld("emri", "text", 0), fld("data", "date", 1), fld("nr", "number", 2)]
    quote = calculate_quote(fields, {"emri": "Ana", "data": "2026-01-01", "nr": "5"})
    assert quote.breakdown == []
    assert str(quote.total) == "0.00"


def test_negative_half_cent_adjustment_rounds_half_up_away_from_zero() -> None:
    fields = [fld("x", "select", 0, options=[opt("n", "N", "-0.01", "1.5")])]
    quote = calculate_quote(fields, {"x": "n"})
    assert quote.breakdown == [
        {"kind": "addon", "amount": "-0.01", "selection": "N"},
        {"kind": "adjustment", "amount": "-0.01", "selection": "N (1.5x)"},
    ]
    assert str(quote.total) == "0.00"


def test_fractional_units_reconcile_breakdown_with_total() -> None:
    fields = [fld("n1", "number_stepper", 1), fld("n2", "number_stepper", 2)]
    fields[0]["pricing_rule"] = {"mode": "per_unit", "amount": "10.01"}
    fields[1]["pricing_rule"] = {"mode": "per_unit", "amount": "10.01"}
    quote = calculate_quote(fields, {"n1": "1.5", "n2": "1.5"})
    assert quote.total == Decimal("30.04")
    assert sum(Decimal(line["amount"]) for line in quote.breakdown) == quote.total


def test_stacked_multipliers_reconcile_breakdown_with_total() -> None:
    fields = [
        fld("a", "select", 1, options=[opt("a1", "A", "1.01", "1.5")]),
        fld("b", "select", 2, options=[opt("b1", "B", "0.00", "1.5")]),
    ]
    quote = calculate_quote(fields, {"a": "a1", "b": "b1"})
    assert sum(Decimal(line["amount"]) for line in quote.breakdown) == quote.total
