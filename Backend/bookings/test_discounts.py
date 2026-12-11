from datetime import datetime, time, timedelta
from decimal import Decimal

from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User
from bookings.models import Booking, ManagementAudit
from venues.models import Court, CourtSchedule, Venue, VenueMembership


class CourtDiscountTests(TestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.client = APIClient()
        self.manager = User.objects.create(username="discount-manager", email="manager@example.test")
        self.outsider = User.objects.create(username="discount-outsider", email="outsider@example.test")
        venue = Venue.objects.create(name="Discount venue", slug="discount-venue", city="Kabul", address="DR", phone_number="+93791234560")
        other_venue = Venue.objects.create(name="Other venue", slug="discount-other", city="Kabul", address="Other", phone_number="+93791234561")
        VenueMembership.objects.create(venue=venue, user=self.manager, role=VenueMembership.Role.MANAGER)
        VenueMembership.objects.create(venue=other_venue, user=self.outsider, role=VenueMembership.Role.MANAGER)
        self.court = Court.objects.create(venue=venue, name="Court A", price_90_minutes=Decimal("1000.05"))
        self.starts = timezone.localdate() + timedelta(days=3)
        self.ends = self.starts + timedelta(days=1)
        for weekday in range(7):
            CourtSchedule.objects.create(court=self.court, weekday=weekday, opening_time=time(9), closing_time=time(13, 30))
        self.settings_path = f"/api/venues/courts/{self.court.pk}/"

    def set_discount(self, **overrides):
        data = {"discount_percent": 10, "discount_starts_on": self.starts.isoformat(), "discount_ends_on": self.ends.isoformat(), **overrides}
        return self.client.patch(self.settings_path, data, format="json")

    def availability(self, day):
        response = self.client.get("/api/bookings/availability/", {"court_id": self.court.pk, "date": day.isoformat()})
        self.assertEqual(response.status_code, 200)
        return response.data["available_slots"]

    def start_at(self, day, hour=9, minute=0):
        return timezone.make_aware(datetime.combine(day, time(hour, minute))).isoformat()

    def test_settings_are_restricted_and_start_end_dates_are_inclusive(self):
        self.client.force_authenticate(self.outsider)
        self.assertEqual(self.set_discount().status_code, 404)
        self.client.force_authenticate(self.manager)
        self.assertEqual(self.set_discount(discount_percent=101).status_code, 400)
        self.assertEqual(self.set_discount(discount_ends_on=None).status_code, 400)
        self.assertEqual(self.set_discount(discount_ends_on=(self.starts - timedelta(days=1)).isoformat()).status_code, 400)
        self.assertEqual(self.set_discount().status_code, 200)
        self.assertTrue(ManagementAudit.objects.filter(action="court_discount_changed", target_id=self.court.pk).exists())

        for day, price, percent in [
            (self.starts - timedelta(days=1), "1000.05", 0),
            (self.starts, "900.05", 10),
            (self.ends, "900.05", 10),
            (self.ends + timedelta(days=1), "1000.05", 0),
        ]:
            with self.subTest(day=day):
                slot = self.availability(day)[0]
                self.assertEqual((slot["price"], slot["discount_percent"]), (price, percent))
        cleared = self.client.patch(self.settings_path, {"discount_percent": 0}, format="json")
        self.assertEqual(cleared.status_code, 200)
        self.assertIsNone(cleared.data["discount_starts_on"])
        self.assertEqual(self.availability(self.starts)[0]["price"], "1000.05")

    def test_stale_quote_rejected_and_booking_price_does_not_change_later(self):
        self.client.force_authenticate(self.manager)
        self.assertEqual(self.set_discount().status_code, 200)
        self.client.force_authenticate(self.outsider)
        data = {"court_id": self.court.pk, "start_at": self.start_at(self.starts), "customer_name": "Fixture Customer", "customer_phone": "0791234562"}
        stale = self.client.post("/api/bookings/", {**data, "quoted_price": "1000.05"}, format="json")
        self.assertEqual(stale.status_code, 409)
        self.assertEqual(stale.data["error"]["code"], "booking_price_changed")
        self.assertFalse(Booking.objects.exists())
        created = self.client.post("/api/bookings/", {**data, "quoted_price": "900.05"}, format="json")
        self.assertEqual(created.status_code, 201)
        self.assertEqual(created.data["agreed_price"], "900.05")
        self.client.force_authenticate(self.manager)

        manual = self.client.post("/api/bookings/manage/manual/", {
            "court_id": self.court.pk, "start_at": self.start_at(self.starts, 10, 30),
            "guest_name": "Manual Fixture", "guest_phone": "0791234563", "quoted_price": "900.05",
        }, format="json")
        self.assertEqual(manual.status_code, 201)
        self.assertEqual(self.client.patch(self.settings_path, {"price_90_minutes": "1200.00", "discount_percent": 0}, format="json").status_code, 200)
        self.assertEqual(list(Booking.objects.order_by("pk").values_list("agreed_price", flat=True)), [Decimal("900.05"), Decimal("900.05")])
