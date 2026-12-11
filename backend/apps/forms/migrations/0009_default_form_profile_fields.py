from django.db import migrations
from django.db.models import F

# The default form's name and phone fields used non-canonical keys, so profile prefill never filled
# them (audit B1). Renames them to the canonical profile keys. Draft rows only: published snapshots
# keep their keys until the form is republished, and saved submissions keep the keys they were saved with.
RENAMES = {
    "emri_i_plote": ("emri", "text"),
    "numri_i_telefonit": ("telefon", "phone"),
}


def _apply(apps, schema_editor, mapping):
    FormSchema = apps.get_model("forms", "FormSchema")
    FormField = apps.get_model("forms", "FormField")
    schema = FormSchema.objects.filter(key="default").first()
    if schema is None:
        return
    for old_key, (new_key, new_type) in mapping.items():
        if old_key == new_key:
            continue
        if FormField.objects.filter(schema=schema, field_key=new_key).exists():
            continue
        changed = FormField.objects.filter(schema=schema, field_key=old_key).update(
            field_key=new_key, field_type=new_type
        )
        if changed:
            FormSchema.objects.filter(pk=schema.pk).update(draft_revision=F("draft_revision") + 1)


def forwards(apps, schema_editor):
    _apply(apps, schema_editor, RENAMES)


def backwards(apps, schema_editor):
    _apply(
        apps,
        schema_editor,
        {"emri": ("emri_i_plote", "text"), "telefon": ("numri_i_telefonit", "text")},
    )


class Migration(migrations.Migration):
    dependencies = [("forms", "0008_formdesign_schemaversion_design_tokens_and_more")]

    operations = [migrations.RunPython(forwards, backwards)]
