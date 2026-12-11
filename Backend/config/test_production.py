import os
from importlib import import_module
from runpy import run_module
from unittest.mock import patch

from django.core.exceptions import ImproperlyConfigured
from django.http import HttpResponse
from django.middleware.security import SecurityMiddleware
from django.test import RequestFactory, SimpleTestCase


class ProductionHTTPSSettingsTests(SimpleTestCase):
    def config(self, *, proxy=False, hosts=None, backend=None, secret=None):
        base = import_module("config.settings.base")
        with (
            patch.dict(os.environ, {"DJANGO_TRUST_PROXY_HTTPS": str(proxy), "DJANGO_SECURE_SSL_REDIRECT": "true"}),
            patch.multiple(
                base,
                ALLOWED_HOSTS=["footsalhub.example"] if hosts is None else hosts,
                SECRET_KEY=secret or "fixture-only-no-real-secret-used-in-production-tests",
                CACHES={"default": {"BACKEND": backend or "django.core.cache.backends.db.DatabaseCache"}},
            ),
        ):
            return run_module("config.settings.production")

    def test_proxy_is_opt_in_and_keeps_secure_cookies(self):
        default = self.config()
        trusted = self.config(proxy=True)
        self.assertIsNone(default["SECURE_PROXY_SSL_HEADER"])
        self.assertEqual(trusted["SECURE_PROXY_SSL_HEADER"], ("HTTP_X_FORWARDED_PROTO", "https"))
        for name in ("SECURE_SSL_REDIRECT", "SESSION_COOKIE_SECURE", "CSRF_COOKIE_SECURE", "JWT_COOKIE_SECURE"):
            self.assertTrue(trusted[name])

    def test_django_redirects_known_http_and_serves_trusted_https_once(self):
        conf = self.config(proxy=True)
        factory = RequestFactory()
        with self.settings(
            ALLOWED_HOSTS=conf["ALLOWED_HOSTS"],
            SECURE_PROXY_SSL_HEADER=conf["SECURE_PROXY_SSL_HEADER"],
            SECURE_SSL_REDIRECT=True,
            SECURE_HSTS_SECONDS=conf["SECURE_HSTS_SECONDS"],
        ):
            middleware = SecurityMiddleware(lambda request: HttpResponse("ok"))
            plain = middleware(factory.get("/api/venues/", HTTP_HOST="footsalhub.example"))
            self.assertEqual(plain.status_code, 301)
            self.assertEqual(plain["Location"], "https://footsalhub.example/api/venues/")
            tls = middleware(factory.get(
                "/api/venues/", HTTP_HOST="footsalhub.example", HTTP_X_FORWARDED_PROTO="https",
            ))
            self.assertEqual(tls.status_code, 200)
            self.assertIn("max-age=", tls["Strict-Transport-Security"])

    def test_rejects_unsafe_production_defaults(self):
        bad = [
            {"hosts": []},
            {"hosts": ["*"]},
            {"secret": "replace-with-your-production-secret"},
            {"backend": "django.core.cache.backends.locmem.LocMemCache"},
            {"backend": "django.core.cache.backends.dummy.DummyCache"},
        ]
        for values in bad:
            with self.subTest(values=values), self.assertRaises(ImproperlyConfigured):
                self.config(**values)
