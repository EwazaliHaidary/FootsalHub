from django.urls import path

from .views import (CourtDetailAPIView, CourtListCreateAPIView, ManagedVenueDetailAPIView,
                    ManagedVenueListAPIView, MembershipDetailAPIView, MembershipListCreateAPIView, ScheduleDetailAPIView,
                    ScheduleExceptionDetailAPIView, ScheduleExceptionListCreateAPIView,
                    ScheduleListCreateAPIView, VenueCityListAPIView, VenueLocationListAPIView, VenueDetailAPIView,
                    VenueListAPIView)
from .views import StaffAccountAPIView

urlpatterns = [
    path("", VenueListAPIView.as_view(), name="venue-list"),
    path("cities/", VenueCityListAPIView.as_view(), name="venue-city-list"),
    path("locations/", VenueLocationListAPIView.as_view(), name="venue-location-list"),
    path("manage/", ManagedVenueListAPIView.as_view(), name="managed-venue-list"),
    path("manage/<int:pk>/", ManagedVenueDetailAPIView.as_view(), name="managed-venue-detail"),
    path("manage/<int:venue_id>/courts/", CourtListCreateAPIView.as_view(), name="court-list"),
    path("courts/<int:pk>/", CourtDetailAPIView.as_view(), name="court-detail"),
    path("courts/<int:court_id>/schedules/", ScheduleListCreateAPIView.as_view(), name="schedule-list"),
    path("schedules/<int:pk>/", ScheduleDetailAPIView.as_view(), name="schedule-detail"),
    path("courts/<int:court_id>/exceptions/", ScheduleExceptionListCreateAPIView.as_view(), name="exception-list"),
    path("exceptions/<int:pk>/", ScheduleExceptionDetailAPIView.as_view(), name="exception-detail"),
    path("manage/<int:venue_id>/memberships/", MembershipListCreateAPIView.as_view(), name="membership-list"),
    path("manage/<int:venue_id>/staff/", StaffAccountAPIView.as_view(), name="staff-create"),
    path("memberships/<int:pk>/", MembershipDetailAPIView.as_view(), name="membership-detail"),
    path("<slug:slug>/", VenueDetailAPIView.as_view(), name="venue-detail"),
]
