"""Serialization and input validation for availability and bookings."""

from datetime import timedelta

from django.utils import timezone
from rest_framework import serializers

from bookings.models import Booking
from bookings.services import get_available_slots
from venues.models import Court


class AvailabilityQuerySerializer(serializers.Serializer):
    court_id = serializers.IntegerField(min_value=1)
    date = serializers.DateField(input_formats=["%Y-%m-%d"])


class AvailableSlotSerializer(serializers.Serializer):
    start_at = serializers.DateTimeField()
    end_at = serializers.DateTimeField()
    duration_minutes = serializers.IntegerField()


class BookingSerializer(serializers.ModelSerializer):
    court_name = serializers.CharField(source="court.name", read_only=True)
    venue_id = serializers.IntegerField(source="court.venue_id", read_only=True)
    venue_name = serializers.CharField(source="court.venue.name", read_only=True)
    customer_name = serializers.SerializerMethodField()

    class Meta:
        model = Booking
        fields = (
            "id",
            "court",
            "court_name",
            "venue_id",
            "venue_name",
            "customer",
            "customer_name",
            "guest_name",
            "guest_phone",
            "created_by",
            "start_at",
            "end_at",
            "duration_minutes",
            "status",
            "source",
            "notes",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "customer",
            "created_by",
            "end_at",
            "duration_minutes",
            "status",
            "source",
            "created_at",
            "updated_at",
        )

    def get_customer_name(self, booking):
        return booking.customer.username if booking.customer_id else booking.guest_name


class BookingCreateSerializer(serializers.Serializer):
    """Validate a requested start time against live court availability."""

    court_id = serializers.IntegerField(min_value=1)
    start_at = serializers.DateTimeField()
    notes = serializers.CharField(required=False, allow_blank=True, max_length=500)
    customer_id = serializers.IntegerField(min_value=1, required=False)
    guest_name = serializers.CharField(max_length=150, required=False, allow_blank=False)
    guest_phone = serializers.CharField(max_length=50, required=False, allow_blank=True)

    def validate(self, attrs):
        try:
            court = Court.objects.select_related("venue").get(
                pk=attrs["court_id"],
                is_active=True,
                venue__is_active=True,
            )
        except Court.DoesNotExist as exc:
            raise serializers.ValidationError(
                {"court_id": "Court not found or inactive."}
            ) from exc

        start_at = attrs["start_at"]
        if timezone.is_naive(start_at):
            raise serializers.ValidationError(
                {"start_at": "Use an ISO 8601 timestamp with a timezone."}
            )
        if start_at <= timezone.now():
            raise serializers.ValidationError(
                {"start_at": "Bookings must be in the future."}
            )

        available_slots = get_available_slots(
            court,
            timezone.localtime(start_at).date(),
        )
        if not any(slot["start_at"] == start_at for slot in available_slots):
            raise serializers.ValidationError(
                {"start_at": "This slot is no longer available or outside court hours."}
            )

        attrs["court"] = court
        attrs["end_at"] = start_at + timedelta(
            minutes=court.default_booking_duration
        )
        return attrs
