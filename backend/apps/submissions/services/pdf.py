"""Render a quote PDF from one stored submission.

The total and the breakdown are read from the submission row only. Nothing here
accepts a price from the request, so a re-render always matches the database.

The layout mirrors the policy quote schedule in the design mockup: brand header,
policyholder and product blocks, an itemized premium table with a strong total
rule, the signature and issuer block, then the submitted answers. Every section
is driven by the stored snapshot, so a form with more fields simply prints more.
"""

import base64
import unicodedata
from io import BytesIO
from typing import Any

from django.utils import timezone
from fpdf import FPDF
from fpdf.errors import FPDFException

from apps.core.services import get_settings
from apps.submissions.models import Submission

INK = (15, 23, 42)
MUTED = (100, 116, 139)
LINE = (226, 232, 240)
SOFT = (241, 245, 249)
WHITE = (255, 255, 255)

PAGE_LEFT = 15
PAGE_RIGHT = 195
CONTENT_WIDTH = PAGE_RIGHT - PAGE_LEFT

LABELS: dict[str, dict[str, Any]] = {
    "sq": {
        "underwriting": "Portali i nënshkrimit dhe policës",
        "schedule": "Grafiku i ofertës së policës",
        "policyholder": "Mbajtësi i policës",
        "product_status": "Produkti dhe statusi",
        "schema_version": "Versioni i skemës",
        "period": "Periudha",
        "itemized": "Grafiku i detajuar i primit",
        "component": "Përbërësi",
        "basis": "Baza e llogaritjes",
        "amount": "Shuma",
        "total": "Primi total i pagueshëm",
        "signature": "Nënshkrimi i mbajtësit të policës",
        "signed_by": "Nënshkruar elektronikisht nga {name}",
        "issuer": "Lëshuesi i autorizuar",
        "details": "Detajet e aplikimit",
        "base": "Bazë",
        "addon": "Shtesë",
        "adjustment": "Rregullim",
        "included": "Përfshirë",
        "accepted": "Pranuar",
        "not_accepted": "Nuk është pranuar",
        "yes": "Po",
        "no": "Jo",
        "traveler": "Udhëtar",
        "signed": "Nënshkruar",
        "consent": "Pëlqimi dhe deklaratat",
        "page": "Faqja",
        "status": {"pending": "Në shqyrtim", "approved": "Miratuar", "rejected": "Refuzuar"},
    },
    "en": {
        "underwriting": "Underwriting & Policy Portal",
        "schedule": "Policy quote schedule",
        "policyholder": "Policyholder",
        "product_status": "Product & status",
        "schema_version": "Schema version",
        "period": "Coverage period",
        "itemized": "Itemized premium schedule",
        "component": "Component",
        "basis": "Calculation basis",
        "amount": "Amount",
        "total": "Total payable premium",
        "signature": "Policyholder signature",
        "signed_by": "Signed electronically by {name}",
        "issuer": "Authorized issuer",
        "details": "Application details",
        "base": "Base",
        "addon": "Extra",
        "adjustment": "Adjustment",
        "included": "Included",
        "accepted": "Accepted",
        "not_accepted": "Not accepted",
        "yes": "Yes",
        "no": "No",
        "traveler": "Traveler",
        "signed": "Signed",
        "consent": "Consent and declarations",
        "page": "Page",
        "status": {"pending": "Pending", "approved": "Approved", "rejected": "Rejected"},
    },
}

_ASCII_MAP = str.maketrans(
    {
        "€": "EUR",
        "\u2013": "-",
        "\u2014": "-",
        "\u2018": "'",
        "\u2019": "'",
        "\u201c": '"',
        "\u201d": '"',
        "\u2022": "*",
        "\u2026": "...",
    }
)


def _text(value: Any) -> str:
    """Core fonts are latin-1; fold to ASCII equivalents so a label can never break a PDF."""
    text = str(value if value is not None else "").translate(_ASCII_MAP)
    text = unicodedata.normalize("NFKD", text)
    text = "".join(ch for ch in text if not unicodedata.combining(ch))
    return text.encode("latin-1", "replace").decode("latin-1")


def _labels(locale: str) -> dict[str, Any]:
    return LABELS.get(locale, LABELS["sq"])


