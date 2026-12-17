from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient

from bookings.models import ManagementAudit
from venues.models import Venue, VenueMembership

from .models import User


class WebPrimaryManagerTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.platform = User.objects.create_superuser("platform-admin", "platform@example.test", "Platform-fixture-321!")
        cls.owner = User.objects.create_user("venue-owner", "owner@example.test", "Venue-fixture-431!")
        cls.venue = Venue.objects.create(name="Venue A", slug="venue-a", city="Kabul")
        cls.other = Venue.objects.create(name="Venue B", slug="venue-b", city="Herat")
        VenueMembership.objects.create(user=cls.owner, venue=cls.venue, role=VenueMembership.Role.OWNER)

    def setUp(self):
        self.url = reverse("platform-primary-manager")
        self.api = APIClient(enforce_csrf_checks=True)

    def manager_payload(self, username="new-manager"):
        return {"venue_id": self.venue.pk, "new_account": {
            "username": username, "email": f"{username}@example.test", "password": "Fixture-64-secret!",
        }}

    def test_platform_creates_manager_who_can_log_in_and_only_access_selected_hall(self):
        self.api.get("/api/auth/csrf/")
        csrf = self.api.cookies["csrftoken"].value
        login = self.api.post("/api/auth/login/", {"identifier": self.platform.username, "password": "Platform-fixture-321!"}, format="json", HTTP_X_CSRFTOKEN=csrf)
        self.assertEqual(login.status_code, 200, login.data)
        csrf = self.api.cookies["csrftoken"].value
        self.assertEqual(self.api.post(self.url, self.manager_payload(), format="json").status_code, 403)
        response = self.api.post(self.url, self.manager_payload(), format="json", HTTP_X_CSRFTOKEN=csrf)
        self.assertEqual(response.status_code, 201, response.data)
        self.assertNotIn("password", response.data)
        manager = User.objects.get(username="new-manager")
        self.assertFalse(manager.is_staff or manager.is_superuser)
        self.assertTrue(manager.check_password("Fixture-64-secret!"))
        member = VenueMembership.objects.get(venue=self.venue, user=manager)
        self.assertTrue(member.is_primary_manager)
        self.assertEqual(ManagementAudit.objects.get(action="primary_manager_assigned").actor, self.platform)
        choices = self.api.get(self.url).data
        self.assertEqual([(row["id"], row["manager_username"]) for row in choices],
                         [(self.venue.pk, "new-manager"), (self.other.pk, None)])
        manager_api = APIClient(enforce_csrf_checks=True)
        manager_api.get("/api/auth/csrf/")
        response = manager_api.post("/api/auth/login/", {
            "identifier": "new-manager", "password": "Fixture-64-secret!",
        }, format="json", HTTP_X_CSRFTOKEN=manager_api.cookies["csrftoken"].value)
        self.assertEqual(response.status_code, 200, response.data)
        managed = manager_api.get("/api/venues/manage/").data
        self.assertEqual([row["id"] for row in managed["results"]], [self.venue.pk])
        self.assertEqual(manager_api.get(self.url).status_code, 403)

    def test_second_assignment_does_not_create_an_orphan_account(self):
        self.api.force_authenticate(self.platform)
        self.assertEqual(self.api.post(self.url, self.manager_payload(), format="json").status_code, 201)
        response = self.api.post(self.url, self.manager_payload("another-manager"), format="json")
        self.assertEqual(response.status_code, 400)
        self.assertFalse(User.objects.filter(username="another-manager").exists())
        self.assertEqual(self.venue.memberships.filter(is_primary_manager=True).count(), 1)

    def test_owner_cannot_assign_or_be_silently_demoted(self):
        self.api.force_authenticate(self.owner)
        self.assertEqual(self.api.get(self.url).status_code, 403)
        self.assertEqual(self.api.post(self.url, self.manager_payload(), format="json").status_code, 403)
        self.api.force_authenticate(self.platform)
        response = self.api.post(self.url, {"venue_id": self.venue.pk, "existing_username": self.owner.username}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(self.venue.memberships.get(user=self.owner).role, VenueMembership.Role.OWNER)

    def test_existing_manager_promotion_keeps_membership_and_password(self):
        self.api.force_authenticate(self.platform)
        user = User.objects.create_user("existing", "existing@example.test", "Existing-fixture-89!")
        membership = VenueMembership.objects.create(venue=self.other, user=user)
        response = self.api.post(self.url, {"venue_id": self.other.pk, "existing_username": user.username}, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        membership.refresh_from_db()
        self.assertTrue(membership.is_primary_manager)
        user.refresh_from_db()
        self.assertTrue(user.check_password("Existing-fixture-89!"))

    def test_nonexistent_venue_leaves_no_account(self):
        self.api.force_authenticate(self.platform)
        payload = {**self.manager_payload(), "venue_id": self.other.pk + 1000}
        self.assertEqual(self.api.post(self.url, payload, format="json").status_code, 404)
        self.assertFalse(User.objects.filter(username="new-manager").exists())

