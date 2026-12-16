from datetime import date, datetime, time, timedelta
from decimal import Decimal
from io import BytesIO
from zipfile import ZipFile
from xml.etree.ElementTree import fromstring

from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User
from venues.models import Court, CourtSchedule, Venue, VenueMembership
from .models import Booking, Expense, ManagementAudit, Payment, Refund


class TenantManagementTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.owner = User.objects.create_user("owner2", "owner2@example.com", "Strong-password-123!")
        self.manager = User.objects.create_user("manager2", "manager2@example.com", "Strong-password-123!")
        self.receptionist = User.objects.create_user("reception2", "reception2@example.com", "Strong-password-123!")
        self.finance = User.objects.create_user("finance2", "finance2@example.com", "Strong-password-123!")
        self.outsider = User.objects.create_user("outsider2", "outsider2@example.com", "Strong-password-123!")
        self.venue = Venue.objects.create(name="A", slug="a-tenant", phone_number="+93700000001", address="A", city="Kabul")
        self.other = Venue.objects.create(name="B", slug="b-tenant", phone_number="+93700000002", address="B", city="Kabul")
        self.court = Court.objects.create(venue=self.venue, name="A1", price_90_minutes=Decimal("900.00"))
        self.other_court = Court.objects.create(venue=self.other, name="B1", price_90_minutes=Decimal("700.00"))
        self.day = timezone.localdate() + timedelta(days=2)
        self.start = timezone.make_aware(datetime.combine(self.day, time(9, 0)))
        for court in (self.court, self.other_court):
            CourtSchedule.objects.create(court=court, weekday=self.day.weekday(), opening_time=time(9), closing_time=time(15))
        for user, role in ((self.owner, "owner"), (self.manager, "manager"), (self.receptionist, "receptionist"), (self.finance, "finance_manager")):
            VenueMembership.objects.create(venue=self.venue, user=user, role=role)
        self.booking = Booking.objects.create(court=self.court, guest_name="احمد", guest_phone="+93791234567", start_at=self.start, end_at=self.start + timedelta(minutes=90), duration_minutes=90, status="confirmed", agreed_price=Decimal("900.00"))
        self.other_booking = Booking.objects.create(court=self.other_court, guest_name="لیلا", guest_phone="+93791234568", start_at=self.start, end_at=self.start + timedelta(minutes=90), duration_minutes=90, status="confirmed", agreed_price=Decimal("700.00"))

    def auth(self, user):
        self.client.force_authenticate(user)

    def test_dashboard_debt_stays_correct_as_bookings_grow_without_per_booking_queries(self):
        self.auth(self.owner)
        url = f"/api/bookings/manage/venues/{self.venue.id}/dashboard/"
        payment = Payment.objects.create(booking=self.booking, amount=Decimal("300.00"), method=Payment.Method.CASH, paid_at=timezone.now(), recorded_by=self.owner)
        Payment.objects.create(booking=self.booking, amount=Decimal("100.00"), method=Payment.Method.CASH, paid_at=timezone.now(), recorded_by=self.owner)
        for value in ("30.00", "20.00"):
            Refund.objects.create(payment=payment, amount=Decimal(value), notes="Synthetic split refund", refunded_at=timezone.now(), recorded_by=self.owner)
        with CaptureQueriesContext(connection) as baseline:
            response = self.client.get(url)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["metrics"]["outstanding_payments"], "550.00")

        # An overpaid legacy row must contribute zero, not reduce other debts.
        for i in range(6):
            start = self.start + timedelta(days=1+i)
            booking = Booking.objects.create(
                court=self.court, guest_name="Synthetic", start_at=start,
                end_at=start+timedelta(minutes=90), duration_minutes=90,
                status=Booking.Status.CONFIRMED, agreed_price=Decimal("50.00"),
            )
            if i == 0:
                Payment.objects.create(booking=booking, amount=Decimal("90.00"), method=Payment.Method.CASH, paid_at=timezone.now(), recorded_by=self.owner)
        with CaptureQueriesContext(connection) as grown:
            response = self.client.get(url)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["metrics"]["outstanding_payments"], "800.00")
        self.assertLessEqual(len(grown), len(baseline)+1)

    def test_cross_venue_reads_writes_and_exports_are_denied(self):
        self.auth(self.manager)
        self.assertEqual(self.client.get(f"/api/bookings/manage/venues/{self.other.id}/dashboard/").status_code, 404)
        self.assertEqual(self.client.get(f"/api/bookings/manage/venues/{self.other.id}/customers/").status_code, 404)
        self.assertEqual(self.client.get(f"/api/bookings/manage/venues/{self.other.id}/reports/?format=xlsx").status_code, 404)
        self.assertEqual(self.client.get(f"/api/bookings/{self.other_booking.id}/").status_code, 404)
        self.assertEqual(self.client.post(f"/api/bookings/{self.other_booking.id}/status/", {"status": "cancelled"}).status_code, 403)
        self.assertEqual(self.client.get(f"/api/bookings/manage/?venue={self.other.id}").data["count"], 0)
        self.assertEqual(self.client.post("/api/bookings/manage/manual/", {"court_id": self.other_court.id, "start_at": self.start.isoformat(), "guest_name": "کریم", "guest_phone": "0791234569"}, format="json").status_code, 404)

    def test_two_managers_only_see_their_own_venue_and_bookings(self):
        other_manager = User.objects.create_user("manager-b", password="Strong-password-123!")
        VenueMembership.objects.create(venue=self.other, user=other_manager, role="manager")
        for manager, own, foreign, own_booking in (
            (self.manager, self.venue, self.other, self.booking),
            (other_manager, self.other, self.venue, self.other_booking),
        ):
            with self.subTest(manager=manager.username):
                self.auth(manager)
                venues = self.client.get("/api/venues/manage/")
                self.assertEqual(venues.status_code, 200)
                self.assertEqual([row["id"] for row in venues.data["results"]], [own.id])
                bookings = self.client.get("/api/bookings/manage/")
                self.assertEqual(bookings.status_code, 200)
                self.assertEqual([row["id"] for row in bookings.data["results"]], [own_booking.id])
                base = "/api/bookings/manage/venues/"
                self.assertEqual(self.client.get(f"{base}{own.id}/dashboard/").status_code, 200)
                self.assertEqual(self.client.get(f"{base}{foreign.id}/dashboard/").status_code, 404)

    def test_customer_cancellation_reopens_slot_and_preserves_financial_history(self):
        customer = User.objects.create_user("original-customer", password="Strong-password-123!")
        self.booking.customer = customer
        self.booking.save(update_fields=["customer"])
        payment_url = f"/api/bookings/manage/venues/{self.venue.id}/payments/"
        refunds_url = f"/api/bookings/manage/venues/{self.venue.id}/refunds/"
        payment_payload = {"booking_id": self.booking.id, "amount": "300.00", "method": "cash"}

        self.auth(self.finance)
        payment = self.client.post(payment_url, payment_payload, format="json")
        self.assertEqual(payment.status_code, 201)

        self.auth(customer)
        cancelled = self.client.post(f"/api/bookings/{self.booking.id}/status/", {"status": "cancelled"})
        self.assertEqual(cancelled.status_code, 200)
        history = self.client.get("/api/bookings/").data["results"]
        self.assertEqual([(row["id"], row["status"], row["agreed_price"]) for row in history],
                         [(self.booking.id, "cancelled", "900.00")])
        self.assertIsNone(history[0]["payment_status"])

        self.auth(self.finance)
        self.assertEqual(self.client.post(payment_url, payment_payload, format="json").status_code, 400)
        self.assertEqual(list(Payment.objects.filter(booking=self.booking).values_list("amount", flat=True)),
                         [Decimal("300.00")])
        refund_payload = {"payment_id": payment.data["id"], "amount": "300.00", "notes": "لغو رزرو"}
        self.assertEqual(self.client.post(refunds_url, refund_payload, format="json").status_code, 201)
        self.assertEqual(self.client.post(refunds_url, refund_payload, format="json").status_code, 400)
        today = timezone.localdate().isoformat()
        report = self.client.get(f"/api/bookings/manage/venues/{self.venue.id}/reports/?start={today}&end={self.day}")
        self.assertEqual(report.data["summary"]["booking_value"], "0.00")
        self.assertEqual(report.data["finance"]["net_cash_result"], "0.00")

        self.auth(self.owner)
        new_booking = self.client.post("/api/bookings/manage/manual/", {
            "court_id": self.court.id,
            "start_at": self.start.isoformat(),
            "guest_name": "مشتری آزمایشی",
            "guest_phone": "0791234569",
        }, format="json")
        self.assertEqual(new_booking.status_code, 201)
        self.assertNotEqual(new_booking.data["id"], self.booking.id)

    def test_role_permissions_and_price_history(self):
        self.auth(self.receptionist)
        self.assertEqual(self.client.get(f"/api/bookings/manage/venues/{self.venue.id}/reports/").status_code, 403)
        self.assertEqual(self.client.post(f"/api/bookings/{self.booking.id}/status/", {"status": "cancelled"}).status_code, 403)
        self.assertEqual(self.client.post(f"/api/bookings/manage/venues/{self.venue.id}/payments/", {"booking_id": self.booking.id, "amount": "100", "method": "cash"}).status_code, 403)
        self.auth(self.manager)
        self.assertEqual(self.client.get(f"/api/bookings/manage/venues/{self.venue.id}/reports/").status_code, 200)
        self.assertNotIn("finance", self.client.get(f"/api/bookings/manage/venues/{self.venue.id}/reports/").data)
        self.assertEqual(self.client.patch(f"/api/venues/courts/{self.court.id}/", {"price_90_minutes": "1200.00"}).status_code, 200)
        self.booking.refresh_from_db()
        self.assertEqual(self.booking.agreed_price, Decimal("900.00"))
        self.assertTrue(ManagementAudit.objects.filter(action="court_price_changed", target_id=self.court.id).exists())

    def test_partial_payments_overpayment_refund_and_report_cash(self):
        self.auth(self.finance)
        url = f"/api/bookings/manage/venues/{self.venue.id}/payments/"
        first = self.client.post(url, {"booking_id": self.booking.id, "amount": "300.00", "method": "cash"}, format="json")
        self.assertEqual(first.status_code, 201)
        self.assertEqual(first.data["payment_status"], "partial")
        self.assertEqual(first.data["remaining"], "600.00")
        self.assertEqual(self.client.post(url, {"booking_id": self.booking.id, "amount": "601.00", "method": "cash"}, format="json").status_code, 400)
        second = self.client.post(url, {"booking_id": self.booking.id, "amount": "600.00", "method": "bank"}, format="json")
        self.assertEqual(second.data["payment_status"], "paid")
        self.assertEqual(Payment.objects.count(), 2)
        refund = self.client.post(f"/api/bookings/manage/venues/{self.venue.id}/refunds/", {"payment_id": first.data["id"], "amount": "100.00", "notes": "تصحیح"}, format="json")
        self.assertEqual(refund.status_code, 201)
        self.assertEqual(refund.data["remaining"], "100.00")
        self.assertEqual(Refund.objects.count(), 1)
        expense = self.client.post(f"/api/bookings/manage/venues/{self.venue.id}/expenses/", {"title": "برق", "category": "خدمات", "amount": "50.00", "expense_date": timezone.localdate().isoformat()}, format="json")
        self.assertEqual(expense.status_code, 201)
        today = timezone.localdate().isoformat()
        report = self.client.get(f"/api/bookings/manage/venues/{self.venue.id}/reports/?start={today}&end={self.day}")
        self.assertEqual(report.status_code, 200)
        self.assertEqual(report.data["summary"]["booking_value"], "900.00")
        self.assertEqual(report.data["finance"]["received_payments"], "900.00")
        self.assertEqual(report.data["finance"]["net_cash_result"], "750.00")

    def test_court_filtered_cash_includes_only_selected_court_and_omits_venue_expenses(self):
        self.auth(self.finance)
        peer = Court.objects.create(venue=self.venue, name="A2", price_90_minutes=Decimal("1200.00"))
        peer_booking = Booking.objects.create(
            court=peer, start_at=self.start, end_at=self.start + timedelta(minutes=90),
            duration_minutes=90, status="confirmed", agreed_price=Decimal("1200.00"),
        )
        # Today's cash movements belong to their own court even though the games
        # are on a different date. Shared venue expenses are never allocated to one court.
        for booking, paid, refunded in (
            (self.booking, "300.00", "50.00"),
            (peer_booking, "800.00", "100.00"),
            (self.other_booking, "700.00", "150.00"),
        ):
            payment = Payment.objects.create(
                booking=booking, amount=Decimal(paid), method="cash", paid_at=timezone.now(), recorded_by=self.finance,
            )
            Refund.objects.create(
                payment=payment, amount=Decimal(refunded), refunded_at=timezone.now(), notes="synthetic fixture", recorded_by=self.finance,
            )
        Expense.objects.create(
            venue=self.venue, title="Shared electricity", category="services",
            amount=Decimal("80.00"), expense_date=timezone.localdate(), recorded_by=self.finance,
        )
        today = timezone.localdate().isoformat()
        endpoint = f"/api/bookings/manage/venues/{self.venue.id}/reports/"
        params = {"start": today, "end": self.day.isoformat()}
        chosen = self.client.get(endpoint, {**params, "court": self.court.id})
        self.assertEqual(chosen.status_code, 200)
        self.assertEqual(chosen.data["summary"]["bookings"], 1)
        self.assertEqual(chosen.data["summary"]["booking_value"], "900.00")
        self.assertEqual(chosen.data["finance"], {
            "received_payments": "300.00", "refunds": "50.00", "outstanding_balances": "650.00",
        })

        cash_only = self.client.get(endpoint, {"start": today, "end": today, "court": self.court.id})
        self.assertEqual(cash_only.data["summary"]["bookings"], 0)
        self.assertEqual(cash_only.data["finance"]["received_payments"], "300.00")
        whole = self.client.get(endpoint, params)
        self.assertEqual(whole.data["finance"], {
            "received_payments": "1100.00", "refunds": "150.00", "expenses": "80.00",
            "net_cash_result": "870.00", "outstanding_balances": "1150.00",
        })
        self.assertEqual(self.client.get(endpoint, {**params, "court": self.other_court.id}).status_code, 400)

    def test_cash_days_use_kabul_movement_day_and_do_not_expose_other_venues(self):
        self.auth(self.finance)
        first = timezone.make_aware(datetime(2026, 3, 20, 23, 59))
        second = first + timedelta(minutes=2)
        payment = Payment.objects.create(
            booking=self.booking, amount=Decimal("120.25"), method="cash",
            paid_at=first, recorded_by=self.finance,
        )
        Payment.objects.create(
            booking=self.other_booking, amount=Decimal("700.00"), method="cash",
            paid_at=second, recorded_by=self.finance,
        )
        Refund.objects.create(
            payment=payment, amount=Decimal("40.10"), refunded_at=second,
            notes="Synthetic fixture", recorded_by=self.finance,
        )
        Expense.objects.create(
            venue=self.venue, title="Synthetic", category="services", amount=Decimal("80.09"),
            expense_date=date(2026, 3, 21), recorded_by=self.finance,
        )
        endpoint = f"/api/bookings/manage/venues/{self.venue.id}/reports/"
        params = {"start": "2026-03-20", "end": "2026-03-21", "cash_days": "1"}
        response = self.client.get(endpoint, params)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["cash_days"], [
            {"date": "2026-03-20", "received_payments": "120.25", "refunds": "0.00",
             "expenses": "0.00", "net_cash_result": "120.25"},
            {"date": "2026-03-21", "received_payments": "0.00", "refunds": "40.10",
             "expenses": "80.09", "net_cash_result": "-120.19"},
        ])
        self.assertEqual(response.data["finance"]["net_cash_result"], "0.06")
        self.assertNotIn("cash_days", self.client.get(endpoint, {**params, "court": self.court.id}).data)
        self.auth(self.receptionist)
        self.assertNotIn("cash_days", self.client.get(endpoint, params).data)

    def test_schedule_change_with_confirmed_booking_returns_conflict(self):
        self.auth(self.manager)
        schedule = CourtSchedule.objects.get(court=self.court)
        response = self.client.patch(f"/api/venues/schedules/{schedule.id}/", {"is_closed": True}, format="json")
        self.assertEqual(response.status_code, 409)
        schedule.refresh_from_db()
        self.assertFalse(schedule.is_closed)

    def test_excel_report_is_valid_xlsx_and_tenant_scoped(self):
        self.auth(self.finance)
        response = self.client.get(f"/api/bookings/manage/venues/{self.venue.id}/reports/?start={self.day}&end={self.day}&export=xlsx")
        self.assertEqual(response.status_code, 200)
        with ZipFile(BytesIO(response.content)) as archive:
            sheet = fromstring(archive.read("xl/worksheets/sheet1.xml"))
            text = " ".join(node.text or "" for node in sheet.iter())
        self.assertIn("احمد", text)
        self.assertNotIn("لیلا", text)
        self.assertIn("قیمت توافقی", text)

    def test_non_financial_manager_export_has_no_price(self):
        self.auth(self.manager)
        response = self.client.get(f"/api/bookings/manage/venues/{self.venue.id}/reports/?start={self.day}&end={self.day}&export=xlsx")
        with ZipFile(BytesIO(response.content)) as archive:
            text = " ".join(node.text or "" for node in fromstring(archive.read("xl/worksheets/sheet1.xml")).iter())
        self.assertEqual(response.status_code, 200)
        self.assertNotIn("قیمت توافقی", text)
        self.assertNotIn("900.0", text)

    def test_owner_can_create_staff_but_manager_cannot(self):
        payload = {"username": "newreception", "email": "newreception@example.com", "password": "Very-strong-password-123!", "role": "receptionist", "can_cancel_bookings": True}
        self.auth(self.manager)
        self.assertEqual(self.client.post(f"/api/venues/manage/{self.venue.id}/staff/", payload, format="json").status_code, 403)
        self.auth(self.owner)
        response = self.client.post(f"/api/venues/manage/{self.venue.id}/staff/", payload, format="json")
        self.assertEqual(response.status_code, 201)
        member = VenueMembership.objects.get(user__username="newreception")
        self.assertTrue(member.can_cancel_bookings)
        self.assertFalse(member.user.is_staff)
        self.assertFalse(member.user.is_superuser)
        self.assertEqual(member.venue, self.venue)

    def test_explicit_receptionist_payment_permission(self):
        member = VenueMembership.objects.get(user=self.receptionist, venue=self.venue)
        member.can_record_payments = True
        member.save(update_fields=["can_record_payments"])
        self.auth(self.receptionist)
        response = self.client.post(f"/api/bookings/manage/venues/{self.venue.id}/payments/", {"booking_id": self.booking.id, "amount": "100.00", "method": "cash"}, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(self.client.get(f"/api/bookings/manage/venues/{self.venue.id}/reports/").status_code, 403)
        self.assertEqual(self.client.post(f"/api/bookings/manage/venues/{self.venue.id}/expenses/", {"title": "x", "category": "x", "amount": "1", "expense_date": self.day}, format="json").status_code, 403)

    def test_switching_between_authorized_venues(self):
        VenueMembership.objects.create(venue=self.other, user=self.owner, role="owner")
        self.auth(self.owner)
        venues = self.client.get("/api/venues/manage/")
        self.assertEqual(venues.data["count"], 2)
        first = self.client.get(f"/api/bookings/manage/?venue={self.venue.id}")
        second = self.client.get(f"/api/bookings/manage/?venue={self.other.id}")
        self.assertEqual([b["id"] for b in first.data["results"]], [self.booking.id])
        self.assertEqual([b["id"] for b in second.data["results"]], [self.other_booking.id])

    def test_historical_occupancy_uses_past_schedule(self):
        past_day = timezone.localdate() - timedelta(days=8)
        CourtSchedule.objects.update_or_create(court=self.court, weekday=past_day.weekday(), defaults={"opening_time": time(9), "closing_time": time(12), "is_closed": False})
        start = timezone.make_aware(datetime.combine(past_day, time(9)))
        Booking.objects.create(court=self.court, guest_name="قدیمی", guest_phone="+93791234560", start_at=start, end_at=start + timedelta(minutes=90), duration_minutes=90, status="completed", agreed_price=Decimal("900.00"))
        self.auth(self.owner)
        report = self.client.get(f"/api/bookings/manage/venues/{self.venue.id}/reports/?start={past_day}&end={past_day}")
        self.assertEqual(report.status_code, 200)
        self.assertEqual(report.data["summary"]["occupancy_rate"], 50.0)

    def test_customer_receipt_has_own_saved_price_but_not_payment_details(self):
        customer = User.objects.create(username="receipt-customer", email="receipt@example.test")
        self.booking.customer = customer
        self.booking.save(update_fields=["customer"])
        self.court.price_90_minutes = Decimal("1100.00")
        self.court.save(update_fields=["price_90_minutes"])
        path = f"/api/bookings/{self.booking.pk}/"

        self.auth(customer)
        response = self.client.get(path)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["agreed_price"], "900.00")
        self.assertIsNone(response.data["payment_status"])
        self.assertIsNone(response.data["remaining_balance"])
        history = self.client.get("/api/bookings/").data["results"]
        self.assertEqual([row["id"] for row in history], [self.booking.pk])
        self.assertEqual(history[0]["agreed_price"], "900.00")

        self.auth(self.outsider)
        self.assertEqual(self.client.get(path).status_code, 404)
        self.auth(self.receptionist)
        response = self.client.get(path)
        self.assertEqual(response.status_code, 200)
        self.assertIsNone(response.data["agreed_price"])


class VenueOnboardingTests(TestCase):
    def test_superuser_onboarding_creates_owner_atomically(self):
        admin = User.objects.create_superuser("root2", "root2@example.com", "Strong-password-123!")
        client = APIClient()
        client.force_authenticate(admin)
        response = client.post("/api/platform/venues/onboard/", {"venue": {"name": "New Venue", "slug": "new-venue", "phone_number": "+93700000011", "address": "Kabul", "city": "Kabul", "is_active": True}, "owner": {"username": "newowner", "email": "newowner@example.com", "password": "Very-strong-password-123!"}}, format="json")
        self.assertEqual(response.status_code, 201)
        venue = Venue.objects.get(slug="new-venue")
        self.assertTrue(VenueMembership.objects.filter(venue=venue, user__username="newowner", role="owner").exists())
        self.assertFalse(User.objects.get(username="newowner").is_superuser)