def _hex_rgb(value: str, fallback: tuple[int, int, int]) -> tuple[int, int, int]:
    raw = (value or "").strip().lstrip("#")
    if len(raw) != 6:
        return fallback
    try:
        return tuple(int(raw[index : index + 2], 16) for index in (0, 2, 4))  # type: ignore[return-value]
    except ValueError:
        return fallback


def _money(value: Any, symbol: str) -> str:
    return f"{value} {symbol}"


def _clip(pdf: FPDF, value: Any, width: float) -> str:
    text = _text(value)
    if pdf.get_string_width(text) <= width:
        return text
    while text and pdf.get_string_width(f"{text}...") > width:
        text = text[:-1]
    return f"{text}..."


def _answer_text(
    field: dict[str, Any],
    value: Any,
    upload_names: list[str],
    labels: dict[str, Any],
) -> str:
    field_type = str(field.get("field_type", "text"))
    if field_type == "file_upload":
        return ", ".join(upload_names)
    if field_type in {"section_divider", "formula_display"}:
        return ""
    if field_type == "signature":
        return labels["signed"] if value else ""
    if field_type == "date_range" and isinstance(value, dict):
        return " - ".join(str(value.get(key, "")) for key in ("start", "end") if value.get(key))
    if field_type == "repeatable_group" and isinstance(value, list):
        children = (field.get("config") or {}).get("children", [])
        child_labels = {
            str(child.get("field_key")): str(child.get("label", child.get("field_key", "")))
            for child in children
            if isinstance(child, dict)
        }
        lines = []
        for index, row in enumerate(value):
            if not isinstance(row, dict):
                continue
            parts = [
                f"{child_labels.get(key, key)}: {answer}"
                for key, answer in row.items()
                if answer not in (None, "")
            ]
            lines.append(f"{labels['traveler']} {index + 1}: " + "; ".join(parts))
        return "\n".join(lines)
    if isinstance(value, bool):
        if field_type == "consent":
            return labels["accepted"] if value else labels["not_accepted"]
        return labels["yes"] if value else labels["no"]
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
        return labels["accepted"] if value is True else labels["not_accepted"] if value is False else ""
    return text


def _signature_data_url(submission: Submission) -> str | None:
    values = submission.values or {}
    for field in submission.schema_version.snapshot or []:
        if not isinstance(field, dict) or field.get("field_type") != "signature":
            continue
        value = values.get(str(field.get("field_key")))
        if isinstance(value, str) and value.startswith("data:image/"):
            return value
    return None


def _image_from_data_url(value: str) -> BytesIO | None:
    try:
        _header, payload = value.split(",", 1)
        return BytesIO(base64.b64decode(payload))
    except (ValueError, TypeError):
        return None


def _date_range(submission: Submission) -> tuple[str, str] | None:
    values = submission.values or {}
    for field in submission.schema_version.snapshot or []:
        if not isinstance(field, dict) or field.get("field_type") != "date_range":
            continue
        value = values.get(str(field.get("field_key")))
        if isinstance(value, dict) and (value.get("start") or value.get("end")):
            return str(value.get("start") or ""), str(value.get("end") or "")
    return None


class QuotePdf(FPDF):
    def __init__(self, *, locale: str, reference: str, footer_note: str) -> None:
        super().__init__(orientation="P", unit="mm", format="A4")
        self.locale = locale
        self.reference = reference
        self.footer_note = footer_note
        self.set_margins(PAGE_LEFT, 15, PAGE_LEFT)
        self.set_auto_page_break(auto=True, margin=24)
        self.alias_nb_pages()

    def footer(self) -> None:
        labels = _labels(self.locale)
        self.set_y(-18)
        self.set_draw_color(*LINE)
        self.set_line_width(0.2)
        self.line(PAGE_LEFT, self.get_y(), PAGE_RIGHT, self.get_y())
        self.set_y(-16)
        self.set_font("Helvetica", size=7)
        self.set_text_color(*MUTED)
        self.cell(120, 3.5, _clip(self, self.footer_note, 115))
        self.cell(0, 3.5, _text(self.reference), align="R")
        self.set_y(-11)
        self.cell(
            0,
            3.5,
            _text(f"{labels['page']} {self.page_no()}/{{nb}}"),
            align="R",
        )


