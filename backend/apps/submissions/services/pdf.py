"""Render a quote PDF from one stored submission.

The total and the breakdown are read from the submission row only. Nothing here
accepts a price from the request, so a re-render always matches the database.
"""

import unicodedata
from decimal import Decimal
from typing import Any

from fpdf import FPDF

from apps.core.services import get_settings
from apps.submissions.models import Submission

_ASCII_MAP = str.maketrans(
    {
        "€": "EUR",
        "–": "-",
        "—": "-",
        "‘": "'",
        "’": "'",
        "“": '"',
        "”": '"',
        "•": "*",
        "…": "...",
    }
)


def _text(value: Any) -> str:
    """Core fonts are latin-1; fold to ASCII equivalents so a label can never break a PDF."""
    text = str(value if value is not None else "").translate(_ASCII_MAP)
    text = unicodedata.normalize("NFKD", text)
    text = "".join(ch for ch in text if not unicodedata.combining(ch))
    return text.encode("latin-1", "replace").decode("latin-1")


def _money(value: Decimal | str, symbol: str) -> str:
    return f"{value} {symbol}"


def _write_rows(pdf: FPDF, rows: list[tuple[str, str]]) -> None:
    pdf.set_font("Helvetica", size=10)
    for label, value in rows:
        pdf.cell(90, 7, _text(label), border=0)
        pdf.cell(0, 7, _text(value), border=0, align="R", new_x="LMARGIN", new_y="NEXT")


def _answer_text(field: dict[str, Any], value: Any, upload_names: list[str]) -> str:
    field_type = str(field.get("field_type", "text"))
    if field_type == "file_upload":
        return ", ".join(upload_names)
    if field_type in {"section_divider", "formula_display", "signature"}:
        return ""
    if field_type == "date_range" and isinstance(value, dict):
        return " - ".join(str(value.get(key, "")) for key in ("start", "end") if value.get(key))
    if field_type == "repeatable_group" and isinstance(value, list):
        children = (field.get("config") or {}).get("children", [])
        labels = {
            str(child.get("field_key")): str(child.get("label", child.get("field_key", "")))
            for child in children
            if isinstance(child, dict)
        }
        return "\n".join(
            f"Traveler {index + 1}: "
            + "; ".join(f"{labels.get(key, key)}: {answer}" for key, answer in row.items() if answer not in (None, ""))
            for index, row in enumerate(value)
            if isinstance(row, dict)
        )
    if isinstance(value, bool):
        return "Yes" if value else "No"
    if isinstance(value, list):
        return ", ".join(str(item) for item in value if item not in (None, ""))
    if isinstance(value, dict):
        return ", ".join(f"{key}: {item}" for key, item in value.items())
    text = str(value if value is not None else "")
    if field_type in {"select", "radio", "price_tier"}:
        for option in field.get("options", []):
            if isinstance(option, dict) and str(option.get("value")) == text:
                return str(option.get("label", text))
    if field_type == "consent":
        return "Accepted" if value is True else "Not accepted" if value is False else ""
    return text


