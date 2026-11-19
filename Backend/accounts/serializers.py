"""Validation and response serializers for the authentication API."""

from django.contrib.auth import password_validation
from django.contrib.auth.validators import UnicodeUsernameValidator
from django.db import IntegrityError, transaction
from rest_framework import serializers

from .models import User


class AuthenticatedUserSerializer(serializers.ModelSerializer):
    can_manage_venues = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = (
            "id",
            "username",
            "email",
            "role",
            "is_staff",
            "is_superuser",
            "can_manage_venues",
        )
        read_only_fields = fields

    def get_can_manage_venues(self, user):
        if user.is_staff or user.is_superuser:
            return True

        from venues.models import VenueMembership

        return user.venue_memberships.filter(
            is_active=True,
            role__in=(
                VenueMembership.Role.OWNER,
                VenueMembership.Role.MANAGER,
            ),
        ).exists()


class RegistrationSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150, validators=[UnicodeUsernameValidator()])
    email = serializers.EmailField(max_length=254)
    password = serializers.CharField(write_only=True, trim_whitespace=False, style={"input_type": "password"})
    password_confirm = serializers.CharField(write_only=True, trim_whitespace=False, style={"input_type": "password"})

    def validate_email(self, value):
        return value.lower()

    def validate(self, attrs):
        if attrs["password"] != attrs["password_confirm"]:
            raise serializers.ValidationError({"password_confirm": ["Passwords do not match."]})
        candidate = User(username=attrs["username"], email=attrs["email"])
        password_validation.validate_password(attrs["password"], candidate)
        if User.objects.filter(username__iexact=attrs["username"]).exists() or User.objects.filter(email__iexact=attrs["email"]).exists():
            raise serializers.ValidationError({"non_field_errors": ["We could not create an account with those details."]})
        return attrs

    def create(self, validated_data):
        try:
            with transaction.atomic():
                return User.objects.create_user(username=validated_data["username"], email=validated_data["email"], password=validated_data["password"], role=User.Role.CUSTOMER)
        except IntegrityError as exc:
            raise serializers.ValidationError({"non_field_errors": ["We could not create an account with those details."]}) from exc


class LoginSerializer(serializers.Serializer):
    identifier = serializers.CharField(max_length=254, trim_whitespace=True)
    password = serializers.CharField(write_only=True, trim_whitespace=False, style={"input_type": "password"})


class ProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ("id", "username", "email", "phone_number")
        read_only_fields = ("id", "username")

    def validate_email(self, value):
        value = value.lower()
        if User.objects.exclude(pk=self.instance.pk).filter(email__iexact=value).exists():
            raise serializers.ValidationError("This email address is already in use.")
        return value


class PasswordChangeSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True, trim_whitespace=False)
    new_password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_current_password(self, value):
        if not self.context["request"].user.check_password(value):
            raise serializers.ValidationError("Current password is incorrect.")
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
