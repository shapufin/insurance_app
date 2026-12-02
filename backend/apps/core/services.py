from .models import SiteSettings

SINGLETON_PK = 1


def get_settings() -> SiteSettings:
    """Return the one settings row, creating it with defaults on first read."""
    settings, _ = SiteSettings.objects.get_or_create(pk=SINGLETON_PK)
    return settings
