import io
import json
import logging
import urllib.error

import pytest
from django.test import Client

from apps.accounts.models import User
from apps.ai.services import summarize_submission
from apps.forms.models import FormSchema, SchemaVersion
from apps.submissions.models import Submission

PW = "Dobra-Parole-2026!"
SECRET_KEY = "sk-test-should-never-leak"
SIGNATURE_VALUE = "data:image/png;base64,SIGNATURE-SECRET-123"
LONG_ANSWER = "x" * 600
AI_UNAVAILABLE = "Shërbimi i AI nuk është i disponueshëm për momentin."


class _ModelResponse:
    def __init__(self, body: bytes) -> None:
        self._body = io.BytesIO(body)

    def __enter__(self) -> io.BytesIO:
        return self._body

    def __exit__(self, *args: object) -> None:
        return None


def _model_body(content: str = "Short summary.") -> bytes:
    return json.dumps({"choices": [{"message": {"content": content}}]}).encode("utf-8")


def login(client: Client, email: str) -> None:
    client.post(
        "/api/auth/login",
        data=json.dumps({"email": email, "password": PW}),
        content_type="application/json",
    )


def summary_path(submission_id: int) -> str:
    return f"/api/ai/submissions/{submission_id}/summary"


def post_summary(client: Client, submission_id: int):
    """POST the summary route the way the SPA does: session cookie plus CSRF header."""
    if "csrftoken" not in client.cookies:
        client.get("/api/auth/csrf")
    return client.post(
        summary_path(submission_id),
        HTTP_X_CSRFTOKEN=client.cookies["csrftoken"].value,
    )


@pytest.fixture
def applicant(db: None) -> User:
    return User.objects.create_user("ana@example.com", PW, full_name="Ana")


@pytest.fixture
def admin(db: None) -> User:
    return User.objects.create_admin("admin@example.com", PW, "Admin")


@pytest.fixture
def ana(applicant: User) -> Client:
    client = Client()
    login(client, "ana@example.com")
    return client


@pytest.fixture
def admin_client(admin: User) -> Client:
    client = Client(raise_request_exception=False)
    login(client, "admin@example.com")
    return client


@pytest.fixture
def submission(applicant: User) -> Submission:
    version = SchemaVersion.objects.create(
        schema=FormSchema.objects.get(key="default"), number=1, snapshot=[]
    )
    return Submission.objects.create(
        schema_version=version,
        user=applicant,
        reference_code="APP-TEST0001",
        values={"emri": "Ana"},
    )


@pytest.fixture
def signature_submission(applicant: User) -> Submission:
    version = SchemaVersion.objects.create(
        schema=FormSchema.objects.get(key="default"),
        number=2,
        snapshot=[
            {"field_key": "emri", "field_type": "text", "is_active": True},
            {"field_key": "nenshkrim", "field_type": "signature", "is_active": True},
        ],
    )
    return Submission.objects.create(
        schema_version=version,
        user=applicant,
        reference_code="APP-SIG0001",
        values={"emri": LONG_ANSWER, "nenshkrim": SIGNATURE_VALUE},
    )


def test_anonymous_summary_returns_401_and_never_calls_model(
    submission: Submission, monkeypatch: pytest.MonkeyPatch
) -> None:
    called = False

    def fake_summary(_submission: Submission) -> str:
        nonlocal called
        called = True
        return "should not happen"

    monkeypatch.setattr("apps.ai.api.summarize_submission", fake_summary)

    response = Client().post(summary_path(submission.pk))

    assert response.status_code == 401
    assert called is False


def test_non_admin_summary_is_forbidden_and_never_calls_model(
    ana: Client, submission: Submission, monkeypatch: pytest.MonkeyPatch
) -> None:
    called = False

    def fake_summary(_submission: Submission) -> str:
        nonlocal called
        called = True
        return "should not happen"

    monkeypatch.setattr("apps.ai.api.summarize_submission", fake_summary)

    response = post_summary(ana, submission.pk)

    assert response.status_code == 403
    assert called is False


def test_admin_gets_summary_from_mocked_model(
    admin_client: Client, submission: Submission, monkeypatch: pytest.MonkeyPatch
) -> None:
    def fake_summary(sub: Submission) -> str:
        assert sub.pk == submission.pk
        return "Short underwriting summary."

    monkeypatch.setattr("apps.ai.api.summarize_submission", fake_summary)

    response = post_summary(admin_client, submission.pk)

    assert response.status_code == 200
    assert response.json()["summary"] == "Short underwriting summary."
    assert response.json()["submission_id"] == submission.pk


