import pytest
from django.db import OperationalError
from django.test import Client


@pytest.mark.django_db
def test_health_returns_200_and_ok() -> None:
    response = Client().get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


@pytest.mark.django_db
def test_ready_returns_200_when_database_is_reachable() -> None:
    response = Client().get("/api/ready")
    assert response.status_code == 200
    assert response.json() == {"status": "ready", "database": "ok"}


@pytest.mark.django_db
def test_ready_returns_503_without_leaking_db_details_on_failure(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from django.db import connection

    def fail_cursor() -> object:
        raise OperationalError("postgres://app:secretpass@db:5432/app")

    monkeypatch.setattr(connection, "cursor", fail_cursor)
    response = Client().get("/api/ready")
    assert response.status_code == 503
    assert response.json() == {"status": "unavailable", "database": "error"}
    assert "secretpass" not in response.content.decode("utf-8")


@pytest.mark.django_db
def test_sqlite_round_trip() -> None:
    from django.contrib.auth import get_user_model

    User = get_user_model()
    user = User.objects.create_user(email="roundtrip@example.com", password=None)
    fetched = User.objects.get(pk=user.pk)
    assert fetched.email == "roundtrip@example.com"
    assert fetched.check_password("x") is False
