"""Availability, customer bookings, and tenant-scoped booking management."""

from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from venues.models import Court
from venues.views import can_manage_venue, managed_venues

from .models import Booking
from .serializers import (
    AvailabilityQuerySerializer,
    AvailableSlotSerializer,
    BookingCreateSerializer,
    BookingSerializer,
)
from .services import get_available_slots


def booking_queryset():
    return Booking.objects.select_related("court__venue", "customer", "created_by").order_by("-start_at", "-pk")


def create_booking_or_raise(**values):
    """Translate the PostgreSQL exclusion constraint into a useful API error."""
    try:
        with transaction.atomic():
            return Booking.objects.create(**values)
    except IntegrityError as exc:
        raise ValidationError(
            {"start_at": "That slot was just booked. Please choose another time."}
        ) from exc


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
        slots = get_available_slots(court, target_date)

        return Response(
            {
                "court_id": court.id,
                "date": target_date,
                "available_slots": AvailableSlotSerializer(slots, many=True).data,
            }
        )


def customer_bookings(user):
    return booking_queryset().filter(customer=user)


def manager_bookings(user):
    return booking_queryset().filter(court__venue__in=managed_venues(user))


class CustomerBookingSummaryAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        queryset = customer_bookings(request.user)
        upcoming = Q(start_at__gt=timezone.now(), status__in=[
            Booking.Status.PENDING, Booking.Status.CONFIRMED,
        ])
        metrics = queryset.aggregate(
            upcoming=Count("pk", filter=upcoming),
            pending=Count("pk", filter=Q(status=Booking.Status.PENDING)),
            confirmed=Count("pk", filter=Q(status=Booking.Status.CONFIRMED)),
        )
        next_bookings = queryset.filter(upcoming).order_by("start_at", "pk")[:5]
        return Response({
            **metrics,
            "next_bookings": BookingSerializer(
                next_bookings, many=True, context={"request": request},
            ).data,
        })


class ManagerBookingSummaryAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        queryset = manager_bookings(request.user)
        metrics = queryset.aggregate(
            total=Count("pk"),
            pending=Count("pk", filter=Q(status=Booking.Status.PENDING)),
            confirmed=Count("pk", filter=Q(status=Booking.Status.CONFIRMED)),
            today=Count("pk", filter=Q(start_at__date=timezone.localdate())),
        )
        return Response({
            **metrics,
            "recent_bookings": BookingSerializer(
                queryset.order_by("-created_at", "-pk")[:10],
                many=True, context={"request": request},
            ).data,
        })


class CustomerBookingListCreateAPIView(generics.ListCreateAPIView):
    serializer_class = BookingSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return customer_bookings(self.request.user)

    def create(self, request, *args, **kwargs):
        protected_fields = {"customer_id", "guest_name", "guest_phone"}
        if protected_fields.intersection(request.data):
            raise ValidationError(
                "Customer details are assigned automatically for online bookings."
            )

        serializer = BookingCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        booking = create_booking_or_raise(
            court=data["court"],
            customer=request.user,
            created_by=request.user,
            start_at=data["start_at"],
            end_at=data["end_at"],
            duration_minutes=data["court"].default_booking_duration,
            notes=data.get("notes", ""),
            status=Booking.Status.PENDING,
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
        queryset = manager_bookings(self.request.user)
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
            duration_minutes=data["court"].default_booking_duration,
            notes=data.get("notes", ""),
            status=Booking.Status.CONFIRMED,
            source=Booking.BookingSource.MANAGER,
        )
        return Response(
            BookingSerializer(booking).data,
            status=status.HTTP_201_CREATED,
        )
