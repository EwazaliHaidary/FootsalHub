from django.contrib.postgres.constraints import ExclusionConstraint
from django.contrib.postgres.fields import (
    DateTimeRangeField,
    RangeOperators,
)
from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import F, Func, Q, Value


class Booking(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        CONFIRMED = "confirmed", "Confirmed"
        REJECTED = "rejected", "Rejected"
        CANCELLED = "cancelled", "Cancelled"
        COMPLETED = "completed", "Completed"

    class BookingSource(models.TextChoices):
        ONLINE = "online", "Online"
        MANAGER = "manager", "Manager"

    court = models.ForeignKey(
        "venues.Court",
        on_delete=models.PROTECT,
        related_name="bookings",
    )
    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="bookings",
        blank=True,
        null=True,
    )
    guest_name = models.CharField(max_length=150, blank=True)
    guest_phone = models.CharField(max_length=50, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="created_bookings",
    )
    start_at = models.DateTimeField()
    end_at = models.DateTimeField()
    duration_minutes = models.PositiveSmallIntegerField()
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
    )
    source = models.CharField(
        max_length=20,
        choices=BookingSource.choices,
        default=BookingSource.ONLINE,
    )
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def clean(self):
        if self.source == self.BookingSource.ONLINE and not self.customer_id:
            raise ValidationError({"customer": "Online bookings require an account."})

        if self.source == self.BookingSource.MANAGER:
            if not self.customer_id and not self.guest_name:
                raise ValidationError(
                    {"guest_name": "Provide a registered customer or a walk-in guest name."}
                )
            if self.customer_id and self.guest_name:
                raise ValidationError(
                    {"guest_name": "Use either a customer account or walk-in guest details."}
                )

        if not self.start_at or not self.end_at:
            raise ValidationError(
                "Start time and end time are required."
            )

        if not self.duration_minutes or self.duration_minutes <= 0:
            raise ValidationError(
                {"duration_minutes": "Duration must be greater than zero."}
            )

        if self.end_at <= self.start_at:
            raise ValidationError(
                {"end_at": "End time must be later than start time."}
            )

        actual_duration = (self.end_at - self.start_at).total_seconds() / 60

        if actual_duration != self.duration_minutes:
            raise ValidationError(
                {"end_at": "End time does not match the booking duration."}
            )

    class Meta:
        db_table = "bookings"
        ordering = ["-start_at"]
        constraints = [
            ExclusionConstraint(
                name="prevent_overlapping_active_bookings",
                expressions=[
                    (F("court"), RangeOperators.EQUAL),
                    (
                        Func(
                            F("start_at"),
                            F("end_at"),
                            Value("[)"),
                            function="TSTZRANGE",
                            output_field=DateTimeRangeField(),
                        ),
                        RangeOperators.OVERLAPS,
                    ),
                ],
                condition=Q(status__in=["pending", "confirmed"]),
            ),
        ]

    def __str__(self):
        customer_name = self.customer.username if self.customer_id else self.guest_name
        return (
            f"{customer_name} - "
            f"{self.start_at}"
        )