def test_summary_response_never_contains_the_api_key(
    admin_client: Client,
    submission: Submission,
    monkeypatch: pytest.MonkeyPatch,
    settings,
) -> None:
    settings.AI_MODEL_API_KEY = SECRET_KEY
    monkeypatch.setattr(
        "apps.ai.api.summarize_submission", lambda _submission: "Summary text."
    )

    response = post_summary(admin_client, submission.pk)

    assert response.status_code == 200
    assert SECRET_KEY not in response.content.decode()
    assert SECRET_KEY not in json.dumps(response.json())


@pytest.mark.parametrize("error_kind", ["network", "timeout", "http"])
def test_summary_model_call_failures_return_503(
    admin_client: Client,
    submission: Submission,
    settings,
    monkeypatch: pytest.MonkeyPatch,
    error_kind: str,
) -> None:
    settings.AI_MODEL_API_KEY = SECRET_KEY

    def fail_urlopen(_request: object, timeout: float) -> None:
        if error_kind == "network":
            raise urllib.error.URLError("connection refused")
        if error_kind == "timeout":
            raise TimeoutError("timed out")
        raise urllib.error.HTTPError(
            "https://model.example.test/v1/chat/completions",
            500,
            "Server Error",
            {},
            io.BytesIO(b"provider failure"),
        )

    monkeypatch.setattr("apps.ai.services.urllib.request.urlopen", fail_urlopen)

    response = post_summary(admin_client, submission.pk)

    assert response.status_code == 503
    assert response.json()["detail"] == AI_UNAVAILABLE


@pytest.mark.parametrize(
    "body",
    [
        b"not-json",
        b"{}",
        b'{"choices": []}',
        b'{"choices": [{"message": {}}]}',
    ],
)
def test_summary_bad_model_payload_returns_503(
    admin_client: Client,
    submission: Submission,
    settings,
    monkeypatch: pytest.MonkeyPatch,
    body: bytes,
) -> None:
    settings.AI_MODEL_API_KEY = SECRET_KEY
    monkeypatch.setattr(
        "apps.ai.services.urllib.request.urlopen",
        lambda _request, timeout: _ModelResponse(body),
    )

    response = post_summary(admin_client, submission.pk)

    assert response.status_code == 503
    assert response.json()["detail"] == AI_UNAVAILABLE


def test_summary_failure_log_omits_api_key_and_response_body(
    admin_client: Client,
    submission: Submission,
    settings,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    settings.AI_MODEL_API_KEY = SECRET_KEY
    response_body = f"provider body {SECRET_KEY}"

    def fail_urlopen(_request: object, timeout: float) -> None:
        raise urllib.error.HTTPError(
            "https://model.example.test/v1/chat/completions",
            500,
            "Server Error",
            {},
            io.BytesIO(response_body.encode("utf-8")),
        )

    monkeypatch.setattr("apps.ai.services.urllib.request.urlopen", fail_urlopen)

    with caplog.at_level(logging.ERROR, logger="apps.ai.services"):
        response = post_summary(admin_client, submission.pk)

    assert response.status_code == 503
    assert response.json()["detail"] == AI_UNAVAILABLE
    assert SECRET_KEY not in caplog.text
    assert response_body not in caplog.text


def test_model_prompt_omits_signature_fields_and_truncates_answers(
    signature_submission: Submission,
    settings,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    settings.AI_MODEL_API_KEY = SECRET_KEY
    captured = {}

    def fake_urlopen(request, timeout):
        captured["payload"] = json.loads(request.data.decode("utf-8"))
        return _ModelResponse(_model_body("Short summary."))

    monkeypatch.setattr("apps.ai.services.urllib.request.urlopen", fake_urlopen)

    summarize_submission(signature_submission)

    prompt = json.loads(captured["payload"]["messages"][1]["content"])
    answers = prompt["answers"]
    assert "nenshkrim" not in answers
    assert answers["emri"] == "x" * 500
    assert SIGNATURE_VALUE not in json.dumps(captured["payload"], ensure_ascii=False)


@pytest.mark.django_db
def test_summary_post_enforces_csrf(
    admin_client: Client, submission: Submission, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The summary route is a POST: no CSRF token means 403, a valid one reaches the handler."""
    monkeypatch.setattr(
        "apps.ai.api.summarize_submission", lambda _submission: "Short summary."
    )
    strict = Client(enforce_csrf_checks=True)
    strict.cookies = admin_client.cookies
    missing = strict.post(summary_path(submission.pk))
    assert missing.status_code == 403

    strict.get("/api/auth/csrf")
    token = strict.cookies["csrftoken"].value
    allowed = strict.post(summary_path(submission.pk), HTTP_X_CSRFTOKEN=token)
    assert allowed.status_code == 200
    assert allowed.json()["summary"] == "Short summary."
