"""{{field_key}} substitution. Values are stored raw and escaped here, at render time (HANDOVER 14.8)."""

import html
import re
from typing import Any

PLACEHOLDER = re.compile(r"\{\{\s*([A-Za-z0-9_]+)\s*\}\}")


def as_text(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, bool):
        return "Po" if value else "Jo"
    if isinstance(value, list):
        return ", ".join(as_text(item) for item in value)
    return str(value)


def render_subject(template: str, variables: dict[str, str]) -> str:
    """Plain text for a mail header: line breaks removed so a value cannot inject headers."""
    text = PLACEHOLDER.sub(lambda m: variables.get(m.group(1), ""), template)
    return " ".join(text.split())[:300]


def render_body_html(template: str, variables: dict[str, str]) -> str:
    """Escapes the template's literal text and every substituted value, then keeps line breaks."""
    parts: list[str] = []
    last = 0
    for match in PLACEHOLDER.finditer(template):
        parts.append(html.escape(template[last : match.start()]))
        parts.append(html.escape(variables.get(match.group(1), "")))
        last = match.end()
    parts.append(html.escape(template[last:]))
    return "".join(parts).replace("\n", "<br>")
