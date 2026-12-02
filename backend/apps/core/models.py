from typing import Any

from django.db import models


class SiteSettings(models.Model):
    """Singleton: one row, always pk=1. Read and written only through apps/core/services.py."""

    site_name = models.CharField(max_length=120, default="Veridian Cover")
    site_tagline = models.CharField(max_length=200, default="")
    portal_headline = models.CharField(max_length=200, default="")
    portal_description = models.TextField(default="", blank=True)
    support_email = models.EmailField(default="", blank=True)
    currency_code = models.CharField(max_length=3, default="EUR")
    reference_prefix = models.CharField(max_length=8, default="VC")
    footer_note = models.CharField(max_length=300, default="", blank=True)

    class Meta:
        verbose_name_plural = "site settings"

    def save(self, *args: Any, **kwargs: Any) -> None:
        self.pk = 1
        super().save(*args, **kwargs)
