import json
from typing import Any

import pytest
from django.test import Client
from django.db import IntegrityError, transaction
from django.db.models.fields import NOT_PROVIDED

from apps.accounts.models import User
from apps.core.models import SiteSettings
from apps.core.schemas import validate_site_settings_data
from apps.core.services import get_settings
from apps.forms.models import FormSchema, SchemaVersion
from apps.submissions.models import Submission
from tests.pricing_cases import fld, opt

PW = "Dobra-Parole-2026!"
SNAPSHOT = [fld("paketa", "select", 0, options=[opt("basic", "Baze", "100.00")])]


def call(client: Client, method: str, path: str, body: dict[str, Any] | None = None) -> Any:
    data = json.dumps(body) if body is not None else ""
    return getattr(client, method)(path, data=data, content_type="application/json")


def login(client: Client, email: str) -> None:
    call(client, "post", "/api/auth/login", {"email": email, "password": PW})


def make_version() -> SchemaVersion:
    return SchemaVersion.objects.create(
        schema=FormSchema.objects.get(key="default"), number=1, snapshot=SNAPSHOT
    )


@pytest.fixture
def admin(db: None) -> User:
    return User.objects.create_admin("admin@example.com", PW, "Admin")


@pytest.fixture
def applicant(db: None) -> User:
    return User.objects.create_user("ana@example.com", PW, full_name="Ana")


@pytest.fixture
def ana(applicant: User) -> Client:
    client = Client()
    login(client, "ana@example.com")
    return client


@pytest.fixture
def admin_client(admin: User) -> Client:
    client = Client()
    login(client, "admin@example.com")
    return client


def configure(**values: Any) -> None:
    settings = get_settings()
    for name, value in values.items():
        setattr(settings, name, value)
    settings.save()


def submit(client: Client, version: SchemaVersion) -> str:
    response = call(
        client, "post", "/api/submissions", {"schema_version_id": version.pk, "values": {"paketa": "basic"}}
    )
    assert response.status_code == 200, response.content
    return response.json()["reference_code"]


@pytest.mark.django_db
def test_reference_codes_are_sequential_and_zero_padded(ana: Client) -> None:
    configure(reference_prefix="INS", reference_separator="-", reference_width=7, reference_next=0)
    version = make_version()

    first = submit(ana, version)
    second = submit(ana, version)

    assert first == "INS-0000000"
    assert second == "INS-0000001"
    assert get_settings().reference_next == 2


@pytest.mark.django_db
def test_reference_format_uses_configured_start_and_separator(ana: Client) -> None:
    configure(reference_prefix="POL", reference_separator="/", reference_width=5, reference_next=42)
    version = make_version()

    assert submit(ana, version) == "POL/00042"


@pytest.mark.django_db
def test_reference_generation_skips_an_existing_code(ana: Client) -> None:
    configure(reference_prefix="INS", reference_separator="-", reference_width=7, reference_next=3)
    version = make_version()
    Submission.objects.create(
        schema_version=version,
        user=User.objects.get(email="ana@example.com"),
        reference_code="INS-0000003",
        values={"paketa": "basic"},
        calculated_price="100.00",
        price_breakdown=[],
    )

    assert submit(ana, version) == "INS-0000004"


@pytest.mark.django_db
def test_reference_collision_exhaustion_rolls_back_the_counter(ana: Client) -> None:
    configure(reference_prefix="INS", reference_separator="-", reference_width=7, reference_next=0)
    version = make_version()
    user = User.objects.get(email="ana@example.com")
    Submission.objects.bulk_create(
        [
            Submission(
                schema_version=version,
                user=user,
                reference_code=f"INS-{number:07d}",
                values={"paketa": "basic"},
                calculated_price="100.00",
                price_breakdown=[],
            )
            for number in range(100)
        ]
    )

    response = call(
        ana,
        "post",
        "/api/submissions",
        {"schema_version_id": version.pk, "values": {"paketa": "basic"}},
    )

    assert response.status_code == 409
    assert get_settings().reference_next == 0
    assert Submission.objects.count() == 100


@pytest.mark.django_db
def test_site_settings_expose_and_persist_reference_fields(admin_client: Client) -> None:
    current = admin_client.get("/api/admin/site-settings")
    assert current.status_code == 200
    body = current.json()
    assert body["reference_separator"] == "-"
    assert body["reference_width"] == 7
    assert body["reference_next"] == 0

    body.update(
        {
            "reference_prefix": "ABC",
            "reference_separator": ".",
            "reference_width": 9,
            "reference_next": 125,
        }
    )
    saved = call(admin_client, "put", "/api/admin/site-settings", body)
    assert saved.status_code == 200, saved.content
    stored = SiteSettings.objects.get(pk=1)
    assert (stored.reference_prefix, stored.reference_separator, stored.reference_width) == ("ABC", ".", 9)
    assert stored.reference_next == 125


@pytest.mark.django_db
def test_site_settings_cannot_lower_the_next_reference_number(admin_client: Client) -> None:
    configure(reference_next=100)
    current = admin_client.get("/api/admin/site-settings").json()
    current["reference_next"] = 99

    response = call(admin_client, "put", "/api/admin/site-settings", current)

    assert response.status_code == 422
    assert get_settings().reference_next == 100


@pytest.mark.django_db
def test_site_settings_reject_an_invalid_separator(
    admin_client: Client, admin: User
) -> None:
    current = admin_client.get("/api/admin/site-settings").json()
    current["reference_separator"] = "::"
    response = call(admin_client, "put", "/api/admin/site-settings", current)
    assert response.status_code == 422


def test_validation_defaults_fill_missing_reference_fields() -> None:
    data = validate_site_settings_data(
        {
            "site_name": "App",
            "reference_prefix": "INS",
        }
    )
    assert data["reference_separator"] == "-"
    assert data["reference_width"] == 7
    assert data["reference_next"] == 0


@pytest.mark.django_db
def test_submission_reference_has_no_implicit_model_default(ana: Client) -> None:
    version = make_version()
    field = Submission._meta.get_field("reference_code")

    assert field.default is NOT_PROVIDED
    with pytest.raises(IntegrityError), transaction.atomic():
        Submission.objects.create(
            schema_version=version,
            user=User.objects.get(email="ana@example.com"),
            values={"paketa": "basic"},
            calculated_price="100.00",
            price_breakdown=[],
        )


@pytest.mark.django_db
def test_reference_exhaustion_refuses_overlength_code_and_rolls_back_counter(ana: Client) -> None:
    configure(reference_prefix="ABCDEFGHI", reference_separator="-", reference_width=10, reference_next=10**12)
    version = make_version()

    response = call(
        ana,
        "post",
        "/api/submissions",
        {"schema_version_id": version.pk, "values": {"paketa": "basic"}},
    )

    assert response.status_code == 409
    settings = get_settings()
    assert settings.reference_next == 10**12
    assert Submission.objects.count() == 0
