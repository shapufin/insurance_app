from django.http import HttpRequest
from ninja import Router, Schema
from ninja.errors import HttpError

from apps.accounts.access import enforce_csrf, require_admin
from apps.submissions.access import readable_submission

from .services import AiNotConfigured, AiUnavailable, summarize_submission

router = Router(tags=["ai"])


class SummaryOut(Schema):
    submission_id: int
    summary: str


@router.post(
    "/ai/submissions/{submission_id}/summary",
    response={200: SummaryOut, 401: dict, 403: dict, 404: dict, 503: dict},
)
def post_submission_summary(request: HttpRequest, submission_id: int) -> SummaryOut:
    enforce_csrf(request)
    require_admin(request)
    submission = readable_submission(request, submission_id)
    try:
        summary = summarize_submission(submission)
    except AiNotConfigured:
        raise HttpError(503, "Shërbimi i AI nuk është konfiguruar në këtë server.")
    except AiUnavailable:
        raise HttpError(503, "Shërbimi i AI nuk është i disponueshëm për momentin.")
    return SummaryOut(submission_id=submission.pk, summary=summary)
