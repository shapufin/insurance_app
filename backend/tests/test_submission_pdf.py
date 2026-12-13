"""Quote PDF endpoint: bytes, content type, and a total read from the database.

The price is set on the server. A PDF never takes a total from the request, so a
price change followed by a fresh PDF must show the new stored total.
"""

import io
import json
from typing import Any

import pypdf
import pytest
from django.test import Client

from apps.accounts.models import User
from apps.forms.models import FormSchema, SchemaVersion
from apps.submissions.models import Submission
from tests.pricing_cases import fld, opt

PW = "Dobra-Parole-2026!"

SNAPSHOT = [
    fld(
        "paketa",
        "select",
        0,
        options=[opt("basic", "Baze", "100.00"), opt("plus", "Plus", "250.00")],
    ),
    fld("ch", "checkbox", 1, price_delta="30.00"),
]


def call(client: Client, method: str, path: str, body: dict[str, Any] | None = None) -> Any:
    data = json.dumps(body) if body is not None else ""
    return getattr(client, method)(path, data=data, content_type="application/json")


@pytest.fixture
def version(db: None) -> SchemaVersion:
    return SchemaVersion.objects.create(
        schema=FormSchema.objects.get(key="default"), number=1, snapshot=SNAPSHOT
    )


@pytest.fixture
def ana(db: None) -> Client:
    User.objects.create_user("ana@example.com", PW, full_name="Ana")
    client = Client()
    call(client, "post", "/api/auth/login", {"email": "ana@example.com", "password": PW})
    return client


@pytest.fixture
def euro_user(db: None) -> User:
    return User.objects.create_user("euro@example.com", PW, full_name="Blerina – €")


@pytest.fixture
def euro_client(euro_user: User) -> Client:
    client = Client()
    call(client, "post", "/api/auth/login", {"email": "euro@example.com", "password": PW})
    return client


def pdf_text(client: Client, submission_id: int) -> str:
    response = client.get(f"/api/submissions/{submission_id}/quote.pdf")
    assert response.status_code == 200
    assert response["Content-Type"] == "application/pdf"
    body = b"".join(response.streaming_content) if response.streaming else response.content
    assert body.startswith(b"%PDF")
    reader = pypdf.PdfReader(io.BytesIO(body))
    return "\n".join(page.extract_text() or "" for page in reader.pages)


@pytest.mark.django_db
def test_quote_pdf_returns_pdf_bytes_and_the_stored_total(
    ana: Client, version: SchemaVersion
) -> None:
    created = call(
        ana, "post", "/api/submissions", {"schema_version_id": version.pk, "values": {"paketa": "basic"}}
    )
    assert created.status_code == 200
    submission = Submission.objects.get(pk=created.json()["id"])
    assert str(submission.calculated_price) == "100.00"

    text = pdf_text(ana, submission.pk)
    assert "100.00" in text


@pytest.mark.django_db
def test_quote_pdf_after_price_change_shows_new_stored_total(
    ana: Client, version: SchemaVersion
) -> None:
    created = call(
        ana, "post", "/api/submissions", {"schema_version_id": version.pk, "values": {"paketa": "basic"}}
    )
    submission_id = created.json()["id"]
    assert "100.00" in pdf_text(ana, submission_id)

    changed = call(
        ana,
        "patch",
        f"/api/submissions/{submission_id}",
        {"values": {"paketa": "plus", "ch": True}},
    )
    assert changed.status_code == 200
    stored = Submission.objects.get(pk=submission_id)
    assert str(stored.calculated_price) == "280.00"

    text = pdf_text(ana, submission_id)
    assert "280.00" in text
    assert "100.00" not in text


@pytest.mark.django_db
def test_quote_pdf_requires_login() -> None:
    assert Client().get("/api/submissions/1/quote.pdf").status_code == 401


@pytest.mark.django_db
def test_quote_pdf_is_404_for_another_users_submission(
    ana: Client, version: SchemaVersion
) -> None:
    created = call(
        ana, "post", "/api/submissions", {"schema_version_id": version.pk, "values": {"paketa": "basic"}}
    )
    submission_id = created.json()["id"]

    User.objects.create_user("bob@example.com", PW, full_name="Bob")
    bob = Client()
    call(bob, "post", "/api/auth/login", {"email": "bob@example.com", "password": PW})
    assert bob.get(f"/api/submissions/{submission_id}/quote.pdf").status_code == 404


