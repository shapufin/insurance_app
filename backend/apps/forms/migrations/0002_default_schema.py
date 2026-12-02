from django.db import migrations


def create_default_schema(apps, schema_editor):
    FormSchema = apps.get_model("forms", "FormSchema")
    FormSchema.objects.get_or_create(
        key="default", defaults={"title": "Formulari i aplikimit"}
    )


class Migration(migrations.Migration):
    dependencies = [("forms", "0001_initial")]

    operations = [migrations.RunPython(create_default_schema, migrations.RunPython.noop)]
