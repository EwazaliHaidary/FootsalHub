from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status

from venues.models import Court
from bookings.serializers import (
    AvailabilityQuerySerializer,
    AvailableSlotSerializer,
)
from bookings.services import get_available_slots


class AvailabilityAPIView(APIView):

    def get(self, request):
        query_serializer = AvailabilityQuerySerializer(
            data=request.query_params
        )

        query_serializer.is_valid(raise_exception=True)

        court_id = query_serializer.validated_data["court_id"]
        target_date = query_serializer.validated_data["date"]

        try:
            court = Court.objects.get(
                id=court_id,
                is_active=True,
            )
        except Court.DoesNotExist:
            return Response(
                {"detail": "Court not found or inactive."},
                status=status.HTTP_404_NOT_FOUND,
            )

        available_slots = get_available_slots(
            court=court,
            target_date=target_date,
        )

        response_serializer = AvailableSlotSerializer(
            available_slots,
            many=True,
        )

        return Response(
            {
                "court_id": court.id,
                "date": target_date,
                "available_slots": response_serializer.data,
            },
            status=status.HTTP_200_OK,
        )
