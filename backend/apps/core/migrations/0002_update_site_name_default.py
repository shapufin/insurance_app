from django.db import migrations, models


def update_default_site_name(apps, schema_editor):
    site_settings = apps.get_model("core", "SiteSettings")
    legacy_default = site_settings._meta.get_field("site_name").default
    legacy_reference_prefix = site_settings._meta.get_field("reference_prefix").default
    default_rows = site_settings.objects.filter(site_name=legacy_default)
    default_rows.filter(reference_prefix=legacy_reference_prefix).update(reference_prefix="APP")
    default_rows.update(site_name="App")


class Migration(migrations.Migration):
    dependencies = [("core", "0001_initial")]

    operations = [
        migrations.RunPython(update_default_site_name, migrations.RunPython.noop),
        migrations.AlterField(
            model_name="sitesettings",
            name="site_name",
            field=models.CharField(default="App", max_length=120),
        ),
        migrations.AlterField(
            model_name="sitesettings",
            name="reference_prefix",
            field=models.CharField(default="APP", max_length=8),
        ),
    ]
