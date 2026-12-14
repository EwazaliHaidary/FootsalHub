from django.conf import settings
from django.core.cache import cache
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from .models import User


class AuthenticationAPITests(TestCase):
    register_url = "/api/auth/register/"
    login_url = "/api/auth/login/"
    refresh_url = "/api/auth/token/refresh/"
    logout_url = "/api/auth/logout/"
    me_url = "/api/auth/me/"

    def setUp(self):
        cache.clear()
        self.client = APIClient(enforce_csrf_checks=True)
        self.payload = {
            "first_name": "سحر",
            "last_name": "احمدی",
            "phone_number": "۰۷۹۱۲۳۴۵۶۷",
            "email": "sahar@example.com",
            "password": "A-secure-passphrase-2026!",
            "password_confirm": "A-secure-passphrase-2026!",
        }

    def csrf_headers(self, response=None):
        if settings.CSRF_COOKIE_NAME not in self.client.cookies:
            self.client.get("/api/auth/csrf/")
        return {"HTTP_X_CSRFTOKEN": self.client.cookies[settings.CSRF_COOKIE_NAME].value}

    def register(self, payload=None):
        return self.client.post(self.register_url, payload or self.payload, format="json", **self.csrf_headers())

    def test_registration_creates_customer_and_sets_http_only_tokens(self):
        response = self.register({**self.payload, "role": User.Role.VENUE_MANAGER})
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["user"]["role"], User.Role.CUSTOMER)
        user = User.objects.get(login_phone="+93791234567")
        self.assertTrue(user.check_password(self.payload["password"]))
        self.assertNotEqual(user.password, self.payload["password"])
        self.assertTrue(response.cookies[settings.JWT_ACCESS_COOKIE_NAME]["httponly"])
        self.assertTrue(response.cookies[settings.JWT_REFRESH_COOKIE_NAME]["httponly"])

    def test_duplicate_registration_is_generic_validation_error(self):
        self.register()
        response = self.register()
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data["error"]["code"], "validation_error")
        self.assertEqual(response.data["error"]["fields"]["non_field_errors"][0], "حساب با این مشخصات ساخته نشد.")

    def test_registration_rejects_invalid_input(self):
        response = self.register({"username": "", "email": "not-an-email", "password": "short", "password_confirm": "other"})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data["error"]["code"], "validation_error")

    def test_login_by_email_returns_user_and_cookie_auth_can_access_me(self):
        self.register()
        response = self.client.post(self.login_url, {"identifier": self.payload["email"], "password": self.payload["password"]}, format="json", **self.csrf_headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["user"]["first_name"], "سحر")
        response = self.client.get(self.me_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["user"]["email"], self.payload["email"])

    def test_invalid_login_is_generic(self):
        response = self.client.post(self.login_url, {"identifier": "missing@example.com", "password": "wrong-password"}, format="json", **self.csrf_headers())
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(response.data["error"]["message"], "شماره تماس، نام کاربری، ایمیل یا رمز عبور نادرست است.")

    def test_multiple_customers_can_register_without_email_and_sign_in_by_phone(self):
        first = {key: value for key, value in self.payload.items() if key != "email"}
        self.assertEqual(self.register(first).status_code, status.HTTP_201_CREATED)
        second = self.register({**first, "phone_number": "0791234568", "email": ""})
        self.assertEqual(second.status_code, status.HTTP_201_CREATED)
        self.assertEqual(User.objects.filter(email__isnull=True).count(), 2)
        self.assertEqual(User.objects.get(login_phone="+93791234567").last_name, "احمدی")

        self.client.post(self.logout_url, **self.csrf_headers())
        login = self.client.post(self.login_url, {
            "identifier": "0093791234567", "password": first["password"],
        }, format="json", **self.csrf_headers())
        self.assertEqual(login.status_code, status.HTTP_200_OK)
        profile = self.client.get("/api/auth/profile/").data["profile"]
        self.assertEqual(profile["first_name"], "سحر")
        self.assertEqual(profile["login_phone"], "+93791234567")
        update = self.client.patch("/api/auth/profile/", {"phone_number": "0791234569", "login_phone": "+93791234569"},
                                   format="json", **self.csrf_headers())
        self.assertEqual(update.status_code, status.HTTP_200_OK, update.data)
        self.assertEqual(update.data["profile"]["login_phone"], "+93791234567")
        self.assertEqual(update.data["profile"]["phone_number"], "+93791234569")

    def test_required_names_and_phone_and_normalized_duplicate(self):
        missing = self.register({"password": self.payload["password"], "password_confirm": self.payload["password"]})
        self.assertEqual(missing.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertTrue({"first_name", "last_name", "phone_number"} <= missing.data["error"]["fields"].keys())
        self.assertEqual(self.register(self.payload).status_code, status.HTTP_201_CREATED)
        duplicate = self.register({**self.payload, "phone_number": "+93 79 123 4567", "email": ""})
        self.assertEqual(duplicate.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(User.objects.filter(login_phone="+93791234567").count(), 1)

    def test_existing_manager_can_still_sign_in_with_username(self):
        User.objects.create_user(username="legacy-manager", email="legacy@example.test",
                                 password=self.payload["password"], role=User.Role.VENUE_MANAGER)
        response = self.client.post(self.login_url, {"identifier": "LEGACY-MANAGER", "password": self.payload["password"]},
                                    format="json", **self.csrf_headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["user"]["role"], User.Role.VENUE_MANAGER)

    def test_protected_endpoint_rejects_anonymous_access(self):
        response = self.client.get(self.me_url)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(response.data["error"]["code"], "authentication_error")

    def test_state_changing_auth_endpoints_require_a_csrf_token(self):
        response = self.client.post(self.register_url, self.payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(response.data["error"]["code"], "permission_error")

    def test_login_throttle_returns_429_after_five_requests(self):
        for _ in range(5):
            self.client.post(self.login_url, {"identifier": "throttle@example.com", "password": "wrong-password"}, format="json", **self.csrf_headers())
        response = self.client.post(self.login_url, {"identifier": "throttle@example.com", "password": "wrong-password"}, format="json", **self.csrf_headers())
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertEqual(response.data["error"]["code"], "throttled")
        self.assertIn("retry_after", response.data["error"])

    def test_registration_throttle_returns_429_after_three_requests(self):
        for index in range(3):
            payload = {**self.payload, "phone_number": f"079123456{index}", "email": f"member{index}@example.com"}
            self.client.post(self.register_url, payload, format="json", **self.csrf_headers())
        response = self.client.post(self.register_url, {**self.payload, "phone_number": "0791234564", "email": "member4@example.com"}, format="json", **self.csrf_headers())
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertEqual(response.data["error"]["code"], "throttled")

    def test_repeated_failed_logins_temporarily_lock_the_identifier(self):
        self.register()
        for _ in range(settings.AUTH_LOGIN_MAX_FAILURES):
            self.client.post(self.login_url, {"identifier": "(079) 123-4567", "password": "wrong-password"}, format="json", **self.csrf_headers())
        response = self.client.post(self.login_url, {"identifier": self.payload["email"].upper(), "password": self.payload["password"]}, format="json", REMOTE_ADDR="192.0.2.45", **self.csrf_headers())
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(response.data["error"]["message"], "شماره تماس، نام کاربری، ایمیل یا رمز عبور نادرست است.")

    def test_csrf_bootstrap_reports_only_refresh_cookie_presence(self):
        bootstrap_url = "/api/auth/csrf/"
        anonymous = self.client.get(bootstrap_url)
        self.assertEqual(anonymous.status_code, status.HTTP_200_OK)
        self.assertEqual(anonymous.data, {"refresh_available": False})
        self.assertIn("no-store", anonymous.headers["Cache-Control"])
        self.assertIn("Cookie", anonymous.headers["Vary"])

        created = self.register()
        del self.client.cookies[settings.JWT_ACCESS_COOKIE_NAME]
        self.assertEqual(self.client.get(self.me_url).status_code, status.HTTP_401_UNAUTHORIZED)
        returning = self.client.get(bootstrap_url)
        self.assertEqual(returning.data, {"refresh_available": True})
        self.assertNotIn(self.client.cookies[settings.JWT_REFRESH_COOKIE_NAME].value, returning.content.decode())
        renewed = self.client.post(self.refresh_url, format="json", **self.csrf_headers())
        self.assertEqual(renewed.status_code, status.HTTP_200_OK)
        self.assertEqual(self.client.get(self.me_url).data["user"]["id"], created.data["user"]["id"])

        self.client.post(self.logout_url, format="json", **self.csrf_headers())
        self.assertEqual(self.client.get(bootstrap_url).data, {"refresh_available": False})

    def test_refresh_rotates_and_blacklists_old_token(self):
        registration = self.register()
        headers = self.csrf_headers(registration)
        old_refresh = self.client.cookies[settings.JWT_REFRESH_COOKIE_NAME].value
        refresh = self.client.post(self.refresh_url, format="json", **headers)
        self.assertEqual(refresh.status_code, status.HTTP_200_OK)
        new_refresh = self.client.cookies[settings.JWT_REFRESH_COOKIE_NAME].value
        self.assertNotEqual(old_refresh, new_refresh)
        with self.assertRaises(TokenError):
            RefreshToken(old_refresh).check_blacklist()

    def test_logout_blacklists_refresh_token_and_clears_session(self):
        registration = self.register()
        headers = self.csrf_headers(registration)
        refresh_token = self.client.cookies[settings.JWT_REFRESH_COOKIE_NAME].value
        logout = self.client.post(self.logout_url, format="json", **headers)
        self.assertEqual(logout.status_code, status.HTTP_204_NO_CONTENT)
        with self.assertRaises(TokenError):
            RefreshToken(refresh_token).check_blacklist()

    def test_profile_can_be_updated_and_password_change_invalidates_session(self):
        self.register()
        headers = self.csrf_headers()
        refresh_token = self.client.cookies[settings.JWT_REFRESH_COOKIE_NAME].value

        profile = self.client.patch(
            "/api/auth/profile/",
            {"email": "updated@example.com", "phone_number": "+93700000001"},
            format="json",
            **headers,
        )
        password_change = self.client.post(
            "/api/auth/password/",
            {
                "current_password": self.payload["password"],
                "new_password": "Another-secure-passphrase-2026!",
            },
            format="json",
            **headers,
        )

        self.assertEqual(profile.status_code, status.HTTP_200_OK)
        self.assertEqual(profile.data["profile"]["email"], "updated@example.com")
        self.assertEqual(password_change.status_code, status.HTTP_204_NO_CONTENT)
        with self.assertRaises(TokenError):
            RefreshToken(refresh_token).check_blacklist()
        self.assertEqual(self.client.get(self.me_url).status_code, status.HTTP_401_UNAUTHORIZED)


class PlatformAdministrationAPITests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.superuser = User.objects.create_superuser(
            username="platform-admin",
            email="admin@example.com",
            password="secure-password-123",
        )
        self.customer = User.objects.create_user(
            username="customer",
            email="customer@example.com",
            password="secure-password-123",
        )

    def test_platform_endpoints_require_a_superuser(self):
        self.client.force_authenticate(self.customer)

        response = self.client.get("/api/platform/overview/")

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_superuser_can_view_safe_platform_summary_and_user_list(self):
        self.client.force_authenticate(self.superuser)

        overview = self.client.get("/api/platform/overview/")
        users = self.client.get("/api/platform/users/?search=customer")

        self.assertEqual(overview.status_code, status.HTTP_200_OK)
        self.assertEqual(overview.data["metrics"]["users"], 2)
        self.assertEqual(users.status_code, status.HTTP_200_OK)
        self.assertEqual(users.data["results"][0]["username"], "customer")
        self.assertNotIn("password", users.data["results"][0])
