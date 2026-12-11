from typing import Any

from django.db import models


class SiteSettings(models.Model):
    """Singleton: one row, always pk=1. Read and written only through apps/core/services.py."""

    site_name = models.CharField(max_length=120, default="Veritas Cover")
    site_tagline = models.CharField(max_length=200, default="")
    portal_headline = models.CharField(max_length=200, default="")
    portal_description = models.TextField(default="", blank=True)
    support_email = models.EmailField(default="", blank=True)
    brand_accent = models.CharField(max_length=7, default="#0F766E")
    currency_symbol = models.CharField(max_length=8, default="€")
    currency_code = models.CharField(max_length=3, default="EUR")
    reference_prefix = models.CharField(max_length=8, default="APP")
    reference_separator = models.CharField(max_length=1, default="-", blank=True)
    reference_width = models.PositiveSmallIntegerField(default=7)
    reference_next = models.PositiveBigIntegerField(default=0)
    footer_note = models.CharField(max_length=300, default="", blank=True)
    submissions_enabled = models.BooleanField(default=True)
    maintenance_banner = models.CharField(max_length=300, default="", blank=True)

    class Meta:
        verbose_name_plural = "site settings"

    def save(self, *args: Any, **kwargs: Any) -> None:
        self.pk = 1
        super().save(*args, **kwargs)
