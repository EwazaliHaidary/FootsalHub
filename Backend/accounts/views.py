"""Secure cookie-based JWT authentication endpoints."""

from django.conf import settings
from django.contrib.auth.hashers import check_password, make_password
from django.core.cache import cache
from django.db.models import Q
from django.middleware.csrf import get_token
from django.utils.cache import add_never_cache_headers, patch_vary_headers
from django.utils.crypto import salted_hmac
from rest_framework import exceptions, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken

from .authentication import enforce_csrf
from .models import User
from .serializers import (AuthenticatedUserSerializer, LoginSerializer, PasswordChangeSerializer,
                          ProfileSerializer, RegistrationSerializer, normalized_mobile)
from .throttles import LoginRateThrottle, RegistrationRateThrottle, TokenRefreshRateThrottle


DUMMY_PASSWORD_HASH = make_password("futsalhub-invalid-credential")


def _account_key(identifier):
    return f"auth:failed-login:{identifier.strip().lower()}"


def _lock_key(identifier):
    return f"auth:login-lock:{identifier.strip().lower()}"


def _is_locked(identifier):
    return bool(cache.get(_lock_key(identifier)))


def _record_failed_attempt(identifier):
    key = _account_key(identifier)
    cache.add(key, 0, timeout=settings.AUTH_LOGIN_FAILURE_WINDOW_SECONDS)
    failures = cache.incr(key)
    if failures >= settings.AUTH_LOGIN_MAX_FAILURES:
        cache.set(_lock_key(identifier), True, timeout=settings.AUTH_LOGIN_LOCKOUT_SECONDS)


def _clear_failed_attempts(identifier):
    cache.delete(_account_key(identifier))
    cache.delete(_lock_key(identifier))


def _set_auth_cookies(response, request, user):
    refresh = RefreshToken.for_user(user)
    access = refresh.access_token
    common = {"httponly": True, "secure": settings.JWT_COOKIE_SECURE, "samesite": settings.JWT_COOKIE_SAMESITE}
    response.set_cookie(settings.JWT_ACCESS_COOKIE_NAME, str(access), max_age=int(settings.SIMPLE_JWT["ACCESS_TOKEN_LIFETIME"].total_seconds()), path="/api/", **common)
    response.set_cookie(settings.JWT_REFRESH_COOKIE_NAME, str(refresh), max_age=int(settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds()), path="/api/auth/", **common)
    _set_csrf_cookie(response, request)


def _set_csrf_cookie(response, request):
    """Issue the readable CSRF token required alongside HttpOnly JWT cookies."""
    response.set_cookie(settings.CSRF_COOKIE_NAME, get_token(request), max_age=settings.CSRF_COOKIE_AGE, httponly=False, secure=settings.CSRF_COOKIE_SECURE, samesite=settings.CSRF_COOKIE_SAMESITE)


def _clear_auth_cookies(response):
    response.delete_cookie(settings.JWT_ACCESS_COOKIE_NAME, path="/api/", samesite=settings.JWT_COOKIE_SAMESITE)
    response.delete_cookie(settings.JWT_REFRESH_COOKIE_NAME, path="/api/auth/", samesite=settings.JWT_COOKIE_SAMESITE)


class CsrfTokenView(APIView):
    """Bootstrap CSRF and report whether attempting session renewal is worthwhile."""

    authentication_classes = []
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        # Presence is only a hint; the POST endpoint still validates and rotates the token.
        response = Response({"refresh_available": bool(request.COOKIES.get(settings.JWT_REFRESH_COOKIE_NAME))})
        add_never_cache_headers(response)
        patch_vary_headers(response, ("Cookie",))
        _set_csrf_cookie(response, request)
        return response


class RegistrationView(APIView):
    authentication_classes = []
    permission_classes = [permissions.AllowAny]
    throttle_classes = [RegistrationRateThrottle]

    def post(self, request):
        enforce_csrf(request)
        serializer = RegistrationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        response = Response({"user": AuthenticatedUserSerializer(user).data}, status=status.HTTP_201_CREATED)
        _set_auth_cookies(response, request, user)
        return response


class LoginView(APIView):
    authentication_classes = []
    permission_classes = [permissions.AllowAny]
    throttle_classes = [LoginRateThrottle]

    def post(self, request):
        enforce_csrf(request)
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        identifier = serializer.validated_data["identifier"]
        password = serializer.validated_data["password"]
        phone = normalized_mobile(identifier)
        user = User.objects.filter(login_phone=phone).first() if phone else None
        if user is None:
            user = User.objects.filter(Q(username__iexact=identifier) | Q(email__iexact=identifier)).first()
        identity = f"account:{user.pk}" if user else f"unknown:{phone or identifier.casefold()}"
        # A shared lock covers all identifiers for one account without caching personal contact details.
        key = salted_hmac("footsalhub.login", identity, algorithm="sha256").hexdigest()
        locked = _is_locked(key)
        password_is_valid = check_password(password, user.password if user else DUMMY_PASSWORD_HASH)
        if locked or not user or not user.is_active or not password_is_valid:
            if not locked:
                _record_failed_attempt(key)
            return Response(
                {"error": {"code": "authentication_error", "message": "شماره تماس، نام کاربری، ایمیل یا رمز عبور نادرست است."}},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        _clear_failed_attempts(key)
        response = Response({"user": AuthenticatedUserSerializer(user).data}, status=status.HTTP_200_OK)
        _set_auth_cookies(response, request, user)
        return response


class TokenRefreshView(APIView):
    authentication_classes = []
    permission_classes = [permissions.AllowAny]
    throttle_classes = [TokenRefreshRateThrottle]

    def post(self, request):
        enforce_csrf(request)
        raw_refresh = request.COOKIES.get(settings.JWT_REFRESH_COOKIE_NAME)
        if not raw_refresh:
            raise exceptions.AuthenticationFailed("Authentication is required or has expired.")
        try:
            refresh = RefreshToken(raw_refresh)
            user = User.objects.get(pk=refresh["user_id"], is_active=True)
            refresh.blacklist()
        except (TokenError, KeyError, User.DoesNotExist):
            raise exceptions.AuthenticationFailed("Authentication is required or has expired.")
        response = Response({"user": AuthenticatedUserSerializer(user).data}, status=status.HTTP_200_OK)
        _set_auth_cookies(response, request, user)
        return response


class LogoutView(APIView):
    authentication_classes = []
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        enforce_csrf(request)
        raw_refresh = request.COOKIES.get(settings.JWT_REFRESH_COOKIE_NAME)
        if raw_refresh:
            try:
                RefreshToken(raw_refresh).blacklist()
            except TokenError:
                pass
        response = Response(status=status.HTTP_204_NO_CONTENT)
        _clear_auth_cookies(response)
        return response


class UserMeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response({"user": AuthenticatedUserSerializer(request.user).data})


class ProfileView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response({"profile": ProfileSerializer(request.user).data})

    def patch(self, request):
        serializer = ProfileSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response({"profile": serializer.data})


class PasswordChangeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = PasswordChangeSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        request.user.set_password(serializer.validated_data["new_password"])
        request.user.save(update_fields=["password"])

        for token in OutstandingToken.objects.filter(user=request.user):
            BlacklistedToken.objects.get_or_create(token=token)

        response = Response(status=status.HTTP_204_NO_CONTENT)
        _clear_auth_cookies(response)
        return response
