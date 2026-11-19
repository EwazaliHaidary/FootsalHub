"""Endpoint-specific anonymous rate limits for authentication entry points."""

from rest_framework.throttling import SimpleRateThrottle


class ClientIPThrottle(SimpleRateThrottle):
    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


class LoginRateThrottle(ClientIPThrottle):
    scope = "login"


class RegistrationRateThrottle(ClientIPThrottle):
    scope = "registration"


class TokenRefreshRateThrottle(ClientIPThrottle):
    scope = "token_refresh"
