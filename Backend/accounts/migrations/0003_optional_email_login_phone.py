from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("accounts", "0002_alter_user_phone_number")]

    operations = [
        migrations.AlterField(
            model_name="user", name="email",
            field=models.EmailField(blank=True, max_length=254, null=True, unique=True),
        ),
        migrations.AddField(
            model_name="user", name="login_phone",
            field=models.CharField(blank=True, editable=False, max_length=16, null=True, unique=True),
        ),
    ]
