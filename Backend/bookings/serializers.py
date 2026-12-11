"""Serialization and input validation for availability and bookings."""

import re
from datetime import timedelta

from django.utils import timezone
from rest_framework import serializers

from bookings.exceptions import BookingConflict
from bookings.models import Booking, Refund
from django.db.models import Sum
from decimal import Decimal
from bookings.phone import normalize_afghan_phone
from bookings.services import get_slot_statuses
from venues.models import Court
from venues.permissions import can


class AvailabilityQuerySerializer(serializers.Serializer):
    court_id = serializers.IntegerField(min_value=1)
    date = serializers.DateField(input_formats=["%Y-%m-%d"])


class ManagerBookingQuerySerializer(serializers.Serializer):
    venue = serializers.IntegerField(min_value=1, required=False)
    court = serializers.IntegerField(min_value=1, required=False)
    date = serializers.DateField(input_formats=["%Y-%m-%d"], required=False)
    start = serializers.DateField(input_formats=["%Y-%m-%d"], required=False)
    end = serializers.DateField(input_formats=["%Y-%m-%d"], required=False)
    status = serializers.ChoiceField(choices=Booking.Status.choices, required=False)
    source = serializers.ChoiceField(choices=Booking.BookingSource.choices, required=False)
    search = serializers.CharField(max_length=150, required=False, allow_blank=True)

    def validate(self, attrs):
        if attrs.get("start") and attrs.get("end") and attrs["end"] < attrs["start"]:
            raise serializers.ValidationError({"end": "تاریخ پایان باید پس از آغاز باشد."})
        return attrs


class AvailableSlotSerializer(serializers.Serializer):
    start_at = serializers.DateTimeField()
    end_at = serializers.DateTimeField()
    duration_minutes = serializers.IntegerField()
    status = serializers.CharField()
    price = serializers.DecimalField(max_digits=12, decimal_places=2)
    discount_percent = serializers.IntegerField()


class BookingSerializer(serializers.ModelSerializer):
    reference = serializers.SerializerMethodField()
    court_name = serializers.CharField(source="court.name", read_only=True)
    venue_id = serializers.IntegerField(source="court.venue_id", read_only=True)
    venue_name = serializers.CharField(source="court.venue.name", read_only=True)
    venue_phone = serializers.CharField(source="court.venue.phone_number", read_only=True)
    customer_name = serializers.SerializerMethodField()
    customer_phone = serializers.SerializerMethodField()
    agreed_price = serializers.SerializerMethodField()
    payment_status = serializers.SerializerMethodField()
    remaining_balance = serializers.SerializerMethodField()

    class Meta:
        model = Booking
        fields = (
            "id",
            "reference",
            "court",
            "court_name",
            "venue_id",
            "venue_name",
            "venue_phone",
            "customer",
            "customer_name",
            "customer_phone",
            "guest_name",
            "guest_phone",
            "created_by",
            "start_at",
            "end_at",
            "duration_minutes",
            "status",
            "source",
            "notes",
            "agreed_price",
            "payment_status",
            "remaining_balance",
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
            "agreed_price",
            "payment_status",
            "remaining_balance",
            "created_at",
            "updated_at",
        )

    def get_customer_name(self, booking):
        return booking.guest_name or (booking.customer.username if booking.customer_id else "")

    def get_reference(self, booking):
        return f"FH-{booking.pk:08d}"

    def get_customer_phone(self, booking):
        return booking.guest_phone or (str(booking.customer.phone_number) if booking.customer_id else "")

    def get_agreed_price(self, booking):
        request = self.context.get("request")
        if request and request.user.is_authenticated and booking.customer_id == request.user.pk:
            return str(booking.agreed_price)
        if request and (can(request.user, booking.court.venue, "finance_view") or can(request.user, booking.court.venue, "payment")):
            return str(booking.agreed_price)
        return None

    def _financial_balance(self, booking):
        request = self.context.get("request")
        if not request or not (can(request.user, booking.court.venue, "finance_view") or can(request.user, booking.court.venue, "payment")):
            return None
        paid = booking.payments.aggregate(total=Sum("amount"))["total"] or Decimal("0")
        refunded = Refund.objects.filter(payment__booking=booking).aggregate(total=Sum("amount"))["total"] or Decimal("0")
        net = paid - refunded
        return max(Decimal("0"), booking.agreed_price - net), net

    def get_payment_status(self, booking):
        balance = self._financial_balance(booking)
        if balance is None:
            return None
        remaining, net = balance
        return "paid" if remaining == 0 else ("partial" if net > 0 else "unpaid")

    def get_remaining_balance(self, booking):
        balance = self._financial_balance(booking)
        return str(balance[0]) if balance is not None else None


