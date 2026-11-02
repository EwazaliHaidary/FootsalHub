from django.db import models
from django.conf import settings
from phonenumber_field.modelfields import PhoneNumberField
from django.core.exceptions import ValidationError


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
    class Meta:
        db_table = "venues"
        ordering = ["name"]

    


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
        db_table = "venue_memberships"
        unique_together = ("venue", "user")

    def __str__(self):
        return f"{self.user.username} - {self.venue.name} ({self.role})"


# کلاس court را اضافه کنید  
class Court(models.Model):
    BOOKING_DURATION_CHOICES = [
        (60, "60 Minutes"),
        (90, "90 Minutes"),
        (120, "120 Minutes"),
    ]

    venue = models.ForeignKey(
        Venue,
        on_delete=models.CASCADE,
        related_name="courts",
    )
    name = models.CharField(max_length=100)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    default_booking_duration = models.PositiveSmallIntegerField(
        choices=BOOKING_DURATION_CHOICES,
        default=90,
        help_text="Default booking duration in minutes.",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.venue.name} - {self.name}"
    class Meta:
        db_table = "courts"
        unique_together = ("venue", "name")
        ordering = ["venue", "name"]


# week day
class CourtSchedule(models.Model):

    class Weekday(models.IntegerChoices):
        MONDAY = 0, "Monday"
        TUESDAY = 1, "Tuesday"
        WEDNESDAY = 2, "Wednesday"
        THURSDAY = 3, "Thursday"
        FRIDAY = 4, "Friday"
        SATURDAY = 5, "Saturday"
        SUNDAY = 6, "Sunday"

    court = models.ForeignKey(
        Court,
        on_delete=models.CASCADE,
        related_name="schedules",
    )
    weekday = models.PositiveSmallIntegerField(
        choices=Weekday.choices,
    )
    opening_time = models.TimeField(
        null=True,
        blank=True,
    )

    closing_time = models.TimeField(
        null=True,
        blank=True,
    )
    is_closed = models.BooleanField(default=False)
    def clean(self):
        from django.core.exceptions import ValidationError
        if self.is_closed:
            return
        if not self.opening_time or not self.closing_time:
            raise ValidationError(
                "Opening time and closing time are required."
            )
        if self.closing_time <= self.opening_time:
            raise ValidationError(
                "Closing time must be later than opening time."
            )
    class Meta:
        db_table = "court_schedules"
        constraints = [
            models.UniqueConstraint(
                fields=["court", "weekday"],
                name="unique_court_weekday_schedule",
            ),
        ]
        ordering = ["weekday"]

    def __str__(self):
        return f"{self.court.name} - {self.get_weekday_display()}"


# تقسیم اوقات تنظیم کردن
class CourtScheduleException(models.Model):
    court = models.ForeignKey(
        Court,
        on_delete=models.CASCADE,
        related_name="schedule_exceptions",
    )
    date = models.DateField()
    opening_time = models.TimeField(
        null=True,
        blank=True,
    )
    closing_time = models.TimeField(
        null=True,
        blank=True,
    )
    is_closed = models.BooleanField(default=False)
    reason = models.CharField(
        max_length=255,
        blank=True,
    )



    def clean(self):    
        if self.is_closed:
            return
        if not self.opening_time or not self.closing_time:
            raise ValidationError(
                "Opening time and closing time are required."
            )

        if self.closing_time <= self.opening_time:
            raise ValidationError(
                "Closing time must be later than opening time."
            )
    class Meta:
        db_table = "court_schedule_exceptions"

        constraints = [
            models.UniqueConstraint(
                fields=["court", "date"],
                name="unique_court_schedule_exception",
            ),
        ]

        ordering = ["date"]

    def __str__(self):
        return f"{self.court.name} - {self.date}"