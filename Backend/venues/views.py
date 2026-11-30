"""Public venue discovery and tenant-scoped venue management endpoints."""

from django.db import IntegrityError, transaction
from django.db.models import Prefetch, Q
from django.shortcuts import get_object_or_404
from rest_framework import generics, permissions, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response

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
        return role in MANAGEMENT_ROLES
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
            raise PermissionDenied("Only platform administrators can create venues.")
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
        return Court.objects.filter(
            venue__in=managed_venues(self.request.user)
        ).prefetch_related("schedules")

    def perform_update(self, serializer):
        if not can(self.request.user, serializer.instance.venue, "court"):
            raise PermissionDenied()
        serializer.save()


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

    def perform_create(self, serializer):
        court = self.get_court()
        if not can(self.request.user, court.venue, "schedule"):
            raise PermissionDenied()
        if CourtSchedule.objects.filter(
            court=court,
            weekday=serializer.validated_data["weekday"],
        ).exists():
            raise ValidationError(
                {"weekday": "This court already has a schedule for that weekday."}
            )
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

    def perform_update(self, serializer):
        self._ensure_manager(serializer.instance)
        serializer.save()

    def perform_destroy(self, instance):
        self._ensure_manager(instance)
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

    def perform_create(self, serializer):
        court = self.get_court()
        if not can(self.request.user, court.venue, "schedule"):
            raise PermissionDenied()
        if CourtScheduleException.objects.filter(
            court=court,
            date=serializer.validated_data["date"],
        ).exists():
            raise ValidationError(
                {"date": "This court already has an exception for that date."}
            )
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

    def perform_update(self, serializer):
        self._ensure_manager(serializer.instance)
        serializer.save()

    def perform_destroy(self, instance):
        self._ensure_manager(instance)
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
                membership, _ = VenueMembership.objects.update_or_create(
                    venue=venue,
                    user=serializer.validated_data["user_identifier"],
                    defaults={"role": role, "is_active": True},
                )
        except IntegrityError as exc:
            raise ValidationError(
                "The venue membership could not be saved. Please try again."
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
        membership = serializer.instance
        new_role = serializer.validated_data.get("role", membership.role)
        if not can_manage_memberships(
            self.request.user,
            membership.venue,
            new_role,
        ):
            raise PermissionDenied()
        serializer.save()
