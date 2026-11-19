"""JWT authentication that safely supports HttpOnly cookie transport."""

from django.conf import settings
from rest_framework import exceptions
from rest_framework.authentication import CSRFCheck
from rest_framework_simplejwt.authentication import JWTAuthentication


def enforce_csrf(request):
    """Require Django's CSRF token whenever a JWT comes from a browser cookie."""
    if request.method in ("GET", "HEAD", "OPTIONS", "TRACE"):
        return
    check = CSRFCheck(lambda request: None)
    check.process_request(request)
    reason = check.process_view(request, None, (), {})
    if reason:
        raise exceptions.PermissionDenied("CSRF validation failed.")


class CookieJWTAuthentication(JWTAuthentication):
    """Accept a Bearer token or an access token stored in an HttpOnly cookie."""

    def authenticate(self, request):
        if self.get_header(request) is not None:
            return super().authenticate(request)
        raw_token = request.COOKIES.get(settings.JWT_ACCESS_COOKIE_NAME)
        if raw_token is None:
            return None
        enforce_csrf(request)
        validated_token = self.get_validated_token(raw_token)
        return self.get_user(validated_token), validated_token
