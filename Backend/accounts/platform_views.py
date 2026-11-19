"""Read-only platform administration APIs for the superuser dashboard."""

from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import generics
from rest_framework.response import Response
from rest_framework.views import APIView

from bookings.models import Booking
from venues.models import Venue

from .models import User
from .permissions import IsPlatformAdministrator
from .serializers import PlatformUserSerializer


class PlatformOverviewAPIView(APIView):
    permission_classes = [IsPlatformAdministrator]

    def get(self, request):
        booking_counts = Booking.objects.aggregate(
            total=Count("id"),
            pending=Count("id", filter=Q(status=Booking.Status.PENDING)),
            confirmed=Count("id", filter=Q(status=Booking.Status.CONFIRMED)),
            cancelled=Count("id", filter=Q(status=Booking.Status.CANCELLED)),
            today=Count(
                "id",
                filter=Q(start_at__date=timezone.localdate()),
            ),
        )
        venues = Venue.objects.annotate(court_count=Count("courts")).order_by(
            "-updated_at"
        )[:10]

        return Response(
            {
                "metrics": {
                    "users": User.objects.count(),
                    "venues": Venue.objects.count(),
                    "active_venues": Venue.objects.filter(is_active=True).count(),
                    "bookings": booking_counts,
                },
                "venues": [
                    {
                        "id": venue.id,
                        "name": venue.name,
                        "city": venue.city,
                        "is_active": venue.is_active,
                        "court_count": venue.court_count,
                    }
                    for venue in venues
                ],
            }
        )


class PlatformUserListAPIView(generics.ListAPIView):
    serializer_class = PlatformUserSerializer
    permission_classes = [IsPlatformAdministrator]

    def get_queryset(self):
        queryset = User.objects.order_by("-date_joined")
        search = self.request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(username__icontains=search) | Q(email__icontains=search)
            )
        return queryset
