from datetime import time, timedelta
from decimal import Decimal

from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User
from bookings.models import Booking, ManagementAudit
from bookings.services import at_local, price_for_start
from venues.models import Court, CourtSchedule, Venue, VenueMembership


class TimedCourtPricingTests(TestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.client = APIClient()
        self.manager = User.objects.create(username="timed-manager")
        self.customer = User.objects.create(username="timed-customer")
        self.foreign = User.objects.create(username="timed-foreign")
        self.venue = Venue.objects.create(
            name="Timed venue", slug="timed-venue", phone_number="+93700000081", city="Kabul", address="Fixture"
        )
        self.court = Court.objects.create(venue=self.venue, name="Timed court", price_90_minutes=500)
        VenueMembership.objects.create(venue=self.venue, user=self.manager, role=VenueMembership.Role.MANAGER)
        self.day = timezone.localdate() + timedelta(days=2)
        self.tomorrow = self.day + timedelta(days=1)
        self.schedule = CourtSchedule.objects.create(
            court=self.court, weekday=self.day.weekday(), opening_time=time(6), closing_time=time(2)
        )
        self.price_url = f"/api/venues/courts/{self.court.pk}/"

    def configure_alternate(self, **extra):
        return self.client.patch(self.price_url, {
            "alternate_price_90_minutes": "700.00",
            "alternate_price_starts_at": "14:00",
            "alternate_price_ends_at": "02:00",
            **extra,
        }, format="json")

    def slots(self, day):
        r = self.client.get("/api/bookings/availability/", {"court_id": self.court.pk, "date": day})
        self.assertEqual(r.status_code, 200)
        return {slot["start_at"][11:16]: slot for slot in r.data["slots"]}

    def book(self, start, price):
        return self.client.post("/api/bookings/", {
            "court_id": self.court.pk, "start_at": start, "quoted_price": price,
            "customer_name": "بازیکن آزمایشی", "customer_phone": "0791234562",
        }, format="json")

    def test_rate_setup_validates_owner_complete_and_distinct_range(self):
        self.client.force_authenticate(self.foreign)
        self.assertEqual(self.configure_alternate().status_code, 404)
        self.client.force_authenticate(self.manager)
        self.assertEqual(self.configure_alternate(alternate_price_starts_at=None).status_code, 400)
        self.assertEqual(self.configure_alternate(alternate_price_ends_at="14:00").status_code, 400)
        self.assertEqual(self.configure_alternate(alternate_price_90_minutes="-5").status_code, 400)
        self.assertEqual(self.configure_alternate().status_code, 200)
        self.assertTrue(ManagementAudit.objects.filter(action="court_alternate_price_changed").exists())
        self.court.refresh_from_db()
        self.assertEqual(price_for_start(self.court, at_local(self.day, time(14))), (Decimal("700.00"), 0))
        self.assertEqual(price_for_start(self.court, at_local(self.tomorrow, time(2))), (Decimal("500.00"), 0))

    def test_overnight_quote_checkout_and_history_use_kabul_calendar_date(self):
        self.client.force_authenticate(self.manager)
        self.assertEqual(self.configure_alternate(
            discount_percent=10, discount_starts_on=self.tomorrow.isoformat(), discount_ends_on=self.tomorrow.isoformat(),
        ).status_code, 200)
        first_day = self.slots(self.day)
        self.assertEqual(first_day["06:00"]["price"], "500.00")
        self.assertEqual(first_day["13:30"]["price"], "500.00")
        self.assertEqual(first_day["15:00"]["price"], "700.00")
        self.assertEqual(first_day["22:30"]["price"], "700.00")
        next_day = self.slots(self.tomorrow)
        self.assertEqual(set(next_day), {"00:00"})
        self.assertEqual(next_day["00:00"]["price"], "630.00")

        self.client.force_authenticate(self.customer)
        self.assertEqual(self.book(next_day["00:00"]["start_at"], "700").status_code, 409)
        booked = self.book(next_day["00:00"]["start_at"], "630")
        self.assertEqual(booked.status_code, 201)
        self.assertEqual(Booking.objects.get().agreed_price, Decimal("630"))
        self.assertEqual(self.client.get("/api/bookings/").data["results"][0]["agreed_price"], "630.00")
        self.client.force_authenticate(self.manager)
        self.assertEqual(self.configure_alternate(alternate_price_90_minutes="800").status_code, 200)
        self.assertEqual(Booking.objects.get().agreed_price, Decimal("630"))
        report_url = f"/api/bookings/manage/venues/{self.venue.pk}/reports/"
        report = self.client.get(report_url, {"start": self.tomorrow, "end": self.tomorrow})
        self.assertEqual(report.status_code, 200)
        self.assertEqual(report.data["by_day"], {self.tomorrow.isoformat(): 1})
        self.assertEqual(report.data["summary"]["occupancy_rate"], 100.0)

    def test_next_day_exception_or_opening_truncates_spill_and_protects_confirmed_booking(self):
        self.client.force_authenticate(self.manager)
        self.assertEqual(self.configure_alternate().status_code, 200)
        schedules = f"/api/venues/courts/{self.court.pk}/schedules/"
        self.assertEqual(self.client.post(schedules, {
            "weekday": self.tomorrow.weekday(), "opening_time": "01:00", "closing_time": "04:00",
        }, format="json").status_code, 201)
        self.assertEqual(set(self.slots(self.tomorrow)), {"01:00", "02:30"})
        tomorrow_schedule = CourtSchedule.objects.get(court=self.court, weekday=self.tomorrow.weekday())
        self.assertEqual(self.client.delete(f"/api/venues/schedules/{tomorrow_schedule.pk}/").status_code, 204)
        midnight = self.slots(self.tomorrow)["00:00"]
        self.client.force_authenticate(self.customer)
        self.assertEqual(self.book(midnight["start_at"], "700").status_code, 201)
        self.client.force_authenticate(self.manager)
        exceptions_url = f"/api/venues/courts/{self.court.pk}/exceptions/"
        closed = {"date": self.tomorrow, "is_closed": True}
        self.assertEqual(self.client.post(exceptions_url, closed, format="json").status_code, 409)
        self.assertEqual(self.client.patch(f"/api/venues/schedules/{self.schedule.pk}/", {"closing_time": "00:00"}, format="json").status_code, 409)
        Booking.objects.update(status=Booking.Status.CANCELLED)
        self.assertEqual(self.client.post(exceptions_url, closed, format="json").status_code, 201)
        self.assertEqual(self.slots(self.tomorrow), {})
