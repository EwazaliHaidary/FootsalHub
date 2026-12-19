from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from datetime import time
from phonenumber_field.modelfields import PhoneNumberField


class Venue(models.Model):
    name = models.CharField(max_length=150)
    slug = models.SlugField(unique=True)
    description = models.TextField(blank=True)
    phone_number = PhoneNumberField(region="AF")
    email = models.EmailField(blank=True)
    address = models.CharField(max_length=255)
    province = models.CharField(max_length=100, blank=True, default="")
    city = models.CharField(max_length=100)
    district = models.CharField(max_length=100, blank=True, default="")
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
    logo = models.ImageField(upload_to="venues/logos/", blank=True, null=True)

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
    is_primary_manager = models.BooleanField(
        "مدیر اصلی سالن",
        default=False,
        help_text="هر سالن فقط یک مدیر اصلیِ فعال دارد. این دسترسی شامل تنظیمات و امور مالی همین سالن است.",
    )
    can_view_finances = models.BooleanField(default=False)
    can_record_payments = models.BooleanField(default=False)
    can_cancel_bookings = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "venue_memberships"
        unique_together = ("venue", "user")
        constraints = [
            models.UniqueConstraint(
                fields=["venue"], condition=models.Q(is_primary_manager=True),
                name="venue_one_primary_manager",
                violation_error_message="این سالن از قبل مدیر اصلی دارد.",
            ),
            models.CheckConstraint(
                condition=models.Q(is_primary_manager=False) | models.Q(role="manager", is_active=True),
                name="venue_primary_manager_is_active_manager",
                violation_error_message="مدیر اصلی باید عضویت فعال با نقش Manager داشته باشد.",
            ),
        ]

    def __str__(self):
        return f"{self.user.username} - {self.venue.name} ({self.role})"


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
    price_90_minutes = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    alternate_price_90_minutes = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    alternate_price_starts_at = models.TimeField(null=True, blank=True)
    alternate_price_ends_at = models.TimeField(null=True, blank=True)
    discount_percent = models.PositiveSmallIntegerField(default=0)
    discount_starts_on = models.DateField(null=True, blank=True)
    discount_ends_on = models.DateField(null=True, blank=True)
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
        constraints = [
            models.CheckConstraint(
                condition=(
                    models.Q(alternate_price_90_minutes__isnull=True, alternate_price_starts_at__isnull=True, alternate_price_ends_at__isnull=True)
                    | (
                        models.Q(alternate_price_90_minutes__isnull=False, alternate_price_90_minutes__gte=0,
                                 alternate_price_starts_at__isnull=False, alternate_price_ends_at__isnull=False)
                        & ~models.Q(alternate_price_starts_at=models.F("alternate_price_ends_at"))
                    )
                ),
                name="court_alternate_price_has_valid_window",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(discount_percent=0, discount_starts_on__isnull=True, discount_ends_on__isnull=True)
                    | models.Q(
                        discount_percent__range=(1, 100),
                        discount_starts_on__isnull=False,
                        discount_ends_on__isnull=False,
                        discount_ends_on__gte=models.F("discount_starts_on"),
                    )
                ),
                name="court_discount_has_valid_window",
            )
        ]
        unique_together = ("venue", "name")
        ordering = ["venue", "name"]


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
        if self.is_closed:
            return
        if not self.opening_time or not self.closing_time:
            raise ValidationError(
                "ساعت آغاز و پایان الزامی است."
            )
        if self.closing_time == self.opening_time and self.closing_time != time(0, 0):
            raise ValidationError(
                "ساعت آغاز و پایان نباید یکسان باشد."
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
                "ساعت آغاز و پایان الزامی است."
            )
        if self.closing_time == self.opening_time and self.closing_time != time(0, 0):
            raise ValidationError(
                "ساعت آغاز و پایان نباید یکسان باشد."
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


class VenueAnnouncement(models.Model):
    venue = models.ForeignKey(Venue, on_delete=models.CASCADE, related_name="announcements")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, editable=False)
    creation_request_id = models.UUIDField(null=True, blank=True, editable=False)
    creation_digest = models.CharField(max_length=64, blank=True, default="", editable=False)
    title = models.CharField(max_length=120)
    body = models.TextField(max_length=1200)
    starts_on = models.DateField()
    ends_on = models.DateField()
    is_published = models.BooleanField(default=False)

    class Meta:
        ordering = ["-starts_on", "-pk"]
        constraints = [
            models.UniqueConstraint(fields=["venue", "created_by", "creation_request_id"], name="one_announcement_creation"),
            models.CheckConstraint(
                condition=models.Q(ends_on__gte=models.F("starts_on")),
                name="venue_announcement_valid_dates",
            ),
        ]
        indexes = [
            models.Index(fields=["venue", "is_published", "starts_on", "ends_on"], name="venue_announce_visibility"),
        ]