def _divider(pdf: FPDF, gap: float = 5) -> None:
    pdf.ln(gap)
    pdf.set_draw_color(*LINE)
    pdf.set_line_width(0.2)
    y = pdf.get_y()
    pdf.line(PAGE_LEFT, y, PAGE_RIGHT, y)
    pdf.ln(gap)


def _header(pdf: QuotePdf, submission: Submission, labels: dict[str, Any], accent: tuple[int, int, int], site_name: str, tagline: str) -> None:
    pdf.set_fill_color(*accent)
    pdf.rect(PAGE_LEFT, 14, 13, 13, style="F", round_corners=True, corner_radius=2.5)
    pdf.set_fill_color(*WHITE)
    pdf.polygon(
        [(21.5, 16.8), (25.0, 18.0), (25.0, 20.7), (21.5, 24.0), (18.0, 20.7), (18.0, 18.0)],
        style="F",
    )

    pdf.set_xy(31, 14)
    pdf.set_font("Helvetica", style="B", size=15)
    pdf.set_text_color(*INK)
    pdf.cell(90, 7, _text(site_name))

    pdf.set_xy(31, 21)
    pdf.set_font("Helvetica", size=8.5)
    pdf.set_text_color(*MUTED)
    pdf.cell(90, 4, _text(tagline))

    pdf.set_xy(105, 14)
    pdf.set_font("Helvetica", size=8.5)
    pdf.set_text_color(*MUTED)
    pdf.cell(90, 5, _text(labels["schedule"]), align="R")

    pdf.set_xy(105, 18.5)
    pdf.set_font("Helvetica", style="B", size=13)
    pdf.set_text_color(*INK)
    pdf.cell(90, 6, _text(submission.reference_code), align="R")

    pdf.set_xy(105, 25)
    pdf.set_font("Helvetica", size=8)
    pdf.set_text_color(*MUTED)
    created = timezone.localtime(submission.created_at).strftime("%d.%m.%Y, %H:%M")
    pdf.cell(90, 4, _text(created), align="R")

    pdf.set_y(33)
    pdf.set_draw_color(*LINE)
    pdf.line(PAGE_LEFT, 33, PAGE_RIGHT, 33)
    pdf.set_y(40)


def _meta_block(pdf: FPDF, submission: Submission, labels: dict[str, Any]) -> None:
    owner = submission.user
    name = " ".join(part for part in (owner.first_name, owner.last_name) if part).strip()
    name = name or owner.full_name or owner.email
    start_y = pdf.get_y()

    pdf.set_font("Helvetica", size=8.5)
    pdf.set_text_color(*MUTED)
    pdf.cell(90, 4.5, _text(labels["policyholder"]))
    pdf.ln(5.5)
    pdf.set_font("Helvetica", style="B", size=11.5)
    pdf.set_text_color(*INK)
    pdf.cell(90, 5.5, _text(name))
    pdf.ln(6)
    pdf.set_font("Helvetica", size=9)
    pdf.set_text_color(*MUTED)
    pdf.cell(90, 4.5, _text(owner.email))
    pdf.ln(4.5)
    if owner.phone:
        pdf.cell(90, 4.5, _text(owner.phone))
    left_bottom = pdf.get_y() + 4.5

    pdf.set_y(start_y)
    pdf.set_x(105)
    pdf.set_font("Helvetica", size=8.5)
    pdf.set_text_color(*MUTED)
    pdf.cell(90, 4.5, _text(labels["product_status"]), align="R")
    pdf.set_y(start_y + 5.5)
    pdf.set_x(105)
    pdf.set_font("Helvetica", style="B", size=11.5)
    pdf.set_text_color(*INK)
    pdf.cell(90, 5.5, _clip(pdf, submission.schema_version.title or submission.schema_version.schema.title, 90), align="R")
    pdf.set_y(start_y + 11.5)
    pdf.set_x(105)
    pdf.set_font("Helvetica", size=9)
    pdf.set_text_color(*MUTED)
    status = labels["status"].get(submission.status, submission.status)
    pdf.cell(
        90,
        4.5,
        _text(f"{labels['schema_version']} {submission.schema_version.number} · {status}"),
        align="R",
    )
    range_value = _date_range(submission)
    right_bottom = pdf.get_y() + 4.5
    if range_value:
        pdf.set_x(105)
        pdf.cell(90, 4.5, _text(f"{labels['period']}: {range_value[0]} - {range_value[1]}"), align="R")
        right_bottom = pdf.get_y() + 4.5

    pdf.set_y(max(left_bottom, right_bottom))


