from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, time, timedelta
from threading import Barrier, Thread

from django.core.cache import cache
from django.db import close_old_connections, connections
from django.test import TestCase, TransactionTestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from accounts.models import User
from venues.models import Court, CourtSchedule, CourtScheduleException, Venue, VenueMembership

from .models import Booking


class BookingAPITests(TestCase):
    def setUp(self):
        cache.clear()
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
            datetime.combine(self.target_date, time(9, 30)),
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
                "customer_name": "احمد نوری",
                "customer_phone": "0791234567",
            },
            format="json",
        )

    def test_availability_returns_only_future_schedule_slots(self):
        response = self.client.get(
            f"/api/bookings/availability/?court_id={self.court.id}&date={self.target_date}"
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        slots = response.data["available_slots"]
        self.assertTrue(slots)
        self.assertEqual(slots[0]["duration_minutes"], 90)

    def test_customer_can_create_confirmed_booking_with_fixed_duration(self):
        response = self.create_online_booking()

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        booking = Booking.objects.get()
        self.assertEqual(booking.customer, self.customer)
        self.assertEqual(booking.created_by, self.customer)
        self.assertEqual(booking.status, Booking.Status.CONFIRMED)
        self.assertEqual(booking.source, Booking.BookingSource.ONLINE)
        self.assertEqual(booking.duration_minutes, 90)
        self.assertEqual(booking.end_at, self.start_at + timedelta(minutes=90))
        self.assertEqual(booking.guest_phone, "+93791234567")
        self.assertEqual(response.data["reference"], f"FH-{booking.pk:08d}")

    def test_active_booking_conflict_returns_409(self):
        first = self.create_online_booking()
        second = self.create_online_booking(customer=self.other_customer)

        self.assertEqual(first.status_code, status.HTTP_201_CREATED)
        self.assertEqual(second.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(Booking.objects.count(), 1)

    def test_manager_can_cancel_booking_but_other_venue_manager_cannot(self):
        create_response = self.create_online_booking()
        booking_id = create_response.data["id"]

        self.authenticate(self.other_manager)
        denied = self.client.post(
            f"/api/bookings/{booking_id}/status/",
            {"status": Booking.Status.CANCELLED},
            format="json",
        )
        self.authenticate(self.manager)
        cancelled = self.client.post(
            f"/api/bookings/{booking_id}/status/",
            {"status": Booking.Status.CANCELLED},
            format="json",
        )

        self.assertEqual(denied.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(cancelled.status_code, status.HTTP_200_OK)
        self.assertEqual(cancelled.data["status"], Booking.Status.CANCELLED)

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

    def test_online_booking_requires_login_but_availability_is_public(self):
        response = self.client.post("/api/bookings/", {
            "court_id": self.court.id,
            "start_at": self.start_at.isoformat(),
            "customer_name": "مریم احمدی",
            "customer_phone": "۰۷۹۱۲۳۴۵۶۷",
        }, format="json")
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.client.get("/api/bookings/").status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertFalse(Booking.objects.exists())
        created = self.create_online_booking()
        self.assertEqual(created.status_code, status.HTTP_201_CREATED)
        self.assertEqual(self.client.get("/api/bookings/").data["count"], 1)
        self.authenticate(None)
        self.assertEqual(self.client.get(f"/api/bookings/{created.data['id']}/").status_code, 401)
        availability = self.client.get(f"/api/bookings/availability/?court_id={self.court.id}&date={self.target_date}")
        self.assertEqual(availability.status_code, 200)
        self.assertEqual(sum(slot["status"] == "reserved" for slot in availability.data["slots"]), 1)
        self.assertNotIn("guest_name", str(availability.data))
        self.assertNotIn("+93791234567", str(availability.data))

    def test_legacy_guest_booking_is_not_attached_to_a_matching_phone(self):
        guest = Booking.objects.create(
            court=self.court,
            start_at=self.start_at,
            end_at=self.start_at + timedelta(minutes=90),
            duration_minutes=90,
            guest_name="Legacy Customer",
            guest_phone="+93791234567",
            status=Booking.Status.CONFIRMED,
            source=Booking.BookingSource.ONLINE,
        )
        self.customer.phone_number = guest.guest_phone
        self.customer.save(update_fields=["phone_number"])
        self.authenticate(self.customer)
        self.assertEqual(self.client.get("/api/bookings/").data["count"], 0)
        self.assertEqual(self.client.get(f"/api/bookings/{guest.pk}/").status_code, 404)
        self.authenticate(self.manager)
        self.assertEqual(self.client.get(f"/api/bookings/{guest.pk}/").status_code, 200)
        guest.refresh_from_db()
        self.assertIsNone(guest.customer_id)

    def test_exception_and_cancellation_restore_slot(self):
        CourtScheduleException.objects.create(court=self.court, date=self.target_date, opening_time=time(9, 30), closing_time=time(12, 30))
        response = self.create_online_booking()
        self.assertEqual(response.status_code, 201)
        self.authenticate(self.manager)
        self.client.post(f"/api/bookings/{response.data['id']}/status/", {"status": "cancelled"}, format="json")
        availability = self.client.get(f"/api/bookings/availability/?court_id={self.court.id}&date={self.target_date}")
        self.assertEqual([slot["status"] for slot in availability.data["slots"]], ["available", "available"])

    def test_phone_validation_and_booking_throttle(self):
        self.authenticate(self.customer)
        payload = {"court_id": self.court.id, "start_at": self.start_at.isoformat(), "customer_name": "احمد نوری", "customer_phone": "1234"}
        self.assertEqual(self.client.post("/api/bookings/", payload, format="json").status_code, 400)
        for _ in range(4):
            self.client.post("/api/bookings/", payload, format="json")
        self.assertEqual(self.client.post("/api/bookings/", payload, format="json").status_code, 429)

    def test_midnight_closing_and_invalid_court_id(self):
        CourtScheduleException.objects.create(court=self.court, date=self.target_date, opening_time=time(6, 0), closing_time=time(0, 0))
        availability = self.client.get(f"/api/bookings/availability/?court_id={self.court.id}&date={self.target_date}")
        slots = availability.data["slots"]
        self.assertEqual(len(slots), 12)
        self.assertTrue(slots[-1]["end_at"].startswith(str(self.target_date + timedelta(days=1))))
        self.authenticate(self.customer)
        invalid = self.client.post("/api/bookings/", {
            "court_id": "bad",
            "start_at": self.start_at.isoformat(),
            "customer_name": "احمد نوری",
            "customer_phone": "0791234567",
        }, format="json")
        self.assertEqual(invalid.status_code, 400)


class BookingConcurrencyTests(TransactionTestCase):
    """The PostgreSQL exclusion constraint must win a simultaneous race."""

    reset_sequences = True

    def setUp(self):
        cache.clear()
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
            datetime.combine(target_date, time(9, 30)),
            timezone.get_current_timezone(),
        )
        CourtSchedule.objects.create(court=self.court, weekday=target_date.weekday(), opening_time=time(8, 0), closing_time=time(12, 30))

    def test_only_one_simultaneous_active_booking_can_be_created(self):
        barrier = Barrier(2)
        outcomes = []

        first_customer = User.objects.create(username="concurrent-first")
        second_customer = User.objects.create(username="concurrent-second")

        def attempt_booking(customer, phone):
            close_old_connections()
            try:
                barrier.wait(timeout=5)
                client = APIClient()
                client.force_authenticate(customer)
                response = client.post("/api/bookings/", {
                    "court_id": self.court.id,
                    "start_at": self.start_at.isoformat(),
                    "customer_name": "Concurrent Customer",
                    "customer_phone": phone,
                }, format="json")
                outcomes.append(response.status_code)
            finally:
                connections.close_all()

        first = Thread(target=attempt_booking, args=(first_customer, "0791234567"))
        second = Thread(target=attempt_booking, args=(second_customer, "0791234568"))
        first.start()
        second.start()
        first.join(timeout=10)
        second.join(timeout=10)

        self.assertFalse(first.is_alive())
        self.assertFalse(second.is_alive())
        self.assertCountEqual(outcomes, [201, 409])
        self.assertEqual(Booking.objects.count(), 1)

    def test_manager_walk_in_and_online_customer_cannot_book_same_slot(self):
        customer = User.objects.create(username="race-online")
        manager = User.objects.create(username="race-manager")
        VenueMembership.objects.create(
            venue=self.venue, user=manager, role=VenueMembership.Role.MANAGER,
        )
        self.court.price_90_minutes = 800
        self.court.save(update_fields=["price_90_minutes"])

        def get_slots():
            response = APIClient().get("/api/bookings/availability/", {
                "court_id": self.court.pk, "date": self.start_at.date().isoformat(),
            })
            self.assertEqual(response.status_code, 200)
            return {datetime.fromisoformat(slot["start_at"]): slot
                    for slot in response.data["available_slots"]}

        neighbor = self.start_at + timedelta(minutes=90)
        initial = get_slots()
        self.assertEqual(initial[self.start_at]["price"], "800.00")
        self.assertIn(neighbor, initial)
        barrier = Barrier(2)

        def reserve(user, path, contact):
            close_old_connections()
            try:
                client = APIClient()
                client.force_authenticate(user)
                barrier.wait(timeout=5)
                response = client.post(path, {
                    "court_id": self.court.pk,
                    "start_at": self.start_at.isoformat(),
                    "quoted_price": initial[self.start_at]["price"],
                    **contact,
                }, format="json")
                return response.status_code, response.data
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as pool:
            online = pool.submit(reserve, customer, "/api/bookings/", {
                "customer_name": "Online Customer", "customer_phone": "0791234567",
            })
            walk_in = pool.submit(reserve, manager, "/api/bookings/manage/manual/", {
                "guest_name": "Walk-in Customer", "guest_phone": "0791234568",
            })
            outcomes = [online.result(timeout=15), walk_in.result(timeout=15)]
        self.assertCountEqual([code for code, _ in outcomes], [201, 409])
        rejected = next(data for code, data in outcomes if code == 409)
        self.assertEqual(rejected["error"]["code"], "booking_conflict")
        booking = Booking.objects.get(court=self.court)
        self.assertEqual(booking.agreed_price, 800)
        self.assertEqual(booking.created_by, customer if outcomes[0][0] == 201 else manager)
        remaining = get_slots()
        self.assertNotIn(self.start_at, remaining)
        self.assertIn(neighbor, remaining)
