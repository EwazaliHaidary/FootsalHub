import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("bookings", "0002_booking_guest_details")]

    operations = [
        migrations.AlterField(
            model_name="booking",
            name="created_by",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.PROTECT,
                related_name="created_bookings",
                to=settings.AUTH_USER_MODEL,
            ),
        ),
    ]
