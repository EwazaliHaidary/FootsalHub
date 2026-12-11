"""Availability, customer bookings, and tenant-scoped booking management."""

from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.settings import api_settings
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from venues.models import Court
from venues.views import managed_venues
from venues.permissions import can

from .exceptions import BookingConflict
from .models import Booking, ManagementAudit
from .serializers import (
    AvailabilityQuerySerializer,
    AvailableSlotSerializer,
    BookingCreateSerializer,
    BookingSerializer,
    CustomerPreviewSerializer,
    ManagerBookingQuerySerializer,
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


def price_changed_response(data):
    quote = data.get("quoted_price")
    if quote is not None and quote != data["current_price"]:
        return Response({"error": {
            "code": "booking_price_changed",
            "message": "قیمت تغییر کرده است. قیمت تازه را ببینید و زمان را دوباره انتخاب کنید.",
        }}, status=status.HTTP_409_CONFLICT)
    return None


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


class CustomerBookingPagination(PageNumberPagination):
    page_size = max(1, min(api_settings.PAGE_SIZE or 20, 100))


class CustomerBookingListCreateAPIView(generics.ListCreateAPIView):
    serializer_class = BookingSerializer
    pagination_class = CustomerBookingPagination
    permission_classes = [permissions.AllowAny]
    throttle_classes = [PublicBookingIPThrottle, BookingPhoneThrottle]

    def get_throttles(self):
        return super().get_throttles() if self.request.method == "POST" else []

    def get_queryset(self):
        if not self.request.user.is_authenticated:
            return Booking.objects.none()
        return booking_queryset().filter(customer=self.request.user).order_by("-start_at", "-pk")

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
            changed = price_changed_response(data)
            if changed is not None:
                return changed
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
                agreed_price=data["current_price"],
            )
        booking_data = BookingSerializer(booking, context={"request": request}).data
        booking_data["agreed_price"] = str(booking.agreed_price)
        return Response(
            booking_data,
            status=status.HTTP_201_CREATED,
        )


class CustomerBookingSummaryAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        bookings = Booking.objects.filter(customer_id=request.user.pk)
        active = Q(status__in=(Booking.Status.PENDING, Booking.Status.CONFIRMED),
                   start_at__gt=timezone.now())
        counts = bookings.aggregate(
            total=Count("pk"),
            pending=Count("pk", filter=Q(status=Booking.Status.PENDING)),
            confirmed=Count("pk", filter=Q(status=Booking.Status.CONFIRMED)),
            upcoming_count=Count("pk", filter=active),
        )
        upcoming = bookings.filter(active).select_related("court__venue").order_by("start_at", "pk")[:5]
        return Response({**counts, "upcoming": CustomerPreviewSerializer(upcoming, many=True).data})


class BookingDetailAPIView(generics.RetrieveUpdateAPIView):
    serializer_class = BookingSerializer
    permission_classes = [permissions.IsAuthenticated]
    http_method_names = ["get", "patch", "head", "options"]

    def get_queryset(self):
        user = self.request.user
        manager_venues = managed_venues(user)
        return booking_queryset().filter(
            Q(customer=user) | Q(court__venue__in=manager_venues)
        ).distinct()

    def patch(self, request, *args, **kwargs):
        booking = self.get_object()
        if not can(request.user, booking.court.venue, "booking"):
            raise PermissionDenied()
        notes = request.data.get("notes")
        if not isinstance(notes, str) or len(notes) > 500:
            raise ValidationError({"notes": "یادداشت باید متن کوتاه‌تر از ۵۰۰ نویسه باشد."})
        booking.notes = notes
        booking.save(update_fields=["notes", "updated_at"])
        ManagementAudit.objects.create(venue=booking.court.venue, actor=request.user, action="booking_note_changed", target_type="booking", target_id=booking.id)
        return Response(BookingSerializer(booking, context={"request": request}).data)


