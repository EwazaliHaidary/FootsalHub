"""Venue announcements: management is scoped; only active messages are public."""

import hashlib
import json

from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, permissions, serializers, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from bookings.audit import audit

from .models import Venue, VenueAnnouncement
from .permissions import can


class AnnouncementSerializer(serializers.ModelSerializer):
    class Meta:
        model = VenueAnnouncement
        fields = ("id", "title", "body", "starts_on", "ends_on", "is_published")
        read_only_fields = ("id",)

    def validate(self, attrs):
        starts_on = attrs.get("starts_on", getattr(self.instance, "starts_on", None))
        ends_on = attrs.get("ends_on", getattr(self.instance, "ends_on", None))
        if starts_on and ends_on and ends_on < starts_on:
            raise serializers.ValidationError({"ends_on": "روز پایان نباید پیش از روز آغاز باشد."})
        return attrs


class AnnouncementCreationKey(serializers.Serializer):
    request_id = serializers.UUIDField(required=False)


class PublicAnnouncementSerializer(AnnouncementSerializer):
    class Meta(AnnouncementSerializer.Meta):
        fields = ("id", "title", "body")


class PublicAnnouncementsAPIView(generics.ListAPIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = PublicAnnouncementSerializer

    def get_queryset(self):
        venue = get_object_or_404(Venue, slug=self.kwargs["slug"], is_active=True)
        today = timezone.localdate()
        return venue.announcements.filter(
            is_published=True, starts_on__lte=today, ends_on__gte=today,
        )


class ManagedAnnouncementsMixin:
    permission_classes = [permissions.IsAuthenticated]
    serializer_class = AnnouncementSerializer

    def get_venue(self):
        if not hasattr(self, "_announcement_venue"):
            venue = get_object_or_404(Venue, pk=self.kwargs["venue_id"])
            if not can(self.request.user, venue, "announcement"):
                raise PermissionDenied()
            self._announcement_venue = venue
        return self._announcement_venue

    def get_queryset(self):
        return self.get_venue().announcements.all()


class ManagedAnnouncementsAPIView(ManagedAnnouncementsMixin, generics.ListCreateAPIView):
    @transaction.atomic
    def create(self, request, *args, **kwargs):
        venue = self.get_venue()
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payload = {"is_published": False, **serializer.validated_data}
        key = AnnouncementCreationKey(data=request.data)
        key.is_valid(raise_exception=True)
        request_id = key.validated_data.get("request_id")
        if request_id is None:
            item = serializer.save(venue=venue)
            created = True
        else:
            digest = hashlib.sha256(json.dumps(payload, sort_keys=True, default=str).encode("utf-8")).hexdigest()
            item, created = VenueAnnouncement.objects.get_or_create(
                venue=venue, created_by=request.user, creation_request_id=request_id,
                defaults={**payload, "creation_digest": digest},
            )
            if not created and item.creation_digest != digest:
                return Response({"error": {"code": "announcement_request_conflict",
                                           "message": "این شناسه قبلاً برای اعلامیهٔ متفاوت استفاده شده است."}},
                                status=status.HTTP_409_CONFLICT)
        if created:
            audit(venue, request.user, "announcement_create", item, {"published": item.is_published})
        return Response(self.get_serializer(item).data, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


class ManagedAnnouncementDetailAPIView(ManagedAnnouncementsMixin, generics.RetrieveUpdateAPIView):
    http_method_names = ["get", "patch", "head", "options"]

    @transaction.atomic
    def perform_update(self, serializer):
        item = serializer.save()
        audit(self.get_venue(), self.request.user, "announcement_update", item, {"published": item.is_published})
