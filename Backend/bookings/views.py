"""Availability, customer bookings, and tenant-scoped booking management."""

from django.db import IntegrityError, transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from venues.models import Court
from venues.views import can_manage_venue, managed_venues

from .exceptions import BookingConflict
from .models import Booking
from .serializers import (
    AvailabilityQuerySerializer,
    AvailableSlotSerializer,
    BookingCreateSerializer,
    BookingSerializer,
)
from .services import get_slot_statuses
from .throttles import BookingPhoneThrottle, PublicBookingIPThrottle


def booking_queryset():
    return Booking.objects.select_related("court__venue", "customer", "created_by")


def create_booking_or_raise(**values):
    """Translate the PostgreSQL exclusion constraint into a useful API error."""
    try:
        with transaction.atomic():
            return Booking.objects.create(**values)
    except IntegrityError as exc:
        db_error = getattr(exc, "__cause__", None)
        constraint = getattr(getattr(db_error, "diag", None), "constraint_name", None)
        if constraint == "prevent_overlapping_active_bookings":
            raise BookingConflict() from exc
        raise


class AvailabilityAPIView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        query = AvailabilityQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)

        court = get_object_or_404(
            Court,
            id=query.validated_data["court_id"],
            is_active=True,
            venue__is_active=True,
        )
        target_date = query.validated_data["date"]
        slots = get_slot_statuses(court, target_date)

        return Response(
            {
                "court_id": court.id,
                "date": target_date,
                "available_slots": AvailableSlotSerializer(
                    [slot for slot in slots if slot["status"] == "available"], many=True
                ).data,
                "slots": AvailableSlotSerializer(slots, many=True).data,
            }
        )


class CustomerBookingListCreateAPIView(generics.ListCreateAPIView):
    serializer_class = BookingSerializer
    permission_classes = [permissions.AllowAny]
    throttle_classes = [PublicBookingIPThrottle, BookingPhoneThrottle]

    def get_throttles(self):
        return super().get_throttles() if self.request.method == "POST" else []

    def get_queryset(self):
        if not self.request.user.is_authenticated:
            return Booking.objects.none()
        return booking_queryset().filter(customer=self.request.user)

    def create(self, request, *args, **kwargs):
        if not request.data.get("customer_name") or not request.data.get("customer_phone"):
            raise ValidationError({
                "customer_name": "نام و تخلص الزامی است.",
                "customer_phone": "شماره تماس الزامی است.",
            })
        with transaction.atomic():
            court_id = request.data.get("court_id")
            if court_id is not None and str(court_id).isdecimal():
                Court.objects.select_for_update().filter(pk=court_id).first()
            serializer = BookingCreateSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            data = serializer.validated_data
            booking = create_booking_or_raise(
                court=data["court"],
                customer=request.user if request.user.is_authenticated else None,
                created_by=request.user if request.user.is_authenticated else None,
                guest_name=data["customer_name"],
                guest_phone=data["customer_phone"],
                start_at=data["start_at"],
                end_at=data["end_at"],
                duration_minutes=90,
                status=Booking.Status.CONFIRMED,
                source=Booking.BookingSource.ONLINE,
            )
        return Response(
            BookingSerializer(booking, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )


class BookingDetailAPIView(generics.RetrieveAPIView):
    serializer_class = BookingSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        manager_venues = managed_venues(user)
        return booking_queryset().filter(
            Q(customer=user) | Q(court__venue__in=manager_venues)
        ).distinct()


class ManagerBookingListAPIView(generics.ListAPIView):
    serializer_class = BookingSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        queryset = booking_queryset().filter(
            court__venue__in=managed_venues(self.request.user)
        )
        params = self.request.query_params

        if params.get("status"):
            queryset = queryset.filter(status=params["status"])
        if params.get("court"):
            queryset = queryset.filter(court_id=params["court"])
        if params.get("date"):
            queryset = queryset.filter(start_at__date=params["date"])
        if params.get("search"):
            search = params["search"]
            queryset = queryset.filter(
                Q(customer__username__icontains=search)
                | Q(customer__email__icontains=search)
                | Q(guest_name__icontains=search)
            )

        return queryset


class BookingStatusAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    allowed_transitions = {
        Booking.Status.PENDING: {
            Booking.Status.CONFIRMED,
            Booking.Status.REJECTED,
            Booking.Status.CANCELLED,
        },
        Booking.Status.CONFIRMED: {
            Booking.Status.CANCELLED,
            Booking.Status.COMPLETED,
        },
    }

    def post(self, request, pk):
        booking = get_object_or_404(booking_queryset(), pk=pk)
        new_status = request.data.get("status")

        if new_status not in Booking.Status.values:
            raise ValidationError({"status": "Invalid booking status."})

        is_manager = can_manage_venue(request.user, booking.court.venue)
        is_customer_cancellation = (
            booking.customer_id == request.user.id
            and new_status == Booking.Status.CANCELLED
        )
        if not is_manager and not is_customer_cancellation:
            raise PermissionDenied()
        if is_customer_cancellation and booking.start_at <= timezone.now():
            raise ValidationError(
                {"status": "Bookings cannot be cancelled after their start time."}
            )
        if new_status not in self.allowed_transitions.get(booking.status, set()):
            raise ValidationError(
                {"status": "This booking cannot transition to that status."}
            )

        booking.status = new_status
        booking.save(update_fields=["status", "updated_at"])
        return Response(BookingSerializer(booking).data)


class ManualBookingAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = BookingCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        if not can_manage_venue(request.user, data["court"].venue):
            raise PermissionDenied()

        customer = None
        customer_id = data.get("customer_id")
        guest_name = data.get("guest_name", "")
        if customer_id and guest_name:
            raise ValidationError(
                {"guest_name": "Use either a customer account or walk-in guest details."}
            )
        if customer_id:
            customer = get_object_or_404(User, pk=customer_id, is_active=True)
        elif not guest_name:
            raise ValidationError(
                {"guest_name": "Enter a walk-in guest name or customer ID."}
            )

        booking = create_booking_or_raise(
            court=data["court"],
            customer=customer,
            guest_name=guest_name,
            guest_phone=data.get("guest_phone", ""),
            created_by=request.user,
            start_at=data["start_at"],
            end_at=data["end_at"],
            duration_minutes=90,
            notes=data.get("notes", ""),
            status=Booking.Status.CONFIRMED,
            source=Booking.BookingSource.MANAGER,
        )
        return Response(
            BookingSerializer(booking).data,
            status=status.HTTP_201_CREATED,
        )
