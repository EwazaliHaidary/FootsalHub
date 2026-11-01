from django.contrib.auth.models import AbstractUser
from django.db import models
from phonenumber_field.modelfields import PhoneNumberField


class User(AbstractUser):

    class Role(models.TextChoices):
        CUSTOMER = "customer", "Customer"
        VENUE_MANAGER = "venue_manager", "Venue Manager"

    email = models.EmailField(unique=True)

    phone_number = PhoneNumberField(
        blank=True,
        region="AF",
    )

    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        default=Role.CUSTOMER,
    )

    def __str__(self):
        return self.username