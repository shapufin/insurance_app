from django.db import migrations, models


def copy_current_metadata(apps, schema_editor):
    SchemaVersion = apps.get_model("forms", "SchemaVersion")
    for version in SchemaVersion.objects.select_related("schema").iterator(chunk_size=500):
        version.title = version.schema.title
        version.description = version.schema.description
        version.save(update_fields=["title", "description"])


class Migration(migrations.Migration):
    dependencies = [
        ("forms", "0004_formschema_workspace_fields"),
    ]

    operations = [
        migrations.AddField(
            model_name="schemaversion",
            name="title",
            field=models.CharField(blank=True, default="", max_length=150),
        ),
        migrations.AddField(
            model_name="schemaversion",
            name="description",
            field=models.TextField(blank=True, default=""),
        ),
        migrations.RunPython(copy_current_metadata, migrations.RunPython.noop),
    ]
