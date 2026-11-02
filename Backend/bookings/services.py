
from datetime import date, datetime, timedelta

from django.utils import timezone

from bookings.models import Booking
from venues.models import Court


SLOT_INTERVAL_MINUTES = 30


def get_available_slots(court: Court, target_date: date) -> list[dict]:
    """
    Return available booking slots for a court on a specific date.
    """

    if not court.is_active:
        return []

    if target_date < timezone.localdate():
        return []

    # Get the date-specific schedule exception.
    exception = court.schedule_exceptions.filter(
        date=target_date
    ).first()

    if exception:
        if exception.is_closed:
            return []

        opening_time = exception.opening_time
        closing_time = exception.closing_time

    else:
        # Fall back to the regular weekly schedule.
        schedule = court.schedules.filter(
            weekday=target_date.weekday()
        ).first()

        if not schedule or schedule.is_closed:
            return []

        opening_time = schedule.opening_time
        closing_time = schedule.closing_time

    if not opening_time or not closing_time:
        return []

    if closing_time <= opening_time:
        return []

    current_timezone = timezone.get_current_timezone()

    opening_datetime = timezone.make_aware(
        datetime.combine(target_date, opening_time),
        current_timezone,
    )

    closing_datetime = timezone.make_aware(
        datetime.combine(target_date, closing_time),
        current_timezone,
    )

    duration = timedelta(
        minutes=court.default_booking_duration
    )

    interval = timedelta(
        minutes=SLOT_INTERVAL_MINUTES
    )

    # Get bookings that occupy the court during working hours.
    existing_bookings = Booking.objects.filter(
        court=court,
        status__in=[
            Booking.Status.PENDING,
            Booking.Status.CONFIRMED,
        ],
        start_at__lt=closing_datetime,
        end_at__gt=opening_datetime,
    ).values_list("start_at", "end_at")

    busy_periods = list(existing_bookings)

    available_slots = []
    slot_start = opening_datetime
    now = timezone.now()

    while slot_start + duration <= closing_datetime:
        slot_end = slot_start + duration

        # Skip past booking times.
        if slot_start <= now:
            slot_start += interval
            continue

        # Check for conflicts with existing bookings.
        has_conflict = any(
            slot_start < booking_end
            and slot_end > booking_start
            for booking_start, booking_end in busy_periods
        )

        if not has_conflict:
            available_slots.append({
                "start_at": slot_start,
                "end_at": slot_end,
                "duration_minutes": court.default_booking_duration,
            })

        slot_start += interval

    return available_slots
