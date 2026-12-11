from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [  # noqa: RUF012 - Django migration class attribute
        ("core", "0005_alter_sitesettings_site_name"),
    ]

    operations = [  # noqa: RUF012 - Django migration class attribute
        migrations.AddField(
            model_name="sitesettings",
            name="brand_accent",
            field=models.CharField(default="#0F766E", max_length=7),
        ),
        migrations.AddField(
            model_name="sitesettings",
            name="currency_symbol",
            field=models.CharField(default="€", max_length=8),
        ),
    ]