class ManagerBookingListAPIView(generics.ListAPIView):
    serializer_class = BookingSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        query = ManagerBookingQuerySerializer(data=self.request.query_params)
        query.is_valid(raise_exception=True)
        params = query.validated_data
        venue_id = params.get("venue")
        venues = managed_venues(self.request.user)
        if venue_id:
            venues = venues.filter(pk=venue_id)
        queryset = booking_queryset().filter(
            court__venue__in=venues
        )
        if params.get("status"):
            queryset = queryset.filter(status=params["status"])
        if params.get("court"):
            queryset = queryset.filter(court_id=params["court"])
        if params.get("source"):
            queryset = queryset.filter(source=params["source"])
        if params.get("date"):
            queryset = queryset.filter(start_at__date=params["date"])
        if params.get("start"):
            queryset = queryset.filter(start_at__date__gte=params["start"])
        if params.get("end"):
            queryset = queryset.filter(start_at__date__lte=params["end"])
        if params.get("search"):
            search = params["search"]
            search_filter = (
                Q(customer__username__icontains=search)
                | Q(customer__email__icontains=search)
                | Q(guest_name__icontains=search)
                | Q(guest_phone__icontains=search)
            )
            if search.upper().startswith("FH-") and search[3:].isdigit():
                search_filter |= Q(pk=int(search[3:]))
            queryset = queryset.filter(search_filter)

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
        with transaction.atomic():
            booking = get_object_or_404(booking_queryset().select_for_update(of=("self",)), pk=pk)
            return self._change_status(request, booking)

    def _change_status(self, request, booking):
        new_status = request.data.get("status")

        if new_status not in Booking.Status.values:
            raise ValidationError({"status": "وضعیت رزرو معتبر نیست."})

        is_manager = can(request.user, booking.court.venue, "booking")
        if new_status == Booking.Status.CANCELLED:
            is_manager = can(request.user, booking.court.venue, "cancel")
        if new_status in (Booking.Status.CONFIRMED, Booking.Status.REJECTED, Booking.Status.COMPLETED):
            is_manager = can(request.user, booking.court.venue, "operations")
        is_customer_cancellation = (
            booking.customer_id == request.user.id
            and new_status == Booking.Status.CANCELLED
        )
        if not is_manager and not is_customer_cancellation:
            raise PermissionDenied()
        if is_customer_cancellation and booking.start_at <= timezone.now():
            raise ValidationError(
                {"status": "پس از آغاز زمان بازی، مشتری نمی‌تواند رزرو را لغو کند."}
            )
        if new_status not in self.allowed_transitions.get(booking.status, set()):
            raise ValidationError(
                {"status": "تغییر به این وضعیت برای رزرو مجاز نیست."}
            )
        if new_status == Booking.Status.COMPLETED and booking.end_at > timezone.now():
            raise ValidationError({"status": "بازی هنوز به پایان نرسیده است."})

        booking.status = new_status
        booking.save(update_fields=["status", "updated_at"])
        ManagementAudit.objects.create(venue=booking.court.venue, actor=request.user, action="booking_status", target_type="booking", target_id=booking.id, details={"status": new_status})
        return Response(BookingSerializer(booking, context={"request": request}).data)


class ManualBookingAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        court_id = request.data.get("court_id")
        if not str(court_id).isdecimal():
            raise ValidationError({"court_id": "شناسهٔ زمین معتبر نیست."})
        authorized_court = get_object_or_404(Court.objects.select_related("venue").filter(venue__in=managed_venues(request.user)), pk=court_id)
        if not can(request.user, authorized_court.venue, "booking"):
            raise PermissionDenied()
        with transaction.atomic():
            court = Court.objects.select_for_update().get(pk=authorized_court.pk)
            serializer = BookingCreateSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            data = serializer.validated_data
            changed = price_changed_response(data)
            if changed is not None:
                return changed
            guest_name = data.get("guest_name", "")
            guest_phone = data.get("guest_phone", "")
            if not guest_name or not guest_phone:
                raise ValidationError({"guest_name": "نام و شماره تماس مشتری الزامی است."})
            booking = create_booking_or_raise(
                court=court,
                customer=None,
                guest_name=guest_name,
                guest_phone=guest_phone,
                created_by=request.user,
                start_at=data["start_at"],
                end_at=data["end_at"],
                duration_minutes=90,
                notes=data.get("notes", ""),
                status=Booking.Status.CONFIRMED,
                source=Booking.BookingSource.MANAGER,
                agreed_price=data["current_price"],
            )
        return Response(
            BookingSerializer(booking, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )
