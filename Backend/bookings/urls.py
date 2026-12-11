from django.urls import path

from .views import (AvailabilityAPIView, BookingDetailAPIView, BookingStatusAPIView,
                    CustomerBookingListCreateAPIView, CustomerBookingSummaryAPIView, ManagerBookingListAPIView,
                    ManualBookingAPIView)
from .management import CustomerListAPIView, DashboardAPIView, ExpensesAPIView, PaymentsAPIView, RefundsAPIView, ReportAPIView

urlpatterns = [
    path("manage/venues/<int:venue_id>/dashboard/", DashboardAPIView.as_view(), name="venue-dashboard"),
    path("manage/venues/<int:venue_id>/customers/", CustomerListAPIView.as_view(), name="venue-customers"),
    path("manage/venues/<int:venue_id>/payments/", PaymentsAPIView.as_view(), name="venue-payments"),
    path("manage/venues/<int:venue_id>/refunds/", RefundsAPIView.as_view(), name="venue-refunds"),
    path("manage/venues/<int:venue_id>/expenses/", ExpensesAPIView.as_view(), name="venue-expenses"),
    path("manage/venues/<int:venue_id>/reports/", ReportAPIView.as_view(), name="venue-reports"),
    path("availability/", AvailabilityAPIView.as_view(), name="booking-availability"),
    path("summary/", CustomerBookingSummaryAPIView.as_view(), name="customer-booking-summary"),
    path("manage/", ManagerBookingListAPIView.as_view(), name="manager-bookings"),
    path("manage/manual/", ManualBookingAPIView.as_view(), name="manual-booking"),
    path("<int:pk>/status/", BookingStatusAPIView.as_view(), name="booking-status"),
    path("<int:pk>/", BookingDetailAPIView.as_view(), name="booking-detail"),
    path("", CustomerBookingListCreateAPIView.as_view(), name="customer-bookings"),
]
