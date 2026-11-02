
from django.conf import settings
from django.db import models
from django.core.exceptions import ValidationError
from django.contrib.postgres.constraints import ExclusionConstraint
from django.contrib.postgres.fields import (
    DateTimeRangeField,
    RangeOperators,
)
from django.db.models import Value
from django.db.models import F, Q
from django.db.models.functions import Cast
from django.db.models import Func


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
    )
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
        if not self.start_at or not self.end_at:
            raise ValidationError(
                "Start time and end time are required."
            )

        if not self.duration_minutes or self.duration_minutes <= 0:
            raise ValidationError({
                "duration_minutes": "Duration must be greater than zero."
            })

        if self.end_at <= self.start_at:
            raise ValidationError({
                "end_at": "End time must be later than start time."
            })

        actual_duration = (
            self.end_at - self.start_at
        ).total_seconds() / 60

        if actual_duration != self.duration_minutes:
            raise ValidationError({
                "end_at": "End time does not match the booking duration."
            })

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
        return (
            f"{self.customer.username} - "
            f"{self.start_at}"
        )
