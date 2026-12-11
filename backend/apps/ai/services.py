"""Model calls for the AI app.

The provider key is read only from Django settings, which read it only from the
server environment. It is never returned to a caller.
"""

import json
import logging
import urllib.request
from typing import Any

from django.conf import settings

from apps.submissions.models import Submission

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = (
    "You are an insurance underwriting assistant. Summarize the submission in at "
    "most three short sentences. State the product, the key answers, the calculated "
    "price and anything an underwriter should check. Do not invent facts."
)
MAX_PROMPT_ANSWER_LENGTH = 500


class AiNotConfigured(Exception):
    """Raised when the server has no model key configured."""


class AiUnavailable(Exception):
    """Raised when the model call or response cannot be used."""


def _prompt_value(value: Any) -> Any:
    if isinstance(value, str):
        return value[:MAX_PROMPT_ANSWER_LENGTH]
    if isinstance(value, list):
        return [_prompt_value(item) for item in value]
    if isinstance(value, dict):
        return {key: _prompt_value(item) for key, item in value.items()}
    return value


def _submission_prompt(submission: Submission) -> str:
    version = submission.schema_version
    signature_keys = {
        field.get("field_key")
        for field in version.snapshot or []
        if field.get("field_type") == "signature" and field.get("field_key")
    }
    values = submission.values if isinstance(submission.values, dict) else {}
    answers = {
        key: _prompt_value(value)
        for key, value in values.items()
        if key not in signature_keys
    }
    return json.dumps(
        {
            "reference_code": submission.reference_code,
            "form": version.schema.key,
            "form_title": version.title or version.schema.title,
            "status": submission.status,
            "calculated_price": str(submission.calculated_price),
            "answers": answers,
        },
        ensure_ascii=False,
        sort_keys=True,
    )


def summarize_submission(submission: Submission) -> str:
    """Call the model and return a short summary. Tests mock this function."""
    api_key = settings.AI_MODEL_API_KEY
    if not api_key:
        raise AiNotConfigured("AI_MODEL_API_KEY is not set")

    payload = {
        "model": settings.AI_MODEL_NAME,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": _submission_prompt(submission)},
        ],
        "temperature": 0.2,
    }
    http_request = urllib.request.Request(
        f"{settings.AI_MODEL_BASE_URL.rstrip('/')}/chat/completions",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(http_request, timeout=settings.AI_MODEL_TIMEOUT) as response:
            body = json.load(response)
        content = body["choices"][0]["message"]["content"]
        if not isinstance(content, str) or not content.strip():
            raise ValueError("model returned empty content")
        return content.strip()
    except Exception as exc:
        status = getattr(exc, "code", None)
        detail = type(exc).__name__ if status is None else f"{type(exc).__name__} {status}"
        logger.error("AI summary request failed: %s", detail)
        raise AiUnavailable("Shërbimi i AI nuk është i disponueshëm për momentin.") from exc
