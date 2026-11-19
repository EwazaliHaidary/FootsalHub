"""Root URL configuration for FutsalHub."""

from django.contrib import admin
from django.conf import settings
from django.conf.urls.static import static
from django.urls import path,include


urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/auth/", include("accounts.urls")),
    path("api/platform/", include("accounts.platform_urls")),
    path("api/bookings/", include("bookings.urls")),
    path("api/venues/", include("venues.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
