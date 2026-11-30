from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("venues", "0008_alter_courtschedule_closing_time_and_more")]

    operations = [
        migrations.AddField(
            model_name="venue",
            name="province",
            field=models.CharField(blank=True, default="", max_length=100),
        ),
        migrations.AddField(
            model_name="venue",
            name="district",
            field=models.CharField(blank=True, default="", max_length=100),
        ),
    ]
