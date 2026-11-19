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
            "username": "sahar",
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
        user = User.objects.get(username="sahar")
        self.assertTrue(user.check_password(self.payload["password"]))
        self.assertNotEqual(user.password, self.payload["password"])
        self.assertTrue(response.cookies[settings.JWT_ACCESS_COOKIE_NAME]["httponly"])
        self.assertTrue(response.cookies[settings.JWT_REFRESH_COOKIE_NAME]["httponly"])

    def test_duplicate_registration_is_generic_validation_error(self):
        self.register()
        response = self.register()
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data["error"]["code"], "validation_error")
        self.assertEqual(response.data["error"]["fields"]["non_field_errors"][0], "We could not create an account with those details.")

    def test_registration_rejects_invalid_input(self):
        response = self.register({"username": "", "email": "not-an-email", "password": "short", "password_confirm": "other"})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data["error"]["code"], "validation_error")

    def test_login_by_email_returns_user_and_cookie_auth_can_access_me(self):
        self.register()
        response = self.client.post(self.login_url, {"identifier": self.payload["email"], "password": self.payload["password"]}, format="json", **self.csrf_headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["user"]["username"], "sahar")
        response = self.client.get(self.me_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["user"]["email"], self.payload["email"])

    def test_invalid_login_is_generic(self):
        response = self.client.post(self.login_url, {"identifier": "missing@example.com", "password": "wrong-password"}, format="json", **self.csrf_headers())
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(response.data["error"]["message"], "Invalid username/email or password.")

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
            payload = {**self.payload, "username": f"member{index}", "email": f"member{index}@example.com"}
            self.client.post(self.register_url, payload, format="json", **self.csrf_headers())
        response = self.client.post(self.register_url, {**self.payload, "username": "member4", "email": "member4@example.com"}, format="json", **self.csrf_headers())
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertEqual(response.data["error"]["code"], "throttled")

    def test_repeated_failed_logins_temporarily_lock_the_identifier(self):
        self.register()
        for _ in range(settings.AUTH_LOGIN_MAX_FAILURES):
            self.client.post(self.login_url, {"identifier": "sahar", "password": "wrong-password"}, format="json", **self.csrf_headers())
        response = self.client.post(self.login_url, {"identifier": "sahar", "password": self.payload["password"]}, format="json", REMOTE_ADDR="192.0.2.45", **self.csrf_headers())
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(response.data["error"]["message"], "Invalid username/email or password.")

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