@pytest.mark.django_db
def test_quote_pdf_folds_non_latin1_characters_to_ascii(
    euro_client: Client, version: SchemaVersion
) -> None:
    """The core font is latin-1: the euro sign becomes EUR and other glyphs ASCII."""
    created = call(
        euro_client,
        "post",
        "/api/submissions",
        {"schema_version_id": version.pk, "values": {"paketa": "basic"}},
    )
    assert created.status_code == 200

    text = pdf_text(euro_client, created.json()["id"])
    assert "Blerina - EUR" in text
    assert "€" not in text
    assert "100.00 EUR" in text


@pytest.mark.django_db
def test_quote_pdf_renders_the_policy_schedule_sections(
    ana: Client, version: SchemaVersion
) -> None:
    created = call(
        ana,
        "post",
        "/api/submissions",
        {"schema_version_id": version.pk, "values": {"paketa": "basic"}},
    )
    submission_id = created.json()["id"]
    text = pdf_text(ana, submission_id)

    # Header, party blocks and the itemized premium table from the mockup schedule.
    # Core PDF fonts fold accents, so the extracted text is ASCII.
    assert "Grafiku i ofert" in text
    assert "Mbajtesi i polices" in text
    assert "Produkti dhe statusi" in text
    assert "Grafiku i detajuar i primit" in text
    assert "Perberesi" in text
    assert "Baza e llogaritjes" in text
    assert "Primi total i pagueshem" in text
    assert "100.00 EUR" in text
    # Answers stay dynamic: the submitted field label and its chosen option are printed.
    assert "Paketa" in text
    assert "Baze" in text
    assert "Â" not in text


@pytest.mark.django_db
def test_quote_pdf_follows_the_requested_locale(ana: Client, version: SchemaVersion) -> None:
    created = call(
        ana,
        "post",
        "/api/submissions",
        {"schema_version_id": version.pk, "values": {"paketa": "basic"}},
    )
    response = ana.get(f"/api/submissions/{created.json()['id']}/quote.pdf?locale=en")
    assert response.status_code == 200
    reader = pypdf.PdfReader(io.BytesIO(response.content))
    text = "\n".join(page.extract_text() or "" for page in reader.pages)

    assert "Policy quote schedule" in text
    assert "Policyholder" in text
    assert "Itemized premium schedule" in text
    assert "Total payable premium" in text
    assert "Application details" in text
    assert "Grafiku" not in text


@pytest.mark.django_db
def test_quote_pdf_repeats_the_footer_on_every_page(ana: Client, euro_user: User) -> None:
    fields = [
        fld(f"field_{index}", "text", index, is_active=True)
        for index in range(40)
    ]
    version = SchemaVersion.objects.create(
        schema=FormSchema.objects.get(key="default"), number=2, snapshot=fields
    )
    values = {f"field_{index}": "A long answer that wraps across the page. " * 4 for index in range(40)}
    submission = Submission.objects.create(
        schema_version=version,
        user=euro_user,
        reference_code="APP-MULTI",
        values=values,
        calculated_price="12.00",
        price_breakdown=[{"kind": "base", "amount": "12.00", "selection": "Policy base issuance"}],
    )
    client = Client()
    call(client, "post", "/api/auth/login", {"email": "euro@example.com", "password": PW})
    response = client.get(f"/api/submissions/{submission.pk}/quote.pdf")
    assert response.status_code == 200
    reader = pypdf.PdfReader(io.BytesIO(response.content))
    pages = [page.extract_text() or "" for page in reader.pages]

    assert len(pages) >= 2
    for page in pages:
        assert "APP-MULTI" in page
        assert "Faqja" in page
    assert "Detajet e aplikimit" in "\n".join(pages)


@pytest.mark.django_db
def test_quote_pdf_inline_allows_same_origin_framing_while_download_stays_deny(
    ana: Client, version: SchemaVersion
) -> None:
    created = call(
        ana, "post", "/api/submissions", {"schema_version_id": version.pk, "values": {"paketa": "basic"}}
    )
    submission_id = created.json()["id"]

    download = ana.get(f"/api/submissions/{submission_id}/quote.pdf")
    assert download.status_code == 200
    assert download["Content-Disposition"].startswith("attachment;")
    assert download["X-Frame-Options"] == "DENY"

    inline = ana.get(f"/api/submissions/{submission_id}/quote.pdf?inline=1")
    assert inline.status_code == 200
    assert inline["Content-Disposition"].startswith("inline;")
    assert inline["X-Frame-Options"] == "SAMEORIGIN"
