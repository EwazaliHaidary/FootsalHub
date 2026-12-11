from django.urls import path

from .views import (AvailabilityAPIView, BookingDetailAPIView, BookingStatusAPIView,
                    CustomerBookingListCreateAPIView, ManagerBookingListAPIView,
                    ManualBookingAPIView, CustomerBookingSummaryAPIView,
                    ManagerBookingSummaryAPIView)

urlpatterns = [
    path("summary/", CustomerBookingSummaryAPIView.as_view(), name="customer-booking-summary"),
    path("manage/summary/", ManagerBookingSummaryAPIView.as_view(), name="manager-booking-summary"),
    path("availability/", AvailabilityAPIView.as_view(), name="booking-availability"),
    path("manage/", ManagerBookingListAPIView.as_view(), name="manager-bookings"),
    path("manage/manual/", ManualBookingAPIView.as_view(), name="manual-booking"),
    path("<int:pk>/status/", BookingStatusAPIView.as_view(), name="booking-status"),
    path("<int:pk>/", BookingDetailAPIView.as_view(), name="booking-detail"),
    path("", CustomerBookingListCreateAPIView.as_view(), name="customer-bookings"),
]
