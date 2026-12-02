from django.db import migrations

DEFAULTS = [
    {
        "key": "client_confirmation",
        "subject_template": "Aplikimi juaj u regjistrua: {{reference_code}}",
        "body_template": (
            "Përshëndetje,\n\nAplikimi juaj u regjistrua me kodin {{reference_code}}.\n"
            "Çmimi i llogaritur: {{total}}.\n\n"
            "Për çdo pyetje, na kontaktoni duke përdorur kodin e aplikimit."
        ),
    },
    {
        "key": "admin_notification",
        "subject_template": "Aplikim i ri: {{reference_code}}",
        "body_template": (
            "Është regjistruar një aplikim i ri.\n"
            "Kodi: {{reference_code}}\n"
            "Email i aplikuesit: {{applicant_email}}\n"
            "Çmimi: {{total}}"
        ),
    },
    {
        "key": "status_update",
        "subject_template": "Aplikimi {{reference_code}}: {{status_label}}",
        "body_template": (
            "Statusi i aplikimit tuaj {{reference_code}} u ndryshua në: {{status_label}}."
        ),
    },
]


def seed(apps, schema_editor):  # type: ignore[no-untyped-def]
    EmailTemplate = apps.get_model("comms", "EmailTemplate")
    for row in DEFAULTS:
        EmailTemplate.objects.get_or_create(key=row["key"], defaults=row)


def unseed(apps, schema_editor):  # type: ignore[no-untyped-def]
    EmailTemplate = apps.get_model("comms", "EmailTemplate")
    EmailTemplate.objects.filter(key__in=[row["key"] for row in DEFAULTS]).delete()


class Migration(migrations.Migration):
    dependencies = [("comms", "0001_initial")]

    operations = [migrations.RunPython(seed, unseed)]
