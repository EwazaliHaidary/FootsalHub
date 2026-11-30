"""Shared REST API security helpers and error response formatting."""

from math import ceil

from rest_framework import exceptions
from rest_framework.response import Response
from rest_framework.views import exception_handler

from bookings.exceptions import BookingConflict


def api_exception_handler(exc, context):
    """Return one safe, predictable JSON error shape for API consumers."""
    response = exception_handler(exc, context)
    if response is None:
        return Response(
            {"error": {"code": "server_error", "message": "مشکلی رخ داد. لطفاً دوباره تلاش کنید."}},
            status=500,
        )

    if isinstance(exc, BookingConflict):
        response.data = {"error": {"code": "booking_conflict", "message": str(exc.detail)}}
    elif isinstance(exc, exceptions.Throttled):
        wait = ceil(exc.wait) if exc.wait else 60
        response.data = {"error": {"code": "throttled", "message": "تعداد درخواست‌های شما بیش از حد مجاز است. لطفاً کمی بعد دوباره تلاش کنید.", "retry_after": wait}}
    elif isinstance(exc, exceptions.ValidationError):
        response.data = {"error": {"code": "validation_error", "message": "لطفاً اطلاعات واردشده را بررسی کنید.", "fields": response.data}}
    elif isinstance(exc, (exceptions.AuthenticationFailed, exceptions.NotAuthenticated)):
        response.data = {"error": {"code": "authentication_error", "message": "برای این بخش وارد حساب خود شوید."}}
    elif isinstance(exc, exceptions.PermissionDenied):
        response.data = {"error": {"code": "permission_error", "message": "اجازهٔ انجام این کار را ندارید."}}
    else:
        detail = response.data.get("detail", "Request could not be completed.") if isinstance(response.data, dict) else "Request could not be completed."
        response.data = {"error": {"code": "request_error", "message": str(detail)}}
    return response
