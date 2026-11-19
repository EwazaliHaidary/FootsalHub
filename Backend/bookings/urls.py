from django.urls import path

from .views import (AvailabilityAPIView, BookingDetailAPIView, BookingStatusAPIView,
                    CustomerBookingListCreateAPIView, ManagerBookingListAPIView,
                    ManualBookingAPIView)

urlpatterns = [
    path("availability/", AvailabilityAPIView.as_view(), name="booking-availability"),
    path("manage/", ManagerBookingListAPIView.as_view(), name="manager-bookings"),
    path("manage/manual/", ManualBookingAPIView.as_view(), name="manual-booking"),
    path("<int:pk>/status/", BookingStatusAPIView.as_view(), name="booking-status"),
    path("<int:pk>/", BookingDetailAPIView.as_view(), name="booking-detail"),
    path("", CustomerBookingListCreateAPIView.as_view(), name="customer-bookings"),
]
