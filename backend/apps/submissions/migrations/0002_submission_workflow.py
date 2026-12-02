import uuid
from decimal import Decimal

import django.core.serializers.json
from django.db import migrations, models
from django.utils import timezone

import apps.submissions.models as submission_models


def fill_reference_codes(apps, schema_editor):
    """Existing rows get a unique code before the unique constraint is added."""
    Submission = apps.get_model("submissions", "Submission")
    for row in Submission.objects.all():
        row.reference_code = f"VC-{uuid.uuid4().hex[:8].upper()}"
        row.save(update_fields=["reference_code"])


class Migration(migrations.Migration):
    dependencies = [
        ("submissions", "0001_initial"),
    ]

    operations = [
        # Nullable first, so existing rows can be filled one by one, then the unique default applies.
        migrations.AddField(
            model_name="submission",
            name="reference_code",
            field=models.CharField(max_length=20, null=True),
        ),
        migrations.RunPython(fill_reference_codes, migrations.RunPython.noop),
        migrations.AlterField(
            model_name="submission",
            name="reference_code",
            field=models.CharField(
                max_length=20,
                unique=True,
                default=submission_models.default_reference_code,
            ),
        ),
        migrations.AddField(
            model_name="submission",
            name="status",
            field=models.CharField(
                choices=[
                    ("pending", "Në pritje"),
                    ("approved", "Miratuar"),
                    ("rejected", "Refuzuar"),
                ],
                default="pending",
                max_length=10,
            ),
        ),
        migrations.AddField(
            model_name="submission",
            name="calculated_price",
            field=models.DecimalField(decimal_places=2, default=Decimal("0.00"), max_digits=10),
        ),
        migrations.AddField(
            model_name="submission",
            name="price_breakdown",
            field=models.JSONField(
                default=list, encoder=django.core.serializers.json.DjangoJSONEncoder
            ),
        ),
        migrations.AddField(
            model_name="submission",
            name="admin_notes",
            field=models.TextField(blank=True, default=""),
        ),
        migrations.AddField(
            model_name="submission",
            name="updated_at",
            field=models.DateTimeField(auto_now=True, default=timezone.now),
            preserve_default=False,
        ),
    ]
