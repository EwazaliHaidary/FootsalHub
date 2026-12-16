"""Public venue discovery and tenant-scoped venue management endpoints."""

from django.db import IntegrityError, transaction
from django.utils import timezone
from datetime import timedelta
from types import SimpleNamespace
from django.db.models import Prefetch, Q
from django.shortcuts import get_object_or_404
from rest_framework import generics, permissions, status
from rest_framework.exceptions import APIException
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView
from django.contrib.auth import get_user_model, password_validation
from rest_framework import serializers
from bookings.models import Booking
from bookings.audit import audit
from bookings.services import calendar_hours, hours_window

from .models import Court, CourtSchedule, CourtScheduleException, Venue, VenueMembership
from .permissions import can
from .serializers import (
    CourtScheduleExceptionSerializer,
    CourtScheduleSerializer,
    CourtSerializer,
    PublicVenueSerializer,
    VenueMembershipCreateSerializer,
    VenueMembershipSerializer,
    VenueMembershipUpdateSerializer,
    VenueSerializer,
)


MANAGEMENT_ROLES = (
    VenueMembership.Role.OWNER,
    VenueMembership.Role.MANAGER,
)
STAFF_ROLES = (
    VenueMembership.Role.FINANCE_MANAGER,
    VenueMembership.Role.RECEPTIONIST,
)


class ScheduleBookingConflict(APIException):
    status_code = 409
    default_detail = "این تغییر با رزروهای تأییدشدهٔ آینده تداخل دارد. نخست رزروها را بررسی کنید."
    default_code = "schedule_booking_conflict"


def protect_confirmed_bookings(court, *, weekday=None, date=None, opening_time=None, closing_time=None, is_closed=False, remove_exception=False, remove_weekly=False):
    old_weekly, old_exceptions = calendar_hours(court)
    weekly, exceptions = old_weekly.copy(), old_exceptions.copy()
    replacement = SimpleNamespace(opening_time=opening_time, closing_time=closing_time, is_closed=is_closed)
    if date is not None:
        if remove_exception:
            exceptions.pop(date, None)
        else:
            exceptions[date] = replacement
    if weekday is not None:
        if remove_weekly:
            weekly.pop(weekday, None)
        else:
            weekly[weekday] = replacement

    future = Booking.objects.filter(court=court, status=Booking.Status.CONFIRMED, start_at__gte=timezone.now())
    if date is not None:
        future = future.filter(start_at__date__range=(date - timedelta(days=1), date + timedelta(days=1)))
    for booking in future.only("id", "start_at", "end_at"):
        day = timezone.localtime(booking.start_at).date()
        service_days = (day - timedelta(days=1), day)

        def covered(rules, overrides):
            bounds = (hours_window(service_day, rules, overrides) for service_day in service_days)
            return any(opening <= booking.start_at and booking.end_at <= closing
                       for opening, closing in (window for window in bounds if window))

        # Do not block unrelated changes for already-inconsistent legacy records.
        if covered(old_weekly, old_exceptions) and not covered(weekly, exceptions):
            raise ScheduleBookingConflict()


def managed_venues(user):
    """Return venues visible to the user through active memberships."""
    if user.is_superuser:
        return Venue.objects.all()

    return Venue.objects.filter(
        memberships__user=user,
        memberships__is_active=True,
    ).distinct()


def can_manage_venue(user, venue):
    """Only venue owners/managers can change operational data."""
    return can(user, venue, "operations")


def can_manage_memberships(user, venue, target_role=None):
    """Prevent venue roles from granting broader-than-allowed access."""
    if user.is_superuser:
        return True

    role = VenueMembership.objects.filter(
        venue=venue,
        user=user,
        is_active=True,
    ).values_list("role", flat=True).first()

    if target_role is None:
        return role == VenueMembership.Role.OWNER
    if role == VenueMembership.Role.OWNER:
        return target_role != VenueMembership.Role.OWNER
    return False


class VenueListAPIView(generics.ListAPIView):
    """List active venues for public discovery."""

    serializer_class = PublicVenueSerializer
    permission_classes = [permissions.AllowAny]

    def get_queryset(self):
        queryset = Venue.objects.filter(is_active=True).prefetch_related(
            Prefetch(
                "courts",
                queryset=Court.objects.filter(is_active=True).prefetch_related(
                    "schedules"
                ),
            )
        )
        search = self.request.query_params.get("search", "").strip()
        city = self.request.query_params.get("city", "").strip()
        province = self.request.query_params.get("province", "").strip()
        district = self.request.query_params.get("district", "").strip()

        if search:
            queryset = queryset.filter(
                Q(name__icontains=search) | Q(city__icontains=search)
            )
        if city:
            queryset = queryset.filter(city__iexact=city)
        if province:
            queryset = queryset.filter(province__iexact=province)
        if district:
            queryset = queryset.filter(district__iexact=district)
        return queryset


