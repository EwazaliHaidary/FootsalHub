from io import BytesIO
from tempfile import TemporaryDirectory

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from PIL import Image
from rest_framework import status
from rest_framework.test import APIClient

from accounts.models import User

from .models import Court, CourtSchedule, Venue, VenueMembership


class VenueAPITests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.owner = User.objects.create_user(
            username="owner",
            email="owner@example.com",
            password="secure-password-123",
        )
        self.manager = User.objects.create_user(
            username="manager",
            email="manager@example.com",
            password="secure-password-123",
        )
        self.receptionist = User.objects.create_user(
            username="reception",
            email="reception@example.com",
            password="secure-password-123",
        )
        self.other_manager = User.objects.create_user(
            username="other-manager",
            email="other-manager@example.com",
            password="secure-password-123",
        )
        self.new_staff = User.objects.create_user(
            username="new-staff",
            email="new-staff@example.com",
            password="secure-password-123",
        )

        self.venue_a = Venue.objects.create(
            name="Venue A",
            slug="venue-a",
            phone_number="+93700000001",
            address="1 Main Street",
            province="Kabul",
            city="Kabul",
            district="District 1",
        )
        self.venue_b = Venue.objects.create(
            name="Venue B",
            slug="venue-b",
            phone_number="+93700000002",
            address="2 Main Street",
            province="Herat",
            city="Herat",
            district="District 2",
        )
        self.inactive_venue = Venue.objects.create(
            name="Inactive Venue",
            slug="inactive-venue",
            phone_number="+93700000003",
            address="3 Main Street",
            city="Kabul",
            is_active=False,
        )
        self.court_a = Court.objects.create(venue=self.venue_a, name="Court A")
        self.court_b = Court.objects.create(venue=self.venue_b, name="Court B")
        self.schedule_a = CourtSchedule.objects.create(
            court=self.court_a,
            weekday=CourtSchedule.Weekday.MONDAY,
            opening_time="09:00",
            closing_time="21:00",
        )
        VenueMembership.objects.create(
            venue=self.venue_a,
            user=self.owner,
            role=VenueMembership.Role.OWNER,
        )
        VenueMembership.objects.create(
            venue=self.venue_a,
            user=self.manager,
            role=VenueMembership.Role.MANAGER,
        )
        VenueMembership.objects.create(
            venue=self.venue_a,
            user=self.receptionist,
            role=VenueMembership.Role.RECEPTIONIST,
        )
        VenueMembership.objects.create(
            venue=self.venue_b,
            user=self.other_manager,
            role=VenueMembership.Role.MANAGER,
        )

    def authenticate(self, user):
        self.client.force_authenticate(user)

    def test_cover_photos_stay_with_their_own_venue_even_with_the_same_filename(self):
        def photo(color):
            buffer = BytesIO()
            Image.new("RGB", (32, 24), color).save(buffer, format="PNG")
            return SimpleUploadedFile("cover.png", buffer.getvalue(), content_type="image/png")

        with TemporaryDirectory() as media, override_settings(MEDIA_ROOT=media):
            covers = []
            for venue, manager, color in (
                (self.venue_a, self.manager, (210, 30, 70)),
                (self.venue_b, self.other_manager, (20, 130, 220)),
            ):
                VenueMembership.objects.filter(venue=venue, user=manager).update(is_primary_manager=True)
                self.authenticate(manager)
                upload = photo(color)
                response = self.client.patch(
                    f"/api/venues/manage/{venue.pk}/", {"image": upload}, format="multipart"
                )
                self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
                covers.append((response.data["image_url"], color))

            self.assertNotEqual(covers[0][0], covers[1][0])
            self.authenticate(self.other_manager)
            denied = photo((64, 64, 64))
            response = self.client.patch(
                f"/api/venues/manage/{self.venue_a.pk}/", {"image": denied}, format="multipart"
            )
            self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

            public = APIClient()
            for venue, (url, color) in zip((self.venue_a, self.venue_b), covers):
                self.assertEqual(public.get(f"/api/venues/{venue.slug}/").data["image_url"], url)
                venue.refresh_from_db()
                with venue.image.open("rb") as stored:
                    with Image.open(stored) as photo:
                        self.assertEqual(photo.getpixel((0, 0)), color)

    def test_public_cover_keeps_orientation_but_not_exif_or_original_filename(self):
        with TemporaryDirectory() as media, override_settings(MEDIA_ROOT=media):
            self.authenticate(self.owner)
            raw = BytesIO()
            source = Image.new("RGB", (20, 32), (30, 100, 140))
            tags = source.getexif()
            tags[274] = 6  # View the portrait sensor image rotated clockwise.
            tags[270] = "Synthetic private note"
            source.save(raw, format="JPEG", exif=tags)
            result = self.client.patch(
                f"/api/venues/manage/{self.venue_a.pk}/",
                {"image": SimpleUploadedFile("private-album-photo.jpg", raw.getvalue(), content_type="image/jpeg")},
                format="multipart",
            )
            self.assertEqual(result.status_code, status.HTTP_200_OK, result.data)
            self.assertRegex(result.data["image_url"], r"/venues/[a-f0-9]{32}\.jpg$")
            self.venue_a.refresh_from_db()
            with self.venue_a.image.open("rb") as stored, Image.open(stored) as image:
                self.assertEqual(image.size, (32, 20))
                self.assertFalse(image.getexif())

    def test_public_logo_keeps_transparency_and_strips_metadata(self):
        from PIL import PngImagePlugin

        with TemporaryDirectory() as media, override_settings(MEDIA_ROOT=media):
            self.authenticate(self.owner)
            raw = BytesIO()
            tags = PngImagePlugin.PngInfo()
            tags.add_text("Comment", "Synthetic private note")
            Image.new("RGBA", (32, 20), (32, 60, 80, 80)).save(raw, format="PNG", pnginfo=tags)
            result = self.client.patch(
                f"/api/venues/manage/{self.venue_a.pk}/",
                {"logo": SimpleUploadedFile("logo.png", raw.getvalue(), content_type="image/png")},
                format="multipart",
            )
            self.assertEqual(result.status_code, status.HTTP_200_OK, result.data)
            self.venue_a.refresh_from_db()
            with self.venue_a.logo.open("rb") as stored, Image.open(stored) as image:
                self.assertEqual(image.getpixel((0, 0)), (32, 60, 80, 80))
                self.assertNotIn("Comment", image.info)

    def test_public_list_only_returns_active_venues_and_supports_city_filter(self):
        response = self.client.get("/api/venues/?city=Kabul")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        venues = response.data["results"]
        self.assertEqual([venue["slug"] for venue in venues], ["venue-a"])
        self.assertEqual(venues[0]["courts"][0]["name"], "Court A")

    def test_public_city_list_only_contains_active_venue_cities(self):
        response = self.client.get("/api/venues/cities/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["cities"], ["Herat", "Kabul"])

    def test_public_location_filters_and_options(self):
        response = self.client.get("/api/venues/?province=Kabul&city=Kabul&district=District%201")
        self.assertEqual([item["slug"] for item in response.data["results"]], ["venue-a"])
        self.assertEqual(response.data["results"][0]["province"], "Kabul")
        self.assertEqual(self.client.get("/api/venues/?district=Unknown").data["count"], 0)
        locations = self.client.get("/api/venues/locations/").data["locations"]
        self.assertEqual(len(locations), 2)

    def test_manager_cannot_access_or_change_another_venue(self):
        self.authenticate(self.manager)

        response = self.client.patch(
            f"/api/venues/manage/{self.venue_b.id}/",
            {"name": "Attempted change"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.venue_b.refresh_from_db()
        self.assertEqual(self.venue_b.name, "Venue B")

    def test_receptionist_cannot_edit_venue_or_schedule(self):
        self.authenticate(self.receptionist)

        venue_response = self.client.patch(
            f"/api/venues/manage/{self.venue_a.id}/",
            {"name": "Unauthorized"},
            format="json",
        )
        schedule_response = self.client.patch(
            f"/api/venues/schedules/{self.schedule_a.id}/",
            {"opening_time": "08:00"},
            format="json",
        )

        self.assertEqual(venue_response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(schedule_response.status_code, status.HTTP_403_FORBIDDEN)

    def test_schedule_rejects_invalid_hours_and_duplicate_weekdays(self):
        self.authenticate(self.manager)

        invalid = self.client.post(
            f"/api/venues/courts/{self.court_a.id}/schedules/",
            {
                "weekday": CourtSchedule.Weekday.TUESDAY,
                "opening_time": "20:00",
                "closing_time": "20:00",
                "is_closed": False,
            },
            format="json",
        )
        duplicate = self.client.post(
            f"/api/venues/courts/{self.court_a.id}/schedules/",
            {
                "weekday": CourtSchedule.Weekday.MONDAY,
                "opening_time": "09:00",
                "closing_time": "21:00",
                "is_closed": False,
            },
            format="json",
        )

        self.assertEqual(invalid.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(duplicate.status_code, status.HTTP_400_BAD_REQUEST)

    def test_manager_cannot_grant_staff_roles(self):
        self.authenticate(self.manager)

        escalation = self.client.post(
            f"/api/venues/manage/{self.venue_a.id}/memberships/",
            {"user_identifier": self.new_staff.email, "role": "manager"},
            format="json",
        )
        staff_grant = self.client.post(
            f"/api/venues/manage/{self.venue_a.id}/memberships/",
            {"user_identifier": self.new_staff.email, "role": "receptionist"},
            format="json",
        )

        self.assertEqual(escalation.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(staff_grant.status_code, status.HTTP_403_FORBIDDEN)

    def test_owner_can_assign_manager_role(self):
        self.authenticate(self.owner)

        response = self.client.post(
            f"/api/venues/manage/{self.venue_a.id}/memberships/",
            {"user_identifier": self.new_staff.username, "role": "manager"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["role"], VenueMembership.Role.MANAGER)
