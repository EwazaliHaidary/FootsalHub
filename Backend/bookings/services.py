"""Court availability for public and manager bookings."""

from datetime import date, datetime, time, timedelta
from decimal import Decimal, ROUND_HALF_UP

from django.utils import timezone

from bookings.models import Booking
from venues.models import Court


PUBLIC_SLOT_MINUTES = 90
SLOT_DURATION = timedelta(minutes=PUBLIC_SLOT_MINUTES)
DAY = timedelta(days=1)


def price_for_start(court: Court, start: datetime) -> tuple[Decimal, int]:
    """Apply the rate at the Kabul start time and discount on that calendar date."""
    local_start = timezone.localtime(start)
    price = court.price_90_minutes
    rate_start, rate_end = court.alternate_price_starts_at, court.alternate_price_ends_at
    if court.alternate_price_90_minutes is not None and rate_start is not None and rate_end is not None:
        at = local_start.time()
        within = rate_start <= at < rate_end if rate_start < rate_end else at >= rate_start or at < rate_end
        if within:
            price = court.alternate_price_90_minutes
    percent = 0
    if court.discount_starts_on and court.discount_ends_on:
        if court.discount_starts_on <= local_start.date() <= court.discount_ends_on:
            percent = court.discount_percent
    multiplier = Decimal(100 - percent) / Decimal(100)
    return (Decimal(price) * multiplier).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP), percent


def at_local(day: date, at: time) -> datetime:
    return timezone.make_aware(datetime.combine(day, at))


def calendar_hours(court: Court):
    weekly = {hours.weekday: hours for hours in court.schedules.all()}
    exceptions = {hours.date: hours for hours in court.schedule_exceptions.all()}
    return weekly, exceptions


def hours_window(day: date, weekly: dict, exceptions: dict):
    """Return a service day's opening and close, truncated by next-day overrides."""
    hours = exceptions.get(day) or weekly.get(day.weekday())
    if not hours or hours.is_closed or hours.opening_time is None or hours.closing_time is None:
        return None
    overnight = hours.closing_time == time(0) or hours.closing_time < hours.opening_time
    if overnight and day == date.max:
        return None
    opening = at_local(day, hours.opening_time)
    closing = at_local(day + DAY if overnight else day, hours.closing_time)
    if overnight:
        next_day = day + DAY
        next_weekly = weekly.get(next_day.weekday())
        if next_day in exceptions or (next_weekly and next_weekly.is_closed):
            closing = min(closing, at_local(next_day, time(0)))
        elif next_weekly and next_weekly.opening_time is not None:
            closing = min(closing, at_local(next_day, next_weekly.opening_time))
    return opening, closing


def calendar_slots(day: date, weekly: dict, exceptions: dict):
    """Find the 90-minute slots that start on this Kabul calendar day."""
    service_days = (day - DAY, day) if day > date.min else (day,)
    for service_day in service_days:
        bounds = hours_window(service_day, weekly, exceptions)
        if not bounds:
            continue
        start, close = bounds
        while start + SLOT_DURATION <= close and start.date() <= day:
            end = start + SLOT_DURATION
            if start.date() == day:
                yield start, end
            start = end


def get_slot_statuses(court: Court, target_date: date) -> list[dict]:
    """Return consecutive 90-minute slots without disclosing booking details."""
    if not court.is_active or not court.venue.is_active or target_date < timezone.localdate():
        return []
    windows = list(calendar_slots(target_date, *calendar_hours(court)))
    if not windows:
        return []
    busy = list(Booking.objects.filter(
        court=court,
        status__in=[Booking.Status.PENDING, Booking.Status.CONFIRMED],
        start_at__lt=windows[-1][1],
        end_at__gt=windows[0][0],
    ).values_list("start_at", "end_at"))
    now = timezone.now()
    slots = []
    for start, end in windows:
        if start <= now:
            slot_status = "past"
        elif any(start < busy_end and end > busy_start for busy_start, busy_end in busy):
            slot_status = "reserved"
        else:
            slot_status = "available"
        price, discount = price_for_start(court, start)
        slots.append({
            "start_at": start,
            "end_at": end,
            "duration_minutes": PUBLIC_SLOT_MINUTES,
            "status": slot_status,
            "price": price,
            "discount_percent": discount,
        })
    return slots


def get_available_slots(court: Court, target_date: date) -> list[dict]:
    return [slot for slot in get_slot_statuses(court, target_date) if slot["status"] == "available"]


def scheduled_slot_count(court: Court, target_date: date) -> int:
    """Count schedule capacity for reports, including historical dates."""
    return sum(1 for _ in calendar_slots(target_date, *calendar_hours(court)))
