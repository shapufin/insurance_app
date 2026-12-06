from .models import SiteSettings

SINGLETON_PK = 1
REFERENCE_MAX_LENGTH = 20


def get_settings() -> SiteSettings:
    """Return the one settings row, creating it with defaults on first read."""
    settings, _ = SiteSettings.objects.get_or_create(pk=SINGLETON_PK)
    return settings


def format_reference(prefix: str, separator: str, width: int, number: int) -> str:
    """One formatter for the server, the settings preview, and tests. Width is the digit count."""
    return f"{prefix}{separator}{number:0{width}d}"


def reference_length(prefix: str, separator: str, width: int, number: int | None = None) -> int:
    digits = max(width, len(str(number))) if number is not None else width
    return len(prefix) + len(separator) + digits
