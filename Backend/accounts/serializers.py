"""Validation and response serializers for the authentication API."""

from unicodedata import category
from uuid import uuid4

from django.contrib.auth import password_validation
from django.db import IntegrityError, transaction
from rest_framework import serializers

from bookings.phone import normalize_afghan_phone

from .models import User


class AuthenticatedUserSerializer(serializers.ModelSerializer):
    can_manage_venues = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = (
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "role",
            "is_staff",
            "is_superuser",
            "can_manage_venues",
        )
        read_only_fields = fields

    def get_can_manage_venues(self, user):
        if user.is_superuser:
            return True

        from venues.models import VenueMembership

        return user.venue_memberships.filter(is_active=True).exists()


def normalized_mobile(value):
    if not all(char.isdecimal() or char in "+()- " for char in value):
        return None
    number = normalize_afghan_phone(value)
    return number if number and number.startswith("+937") and len(number) == 12 else None


def validate_person_name(value):
    if not any(char.isalpha() for char in value) or any(
        category(char).startswith("C") and char not in "\u200c\u200d" for char in value
    ):
        raise serializers.ValidationError("نام معتبر وارد کنید.")
    return value


_REGISTRATION_CONFLICT = "حساب با این مشخصات ساخته نشد."


class RegistrationSerializer(serializers.Serializer):
    first_name = serializers.CharField(max_length=150, validators=[validate_person_name])
    last_name = serializers.CharField(max_length=150, validators=[validate_person_name])
    phone_number = serializers.CharField(max_length=32)
    email = serializers.EmailField(max_length=254, required=False, allow_blank=True, allow_null=True)
    password = serializers.CharField(max_length=128, write_only=True, trim_whitespace=False,
                                     style={"input_type": "password"})
    password_confirm = serializers.CharField(max_length=128, write_only=True, trim_whitespace=False,
                                             style={"input_type": "password"})

    def validate_email(self, value):
        return value.lower() if value else None

    def validate_phone_number(self, value):
        number = normalized_mobile(value)
        if not number:
            raise serializers.ValidationError("شماره موبایل افغانستان را وارد کنید.")
        return number

    def validate(self, attrs):
        if attrs["password"] != attrs["password_confirm"]:
            raise serializers.ValidationError({"password_confirm": ["رمزهای عبور یکسان نیستند."]})
        candidate = User(first_name=attrs["first_name"], last_name=attrs["last_name"],
                         email=attrs.get("email"), phone_number=attrs["phone_number"])
        password_validation.validate_password(attrs["password"], candidate)
        phone = attrs["phone_number"]
        if User.objects.filter(login_phone=phone).exists() or (
            attrs.get("email") and User.objects.filter(email__iexact=attrs["email"]).exists()
        ):
            raise serializers.ValidationError({"non_field_errors": [_REGISTRATION_CONFLICT]})
        return attrs

    def create(self, validated_data):
        fields = {key: validated_data[key] for key in ("first_name", "last_name", "phone_number")}
        try:
            with transaction.atomic():
                user = User(username=f"customer-{uuid4().hex}", email=validated_data.get("email"),
                            login_phone=fields["phone_number"], role=User.Role.CUSTOMER, **fields)
                user.set_password(validated_data["password"])
                user.save(force_insert=True)
                return user
        except IntegrityError as exc:
            raise serializers.ValidationError({"non_field_errors": [_REGISTRATION_CONFLICT]}) from exc


class LoginSerializer(serializers.Serializer):
    identifier = serializers.CharField(max_length=254, trim_whitespace=True)
    password = serializers.CharField(max_length=4096, write_only=True, trim_whitespace=False,
                                     style={"input_type": "password"})


class ProfileSerializer(serializers.ModelSerializer):
    phone_number = serializers.CharField(max_length=32, allow_blank=True, required=False)
    email = serializers.EmailField(max_length=254, allow_blank=True, allow_null=True, required=False)
    first_name = serializers.CharField(max_length=150, required=False, validators=[validate_person_name])
    last_name = serializers.CharField(max_length=150, required=False, validators=[validate_person_name])

    class Meta:
        model = User
        fields = ("id", "username", "first_name", "last_name", "email", "phone_number", "login_phone")
        read_only_fields = ("id", "username", "login_phone")

    def validate_phone_number(self, value):
        if not value:
            return ""
        number = normalized_mobile(value)
        if not number:
            raise serializers.ValidationError("شماره موبایل افغانستان را وارد کنید.")
        return number

    def validate_email(self, value):
        if not value:
            return None
        value = value.lower()
        if User.objects.exclude(pk=self.instance.pk).filter(email__iexact=value).exists():
            raise serializers.ValidationError("این ایمیل قبلاً استفاده شده است.")
        return value

    def update(self, instance, validated_data):
        try:
            with transaction.atomic():
                return super().update(instance, validated_data)
        except IntegrityError as exc:
            raise serializers.ValidationError({"email": ["این ایمیل قبلاً استفاده شده است."]}) from exc


class PasswordChangeSerializer(serializers.Serializer):
    current_password = serializers.CharField(max_length=4096, write_only=True, trim_whitespace=False)
    new_password = serializers.CharField(max_length=128, write_only=True, trim_whitespace=False)

    def validate_current_password(self, value):
        if not self.context["request"].user.check_password(value):
            raise serializers.ValidationError("رمز عبور فعلی نادرست است.")
        return value

    def validate_new_password(self, value):
        password_validation.validate_password(value, self.context["request"].user)
        return value


class PlatformUserSerializer(serializers.ModelSerializer):
    """Deliberately excludes passwords and private profile fields."""

    class Meta:
        model = User
        fields = (
            "id",
            "username",
            "email",
            "role",
            "is_active",
            "is_staff",
            "is_superuser",
            "date_joined",
        )
        read_only_fields = fields
