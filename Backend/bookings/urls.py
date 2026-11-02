from django.urls import path
from bookings.views import AvailabilityAPIView
urlpatterns = [
    path(
        "availability/",AvailabilityAPIView.as_view(),name="booking-availability",
    ),
]
