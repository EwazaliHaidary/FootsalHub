"""Assign a primary manager from the web platform dashboard."""
from django.contrib.auth import password_validation
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from django.db.models import OuterRef, Q, Subquery
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from bookings.audit import audit
from venues.models import Venue, VenueMembership

from .models import User
from .permissions import IsPlatformAdministrator


class NewManagerInput(serializers.Serializer):
    username = serializers.CharField(max_length=150, validators=User._meta.get_field("username").validators)
    email = serializers.EmailField(max_length=254)
    password = serializers.CharField(write_only=True, trim_whitespace=False, max_length=128)

    def validate(self, attrs):
        if User.objects.filter(Q(username__iexact=attrs["username"]) | Q(email__iexact=attrs["email"])).exists():
            raise serializers.ValidationError("این نام کاربری یا ایمیل قبلاً ثبت شده است.")
        try:
            password_validation.validate_password(attrs["password"], User(username=attrs["username"], email=attrs["email"]))
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"password": exc.messages}) from exc
        return attrs


class PrimaryManagerInput(serializers.Serializer):
    venue_id = serializers.IntegerField(min_value=1, max_value=2**63 - 1)
    existing_username = serializers.CharField(required=False, max_length=150)
    new_account = NewManagerInput(required=False)

    def validate(self, attrs):
        if ("new_account" in attrs) == ("existing_username" in attrs):
            raise serializers.ValidationError({"account": "یک حساب موجود یا یک حساب تازه را مشخص کنید."})
        return attrs


class PrimaryManagerAPIView(APIView):
    permission_classes = [IsPlatformAdministrator]

    def get(self, request):
        current = VenueMembership.objects.filter(
            venue_id=OuterRef("pk"), is_primary_manager=True,
        ).values("user__username")[:1]
        venues = Venue.objects.annotate(manager_username=Subquery(current)).order_by("name", "id")
        return Response(list(venues.values("id", "name", "city", "manager_username")))

    def post(self, request):
        form = PrimaryManagerInput(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        try:
            with transaction.atomic():
                venue = get_object_or_404(Venue.objects.select_for_update(), pk=data["venue_id"])
                if VenueMembership.objects.filter(venue=venue, is_primary_manager=True).exists():
                    raise serializers.ValidationError({"venue_id": "این سالن از قبل مدیر اصلی دارد."})
                if "new_account" in data:
                    user = User.objects.create_user(**data["new_account"], role=User.Role.VENUE_MANAGER)
                else:
                    user = User.objects.select_for_update().filter(
                        username=data["existing_username"], is_active=True, is_superuser=False, is_staff=False,
                    ).first()
                    if user is None or not user.has_usable_password():
                        raise serializers.ValidationError({"existing_username": "حساب فعال و قابل ورود با این نام کاربری پیدا نشد."})
                member = VenueMembership.objects.select_for_update().filter(venue=venue, user=user).first()
                if member is None:
                    member = VenueMembership.objects.create(venue=venue, user=user, is_primary_manager=True)
                elif member.role == VenueMembership.Role.MANAGER and member.is_active:
                    member.is_primary_manager = True
                    member.save(update_fields=["is_primary_manager"])
                else:
                    raise serializers.ValidationError({"account": "این حساب در سالن عضویت دیگری دارد. عضویت موجود تغییر داده نشد."})
                audit(venue, request.user, "primary_manager_assigned", member, {"user_id": user.pk})
        except IntegrityError as exc:
            raise serializers.ValidationError({"account": "ثبت انجام نشد؛ حساب یا مدیر سالن هم‌زمان ثبت شده است. صفحه را تازه کنید."}) from exc
        return Response(
            {"venue_id": venue.pk, "venue_name": venue.name, "manager_username": user.username},
            status=status.HTTP_201_CREATED,
        )

