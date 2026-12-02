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


class FormSchema(models.Model):
    """One row per form. Holds the editable draft fields only; never a version history of its own."""

    key = models.SlugField(max_length=40, unique=True, default="default")
    title = models.CharField(max_length=150, default="Formulari i aplikimit")
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self) -> str:
        return self.title


class FormField(models.Model):
    """A draft field. Editable until publish; published fields live in SchemaVersion.snapshot."""

    class FieldType(models.TextChoices):
        TEXT = "text", "Tekst"
        NUMBER = "number", "Numër"
        DATE = "date", "Datë"
        BOOLEAN = "boolean", "Po/Jo"
        SELECT = "select", "Listë"
        RADIO = "radio", "Zgjedhje"
        CHECKBOX = "checkbox", "Kuti kontrolli"
        PRICE_TIER = "price_tier", "Nivel çmimi"

    schema = models.ForeignKey(FormSchema, on_delete=models.CASCADE, related_name="fields")
    label = models.CharField(max_length=150)
    # Derived once from the label on creation, then fixed. Renaming a label keeps the key.
    field_key = models.CharField(max_length=40)
    field_type = models.CharField(max_length=10, choices=FieldType.choices)
    required = models.BooleanField(default=False)
    position = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    # Money: Decimal in the database, strings in every snapshot and JSON response (O10).
    price_delta = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    # [{value, label, price_delta, price_multiplier}] with money as strings. Only select, radio, price_tier use it.
    options = models.JSONField(default=list, blank=True, encoder=DjangoJSONEncoder)

    class Meta:
        ordering: ClassVar[list[str]] = ["position", "id"]
        constraints: ClassVar[list[models.BaseConstraint]] = [
            models.UniqueConstraint(
                fields=["schema", "field_key"], name="forms_field_key_unique_per_schema"
            ),
        ]


class SchemaVersion(models.Model):
    """An immutable published snapshot. Quote, render and export read from here only (O8)."""

    schema = models.ForeignKey(FormSchema, on_delete=models.PROTECT, related_name="versions")
    number = models.PositiveIntegerField()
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
