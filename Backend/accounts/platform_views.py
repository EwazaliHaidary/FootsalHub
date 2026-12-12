"""Read-only platform administration APIs for the superuser dashboard."""

from django.db.models import Count, Q, Sum
from datetime import datetime, time, timedelta
from decimal import Decimal
from django.db import transaction
from django.contrib.auth import password_validation
from rest_framework import serializers, status
from rest_framework.exceptions import ValidationError
from django.utils import timezone
from rest_framework import generics
from rest_framework.response import Response
from rest_framework.views import APIView

from bookings.models import Booking, Expense, Payment, Refund
from venues.models import Venue, VenueMembership
from venues.serializers import VenueSerializer
from bookings.audit import audit

from .models import User
from .permissions import IsPlatformAdministrator
from .serializers import PlatformUserSerializer


class PlatformOverviewAPIView(APIView):
    permission_classes = [IsPlatformAdministrator]

    def get(self, request):
        booking_counts = Booking.objects.aggregate(
            total=Count("id"),
            pending=Count("id", filter=Q(status=Booking.Status.PENDING)),
            confirmed=Count("id", filter=Q(status=Booking.Status.CONFIRMED)),
            cancelled=Count("id", filter=Q(status=Booking.Status.CANCELLED)),
            today=Count(
                "id",
                filter=Q(start_at__date=timezone.localdate()),
            ),
        )
        venues = Venue.objects.annotate(court_count=Count("courts")).order_by(
            "-updated_at"
        )[:10]

        return Response(
            {
                "metrics": {
                    "users": User.objects.count(),
                    "venues": Venue.objects.count(),
                    "active_venues": Venue.objects.filter(is_active=True).count(),
                    "bookings": booking_counts,
                },
                "venues": [
                    {
                        "id": venue.id,
                        "name": venue.name,
                        "city": venue.city,
                        "is_active": venue.is_active,
                        "court_count": venue.court_count,
                    }
                    for venue in venues
                ],
            }
        )


class PlatformUserListAPIView(generics.ListAPIView):
    serializer_class = PlatformUserSerializer
    permission_classes = [IsPlatformAdministrator]

    def get_queryset(self):
        queryset = User.objects.order_by("-date_joined")
        search = self.request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(username__icontains=search) | Q(email__icontains=search)
            )
        return queryset


class VenueOnboardingInput(serializers.Serializer):
    venue = VenueSerializer()
    owner_identifier = serializers.CharField(required=False)
    owner = serializers.DictField(required=False)

    def validate(self, attrs):
        if bool(attrs.get("owner_identifier")) == bool(attrs.get("owner")):
            raise serializers.ValidationError("مالک موجود یا معلومات مالک جدید را مشخص کنید.")
        if attrs.get("owner"):
            owner = attrs["owner"]
            if not all(owner.get(key) for key in ("username", "email", "password")):
                raise serializers.ValidationError({"owner": "نام کاربری، ایمیل و رمز عبور الزامی است."})
            if User.objects.filter(Q(username__iexact=owner["username"]) | Q(email__iexact=owner["email"])).exists():
                raise serializers.ValidationError({"owner": "این نام کاربری یا ایمیل قبلاً ثبت شده است."})
            password_validation.validate_password(owner["password"], User(username=owner["username"], email=owner["email"]))
        else:
            identifier = attrs["owner_identifier"]
            user = User.objects.filter(Q(username__iexact=identifier) | Q(email__iexact=identifier), is_active=True).first()
            if not user:
                raise serializers.ValidationError({"owner_identifier": "حساب مالک پیدا نشد."})
            attrs["existing_owner"] = user
        return attrs


class VenueOnboardingAPIView(APIView):
    permission_classes = [IsPlatformAdministrator]

    def post(self, request):
        form = VenueOnboardingInput(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        with transaction.atomic():
            venue = Venue.objects.create(**data["venue"])
            if data.get("owner"):
                owner_data = data["owner"]
                owner = User.objects.create_user(username=owner_data["username"], email=owner_data["email"], password=owner_data["password"], role=User.Role.VENUE_MANAGER)
            else:
                owner = data["existing_owner"]
            membership = VenueMembership.objects.create(venue=venue, user=owner, role=VenueMembership.Role.OWNER)
            audit(venue, request.user, "venue_onboarded", venue, {"owner_id": owner.id, "membership_id": membership.id})
        return Response({"venue": VenueSerializer(venue, context={"request": request}).data, "owner": PlatformUserSerializer(owner).data}, status=status.HTTP_201_CREATED)


class PlatformReportAPIView(APIView):
    permission_classes = [IsPlatformAdministrator]

    def get(self, request):
        today = timezone.localdate()
        try:
            start_date = datetime.strptime(request.query_params.get("start", str(today - timedelta(days=29))), "%Y-%m-%d").date()
            end_date = datetime.strptime(request.query_params.get("end", str(today)), "%Y-%m-%d").date()
        except ValueError as exc:
            raise ValidationError({"date": "تاریخ معتبر نیست."}) from exc
        if end_date < start_date or (end_date - start_date).days > 366:
            raise ValidationError({"date": "بازهٔ گزارش معتبر نیست."})
        start = timezone.make_aware(datetime.combine(start_date, time.min))
        end = timezone.make_aware(datetime.combine(end_date + timedelta(days=1), time.min))
        bookings = Booking.objects.filter(start_at__gte=start, start_at__lt=end)
        by_venue = bookings.values("court__venue_id", "court__venue__name").annotate(bookings=Count("id")).order_by("court__venue__name")
        received = Payment.objects.filter(paid_at__gte=start, paid_at__lt=end).aggregate(total=Sum("amount"))["total"] or Decimal("0")
        refunds = Refund.objects.filter(refunded_at__gte=start, refunded_at__lt=end).aggregate(total=Sum("amount"))["total"] or Decimal("0")
        expenses = Expense.objects.filter(expense_date__range=(start_date, end_date)).aggregate(total=Sum("amount"))["total"] or Decimal("0")
        return Response({"start": start_date, "end": end_date, "bookings": bookings.count(), "by_venue": list(by_venue), "received_payments": str(received), "refunds": str(refunds), "expenses": str(expenses), "net_cash_result": str(received - refunds - expenses)})
