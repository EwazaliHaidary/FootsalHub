from django import forms
from django.contrib import admin
from django.db import connection
from .models import Venue, VenueMembership, Court, CourtSchedule,CourtScheduleException

@admin.register(Venue)
class VenueAdmin(admin.ModelAdmin):

    list_display = (
        "name",
        "province",
        "city",
        "district",
        "phone_number",
        "is_active",
        "created_at",
    )

    list_filter = ("province", "city", "is_active")

    search_fields = ("name", "province", "city", "district", "address", "phone_number")

    prepopulated_fields = {"slug": ("name",)}


class VenueMembershipAdminForm(forms.ModelForm):
    def clean(self):
        data = super().clean()
        if data.get("is_primary_manager"):
            user = data.get("user")
            if user and (not user.is_active or user.is_superuser):
                self.add_error("user", "برای مدیر اصلی یک حساب فعالِ غیرپلتفرمی انتخاب کنید.")
            venue = data.get("venue")
            if venue and connection.in_atomic_block:
                # Django Admin evaluates the form and writes inside one transaction.
                # Serialize concurrent platform assignments before constraint validation.
                Venue.objects.select_for_update().get(pk=venue.pk)
        return data


@admin.register(VenueMembership)
class VenueMembershipAdmin(admin.ModelAdmin):
    form = VenueMembershipAdminForm

    # This is the platform-wide editor. Venue owners keep their scoped staff API.
    def has_module_permission(self, request):
        return request.user.is_superuser and super().has_module_permission(request)

    def has_view_permission(self, request, obj=None):
        return request.user.is_superuser and super().has_view_permission(request, obj)

    def has_add_permission(self, request):
        return request.user.is_superuser and super().has_add_permission(request)

    def has_change_permission(self, request, obj=None):
        return request.user.is_superuser and super().has_change_permission(request, obj)

    def has_delete_permission(self, request, obj=None):
        return request.user.is_superuser and super().has_delete_permission(request, obj)


    list_display = (
        "user",
        "venue",
        "role",
        "is_primary_manager",
        "is_active",
        "created_at",
    )

    list_filter = ("is_primary_manager", "role", "is_active", "venue")

    search_fields = (
        "user__username",
        "user__email",
        "venue__name",
    )

    # court admin
@admin.register(Court)
class CourtAdmin(admin.ModelAdmin):

    list_display = (
        "name",
        "venue",
        "default_booking_duration",
        "is_active",
        "created_at",
    )

    list_filter = ("is_active", "venue")
    search_fields = ("name", "venue__name")


@admin.register(CourtSchedule)
class CourtScheduleAdmin(admin.ModelAdmin):
    list_display = (
        "court",
        "weekday",
        "opening_time",
        "closing_time",
        "is_closed",
    )
    list_filter = (
        "weekday",
        "is_closed",
        "court",
    )

    search_fields = (
        "court__name",
        "court__venue__name",
    )

    ordering = ("court", "weekday")



    # 

@admin.register(CourtScheduleException)
class CourtScheduleExceptionAdmin(admin.ModelAdmin):

    list_display = (
        "court",
        "date",
        "opening_time",
        "closing_time",
        "is_closed",
        "reason",
    )

    list_filter = (
        "date",
        "is_closed",
        "court",
    )

    search_fields = (
        "court__name",
        "court__venue__name",
        "reason",
    )

    ordering = ("date",)
