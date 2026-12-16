from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from bookings.models import Booking, Expense, Payment
from .models import Court, Venue, VenueMembership
from .permissions import can


class PrimaryManagerTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model()
        cls.admin = users.objects.create_superuser("platform", "platform@example.test", "Local-fixture-only-12!")
        cls.manager = users.objects.create_user("first-manager", "first-manager@example.test", "Synthetic-manager-92!")
        cls.second = users.objects.create_user("second-manager", "second-manager@example.test")
        cls.owner = users.objects.create_user("owner", "owner@example.test")
        cls.staff = users.objects.create_user("global-staff", "staff@example.test", is_staff=True)
        cls.venue = Venue.objects.create(name="Synthetic A", slug="synthetic-a", phone_number="+93700000001", address="A", city="Kabul")
        cls.peer = Venue.objects.create(name="Synthetic B", slug="synthetic-b", phone_number="+93700000002", address="B", city="Kabul")
        cls.member = VenueMembership.objects.create(venue=cls.venue, user=cls.manager)
        VenueMembership.objects.create(venue=cls.venue, user=cls.owner, role="owner")

    def test_admin_selects_existing_venue_and_cannot_add_second_primary(self):
        self.client.force_login(self.admin)
        change = reverse("admin:venues_venuemembership_change", args=[self.member.pk])
        form = {"user": self.manager.pk, "venue": self.venue.pk, "role": "manager",
                "is_active": "on", "is_primary_manager": "on", "_save": "Save"}
        self.assertEqual(self.client.post(change, form).status_code, 302)
        self.member.refresh_from_db()
        self.assertTrue(self.member.is_primary_manager)
        add = reverse("admin:venues_venuemembership_add")
        duplicate = self.client.post(add, {**form, "user": self.second.pk})
        self.assertContains(duplicate, "این سالن از قبل مدیر اصلی دارد.")
        self.assertFalse(VenueMembership.objects.filter(venue=self.venue, user=self.second).exists())
        self.assertEqual(self.client.post(add, {**form, "user": self.second.pk, "venue": self.peer.pk}).status_code, 302)
        self.assertTrue(VenueMembership.objects.get(venue=self.peer, user=self.second).is_primary_manager)
        invalid = self.client.post(change, {**form, "user": self.admin.pk})
        self.assertContains(invalid, "برای مدیر اصلی یک حساب فعالِ غیرپلتفرمی انتخاب کنید.")
        self.client.force_login(self.staff)
        self.assertEqual(self.client.get(change).status_code, 403)

    def test_platform_designated_account_can_sign_in_and_sees_only_assigned_venue(self):
        self.member.is_primary_manager = True
        self.member.save(update_fields=["is_primary_manager"])
        api = APIClient(enforce_csrf_checks=True)
        api.get("/api/auth/csrf/")
        csrf = api.cookies["csrftoken"].value
        signed_in = api.post("/api/auth/login/", {"identifier": self.manager.username, "password": "Synthetic-manager-92!"},
                             format="json", HTTP_X_CSRFTOKEN=csrf)
        self.assertEqual(signed_in.status_code, 200)
        self.assertTrue(signed_in.data["user"]["can_manage_venues"])
        response = api.get("/api/venues/manage/")
        self.assertEqual(response.status_code, 200)
        rows = response.data["results"] if isinstance(response.data, dict) else response.data
        self.assertEqual([row["id"] for row in rows], [self.venue.pk])
        self.assertTrue(rows[0]["access"]["payment"] and rows[0]["access"]["settings"])
        self.assertFalse(rows[0]["access"]["staff"])

    def test_database_enforces_one_active_manager_and_preserves_other_members(self):
        self.member.is_primary_manager = True
        self.member.save(update_fields=["is_primary_manager"])
        for attrs in ({"is_active": False}, {"role": "owner"}):
            with self.assertRaises(IntegrityError), transaction.atomic():
                VenueMembership.objects.filter(pk=self.member.pk).update(**attrs)
        with self.assertRaises(IntegrityError), transaction.atomic():
            VenueMembership.objects.create(venue=self.venue, user=self.second, is_primary_manager=True)
        ordinary = VenueMembership.objects.create(venue=self.venue, user=self.second)
        self.assertFalse(ordinary.is_primary_manager)
        self.assertFalse(can(self.second, self.venue, "expense"))

    def test_primary_can_record_own_desk_cash_and_expenses_not_other_tenants_or_staff(self):
        self.member.is_primary_manager = True
        self.member.save(update_fields=["is_primary_manager"])
        api = APIClient()
        api.force_authenticate(self.manager)
        self.assertFalse(can(self.manager, self.venue, "staff"))
        self.assertEqual(api.patch(f"/api/venues/manage/{self.venue.pk}/", {"description": "Synthetic details"}).status_code, 200)
        self.assertEqual(api.patch(f"/api/venues/manage/{self.venue.pk}/", {"is_active": False}).status_code, 403)
        now = timezone.now() + timedelta(days=1)
        court = Court.objects.create(venue=self.venue, name="Synthetic court", price_90_minutes=Decimal("500.00"))
        booking = Booking.objects.create(court=court, start_at=now, end_at=now+timedelta(minutes=90),
                                         duration_minutes=90, agreed_price=Decimal("500"), status=Booking.Status.CONFIRMED)
        base = "/api/bookings/manage/venues/"
        self.assertEqual(api.post(f"{base}{self.venue.pk}/payments/", {"booking_id": booking.pk, "amount": "300", "method": "cash"}).status_code, 201)
        self.assertEqual(Payment.objects.get(booking=booking).recorded_by, self.manager)
        expense = {"title": "Synthetic utilities", "category": "services", "amount": "80", "expense_date": str(timezone.localdate())}
        self.assertEqual(api.post(f"{base}{self.peer.pk}/expenses/", expense).status_code, 404)
        self.assertEqual(api.post(f"{base}{self.venue.pk}/expenses/", expense).status_code, 201)
        self.assertEqual(Expense.objects.get(venue=self.venue).recorded_by, self.manager)
        api.force_authenticate(self.owner)
        self.assertEqual(api.patch(f"/api/venues/memberships/{self.member.pk}/", {"is_active": False}).status_code, 403)
        self.assertEqual(api.post(f"/api/venues/manage/{self.venue.pk}/memberships/", {"user_identifier": self.manager.username, "role": "receptionist"}).status_code, 403)
        self.member.refresh_from_db()
        self.assertTrue(self.member.is_primary_manager and self.member.is_active)
