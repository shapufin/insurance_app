from django.db import migrations

# After 0009 the default form's 'emri' key pre-fills only the account's first name, so the label
# must say first name too. Matches only the seeded label; a renamed label is left alone.
OLD_LABEL = "Emri i plotë"
NEW_LABEL = "Emri"


def forwards(apps, schema_editor):
    FormField = apps.get_model("forms", "FormField")
    FormField.objects.filter(schema__key="default", field_key="emri", label=OLD_LABEL).update(label=NEW_LABEL)


def backwards(apps, schema_editor):
    FormField = apps.get_model("forms", "FormField")
    FormField.objects.filter(schema__key="default", field_key="emri", label=NEW_LABEL).update(label=OLD_LABEL)


class Migration(migrations.Migration):
    dependencies = [("forms", "0009_default_form_profile_fields")]

    operations = [migrations.RunPython(forwards, backwards)]
