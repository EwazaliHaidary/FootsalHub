from django.contrib import admin

from .models import Booking


@admin.register(Booking)
class BookingAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "customer_label",
        "court",
        "start_at",
        "duration_minutes",
        "status",
        "source",
    )
    list_filter = ("status", "source", "court__venue")
    search_fields = (
        "customer__username",
        "customer__email",
        "guest_name",
        "guest_phone",
        "court__name",
    )
    list_select_related = ("customer", "court", "court__venue", "created_by")
    readonly_fields = ("created_at", "updated_at")

    @admin.display(description="Customer")
    def customer_label(self, booking):
        return booking.customer.username if booking.customer_id else booking.guest_name
