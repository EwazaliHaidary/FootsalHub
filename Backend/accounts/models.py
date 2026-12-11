from django.contrib.auth.models import AbstractUser
from django.db import models
from phonenumber_field.modelfields import PhoneNumberField


class User(AbstractUser):

    class Role(models.TextChoices):
        CUSTOMER = "customer", "Customer"
        VENUE_MANAGER = "venue_manager", "Venue Manager"

    email = models.EmailField(unique=True, blank=True, null=True)

    # Registration identifier is separate from a contact number editable in the profile.
    # Existing customer and staff accounts retain their existing sign-in identifiers.
    login_phone = models.CharField(max_length=16, unique=True, null=True, blank=True, editable=False)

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