def render_quote_pdf(submission: Submission) -> bytes:
    """A one page A4 quote: header, applicant and form lines, priced breakdown, total."""
    settings = get_settings()
    pdf = FPDF(orientation="P", unit="mm", format="A4")
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()

    pdf.set_font("Helvetica", style="B", size=10)
    pdf.cell(0, 7, _text(settings.site_name), new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", style="B", size=18)
    pdf.cell(0, 12, _text("Oferta e sigurimit"), new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", size=11)
    pdf.cell(0, 8, _text(f"Referenca: {submission.reference_code}"), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(4)

    owner = submission.user
    name = " ".join(part for part in (owner.first_name, owner.last_name) if part).strip()
    rows: list[tuple[str, str]] = [
        ("Aplikanti", name or owner.full_name or owner.email),
        ("Email", owner.email),
        ("Formulari", submission.schema_version.title or submission.schema_version.schema.title),
        ("Data", submission.created_at.strftime("%d.%m.%Y")),
    ]
    _write_rows(pdf, rows)
    pdf.ln(6)

    answer_rows: list[tuple[str, str]] = []
    values = submission.values or {}
    uploads_by_field: dict[str, list[str]] = {}
    for upload in submission.uploads.filter(submission__isnull=False).order_by("created_at", "id"):
        uploads_by_field.setdefault(upload.field_key, []).append(upload.original_name)
    for field in sorted(
        (item for item in submission.schema_version.snapshot or [] if isinstance(item, dict)),
        key=lambda item: (item.get("position", 0), str(item.get("field_key", ""))),
    ):
        if not field.get("is_active", True):
            continue
        key = str(field.get("field_key") or "")
        answer = _answer_text(field, values.get(key), uploads_by_field.get(key, []))
        if answer:
            answer_rows.append((str(field.get("label") or key), answer))
    if answer_rows:
        pdf.set_font("Helvetica", style="B", size=12)
        pdf.cell(0, 8, _text("Përgjigjet e aplikimit"), new_x="LMARGIN", new_y="NEXT")
        width = pdf.w - pdf.l_margin - pdf.r_margin
        for label, value in answer_rows:
            pdf.set_font("Helvetica", style="B", size=9)
            pdf.set_x(pdf.l_margin)
            pdf.multi_cell(width, 5, _text(label))
            pdf.set_font("Helvetica", size=9)
            pdf.set_x(pdf.l_margin)
            pdf.multi_cell(width, 5, _text(value))
            pdf.ln(1)
        pdf.ln(3)

    pdf.set_font("Helvetica", style="B", size=12)
    pdf.cell(0, 8, _text("Detajet e çmimit"), new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", size=10)
    breakdown = submission.price_breakdown or []
    if not breakdown:
        pdf.cell(0, 7, _text("Nuk ka zëra çmimi."), new_x="LMARGIN", new_y="NEXT")
    else:
        for line in breakdown:
            pdf.cell(120, 7, _text(line.get("selection", "")), border=0)
            pdf.cell(0, 7, _text(_money(line.get("amount", "0.00"), settings.currency_symbol)), border=0, align="R", new_x="LMARGIN", new_y="NEXT")
    pdf.ln(2)

    pdf.set_font("Helvetica", style="B", size=14)
    pdf.cell(120, 10, _text("TOTALI"), border=0)
    pdf.cell(0, 10, _text(_money(submission.calculated_price, settings.currency_symbol)), border=0, align="R", new_x="LMARGIN", new_y="NEXT")

    if submission.consent_evidence:
        pdf.ln(5)
        pdf.set_font("Helvetica", style="B", size=12)
        pdf.cell(0, 8, _text("Përputhja dhe pëlqimi"), new_x="LMARGIN", new_y="NEXT")
        for evidence in submission.consent_evidence:
            accepted_at = str(evidence.get("accepted_at", ""))
            version = str(evidence.get("schema_version", ""))
            locale = str(evidence.get("locale", "sq")).upper()
            pdf.set_font("Helvetica", style="B", size=9)
            pdf.set_x(pdf.l_margin)
            pdf.multi_cell(
                pdf.w - pdf.l_margin - pdf.r_margin,
                5,
                _text(f"{evidence.get('field_key', 'consent')} Â· {locale} Â· Version {version} Â· {accepted_at}"),
            )
            pdf.set_font("Helvetica", size=9)
            pdf.set_x(pdf.l_margin)
            pdf.multi_cell(
                pdf.w - pdf.l_margin - pdf.r_margin, 5, _text(evidence.get("accepted_text", ""))
            )

    if settings.footer_note.strip():
        pdf.ln(5)
        pdf.set_font("Helvetica", size=8)
        pdf.multi_cell(pdf.w - pdf.l_margin - pdf.r_margin, 4, _text(settings.footer_note))

    output = pdf.output()
    if output is None:
        raise RuntimeError("PDF renderer returned no document bytes.")
    return bytes(output)
