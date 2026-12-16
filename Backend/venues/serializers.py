"""Serializers for public discovery and tenant-scoped venue management."""

from django.contrib.auth import get_user_model
from decimal import Decimal
from django.db.models import Q
from rest_framework import serializers
from PIL import Image, UnidentifiedImageError

from .models import (
    Court,
    CourtSchedule,
    CourtScheduleException,
    Venue,
    VenueMembership,
)
from .permissions import can, membership_for


class CourtScheduleSerializer(serializers.ModelSerializer):
    class Meta:
        model = CourtSchedule
        fields = ("id", "weekday", "opening_time", "closing_time", "is_closed")
        read_only_fields = ("id",)

    def validate(self, attrs):
        if self.instance and "weekday" in attrs and attrs["weekday"] != self.instance.weekday:
            raise serializers.ValidationError({"weekday": "برای تغییر روز، برنامهٔ تازه بسازید."})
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
        if self.instance and "date" in attrs and attrs["date"] != self.instance.date:
            raise serializers.ValidationError({"date": "برای تغییر تاریخ، استثنای تازه بسازید."})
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
    alternate_price_90_minutes = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=Decimal("0.00"), allow_null=True, required=False)
    discount_percent = serializers.IntegerField(min_value=0, max_value=100, required=False)

    class Meta:
        model = Court
        fields = (
            "id",
            "venue",
            "name",
            "description",
            "is_active",
            "default_booking_duration",
            "price_90_minutes",
            "alternate_price_90_minutes",
            "alternate_price_starts_at",
            "alternate_price_ends_at",
            "discount_percent",
            "discount_starts_on",
            "discount_ends_on",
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

    def validate(self, attrs):
        amount = attrs.get("alternate_price_90_minutes", getattr(self.instance, "alternate_price_90_minutes", None))
        start = attrs.get("alternate_price_starts_at", getattr(self.instance, "alternate_price_starts_at", None))
        end = attrs.get("alternate_price_ends_at", getattr(self.instance, "alternate_price_ends_at", None))
        if (amount is not None, start is not None, end is not None) not in ((True, True, True), (False, False, False)):
            raise serializers.ValidationError({"alternate_price_90_minutes": "برای نرخ دوم قیمت، ساعت آغاز و ساعت پایان را با هم وارد کنید."})
        if amount is not None and start == end:
            raise serializers.ValidationError({"alternate_price_ends_at": "آغاز و پایان نرخ دوم نباید یکسان باشد."})
        starts_on = attrs.get("discount_starts_on", getattr(self.instance, "discount_starts_on", None))
        ends_on = attrs.get("discount_ends_on", getattr(self.instance, "discount_ends_on", None))
        percent = attrs.get("discount_percent", getattr(self.instance, "discount_percent", 0))
        if percent == 0:
            if attrs.get("discount_starts_on") or attrs.get("discount_ends_on"):
                raise serializers.ValidationError({"discount_percent": "برای تعیین بازه، درصد تخفیف را وارد کنید."})
            if "discount_percent" in attrs:
                attrs.update(discount_starts_on=None, discount_ends_on=None)
        elif not starts_on or not ends_on or ends_on < starts_on:
            raise serializers.ValidationError({"discount_ends_on": "تاریخ آغاز و پایان معتبر تخفیف را تعیین کنید."})
        return attrs

    def validate_price_90_minutes(self, value):
        if value < 0:
            raise serializers.ValidationError("قیمت نمی‌تواند منفی باشد.")
        return value

    def validate_default_booking_duration(self, value):
        if value != 90:
            raise serializers.ValidationError("مدت رزروهای جدید باید ۹۰ دقیقه باشد.")
        return value


class PublicVenueSerializer(serializers.ModelSerializer):
    courts = CourtSerializer(many=True, read_only=True)
    image_url = serializers.SerializerMethodField()
    logo_url = serializers.SerializerMethodField()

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
            "logo_url",
            "is_active",
            "courts",
        )

    def get_image_url(self, obj):
        if not obj.image:
            return None
        request = self.context.get("request")
        return request.build_absolute_uri(obj.image.url) if request else obj.image.url

    def get_logo_url(self, obj):
        if not obj.logo:
            return None
        request = self.context.get("request")
        return request.build_absolute_uri(obj.logo.url) if request else obj.logo.url


class VenueSerializer(serializers.ModelSerializer):
    image_url = serializers.SerializerMethodField()
    logo_url = serializers.SerializerMethodField()
    access = serializers.SerializerMethodField()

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
            "logo",
            "image_url",
            "logo_url",
            "access",
            "is_active",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "created_at", "updated_at", "image_url", "logo_url", "access")

    def get_access(self, obj):
        request = self.context.get("request")
        user = request.user if request else None
        member = membership_for(user, obj)
        return {"role": member.role if member else ("superuser" if user and user.is_superuser else None), **{capability: can(user, obj, capability) for capability in ("settings", "announcement", "court", "schedule", "booking", "cancel", "finance_view", "payment", "expense", "report", "staff")}}

    def validate_image(self, value):
        if value.size > 2 * 1024 * 1024:
            raise serializers.ValidationError("حجم تصویر باید حداکثر ۲ مگابایت باشد.")
        content_type = getattr(value, "content_type", "")
        if content_type not in {"image/jpeg", "image/png", "image/webp"}:
            raise serializers.ValidationError("فقط تصویر JPEG، PNG یا WebP پذیرفته می‌شود.")
        try:
            image = Image.open(value)
            if image.format not in {"JPEG", "PNG", "WEBP"}:
                raise serializers.ValidationError("قالب تصویر معتبر نیست.")
            image.verify()
            value.seek(0)
        except (UnidentifiedImageError, OSError, ValueError) as exc:
            raise serializers.ValidationError("فایل تصویر معتبر نیست.") from exc
        return value

    def validate_logo(self, value):
        return self.validate_image(value)

    def get_image_url(self, obj):
        if not obj.image:
            return None
        request = self.context.get("request")
        return request.build_absolute_uri(obj.image.url) if request else obj.image.url

    def get_logo_url(self, obj):
        if not obj.logo:
            return None
        request = self.context.get("request")
        return request.build_absolute_uri(obj.logo.url) if request else obj.logo.url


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
            "is_primary_manager",
            "is_active",
            "can_view_finances",
            "can_record_payments",
            "can_cancel_bookings",
            "created_at",
        )
        read_only_fields = (
            "id",
            "venue",
            "user_id",
            "username",
            "email",
            "is_primary_manager",
            "created_at",
        )


class VenueMembershipCreateSerializer(serializers.Serializer):
    """Resolve an existing account without exposing user search endpoints."""

    user_identifier = serializers.CharField(max_length=254, trim_whitespace=True)
    role = serializers.ChoiceField(choices=VenueMembership.Role.choices)
    can_view_finances = serializers.BooleanField(default=False)
    can_record_payments = serializers.BooleanField(default=False)
    can_cancel_bookings = serializers.BooleanField(default=False)

    def validate_user_identifier(self, value):
        user_model = get_user_model()
        user = user_model.objects.filter(
            Q(username__iexact=value) | Q(email__iexact=value),
            is_active=True,
        ).first()
        if not user:
            raise serializers.ValidationError(
                "حساب فعال با این نام کاربری یا ایمیل پیدا نشد."
            )
        return user


class VenueMembershipUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = VenueMembership
        fields = ("role", "is_active", "can_view_finances", "can_record_payments", "can_cancel_bookings")
