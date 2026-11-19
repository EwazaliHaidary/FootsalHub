from django.urls import path

from .platform_views import PlatformOverviewAPIView, PlatformUserListAPIView

urlpatterns = [
    path("overview/", PlatformOverviewAPIView.as_view(), name="platform-overview"),
    path("users/", PlatformUserListAPIView.as_view(), name="platform-users"),
]
