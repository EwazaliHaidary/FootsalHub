"""Tenant-scoped financial, customer, dashboard and reporting APIs."""

from collections import Counter, defaultdict
from datetime import datetime, time, timedelta
from decimal import Decimal

from django.db.models import DecimalField, F, OuterRef, Q, Subquery, Sum, Value
from django.db.models.functions import Coalesce, Greatest, TruncDate
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import permissions, serializers, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from venues.models import Court
from venues.permissions import can
from venues.views import managed_venues
from .models import Booking, Expense, Payment, Refund
from .audit import audit
from .finance_submissions import submit_finance
from .services import calendar_slots, get_slot_statuses, scheduled_slot_count
from .xlsx import create_xlsx


ZERO = Decimal("0.00")


def venue_for(request, venue_id, capability="view"):
    venue = get_object_or_404(managed_venues(request.user), pk=venue_id)
    if not can(request.user, venue, capability):
        raise PermissionDenied("برای این بخش دسترسی ندارید.")
    return venue


def amount(value):
    return str(value or ZERO)


def outstanding_for(bookings):
    """Sum remaining balances without loading or querying each booking separately."""
    # Aggregate the two ledgers separately. Joining both would multiply payment
    # rows for payments with more than one refund.
    money = DecimalField(max_digits=24, decimal_places=2)
    paid = Payment.objects.filter(booking_id=OuterRef("pk")).order_by().values("booking_id").annotate(total=Sum("amount")).values("total")
    refunded = Refund.objects.filter(payment__booking_id=OuterRef("pk")).order_by().values("payment__booking_id").annotate(total=Sum("amount")).values("total")
    zero = Value(ZERO, output_field=money)
    remainder = F("agreed_price") - Coalesce(Subquery(paid, output_field=money), zero) + Coalesce(Subquery(refunded, output_field=money), zero)
    total = bookings.aggregate(total=Sum(Greatest(remainder, zero, output_field=money)))["total"]
    return amount((total or ZERO).quantize(ZERO))


def balance_for(booking):
    paid = booking.payments.aggregate(total=Sum("amount"))["total"] or ZERO
    refunded = Refund.objects.filter(payment__booking=booking).aggregate(total=Sum("amount"))["total"] or ZERO
    net_paid = paid - refunded
    remaining = max(ZERO, booking.agreed_price - net_paid)
    payment_status = "paid" if remaining == ZERO else ("partial" if net_paid > ZERO else "unpaid")
    return {"paid": amount(net_paid), "refunded": amount(refunded), "remaining": amount(remaining), "payment_status": payment_status}


class FinanceInput(serializers.Serializer):
    request_id = serializers.UUIDField(required=False)


class PaymentInput(FinanceInput):
    booking_id = serializers.IntegerField(min_value=1)
    amount = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=Decimal("0.01"))
    method = serializers.ChoiceField(choices=Payment.Method.choices)
    paid_at = serializers.DateTimeField(required=False)
    notes = serializers.CharField(max_length=500, allow_blank=True, required=False)


class RefundInput(FinanceInput):
    payment_id = serializers.IntegerField(min_value=1)
    amount = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=Decimal("0.01"))
    refunded_at = serializers.DateTimeField(required=False)
    notes = serializers.CharField(max_length=500, allow_blank=False)


class ExpenseInput(FinanceInput):
    title = serializers.CharField(max_length=150)
    category = serializers.CharField(max_length=80)
    amount = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=Decimal("0.01"))
    expense_date = serializers.DateField()
    description = serializers.CharField(allow_blank=True, required=False)


class PaymentsAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, venue_id):
        venue_for(request, venue_id, "finance_view")
        payments = Payment.objects.filter(booking__court__venue_id=venue_id).select_related("booking").order_by("-paid_at")[:200]
        return Response({"results": [{"id": p.id, "booking_id": p.booking_id, "amount": amount(p.amount), "method": p.method, "paid_at": p.paid_at, "notes": p.notes} for p in payments]})

    def post(self, request, venue_id):
        venue = venue_for(request, venue_id, "payment")
        form = PaymentInput(data=request.data)
        form.is_valid(raise_exception=True)

        def write(data):
            booking = get_object_or_404(Booking.objects.select_for_update(), pk=data["booking_id"], court__venue=venue)
            if booking.status in (Booking.Status.CANCELLED, Booking.Status.REJECTED):
                raise ValidationError({"booking_id": "برای رزرو لغوشده یا ردشده پرداخت تازه ثبت نمی‌شود."})
            current = balance_for(booking)
            if data["amount"] > Decimal(current["remaining"]):
                raise ValidationError({"amount": "مبلغ از باقیماندهٔ رزرو بیشتر است."})
            payment = Payment.objects.create(booking=booking, amount=data["amount"], method=data["method"], paid_at=data.get("paid_at", timezone.now()), notes=data.get("notes", ""), recorded_by=request.user)
            audit(venue, request.user, "payment_created", payment, {"booking_id": booking.id, "amount": amount(payment.amount)})
            return {"id": payment.id, "booking_id": booking.id, **balance_for(booking)}

        return submit_finance(venue, request.user, "payment", form.validated_data, write)


class RefundsAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, venue_id):
        venue_for(request, venue_id, "finance_view")
        refunds = Refund.objects.filter(payment__booking__court__venue_id=venue_id).order_by("-refunded_at")[:200]
        return Response({"results": [{"id": r.id, "payment_id": r.payment_id, "amount": amount(r.amount), "refunded_at": r.refunded_at, "notes": r.notes} for r in refunds]})

    def post(self, request, venue_id):
        venue = venue_for(request, venue_id, "expense")
        form = RefundInput(data=request.data)
        form.is_valid(raise_exception=True)

        def write(data):
            payment = get_object_or_404(Payment.objects.select_for_update().select_related("booking"), pk=data["payment_id"], booking__court__venue=venue)
            already = payment.refunds.aggregate(total=Sum("amount"))["total"] or ZERO
            if data["amount"] > payment.amount - already:
                raise ValidationError({"amount": "مبلغ بازپرداخت از مبلغ پرداخت بیشتر است."})
            refund = Refund.objects.create(payment=payment, amount=data["amount"], refunded_at=data.get("refunded_at", timezone.now()), notes=data["notes"], recorded_by=request.user)
            audit(venue, request.user, "refund_created", refund, {"payment_id": payment.id, "amount": amount(refund.amount)})
            return {"id": refund.id, "booking_id": payment.booking_id, **balance_for(payment.booking)}

        return submit_finance(venue, request.user, "refund", form.validated_data, write)


class ExpensesAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, venue_id):
        venue_for(request, venue_id, "finance_view")
        expenses = Expense.objects.filter(venue_id=venue_id).order_by("-expense_date")[:200]
        return Response({"results": [{"id": e.id, "title": e.title, "category": e.category, "amount": amount(e.amount), "expense_date": e.expense_date, "description": e.description} for e in expenses]})

    def post(self, request, venue_id):
        venue = venue_for(request, venue_id, "expense")
        form = ExpenseInput(data=request.data)
        form.is_valid(raise_exception=True)

        def write(data):
            expense = Expense.objects.create(venue=venue, recorded_by=request.user, **data)
            audit(venue, request.user, "expense_created", expense, {"amount": amount(expense.amount)})
            return {"id": expense.id}

        return submit_finance(venue, request.user, "expense", form.validated_data, write)


class CustomerListAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, venue_id):
        venue_for(request, venue_id, "view")
        search = request.query_params.get("search", "").strip()
        bookings = Booking.objects.filter(court__venue_id=venue_id).select_related("customer").order_by("-start_at")
        customers = {}
        for booking in bookings:
            phone = booking.guest_phone or (str(booking.customer.phone_number) if booking.customer_id else "")
            name = booking.guest_name or (booking.customer.username if booking.customer_id else "")
            if not phone or (search and search.casefold() not in f"{phone} {name}".casefold()):
                continue
            record = customers.setdefault(phone, {"name": name, "phone": phone, "total_bookings": 0, "completed_bookings": 0, "cancelled_bookings": 0, "last_booking_at": booking.start_at, "bookings": []})
            record["total_bookings"] += 1
            record["completed_bookings"] += booking.status == Booking.Status.COMPLETED
            record["cancelled_bookings"] += booking.status == Booking.Status.CANCELLED
            record["bookings"].append({"id": booking.id, "start_at": booking.start_at, "court": booking.court_id, "status": booking.status})
        return Response({"results": list(customers.values())})


class DashboardAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, venue_id):
        venue = venue_for(request, venue_id)
        today = timezone.localdate()
        start = timezone.make_aware(datetime.combine(today, time.min))
        end = start + timedelta(days=1)
        bookings = Booking.objects.filter(court__venue=venue)
        today_bookings = bookings.filter(start_at__gte=start, start_at__lt=end)
        active_courts = list(Court.objects.filter(venue=venue, is_active=True))
        slots = [slot for court in active_courts for slot in get_slot_statuses(court, today)]
        metrics = {
            "today_bookings": today_bookings.count(),
            "upcoming_bookings": bookings.filter(start_at__gt=timezone.now(), status=Booking.Status.CONFIRMED).count(),
            "confirmed_bookings": bookings.filter(status=Booking.Status.CONFIRMED).count(),
            "completed_bookings": bookings.filter(status=Booking.Status.COMPLETED).count(),
            "cancelled_bookings": bookings.filter(status=Booking.Status.CANCELLED).count(),
            "available_slots": sum(slot["status"] == "available" for slot in slots),
            "reserved_slots": sum(slot["status"] == "reserved" for slot in slots),
            "active_courts": len(active_courts),
        }
        total_slots = sum(scheduled_slot_count(court, today) for court in active_courts)
        occupied = today_bookings.filter(status__in=[Booking.Status.CONFIRMED, Booking.Status.COMPLETED]).aggregate(total=Sum("duration_minutes"))["total"] or 0
        metrics["occupancy_rate"] = round(min(100, 100 * occupied / (90 * total_slots)), 1) if total_slots else 0
        if can(request.user, venue, "finance_view"):
            metrics.update({
                "today_received_payments": amount(Payment.objects.filter(booking__court__venue=venue, paid_at__gte=start, paid_at__lt=end).aggregate(total=Sum("amount"))["total"]),
                "today_expenses": amount(Expense.objects.filter(venue=venue, expense_date=today).aggregate(total=Sum("amount"))["total"]),
                "outstanding_payments": outstanding_for(bookings.filter(status__in=[Booking.Status.CONFIRMED, Booking.Status.COMPLETED])),
            })
        recent = list(bookings.select_related("court", "customer").order_by("-created_at")[:8])
        return Response({"metrics": metrics, "recent_bookings": [{"id": b.id, "name": b.guest_name or (b.customer.username if b.customer_id else ""), "court": b.court.name, "start_at": b.start_at, "status": b.status} for b in recent]})


def cash_days(received, refunds, expenses):
    """Group actual cash movements (never reservation dates) by Kabul business day."""
    by_date = defaultdict(dict)
    for name, entries in (
        ("received_payments", received.annotate(day=TruncDate("paid_at"))),
        ("refunds", refunds.annotate(day=TruncDate("refunded_at"))),
        ("expenses", expenses.annotate(day=F("expense_date"))),
    ):
        for row in entries.order_by().values("day").annotate(total=Sum("amount")):
            by_date[row["day"]][name] = row["total"]
    result = []
    for day, movements in sorted(by_date.items()):
        gross = movements.get("received_payments", ZERO)
        returned = movements.get("refunds", ZERO)
        spent = movements.get("expenses", ZERO)
        result.append({
            "date": day.isoformat(), "received_payments": amount(gross),
            "refunds": amount(returned), "expenses": amount(spent),
            "net_cash_result": amount(gross - returned - spent),
        })
    return result


class ReportAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, venue_id):
        venue = venue_for(request, venue_id, "report")
        try:
            end_date = datetime.strptime(request.query_params.get("end", str(timezone.localdate())), "%Y-%m-%d").date()
            start_date = datetime.strptime(request.query_params.get("start", str(end_date - timedelta(days=29))), "%Y-%m-%d").date()
        except ValueError as exc:
            raise ValidationError({"date": "تاریخ باید به شکل YYYY-MM-DD باشد."}) from exc
        if end_date < start_date or (end_date - start_date).days > 366:
            raise ValidationError({"date": "بازهٔ گزارش باید بین ۱ تا ۳۶۷ روز باشد."})
        start = timezone.make_aware(datetime.combine(start_date, time.min))
        end = timezone.make_aware(datetime.combine(end_date + timedelta(days=1), time.min))
        bookings = Booking.objects.filter(court__venue=venue, start_at__gte=start, start_at__lt=end).select_related("court")
        court_id = request.query_params.get("court")
        if court_id:
            if not str(court_id).isdigit() or not Court.objects.filter(pk=court_id, venue=venue).exists():
                raise ValidationError({"court": "زمین معتبر نیست."})
            bookings = bookings.filter(court_id=court_id)
        rows = list(bookings)
        by_status = Counter(b.status for b in rows)
        by_source = Counter(b.source for b in rows)
        by_court = Counter(b.court.name for b in rows)
        by_day = Counter(timezone.localtime(b.start_at).date().isoformat() for b in rows)
        by_hour = Counter(timezone.localtime(b.start_at).hour for b in rows)
        active = [b for b in rows if b.status in (Booking.Status.CONFIRMED, Booking.Status.COMPLETED)]
        booking_value = sum((b.agreed_price for b in active), ZERO)
        result = {"start": start_date, "end": end_date, "summary": {"bookings": len(rows)}, "by_status": by_status, "by_source": by_source, "by_court": by_court, "by_day": dict(sorted(by_day.items())), "peak_hours": dict(sorted(by_hour.items()))}
        courts = Court.objects.filter(venue=venue).prefetch_related("schedules", "schedule_exceptions")
        if court_id:
            courts = courts.filter(pk=court_id)
        rules = [(court, {s.weekday: s for s in court.schedules.all()}, {e.date: e for e in court.schedule_exceptions.all()}) for court in courts]
        scheduled_slots = 0
        cursor = start_date
        while cursor <= end_date:
            for _, weekly, exceptions in rules:
                scheduled_slots += sum(1 for _ in calendar_slots(cursor, weekly, exceptions))
            cursor += timedelta(days=1)
        occupied_minutes = sum(b.duration_minutes for b in active)
        result["summary"]["occupancy_rate"] = round(min(100, 100 * occupied_minutes / (90 * scheduled_slots)), 1) if scheduled_slots else 0
        if can(request.user, venue, "finance_view"):
            result["summary"]["booking_value"] = amount(booking_value)
            received = Payment.objects.filter(booking__court__venue=venue, paid_at__gte=start, paid_at__lt=end)
            refunds = Refund.objects.filter(payment__booking__court__venue=venue, refunded_at__gte=start, refunded_at__lt=end)
            if court_id:
                received = received.filter(booking__court_id=court_id)
                refunds = refunds.filter(payment__booking__court_id=court_id)
            received_total = received.aggregate(total=Sum("amount"))["total"] or ZERO
            refund_total = refunds.aggregate(total=Sum("amount"))["total"] or ZERO
            finance = {
                "received_payments": amount(received_total),
                "refunds": amount(refund_total),
                "outstanding_balances": outstanding_for(bookings.filter(status__in=[Booking.Status.CONFIRMED, Booking.Status.COMPLETED])),
            }
            # Expenses are recorded for the venue, not allocated across its courts.
            if not court_id:
                expenses = Expense.objects.filter(venue=venue, expense_date__range=(start_date, end_date))
                expense_total = expenses.aggregate(total=Sum("amount"))["total"] or ZERO
                finance.update(expenses=amount(expense_total),
                               net_cash_result=amount(received_total - refund_total - expense_total))
                if request.query_params.get("cash_days") == "1":
                    result["cash_days"] = cash_days(received, refunds, expenses)
            result["finance"] = finance
        if request.query_params.get("export") == "xlsx":
            financial = can(request.user, venue, "finance_view")
            export_rows = [["شناسه", "زمین", "مشتری", "شماره", "زمان", "وضعیت", "منبع"] + (["قیمت توافقی (افغانی)"] if financial else [])]
            for b in rows:
                export_rows.append([b.id, b.court.name, b.guest_name or (b.customer.username if b.customer_id else ""), b.guest_phone, timezone.localtime(b.start_at).strftime("%Y-%m-%d %H:%M"), b.status, b.source] + ([float(b.agreed_price)] if financial else []))
            response = HttpResponse(create_xlsx(export_rows), content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
            response["Content-Disposition"] = f'attachment; filename="venue-{venue.id}-report.xlsx"'
            return response
        return Response(result)
