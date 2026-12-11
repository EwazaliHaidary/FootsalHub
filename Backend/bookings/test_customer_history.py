from datetime import timedelta

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User
from venues.models import Court, Venue
from .models import Booking


class CustomerHistoryTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.customer = User.objects.create(username="history-owner", email="history@example.test")
        cls.other = User.objects.create(username="history-other", email="stranger@example.test")
        venue = Venue.objects.create(name="History venue", slug="history", phone_number="+93791234568",
                                     address="Test address", city="Kabul")
        court = Court.objects.create(name="Court A", venue=venue)
        second_court = Court.objects.create(name="Court B", venue=venue)
        now = timezone.now()

        def add(who, state, hours, field=court):
            start = now + timedelta(hours=hours)
            return Booking.objects.create(customer=who, court=field, start_at=start,
                                          end_at=start + timedelta(minutes=90), duration_minutes=90,
                                          status=state, agreed_price="720.00", notes="fixture note")

        cls.upcoming = [add(cls.customer, Booking.Status.CONFIRMED, 24 + index * 24) for index in range(21)]
        cls.pending = add(cls.customer, Booking.Status.PENDING, 24, second_court)
        cls.cancelled = add(cls.customer, Booking.Status.CANCELLED, 6)
        cls.past = add(cls.customer, Booking.Status.CONFIRMED, -24)
        cls.stranger = add(cls.other, Booking.Status.CONFIRMED, 5)

    def test_customer_pages_have_stable_order_and_never_include_the_other_account(self):
        api = APIClient()
        api.force_authenticate(self.customer)
        first = api.get("/api/bookings/?page=1").data
        second = api.get("/api/bookings/?page=2").data
        self.assertEqual(first["count"], 24)
        self.assertEqual(second["count"], 24)
        self.assertEqual(len(first["results"]), 20)
        self.assertEqual(len(second["results"]), 4)
        self.assertTrue(first["next"])
        self.assertTrue(second["previous"])
        self.assertIsNone(second["next"])
        owner_rows = [*self.upcoming, self.pending, self.cancelled, self.past]
        expected = [item.pk for item in sorted(owner_rows, key=lambda row: (row.start_at, row.pk), reverse=True)]
        actual = [row["id"] for row in first["results"] + second["results"]]
        self.assertEqual(expected, actual)
        self.assertNotIn(self.stranger.pk, actual)
        self.assertEqual(api.get(f"/api/bookings/{self.stranger.pk}/").status_code, 404)
        self.assertEqual(api.get("/api/bookings/?page=3").status_code, 404)

    def test_summary_counts_all_owned_rows_without_pulling_other_accounts_or_receipt_private_fields(self):
        api = APIClient()
        self.assertEqual(api.get("/api/bookings/summary/").status_code, 401)
        api.force_authenticate(self.customer)
        with self.assertNumQueries(2):
            response = api.get("/api/bookings/summary/")
        self.assertEqual(response.status_code, 200)
        counts = response.data.copy()
        upcoming = counts.pop("upcoming")
        self.assertEqual(counts, {"total": 24, "pending": 1, "confirmed": 22, "upcoming_count": 22})
        ids = [self.upcoming[0].pk, self.pending.pk, *[item.pk for item in self.upcoming[1:4]]]
        self.assertEqual([row["id"] for row in upcoming], ids)
        self.assertEqual(upcoming[0]["agreed_price"], "720.00")
        self.assertNotIn("guest_phone", upcoming[0])
        self.assertNotIn("notes", upcoming[0])

        api.force_authenticate(self.other)
        self.assertEqual(api.get("/api/bookings/summary/").data["total"], 1)
        self.assertEqual(api.get("/api/bookings/").data["results"][0]["id"], self.stranger.pk)