class CustomerPreviewSerializer(serializers.ModelSerializer):
    """Only display and receipt fields for the authenticated customer's own preview."""

    reference = serializers.SerializerMethodField()
    court_name = serializers.CharField(source="court.name", read_only=True)
    venue_name = serializers.CharField(source="court.venue.name", read_only=True)
    agreed_price = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = Booking
        fields = (
            "id", "reference", "court_name", "venue_name", "start_at", "end_at",
            "duration_minutes", "status", "agreed_price",
        )

    def get_reference(self, booking):
        return f"FH-{booking.pk:08d}"


class BookingCreateSerializer(serializers.Serializer):
    """Validate a requested start time against live court availability."""

    court_id = serializers.IntegerField(min_value=1, error_messages={"invalid": "شناسهٔ زمین معتبر نیست."})
    start_at = serializers.DateTimeField(error_messages={"invalid": "زمان رزرو معتبر نیست."})
    quoted_price = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=Decimal("0"), required=False)
    notes = serializers.CharField(required=False, allow_blank=True, max_length=500)
    customer_id = serializers.IntegerField(min_value=1, required=False)
    guest_name = serializers.CharField(max_length=150, required=False, allow_blank=False)
    guest_phone = serializers.CharField(max_length=50, required=False, allow_blank=True)
    customer_name = serializers.CharField(
        max_length=150, min_length=2, required=False, allow_blank=False,
        error_messages={"min_length": "نام و تخلص باید دست‌کم دو حرف داشته باشد.", "blank": "نام و تخلص الزامی است."},
    )
    customer_phone = serializers.CharField(max_length=50, required=False, allow_blank=False)

    def validate_start_at(self, value):
        raw = self.initial_data.get("start_at", "")
        if not isinstance(raw, str) or not re.search(r"(?:Z|[+-]\d{2}:\d{2})$", raw):
            raise serializers.ValidationError("زمان را با منطقهٔ زمانی بفرستید.")
        return value

    def validate_customer_phone(self, value):
        normalized = normalize_afghan_phone(value)
        if not normalized:
            raise serializers.ValidationError("شماره تماس افغانستان معتبر نیست.")
        return normalized

    def validate_guest_phone(self, value):
        if not value:
            return ""
        normalized = normalize_afghan_phone(value)
        if not normalized:
            raise serializers.ValidationError("شماره تماس افغانستان معتبر نیست.")
        return normalized

    def validate(self, attrs):
        try:
            court = Court.objects.select_related("venue").get(
                pk=attrs["court_id"],
                is_active=True,
                venue__is_active=True,
            )
        except Court.DoesNotExist as exc:
            raise serializers.ValidationError(
                {"court_id": "زمین پیدا نشد یا فعال نیست."}
            ) from exc

        start_at = attrs["start_at"]
        if start_at <= timezone.now():
            raise serializers.ValidationError(
                {"start_at": "زمان رزرو باید در آینده باشد."}
            )

        candidate_slots = get_slot_statuses(
            court,
            timezone.localtime(start_at).date(),
        )
        matched = next((slot for slot in candidate_slots if slot["start_at"] == start_at), None)
        if matched and matched["status"] == "reserved":
            raise BookingConflict()
        if not matched or matched["status"] != "available":
            raise serializers.ValidationError(
                {"start_at": "این زمان در ساعت‌های کاری زمین موجود نیست یا گذشته است."}
            )

        attrs["court"] = court
        attrs["end_at"] = start_at + timedelta(minutes=90)
        attrs["duration_minutes"] = 90
        attrs["current_price"] = matched["price"]
        return attrs
