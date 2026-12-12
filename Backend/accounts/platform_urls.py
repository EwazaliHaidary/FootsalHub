from django.urls import path

from .platform_views import PlatformOverviewAPIView, PlatformUserListAPIView, VenueOnboardingAPIView, PlatformReportAPIView

urlpatterns = [
    path("overview/", PlatformOverviewAPIView.as_view(), name="platform-overview"),
    path("users/", PlatformUserListAPIView.as_view(), name="platform-users"),
    path("venues/onboard/", VenueOnboardingAPIView.as_view(), name="platform-venue-onboard"),
    path("reports/", PlatformReportAPIView.as_view(), name="platform-report"),
]
