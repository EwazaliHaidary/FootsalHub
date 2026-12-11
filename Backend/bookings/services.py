"""Court availability for public and manager bookings."""

from datetime import date, datetime, time, timedelta
from decimal import Decimal, ROUND_HALF_UP

from django.utils import timezone

from bookings.models import Booking
from venues.models import Court


PUBLIC_SLOT_MINUTES = 90


def price_for_date(court: Court, target_date: date) -> tuple[Decimal, int]:
    """Return the 90-minute price and one non-stacking discount for a Kabul date."""
    percent = 0
    if court.discount_starts_on and court.discount_ends_on:
        if court.discount_starts_on <= target_date <= court.discount_ends_on:
            percent = court.discount_percent
    multiplier = Decimal(100 - percent) / Decimal(100)
    return (Decimal(court.price_90_minutes) * multiplier).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP), percent


def get_slot_statuses(court: Court, target_date: date) -> list[dict]:
    """Return consecutive 90-minute slots without disclosing booking details."""
    if not court.is_active or not court.venue.is_active or target_date < timezone.localdate():
        return []

    exception = court.schedule_exceptions.filter(date=target_date).first()
    schedule = None if exception else court.schedules.filter(weekday=target_date.weekday()).first()
    hours = exception or schedule
    if not hours or hours.is_closed or not hours.opening_time or not hours.closing_time:
        return []
    if hours.closing_time <= hours.opening_time and hours.closing_time != time(0, 0):
        return []

    current_timezone = timezone.get_current_timezone()
    opening = timezone.make_aware(datetime.combine(target_date, hours.opening_time), current_timezone)
    closing_date = target_date + timedelta(days=1) if hours.closing_time == time(0, 0) else target_date
    closing = timezone.make_aware(datetime.combine(closing_date, hours.closing_time), current_timezone)
    duration = timedelta(minutes=PUBLIC_SLOT_MINUTES)
    busy = list(Booking.objects.filter(
        court=court,
        status__in=[Booking.Status.PENDING, Booking.Status.CONFIRMED],
        start_at__lt=closing,
        end_at__gt=opening,
    ).values_list("start_at", "end_at"))
    now = timezone.now()
    slots = []
    price, discount = price_for_date(court, target_date)
    start = opening
    while start + duration <= closing:
        end = start + duration
        if start <= now:
            slot_status = "past"
        elif any(start < busy_end and end > busy_start for busy_start, busy_end in busy):
            slot_status = "reserved"
        else:
            slot_status = "available"
        slots.append({
            "start_at": start,
            "end_at": end,
            "duration_minutes": PUBLIC_SLOT_MINUTES,
            "status": slot_status,
            "price": price,
            "discount_percent": discount,
        })
        start = end
    return slots


def get_available_slots(court: Court, target_date: date) -> list[dict]:
    return [slot for slot in get_slot_statuses(court, target_date) if slot["status"] == "available"]


def scheduled_slot_count(court: Court, target_date: date) -> int:
    """Count schedule capacity for reports, including historical dates."""
    exception = court.schedule_exceptions.filter(date=target_date).first()
    hours = exception or court.schedules.filter(weekday=target_date.weekday()).first()
    return slot_count_for_hours(hours)


def slot_count_for_hours(hours) -> int:
    if not hours or hours.is_closed or not hours.opening_time or not hours.closing_time:
        return 0
    opening = hours.opening_time.hour * 60 + hours.opening_time.minute
    closing = 1440 if hours.closing_time == time(0, 0) else hours.closing_time.hour * 60 + hours.closing_time.minute
    return max(0, (closing - opening) // PUBLIC_SLOT_MINUTES)
