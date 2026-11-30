"""Serializers for public discovery and tenant-scoped venue management."""

from django.contrib.auth import get_user_model
from django.db.models import Q
from rest_framework import serializers

from .models import (
    Court,
    CourtSchedule,
    CourtScheduleException,
    Venue,
    VenueMembership,
)


class CourtScheduleSerializer(serializers.ModelSerializer):
    class Meta:
        model = CourtSchedule
        fields = ("id", "weekday", "opening_time", "closing_time", "is_closed")
        read_only_fields = ("id",)

    def validate(self, attrs):
        values = {
            "opening_time": getattr(self.instance, "opening_time", None),
            "closing_time": getattr(self.instance, "closing_time", None),
            "is_closed": getattr(self.instance, "is_closed", False),
        }
        values.update(attrs)
        CourtSchedule(**values).clean()
        return attrs


class CourtScheduleExceptionSerializer(serializers.ModelSerializer):
    class Meta:
        model = CourtScheduleException
        fields = (
            "id",
            "date",
            "opening_time",
            "closing_time",
            "is_closed",
            "reason",
        )
        read_only_fields = ("id",)

    def validate(self, attrs):
        values = {
            "opening_time": getattr(self.instance, "opening_time", None),
            "closing_time": getattr(self.instance, "closing_time", None),
            "is_closed": getattr(self.instance, "is_closed", False),
        }
        values.update(attrs)
        CourtScheduleException(**values).clean()
        return attrs


class CourtSerializer(serializers.ModelSerializer):
    schedules = CourtScheduleSerializer(many=True, read_only=True)

    class Meta:
        model = Court
        fields = (
            "id",
            "venue",
            "name",
            "description",
            "is_active",
            "default_booking_duration",
            "schedules",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "venue",
            "schedules",
            "created_at",
            "updated_at",
        )


class PublicVenueSerializer(serializers.ModelSerializer):
    courts = CourtSerializer(many=True, read_only=True)
    image_url = serializers.SerializerMethodField()

    class Meta:
        model = Venue
        fields = (
            "id",
            "name",
            "slug",
            "description",
            "phone_number",
            "email",
            "address",
            "province",
            "city",
            "district",
            "latitude",
            "longitude",
            "image_url",
            "is_active",
            "courts",
        )

    def get_image_url(self, obj):
        if not obj.image:
            return None
        request = self.context.get("request")
        return request.build_absolute_uri(obj.image.url) if request else obj.image.url


class VenueSerializer(serializers.ModelSerializer):
    image_url = serializers.SerializerMethodField()

    class Meta:
        model = Venue
        fields = (
            "id",
            "name",
            "slug",
            "description",
            "phone_number",
            "email",
            "address",
            "province",
            "city",
            "district",
            "latitude",
            "longitude",
            "image",
            "image_url",
            "is_active",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "created_at", "updated_at", "image_url")

    def validate_image(self, value):
        if value.size > 2 * 1024 * 1024:
            raise serializers.ValidationError("Image must be 2 MB or smaller.")
        content_type = getattr(value, "content_type", "")
        if content_type not in {"image/jpeg", "image/png", "image/webp"}:
            raise serializers.ValidationError("Upload a JPEG, PNG, or WebP image.")
        return value

    def get_image_url(self, obj):
        if not obj.image:
            return None
        request = self.context.get("request")
        return request.build_absolute_uri(obj.image.url) if request else obj.image.url


class VenueMembershipSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source="user.username", read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)
    user_id = serializers.IntegerField(source="user.id", read_only=True)

    class Meta:
        model = VenueMembership
        fields = (
            "id",
            "venue",
            "user_id",
            "username",
            "email",
            "role",
            "is_active",
            "created_at",
        )
        read_only_fields = (
            "id",
            "venue",
            "user_id",
            "username",
            "email",
            "created_at",
        )


class VenueMembershipCreateSerializer(serializers.Serializer):
    """Resolve an existing account without exposing user search endpoints."""

    user_identifier = serializers.CharField(max_length=254, trim_whitespace=True)
    role = serializers.ChoiceField(choices=VenueMembership.Role.choices)

    def validate_user_identifier(self, value):
        user_model = get_user_model()
        user = user_model.objects.filter(
            Q(username__iexact=value) | Q(email__iexact=value),
            is_active=True,
        ).first()
        if not user:
            raise serializers.ValidationError(
                "No active account matches this username or email."
            )
        return user


class VenueMembershipUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = VenueMembership
        fields = ("role", "is_active")