class VenueCityListAPIView(generics.GenericAPIView):
    """Return distinct city filters without exposing inactive venues."""

    permission_classes = [permissions.AllowAny]

    def get(self, request):
        cities = (
            Venue.objects.filter(is_active=True)
            .order_by("city")
            .values_list("city", flat=True)
            .distinct()
        )
        return Response({"cities": list(cities)})


class VenueLocationListAPIView(generics.GenericAPIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        locations = Venue.objects.filter(is_active=True).values(
            "province", "city", "district"
        ).distinct().order_by("province", "city", "district")
        return Response({"locations": list(locations)})


class VenueDetailAPIView(generics.RetrieveAPIView):
    serializer_class = PublicVenueSerializer
    permission_classes = [permissions.AllowAny]
    lookup_field = "slug"

    def get_queryset(self):
        return Venue.objects.filter(is_active=True).prefetch_related(
            Prefetch(
                "courts",
                queryset=Court.objects.filter(is_active=True).prefetch_related(
                    "schedules"
                ),
            )
        )


class ManagedVenueListAPIView(generics.ListCreateAPIView):
    serializer_class = VenueSerializer
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [JSONParser, FormParser, MultiPartParser]

    def get_queryset(self):
        return managed_venues(self.request.user)

    def perform_create(self, serializer):
        if not self.request.user.is_superuser:
            raise PermissionDenied("تنها مدیر کل می‌تواند سالن بسازد.")
        serializer.save()


class ManagedVenueDetailAPIView(generics.RetrieveUpdateAPIView):
    serializer_class = VenueSerializer
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [JSONParser, FormParser, MultiPartParser]

    def get_queryset(self):
        return managed_venues(self.request.user)

    def perform_update(self, serializer):
        if not can(self.request.user, serializer.instance, "settings"):
            raise PermissionDenied()
        if "is_active" in serializer.validated_data and not self.request.user.is_superuser:
            raise PermissionDenied("فعال‌سازی سالن فقط برای مدیر کل است.")
        serializer.save()


class CourtListCreateAPIView(generics.ListCreateAPIView):
    serializer_class = CourtSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_venue(self):
        return get_object_or_404(
            managed_venues(self.request.user),
            pk=self.kwargs["venue_id"],
        )

    def get_queryset(self):
        return Court.objects.filter(venue=self.get_venue()).prefetch_related("schedules")

    def perform_create(self, serializer):
        venue = self.get_venue()
        if not can(self.request.user, venue, "court"):
            raise PermissionDenied()
        serializer.save(venue=venue)


class CourtDetailAPIView(generics.RetrieveUpdateAPIView):
    serializer_class = CourtSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        courts = Court.objects.filter(
            venue__in=managed_venues(self.request.user)
        ).prefetch_related("schedules")
        if self.request.method in {"PUT", "PATCH"}:
            courts = courts.select_for_update()
        return courts

    @transaction.atomic
    def update(self, request, *args, **kwargs):
        return super().update(request, *args, **kwargs)

    def perform_update(self, serializer):
        if not can(self.request.user, serializer.instance.venue, "court"):
            raise PermissionDenied()

        def discount(court):
            return {
                "percent": court.discount_percent,
                "starts_on": court.discount_starts_on.isoformat() if court.discount_starts_on else None,
                "ends_on": court.discount_ends_on.isoformat() if court.discount_ends_on else None,
            }

        def alternate_price(court):
            return {
                "price": str(court.alternate_price_90_minutes) if court.alternate_price_90_minutes is not None else None,
                "starts_at": court.alternate_price_starts_at.isoformat() if court.alternate_price_starts_at else None,
                "ends_at": court.alternate_price_ends_at.isoformat() if court.alternate_price_ends_at else None,
            }

        old_price = serializer.instance.price_90_minutes
        old_alternate_price = alternate_price(serializer.instance)
        old_discount = discount(serializer.instance)
        court = serializer.save()
        if court.price_90_minutes != old_price:
            audit(court.venue, self.request.user, "court_price_changed", court, {"old": str(old_price), "new": str(court.price_90_minutes)})
        current_alternate_price = alternate_price(court)
        if current_alternate_price != old_alternate_price:
            audit(court.venue, self.request.user, "court_alternate_price_changed", court, {"old": old_alternate_price, "new": current_alternate_price})
        current_discount = discount(court)
        if current_discount != old_discount:
            audit(court.venue, self.request.user, "court_discount_changed", court, {"old": old_discount, "new": current_discount})


class ScheduleListCreateAPIView(generics.ListCreateAPIView):
    serializer_class = CourtScheduleSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_court(self):
        return get_object_or_404(
            Court.objects.filter(venue__in=managed_venues(self.request.user)),
            pk=self.kwargs["court_id"],
        )

    def get_queryset(self):
        return CourtSchedule.objects.filter(court=self.get_court())

    @transaction.atomic
    def perform_create(self, serializer):
        court = self.get_court()
        if not can(self.request.user, court.venue, "schedule"):
            raise PermissionDenied()
        Court.objects.select_for_update().get(pk=court.pk)
        if CourtSchedule.objects.filter(
            court=court,
            weekday=serializer.validated_data["weekday"],
        ).exists():
            raise ValidationError(
                {"weekday": "برای این روز برنامهٔ زمین قبلاً ثبت شده است."}
            )
        protect_confirmed_bookings(court, **serializer.validated_data)
        serializer.save(court=court)


class ScheduleDetailAPIView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = CourtScheduleSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return CourtSchedule.objects.filter(
            court__venue__in=managed_venues(self.request.user)
        )

    def _ensure_manager(self, schedule):
        if not can(self.request.user, schedule.court.venue, "schedule"):
            raise PermissionDenied()

    @transaction.atomic
    def perform_update(self, serializer):
        self._ensure_manager(serializer.instance)
        Court.objects.select_for_update().get(pk=serializer.instance.court_id)
        values = {"opening_time": serializer.instance.opening_time, "closing_time": serializer.instance.closing_time, "is_closed": serializer.instance.is_closed}
        values.update({name: serializer.validated_data[name] for name in values if name in serializer.validated_data})
        protect_confirmed_bookings(serializer.instance.court, weekday=serializer.instance.weekday, **values)
        serializer.save()

    @transaction.atomic
    def perform_destroy(self, instance):
        self._ensure_manager(instance)
        Court.objects.select_for_update().get(pk=instance.court_id)
        protect_confirmed_bookings(instance.court, weekday=instance.weekday, remove_weekly=True)
        instance.delete()


class ScheduleExceptionListCreateAPIView(generics.ListCreateAPIView):
    serializer_class = CourtScheduleExceptionSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_court(self):
        return get_object_or_404(
            Court.objects.filter(venue__in=managed_venues(self.request.user)),
            pk=self.kwargs["court_id"],
        )

    def get_queryset(self):
        return CourtScheduleException.objects.filter(court=self.get_court())

    @transaction.atomic
    def perform_create(self, serializer):
        court = self.get_court()
        if not can(self.request.user, court.venue, "schedule"):
            raise PermissionDenied()
        Court.objects.select_for_update().get(pk=court.pk)
        if CourtScheduleException.objects.filter(
            court=court,
            date=serializer.validated_data["date"],
        ).exists():
            raise ValidationError(
                {"date": "برای این تاریخ استثنا قبلاً ثبت شده است."}
            )
        protect_confirmed_bookings(court, date=serializer.validated_data["date"], opening_time=serializer.validated_data.get("opening_time"), closing_time=serializer.validated_data.get("closing_time"), is_closed=serializer.validated_data.get("is_closed", False))
        serializer.save(court=court)


class ScheduleExceptionDetailAPIView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = CourtScheduleExceptionSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return CourtScheduleException.objects.filter(
            court__venue__in=managed_venues(self.request.user)
        )

    def _ensure_manager(self, exception):
        if not can(self.request.user, exception.court.venue, "schedule"):
            raise PermissionDenied()

    @transaction.atomic
    def perform_update(self, serializer):
        self._ensure_manager(serializer.instance)
        Court.objects.select_for_update().get(pk=serializer.instance.court_id)
        values = {"opening_time": serializer.instance.opening_time, "closing_time": serializer.instance.closing_time, "is_closed": serializer.instance.is_closed}
        values.update({name: serializer.validated_data[name] for name in values if name in serializer.validated_data})
        protect_confirmed_bookings(serializer.instance.court, date=serializer.instance.date, **values)
        serializer.save()

    @transaction.atomic
    def perform_destroy(self, instance):
        self._ensure_manager(instance)
        Court.objects.select_for_update().get(pk=instance.court_id)
        protect_confirmed_bookings(instance.court, date=instance.date, remove_exception=True)
        instance.delete()


class MembershipListCreateAPIView(generics.ListCreateAPIView):
    permission_classes = [permissions.IsAuthenticated]

    def get_serializer_class(self):
        if self.request.method == "POST":
            return VenueMembershipCreateSerializer
        return VenueMembershipSerializer

    def get_venue(self):
        return get_object_or_404(
            managed_venues(self.request.user),
            pk=self.kwargs["venue_id"],
        )

    def get_queryset(self):
        venue = self.get_venue()
        if not can_manage_memberships(self.request.user, venue):
            raise PermissionDenied()
        return VenueMembership.objects.filter(venue=venue).select_related("user")

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        venue = self.get_venue()
        role = serializer.validated_data["role"]
        if not can_manage_memberships(self.request.user, venue, role):
            raise PermissionDenied()
        try:
            with transaction.atomic():
                existing = VenueMembership.objects.select_for_update().filter(
                    venue=venue, user=serializer.validated_data["user_identifier"],
                ).first()
                if existing and existing.is_primary_manager:
                    raise PermissionDenied("تغییر مدیر اصلی فقط از پنل مدیریت پلتفرم ممکن است.")
                if existing and (existing.role == VenueMembership.Role.OWNER or existing.user_id == request.user.id) and not request.user.is_superuser:
                    raise PermissionDenied("تغییر این عضویت مجاز نیست.")
                membership, _ = VenueMembership.objects.update_or_create(
                    venue=venue,
                    user=serializer.validated_data["user_identifier"],
                    defaults={"role": role, "is_active": True, "can_view_finances": serializer.validated_data["can_view_finances"], "can_record_payments": serializer.validated_data["can_record_payments"], "can_cancel_bookings": serializer.validated_data["can_cancel_bookings"]},
                )
                audit(venue, request.user, "membership_saved", membership, {"role": role, "active": True})
        except IntegrityError as exc:
            raise ValidationError(
                "عضویت سالن ذخیره نشد. دوباره تلاش کنید."
            ) from exc

        return Response(
            VenueMembershipSerializer(membership).data,
            status=status.HTTP_201_CREATED,
        )


class MembershipDetailAPIView(generics.RetrieveUpdateAPIView):
    serializer_class = VenueMembershipUpdateSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return VenueMembership.objects.filter(
            venue__in=managed_venues(self.request.user)
        )

    def get_object(self):
        membership = super().get_object()
        if not can_manage_memberships(self.request.user, membership.venue):
            raise PermissionDenied()
        return membership

    def perform_update(self, serializer):
        with transaction.atomic():
            membership = VenueMembership.objects.select_for_update().get(pk=serializer.instance.pk)
            if membership.is_primary_manager:
                raise PermissionDenied("تغییر مدیر اصلی فقط از پنل مدیریت پلتفرم ممکن است.")
            if (membership.role == VenueMembership.Role.OWNER or membership.user_id == self.request.user.id) and not self.request.user.is_superuser:
                raise PermissionDenied("تغییر این عضویت مجاز نیست.")
            new_role = serializer.validated_data.get("role", membership.role)
            if not can_manage_memberships(self.request.user, membership.venue, new_role):
                raise PermissionDenied()
            serializer.instance = membership
            updated = serializer.save()
            audit(updated.venue, self.request.user, "membership_changed", updated, {"role": updated.role, "active": updated.is_active, "finance": updated.can_view_finances, "payments": updated.can_record_payments, "cancel": updated.can_cancel_bookings})


class StaffAccountInput(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True)
    role = serializers.ChoiceField(choices=[VenueMembership.Role.MANAGER, VenueMembership.Role.FINANCE_MANAGER, VenueMembership.Role.RECEPTIONIST])
    can_view_finances = serializers.BooleanField(default=False)
    can_record_payments = serializers.BooleanField(default=False)
    can_cancel_bookings = serializers.BooleanField(default=False)

    def validate(self, attrs):
        User = get_user_model()
        if User.objects.filter(Q(username__iexact=attrs["username"]) | Q(email__iexact=attrs["email"])).exists():
            raise serializers.ValidationError("حساب با این نام کاربری یا ایمیل وجود دارد.")
        password_validation.validate_password(attrs["password"], User(username=attrs["username"], email=attrs["email"]))
        return attrs


class StaffAccountAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, venue_id):
        venue = get_object_or_404(managed_venues(request.user), pk=venue_id)
        if not can(request.user, venue, "staff"):
            raise PermissionDenied()
        form = StaffAccountInput(data=request.data)
        form.is_valid(raise_exception=True)
        values = form.validated_data
        User = get_user_model()
        with transaction.atomic():
            user = User.objects.create_user(username=values["username"], email=values["email"], password=values["password"], role=User.Role.VENUE_MANAGER)
            membership = VenueMembership.objects.create(venue=venue, user=user, role=values["role"], can_view_finances=values["can_view_finances"], can_record_payments=values["can_record_payments"], can_cancel_bookings=values["can_cancel_bookings"])
            audit(venue, request.user, "staff_created", membership, {"role": membership.role})
        return Response(VenueMembershipSerializer(membership).data, status=status.HTTP_201_CREATED)
