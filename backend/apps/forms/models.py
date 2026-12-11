from typing import Any, ClassVar

from django.core.serializers.json import DjangoJSONEncoder
from django.db import models


class SchemaVersionImmutable(Exception):
    """Raised on any attempt to change or remove a published version (D1)."""


class SchemaVersionQuerySet(models.QuerySet["SchemaVersion"]):
    # Model.save() and Model.delete() are not the only paths: queryset calls and
    # cascades bypass them, so the guard lives here too.
    def update(self, **kwargs: Any) -> int:
        raise SchemaVersionImmutable("Versionet e publikuara nuk ndryshohen.")

    def bulk_update(self, objs: Any, fields: Any, batch_size: Any = None) -> int:
        raise SchemaVersionImmutable("Versionet e publikuara nuk ndryshohen.")

    def delete(self) -> tuple[int, dict[str, int]]:
        raise SchemaVersionImmutable("Versionet e publikuara nuk fshihen.")


class FormDesign(models.Model):
    """Admin-managed, allowlisted visual tokens for form variants."""

    key = models.SlugField(max_length=40, unique=True)
    name = models.CharField(max_length=60)
    tokens = models.JSONField(default=dict)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering: ClassVar[list[str]] = ["name", "key"]


class FormSchema(models.Model):
    """One row per form. Holds the editable draft fields and lifecycle metadata."""

    class Design(models.TextChoices):
        CLASSIC = "classic", "Klasik"
        COMPACT = "compact", "Kompakt"
        EDITORIAL = "editorial", "Editorial"

    key = models.SlugField(max_length=40, unique=True, default="default")
    title = models.CharField(max_length=150, default="Formulari i aplikimit")
    description = models.TextField(blank=True, default="")
    design = models.CharField(max_length=40, choices=Design.choices, default=Design.CLASSIC)
    design_tokens = models.JSONField(default=dict)
    translations = models.JSONField(default=dict, blank=True)
    base_fee = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    pricing_version = models.PositiveSmallIntegerField(default=1)
    draft_revision = models.PositiveIntegerField(default=1)
    retired_at = models.DateTimeField(null=True, blank=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True, db_index=True)

    def __str__(self) -> str:
        return self.title


class FormField(models.Model):
    """A draft field. Editable until publish; published fields live in SchemaVersion.snapshot."""

    class FieldType(models.TextChoices):
        TEXT = "text", "Tekst"
        EMAIL = "email", "Email"
        PHONE = "phone", "Telefon"
        COUNTRY = "country", "Shtet"
        NUMBER = "number", "Numër"
        DATE = "date", "Datë"
        BOOLEAN = "boolean", "Po/Jo"
        SELECT = "select", "Listë"
        RADIO = "radio", "Zgjedhje"
        CHECKBOX = "checkbox", "Kuti kontrolli"
        PRICE_TIER = "price_tier", "Nivel çmimi"
        SIGNATURE = "signature", "Nënshkrim"
        SECTION_DIVIDER = "section_divider", "Ndarës seksioni"
        DATE_RANGE = "date_range", "Interval datash"
        NUMBER_STEPPER = "number_stepper", "Sasia"
        FORMULA_DISPLAY = "formula_display", "Vlera e llogaritur"
        REPEATABLE_GROUP = "repeatable_group", "Grup i përsëritshëm"
        FILE_UPLOAD = "file_upload", "Ngarkim skedari"
        CONSENT = "consent", "Pëlqim"

    schema = models.ForeignKey(FormSchema, on_delete=models.CASCADE, related_name="fields")
    label = models.CharField(max_length=150)
    # Derived once from the label on creation, then fixed. Renaming a label keeps the key.
    field_key = models.CharField(max_length=40)
    field_type = models.CharField(max_length=20, choices=FieldType.choices)
    required = models.BooleanField(default=False)
    position = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    # Layout: contiguous fields sharing a non-empty row_key render in one 12-column row.
    row_key = models.CharField(max_length=20, blank=True, default="")
    col_span = models.PositiveSmallIntegerField(default=12)
    # Money: Decimal in the database, strings in every snapshot and JSON response (O10).
    price_delta = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    # [{value, label, price_delta, price_multiplier}] with money as strings. Only select, radio, price_tier use it.
    options = models.JSONField(default=list, blank=True, encoder=DjangoJSONEncoder)
    config = models.JSONField(default=dict, blank=True, encoder=DjangoJSONEncoder)
    translations = models.JSONField(default=dict, blank=True, encoder=DjangoJSONEncoder)
    visibility_rule = models.JSONField(null=True, blank=True, encoder=DjangoJSONEncoder)
    pricing_rule = models.JSONField(null=True, blank=True, encoder=DjangoJSONEncoder)

    class Meta:
        ordering: ClassVar[list[str]] = ["position", "id"]
        constraints: ClassVar[list[models.BaseConstraint]] = [
            models.UniqueConstraint(
                fields=["schema", "field_key"], name="forms_field_key_unique_per_schema"
            ),
        ]


class SchemaVersion(models.Model):
    """An immutable published snapshot and display metadata (quote/render/export read it only)."""

    schema = models.ForeignKey(FormSchema, on_delete=models.PROTECT, related_name="versions")
    number = models.PositiveIntegerField()
    title = models.CharField(max_length=150, blank=True, default="")
    description = models.TextField(blank=True, default="")
    design = models.CharField(max_length=40, default="classic")
    design_tokens = models.JSONField(default=dict)
    translations = models.JSONField(default=dict, blank=True)
    base_fee = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    pricing_version = models.PositiveSmallIntegerField(default=1)
    snapshot = models.JSONField()
    created_at = models.DateTimeField(auto_now_add=True)

    objects: ClassVar[SchemaVersionQuerySet] = SchemaVersionQuerySet.as_manager()  # type: ignore[assignment]

    class Meta:
        ordering: ClassVar[list[str]] = ["number"]
        constraints: ClassVar[list[models.BaseConstraint]] = [
            models.UniqueConstraint(
                fields=["schema", "number"], name="forms_version_number_unique"
            ),
        ]

    def save(self, *args: Any, **kwargs: Any) -> None:
        if not self._state.adding:
            raise SchemaVersionImmutable("Versionet e publikuara nuk ndryshohen.")
        super().save(*args, **kwargs)

    def delete(self, *args: Any, **kwargs: Any) -> tuple[int, dict[str, int]]:
        raise SchemaVersionImmutable("Versionet e publikuara nuk fshihen.")
