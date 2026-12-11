from datetime import datetime, time, timedelta
from threading import Barrier, Thread

from django.db import IntegrityError, close_old_connections, connections
from django.test import TestCase, TransactionTestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from accounts.models import User
from venues.models import Court, CourtSchedule, Venue, VenueMembership

from .models import Booking


class BookingAPITests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.customer = User.objects.create_user(
            username="customer",
            email="customer@example.com",
            password="secure-password-123",
        )
        self.other_customer = User.objects.create_user(
            username="other-customer",
            email="other-customer@example.com",
            password="secure-password-123",
        )
        self.manager = User.objects.create_user(
            username="manager",
            email="manager@example.com",
            password="secure-password-123",
        )
        self.other_manager = User.objects.create_user(
            username="other-manager",
            email="other-manager@example.com",
            password="secure-password-123",
        )
        self.venue = Venue.objects.create(
            name="Main Venue",
            slug="main-venue",
            phone_number="+93700000100",
            address="1 Main Street",
            city="Kabul",
        )
        self.other_venue = Venue.objects.create(
            name="Other Venue",
            slug="other-venue",
            phone_number="+93700000200",
            address="2 Main Street",
            city="Herat",
        )
        self.court = Court.objects.create(
            venue=self.venue,
            name="Court One",
            default_booking_duration=90,
        )
        self.other_court = Court.objects.create(
            venue=self.other_venue,
            name="Court Two",
            default_booking_duration=90,
        )
        for weekday in range(7):
            CourtSchedule.objects.create(
                court=self.court,
                weekday=weekday,
                opening_time=time(8, 0),
                closing_time=time(22, 0),
            )
            CourtSchedule.objects.create(
                court=self.other_court,
                weekday=weekday,
                opening_time=time(8, 0),
                closing_time=time(22, 0),
            )

        VenueMembership.objects.create(
            venue=self.venue,
            user=self.manager,
            role=VenueMembership.Role.MANAGER,
        )
        VenueMembership.objects.create(
            venue=self.other_venue,
            user=self.other_manager,
            role=VenueMembership.Role.MANAGER,
        )

        self.target_date = timezone.localdate() + timedelta(days=1)
        self.start_at = timezone.make_aware(
            datetime.combine(self.target_date, time(10, 0)),
            timezone.get_current_timezone(),
        )

    def authenticate(self, user):
        self.client.force_authenticate(user)

    def create_online_booking(self, customer=None, start_at=None):
        self.authenticate(customer or self.customer)
        return self.client.post(
            "/api/bookings/",
            {
                "court_id": self.court.id,
                "start_at": (start_at or self.start_at).isoformat(),
            },
            format="json",
        )

    def test_booking_pages_and_summaries_are_complete_and_scoped(self):
        second_court = Court.objects.create(venue=self.venue, name="Second main court")
        start = self.start_at

        def booking(court, customer, when, state=Booking.Status.PENDING):
            return Booking.objects.create(
                court=court, customer=customer, created_by=customer,
                start_at=when, end_at=when + timedelta(minutes=90),
                duration_minutes=90, status=state,
            )

        nearest = booking(self.court, self.customer, start)
        for day in range(1, 19):
            latest = booking(self.court, self.customer, start + timedelta(days=day))
        cancelled = booking(second_court, self.customer, start, Booking.Status.CANCELLED)
        confirmed = booking(second_court, self.customer, start + timedelta(days=18),
                            Booking.Status.CONFIRMED)
        unrelated = booking(self.other_court, self.other_customer, start)

        for user, path in [(self.customer, "/api/bookings/"),
                           (self.manager, "/api/bookings/manage/")]:
            with self.subTest(path=path):
                self.authenticate(user)
                first = self.client.get(path)
                second = self.client.get(path, {"page": 2})
                self.assertEqual(first.status_code, 200)
                self.assertEqual(second.status_code, 200)
                self.assertEqual(first.data["count"], 21)
                self.assertEqual(len(first.data["results"]), 20)
                self.assertEqual(len(second.data["results"]), 1)
                ids = [row["id"] for row in first.data["results"] + second.data["results"]]
                self.assertEqual(len(set(ids)), 21)
                self.assertNotIn(unrelated.pk, ids)
                self.assertEqual(ids[:2], [confirmed.pk, latest.pk])
                self.assertEqual(ids[-2:], [cancelled.pk, nearest.pk])

        self.authenticate(self.manager)
        managed = self.client.get("/api/bookings/manage/summary/").data
        self.assertEqual((managed["total"], managed["pending"], managed["confirmed"]), (21, 19, 1))
        self.assertNotIn(unrelated.pk, [row["id"] for row in managed["recent_bookings"]])
        filtered = self.client.get("/api/bookings/manage/", {"status": "confirmed", "search": "customer"})
        self.assertEqual([row["id"] for row in filtered.data["results"]], [confirmed.pk])

        self.authenticate(self.customer)
        mine = self.client.get("/api/bookings/summary/").data
        self.assertEqual((mine["upcoming"], mine["pending"], mine["confirmed"]), (20, 19, 1))
        self.assertEqual(len(mine["next_bookings"]), 5)
        self.assertEqual(mine["next_bookings"][0]["id"], nearest.pk)

    def test_availability_returns_only_future_schedule_slots(self):
        response = self.client.get(
            f"/api/bookings/availability/?court_id={self.court.id}&date={self.target_date}"
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        slots = response.data["available_slots"]
        self.assertTrue(slots)
        self.assertEqual(slots[0]["duration_minutes"], 90)

    def test_customer_can_create_pending_booking_with_fixed_duration(self):
        response = self.create_online_booking()

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        booking = Booking.objects.get()
        self.assertEqual(booking.customer, self.customer)
        self.assertEqual(booking.created_by, self.customer)
        self.assertEqual(booking.status, Booking.Status.PENDING)
        self.assertEqual(booking.source, Booking.BookingSource.ONLINE)
        self.assertEqual(booking.duration_minutes, 90)
        self.assertEqual(booking.end_at, self.start_at + timedelta(minutes=90))

    def test_active_booking_conflict_returns_validation_error(self):
        first = self.create_online_booking()
        second = self.create_online_booking(customer=self.other_customer)

        self.assertEqual(first.status_code, status.HTTP_201_CREATED)
        self.assertEqual(second.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Booking.objects.count(), 1)

    def test_manager_can_confirm_booking_but_other_venue_manager_cannot(self):
        create_response = self.create_online_booking()
        booking_id = create_response.data["id"]

        self.authenticate(self.other_manager)
        denied = self.client.post(
            f"/api/bookings/{booking_id}/status/",
            {"status": Booking.Status.CONFIRMED},
            format="json",
        )
        self.authenticate(self.manager)
        confirmed = self.client.post(
            f"/api/bookings/{booking_id}/status/",
            {"status": Booking.Status.CONFIRMED},
            format="json",
        )

        self.assertEqual(denied.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(confirmed.status_code, status.HTTP_200_OK)
        self.assertEqual(confirmed.data["status"], Booking.Status.CONFIRMED)

    def test_customer_cannot_confirm_own_booking_and_can_cancel_before_start(self):
        create_response = self.create_online_booking()
        booking_id = create_response.data["id"]

        confirm = self.client.post(
            f"/api/bookings/{booking_id}/status/",
            {"status": Booking.Status.CONFIRMED},
            format="json",
        )
        cancel = self.client.post(
            f"/api/bookings/{booking_id}/status/",
            {"status": Booking.Status.CANCELLED},
            format="json",
        )

        self.assertEqual(confirm.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(cancel.status_code, status.HTTP_200_OK)
        self.assertEqual(cancel.data["status"], Booking.Status.CANCELLED)

    def test_manager_can_create_confirmed_walk_in_booking(self):
        self.authenticate(self.manager)

        response = self.client.post(
            "/api/bookings/manage/manual/",
            {
                "court_id": self.court.id,
                "start_at": self.start_at.isoformat(),
                "guest_name": "Walk In Team",
                "guest_phone": "+93700000999",
                "notes": "Phone booking",
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        booking = Booking.objects.get()
        self.assertIsNone(booking.customer)
        self.assertEqual(booking.guest_name, "Walk In Team")
        self.assertEqual(booking.status, Booking.Status.CONFIRMED)
        self.assertEqual(booking.source, Booking.BookingSource.MANAGER)

    def test_past_booking_is_rejected(self):
        past_start = timezone.now() - timedelta(hours=2)

        response = self.create_online_booking(start_at=past_start)

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class BookingConcurrencyTests(TransactionTestCase):
    """The PostgreSQL exclusion constraint must win a simultaneous race."""

    reset_sequences = True

    def setUp(self):
        self.customer = User.objects.create_user(
            username="race-customer",
            email="race-customer@example.com",
            password="secure-password-123",
        )
        self.venue = Venue.objects.create(
            name="Race Venue",
            slug="race-venue",
            phone_number="+93700000300",
            address="3 Main Street",
            city="Kabul",
        )
        self.court = Court.objects.create(venue=self.venue, name="Race Court")
        target_date = timezone.localdate() + timedelta(days=2)
        self.start_at = timezone.make_aware(
            datetime.combine(target_date, time(10, 0)),
            timezone.get_current_timezone(),
        )

    def test_only_one_simultaneous_active_booking_can_be_created(self):
        barrier = Barrier(2)
        outcomes = []

        def attempt_booking():
            close_old_connections()
            try:
                barrier.wait(timeout=5)
                Booking.objects.create(
                    court_id=self.court.id,
                    customer_id=self.customer.id,
                    created_by_id=self.customer.id,
                    start_at=self.start_at,
                    end_at=self.start_at + timedelta(minutes=90),
                    duration_minutes=90,
                    status=Booking.Status.PENDING,
                    source=Booking.BookingSource.ONLINE,
                )
                outcomes.append("created")
            except IntegrityError:
                outcomes.append("conflict")
            finally:
                connections.close_all()

        first = Thread(target=attempt_booking)
        second = Thread(target=attempt_booking)
        first.start()
        second.start()
        first.join(timeout=10)
        second.join(timeout=10)

        self.assertFalse(first.is_alive())
        self.assertFalse(second.is_alive())
        self.assertCountEqual(outcomes, ["created", "conflict"])
        self.assertEqual(Booking.objects.count(), 1)
