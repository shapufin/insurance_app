from typing import TYPE_CHECKING, Any

from django.contrib.auth.base_user import BaseUserManager

if TYPE_CHECKING:
    from .models import User


class UserManager(BaseUserManager["User"]):
    """Email is the login. Roles are plain strings: "user" or "admin"."""

    def _create(self, email: str, password: str | None, **extra: Any) -> User:
        if not email:
            raise ValueError("Adresa e email-it është e detyrueshme.")
        user = self.model(email=self.normalize_email(email).lower(), **extra)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_user(self, email: str, password: str | None = None, **extra: Any) -> User:
        extra.setdefault("role", "user")
        return self._create(email, password, **extra)

    def create_admin(self, email: str, password: str, full_name: str = "") -> User:
        return self._create(email, password, full_name=full_name, role="admin")
