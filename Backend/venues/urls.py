from django.urls import path
from venues.views import (VenueView, VenueDeleteUpdateView)


urlpatterns = [
    path('', VenueView.as_view(), name='venues'),
    path("<int:pk>/", VenueDeleteUpdateView.as_view(), name="venue-detail")
]
