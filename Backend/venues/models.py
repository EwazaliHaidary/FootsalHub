from django.db import models
from django.conf import settings
from phonenumber_field.modelfields import PhoneNumberField


class Venue(models.Model):
    name = models.CharField(max_length=150)
    slug = models.SlugField(unique=True)
    description = models.TextField(blank=True)
    phone_number = PhoneNumberField(region="AF")
    email = models.EmailField(blank=True)
    address = models.CharField(max_length=255)
    city = models.CharField(max_length=100)
    latitude = models.DecimalField(
        max_digits=9,
        decimal_places=6,
        null=True,
        blank=True,
    )

    longitude = models.DecimalField(
        max_digits=9,
        decimal_places=6,
        null=True,
        blank=True,
    )

    image = models.ImageField(
        upload_to="venues/",
        blank=True,
        null=True,
    )

    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name


    from django.conf import settings


class VenueMembership(models.Model):

    class Role(models.TextChoices):
        OWNER = "owner", "Owner"
        MANAGER = "manager", "Manager"
        FINANCE_MANAGER = "finance_manager", "Finance Manager"
        RECEPTIONIST = "receptionist", "Receptionist"

    venue = models.ForeignKey(
        Venue,
        on_delete=models.CASCADE,
        related_name="memberships",
    )

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="venue_memberships",
    )

    role = models.CharField(
        max_length=30,
        choices=Role.choices,
        default=Role.MANAGER,
    )

    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("venue", "user")

    def __str__(self):
        return f"{self.user.username} - {self.venue.name} ({self.role})"


# کلاس court را اضافه کنید  
class Court(models.Model):

    venue = models.ForeignKey(
        Venue,
        on_delete=models.CASCADE,
        related_name="courts",
    )

    name = models.CharField(max_length=100)

    description = models.TextField(blank=True)

    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.venue.name} - {self.name}"