def _schedule(pdf: FPDF, submission: Submission, labels: dict[str, Any], symbol: str) -> None:
    pdf.set_font("Helvetica", style="B", size=9)
    pdf.set_text_color(*INK)
    pdf.cell(0, 6, _text(f"{labels['itemized']} ({symbol})"), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(1.5)

    columns = ((PAGE_LEFT, 90), (105, 60), (165, 30))
    pdf.set_font("Helvetica", style="B", size=8)
    pdf.set_text_color(*MUTED)
    for x, width in columns:
        pdf.set_x(x)
        align = "R" if width == 30 else "L"
        text = labels["component"] if x == PAGE_LEFT else labels["basis"] if x == 105 else labels["amount"]
        pdf.cell(width, 5, _text(text), align=align)
    pdf.ln(5.5)
    pdf.set_draw_color(*LINE)
    pdf.line(PAGE_LEFT, pdf.get_y(), PAGE_RIGHT, pdf.get_y())
    pdf.ln(1.5)

    breakdown = submission.price_breakdown or []
    for line in breakdown:
        kind = str(line.get("kind", ""))
        selection = str(line.get("selection", ""))
        included = selection in {"Included", labels["included"]}
        basis = "-" if included else labels.get(kind, kind)
        component = labels["included"] if included else selection
        amount = _money(line.get("amount", "0.00"), symbol)
        pdf.set_font("Helvetica", size=9)
        pdf.set_text_color(*INK)
        pdf.set_x(columns[0][0])
        pdf.cell(columns[0][1], 7, _clip(pdf, component, columns[0][1] - 3))
        pdf.set_x(columns[1][0])
        pdf.set_text_color(*MUTED)
        pdf.cell(columns[1][1], 7, _clip(pdf, basis, columns[1][1] - 3))
        pdf.set_x(columns[2][0])
        pdf.set_text_color(*INK)
        pdf.cell(columns[2][1], 7, _text(amount), align="R")
        pdf.ln(7)

    if not breakdown:
        pdf.set_font("Helvetica", size=9)
        pdf.set_text_color(*MUTED)
        pdf.cell(0, 7, _text("-"), new_x="LMARGIN", new_y="NEXT")

    pdf.ln(1)
    pdf.set_draw_color(*INK)
    pdf.set_line_width(0.6)
    y = pdf.get_y()
    pdf.line(PAGE_LEFT, y, PAGE_RIGHT, y)
    pdf.set_line_width(0.2)
    pdf.ln(2)
    pdf.set_font("Helvetica", style="B", size=12.5)
    pdf.set_text_color(*INK)
    pdf.cell(120, 8, _text(labels["total"]))
    pdf.cell(0, 8, _text(_money(submission.calculated_price, symbol)), align="R")


def _signature(pdf: FPDF, submission: Submission, labels: dict[str, Any], site_name: str, support_email: str) -> None:
    start_y = pdf.get_y() + 2
    pdf.set_y(start_y)
    pdf.set_font("Helvetica", size=8.5)
    pdf.set_text_color(*MUTED)
    pdf.cell(90, 4.5, _text(labels["signature"]))
    pdf.set_xy(105, start_y)
    pdf.cell(90, 4.5, _text(labels["issuer"]), align="R")

    owner = submission.user
    name = " ".join(part for part in (owner.first_name, owner.last_name) if part).strip()
    name = name or owner.full_name or owner.email

    data_url = _signature_data_url(submission)
    image = _image_from_data_url(data_url) if data_url else None
    if image is not None:
        try:
            pdf.image(image, x=PAGE_LEFT, y=start_y + 6, h=13, keep_aspect_ratio=True)
        except (FPDFException, OSError, ValueError):
            # A malformed stored data URL must not break the whole quote.
            image = None
    if image is None:
        pdf.set_xy(PAGE_LEFT, start_y + 6)
        pdf.set_font("Helvetica", style="I", size=9)
        pdf.set_text_color(*MUTED)
        pdf.cell(90, 10, _clip(pdf, labels["signed_by"].format(name=name), 88))

    pdf.set_xy(105, start_y + 6)
    pdf.set_font("Helvetica", style="B", size=9.5)
    pdf.set_text_color(*INK)
    pdf.cell(90, 4.5, _text(site_name), align="R")
    pdf.set_xy(105, start_y + 10.5)
    pdf.set_font("Helvetica", size=8.5)
    pdf.set_text_color(*MUTED)
    pdf.cell(90, 4.5, _text(support_email), align="R")
    pdf.set_y(start_y + 21)


def _details(pdf: FPDF, submission: Submission, labels: dict[str, Any]) -> None:
    values = submission.values or {}
    uploads_by_field: dict[str, list[str]] = {}
    for upload in submission.uploads.filter(submission__isnull=False).order_by("created_at", "id"):
        uploads_by_field.setdefault(upload.field_key, []).append(upload.original_name)

    rows: list[tuple[str, str]] = []
    for field in sorted(
        (item for item in submission.schema_version.snapshot or [] if isinstance(item, dict)),
        key=lambda item: (item.get("position", 0), str(item.get("field_key", ""))),
    ):
        if not field.get("is_active", True):
            continue
        key = str(field.get("field_key") or "")
        answer = _answer_text(field, values.get(key), uploads_by_field.get(key, []), labels)
        if answer:
            rows.append((_text(field.get("label") or key), answer))

    if not rows:
        return
    if pdf.get_y() > 235:
        pdf.add_page()
    pdf.set_font("Helvetica", style="B", size=9)
    pdf.set_text_color(*INK)
    pdf.cell(0, 6, _text(labels["details"]), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(1.5)
    for label, answer in rows:
        start_y = pdf.get_y()
        pdf.set_font("Helvetica", style="B", size=8.5)
        pdf.set_text_color(*MUTED)
        pdf.multi_cell(55, 4.5, label)
        left_bottom = pdf.get_y()
        pdf.set_xy(70, start_y)
        pdf.set_font("Helvetica", size=9)
        pdf.set_text_color(*INK)
        pdf.multi_cell(125, 4.5, _text(answer))
        right_bottom = pdf.get_y()
        pdf.set_y(max(left_bottom, right_bottom) + 1.5)


def _consent(pdf: FPDF, submission: Submission, labels: dict[str, Any]) -> None:
    evidence = submission.consent_evidence or []
    if not evidence:
        return
    if pdf.get_y() > 240:
        pdf.add_page()
    pdf.ln(2)
    pdf.set_font("Helvetica", style="B", size=9)
    pdf.set_text_color(*INK)
    pdf.cell(0, 6, _text(labels["consent"]), new_x="LMARGIN", new_y="NEXT")
    for item in evidence:
        if not isinstance(item, dict):
            continue
        meta = (
            f"{item.get('field_key', 'consent')} · {str(item.get('locale', 'sq')).upper()}"
            f" · {labels['schema_version']} {item.get('schema_version', '')}"
            f" · {item.get('accepted_at', '')}"
        )
        pdf.set_font("Helvetica", style="B", size=8)
        pdf.set_text_color(*MUTED)
        pdf.multi_cell(CONTENT_WIDTH, 4.5, _text(meta))
        pdf.set_font("Helvetica", size=8.5)
        pdf.set_text_color(*INK)
        pdf.multi_cell(CONTENT_WIDTH, 4.5, _text(item.get("accepted_text", "")))
        pdf.ln(1)


def render_quote_pdf(submission: Submission, locale: str = "sq") -> bytes:
    """A4 quote schedule: header, parties, premium table, signature, answers."""
    settings = get_settings()
    labels = _labels(locale)
    pdf = QuotePdf(
        locale=locale,
        reference=submission.reference_code,
        footer_note=settings.footer_note,
    )
    pdf.add_page()
    accent = _hex_rgb(settings.brand_accent, (15, 118, 110))
    _header(
        pdf,
        submission,
        labels,
        accent,
        settings.site_name,
        settings.site_tagline or labels["underwriting"],
    )
    _meta_block(pdf, submission, labels)
    _divider(pdf)
    _schedule(pdf, submission, labels, settings.currency_symbol)
    _divider(pdf)
    _signature(pdf, submission, labels, settings.site_name, settings.support_email)
    _divider(pdf)
    _details(pdf, submission, labels)
    _consent(pdf, submission, labels)

    output = pdf.output()
    if output is None:
        raise RuntimeError("PDF renderer returned no document bytes.")
    return bytes(output)
