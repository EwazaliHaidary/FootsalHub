from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone as utc
from threading import Barrier
from unittest.mock import patch

from django.db import close_old_connections, connections
from django.test import TestCase, TransactionTestCase
from django.urls import reverse
from rest_framework.test import APIClient

from accounts.models import User
from bookings.models import ManagementAudit
from venues.models import Venue, VenueAnnouncement, VenueMembership


class AnnouncementAPITests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.venue = Venue.objects.create(name="Venue One", slug="one", city="Kabul", address="One", phone_number="+93700000111")
        self.other = Venue.objects.create(name="Venue Two", slug="two", city="Kabul", address="Two", phone_number="+93700000222")
        self.manager = User.objects.create(username="manager-one", email="manager-one@example.test")
        self.other_manager = User.objects.create(username="manager-two", email="manager-two@example.test")
        self.reception = User.objects.create(username="reception", email="reception@example.test")
        VenueMembership.objects.create(venue=self.venue, user=self.manager, role=VenueMembership.Role.MANAGER)
        VenueMembership.objects.create(venue=self.other, user=self.other_manager, role=VenueMembership.Role.OWNER)
        VenueMembership.objects.create(venue=self.venue, user=self.reception, role=VenueMembership.Role.RECEPTIONIST)
        self.fields = {"title": "Indoor tournament", "body": "Fictional fixture", "starts_on": "2030-03-21", "ends_on": "2030-03-22"}

    def managed(self, venue=None):
        return reverse("manage-announcements", kwargs={"venue_id": (venue or self.venue).id})

    def detail(self, item, venue=None):
        return reverse("manage-announcement-detail", kwargs={"venue_id": (venue or self.venue).id, "pk": item})

    def public(self, venue=None):
        return reverse("public-announcements", kwargs={"slug": (venue or self.venue).slug})

    def test_draft_publish_expiration_and_unpublish_at_kabul_midnight(self):
        self.client.force_authenticate(self.manager)
        made = self.client.post(self.managed(), self.fields, format="json")
        self.assertEqual(made.status_code, 201)
        item = made.data["id"]
        self.assertFalse(made.data["is_published"])

        def listing(utc_instant):
            with patch("django.utils.timezone.now", return_value=utc_instant):
                r = self.client.get(self.public())
            self.assertEqual(r.status_code, 200)
            return r.data["results"]

        early = datetime(2030, 3, 20, 19, 29, tzinfo=utc.utc)
        opening = datetime(2030, 3, 20, 19, 30, tzinfo=utc.utc)
        final_minute = datetime(2030, 3, 22, 19, 29, tzinfo=utc.utc)
        expired = datetime(2030, 3, 22, 19, 30, tzinfo=utc.utc)
        self.assertEqual(listing(opening), [])
        edited = self.client.patch(self.detail(item), {"is_published": True}, format="json")
        self.assertEqual(edited.status_code, 200)
        self.client.force_authenticate(None)
        self.assertEqual(listing(early), [])
        self.assertEqual(listing(opening), [{"id": item, "title": self.fields["title"], "body": self.fields["body"]}])
        self.assertEqual(len(listing(final_minute)), 1)
        self.assertEqual(listing(expired), [])
        self.assertEqual(self.client.get(self.public(self.other)).data["results"], [])
        Venue.objects.filter(pk=self.venue.pk).update(is_active=False)
        self.assertEqual(self.client.get(self.public()).status_code, 404)
        Venue.objects.filter(pk=self.venue.pk).update(is_active=True)
        self.client.force_authenticate(self.manager)
        edited = self.client.patch(self.detail(item), {"is_published": False}, format="json")
        self.assertEqual(edited.status_code, 200)
        self.assertEqual(listing(opening), [])
        self.assertEqual(ManagementAudit.objects.filter(venue=self.venue, target_id=item).count(), 3)

    def test_writes_are_venue_scoped_and_invalid_dates_do_not_change_the_record(self):
        self.client.force_authenticate(self.manager)
        made = self.client.post(self.managed(), self.fields, format="json")
        self.assertEqual(made.status_code, 201)
        item = made.data["id"]
        invalid = self.client.patch(self.detail(item), {"ends_on": "2030-03-20"}, format="json")
        self.assertEqual(invalid.status_code, 400)
        self.assertEqual(str(VenueAnnouncement.objects.get(pk=item).ends_on), "2030-03-22")

        self.client.force_authenticate(self.other_manager)
        self.assertEqual(self.client.get(self.managed()).status_code, 403)
        self.assertEqual(self.client.patch(self.detail(item), {"is_published": True}, format="json").status_code, 403)
        self.assertEqual(self.client.patch(self.detail(item, self.other), {"is_published": True}, format="json").status_code, 404)
        self.assertEqual(self.client.post(self.managed(self.other), self.fields, format="json").status_code, 201)

        self.client.force_authenticate(self.reception)
        self.assertEqual(self.client.post(self.managed(), self.fields, format="json").status_code, 403)
        VenueMembership.objects.filter(venue=self.venue, user=self.manager).update(is_active=False)
        self.client.force_authenticate(self.manager)
        self.assertEqual(self.client.get(self.managed()).status_code, 403)

    def test_retry_returns_same_announcement_and_does_not_republish_after_edit(self):
        self.client.force_authenticate(self.manager)
        request_id = "5b56c889-9051-413d-842a-b341c609ccb7"
        fields = {**self.fields, "request_id": request_id, "is_published": True}
        first = self.client.post(self.managed(), fields, format="json")
        self.assertEqual(first.status_code, 201)
        self.assertNotIn("request_id", first.data)
        repeated = self.client.post(self.managed(), fields, format="json")
        self.assertEqual(repeated.status_code, 200)
        self.assertEqual(first.data, repeated.data)
        item = first.data["id"]
        self.assertEqual(self.client.patch(self.detail(item), {"is_published": False}, format="json").status_code, 200)
        replay = self.client.post(self.managed(), fields, format="json")
        self.assertEqual(replay.data["id"], item)
        self.assertFalse(replay.data["is_published"])
        self.assertEqual(self.client.post(self.managed(), {**fields, "title": "Changed"}, format="json").status_code, 409)
        self.assertEqual(VenueAnnouncement.objects.filter(venue=self.venue).count(), 1)
        self.assertEqual(ManagementAudit.objects.filter(venue=self.venue, action="announcement_create").count(), 1)
        self.client.force_authenticate(self.other_manager)
        self.assertEqual(self.client.post(self.managed(), fields, format="json").status_code, 403)
        self.assertEqual(self.client.post(self.managed(self.other), fields, format="json").status_code, 201)

    def test_invalid_request_id_does_not_create_announcement(self):
        self.client.force_authenticate(self.manager)
        response = self.client.post(self.managed(), {**self.fields, "request_id": "invalid"}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("request_id", response.data["error"]["fields"])
        self.assertFalse(VenueAnnouncement.objects.exists())


class AnnouncementRetryRaceTests(TransactionTestCase):
    def test_simultaneous_create_replays_one_announcement_and_one_audit(self):
        venue = Venue.objects.create(name="Retry Fixture", slug="retry-fixture", city="Kabul")
        manager = User.objects.create(username="retry-manager")
        VenueMembership.objects.create(venue=venue, user=manager, role=VenueMembership.Role.MANAGER)
        payload = {"title": "Fixture", "body": "Local only", "starts_on": "2030-03-21",
                   "ends_on": "2030-03-22", "is_published": True,
                   "request_id": "a11abec6-e56a-4bcc-9431-112096de2104"}
        url = reverse("manage-announcements", kwargs={"venue_id": venue.id})
        barrier = Barrier(2)

        def send():
            close_old_connections()
            try:
                api = APIClient()
                api.force_authenticate(manager)
                barrier.wait(timeout=8)
                response = api.post(url, payload, format="json")
                return response.status_code, response.data
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as workers:
            pending = [workers.submit(send) for _ in range(2)]
            responses = [call.result(timeout=20) for call in pending]
        self.assertEqual(sorted(code for code, _ in responses), [200, 201], responses)
        self.assertEqual(responses[0][1], responses[1][1])
        self.assertEqual(VenueAnnouncement.objects.filter(venue=venue).count(), 1)
        self.assertEqual(ManagementAudit.objects.filter(venue=venue, action="announcement_create").count(), 1)
