import pytest
from django.test import Client


@pytest.mark.django_db
def test_health_returns_200_and_ok() -> None:
    response = Client().get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


@pytest.mark.django_db
def test_sqlite_round_trip() -> None:
    from django.contrib.auth import get_user_model

    User = get_user_model()
    user = User.objects.create_user(email="roundtrip@example.com", password=None)
    fetched = User.objects.get(pk=user.pk)
    assert fetched.email == "roundtrip@example.com"
    assert fetched.check_password("x") is False
