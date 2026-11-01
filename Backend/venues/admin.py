from django.contrib import admin
from .models import Venue, VenueMembership, Court


@admin.register(Venue)
class VenueAdmin(admin.ModelAdmin):

    list_display = (
        "name",
        "city",
        "phone_number",
        "is_active",
        "created_at",
    )

    list_filter = ("city", "is_active")

    search_fields = ("name", "city", "address", "phone_number")

    prepopulated_fields = {"slug": ("name",)}


@admin.register(VenueMembership)
class VenueMembershipAdmin(admin.ModelAdmin):

    list_display = (
        "user",
        "venue",
        "role",
        "is_active",
        "created_at",
    )

    list_filter = ("role", "is_active", "venue")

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
        "is_active",
        "created_at",
    )

    list_filter = ("is_active", "venue")

    search_fields = ("name", "venue__name")