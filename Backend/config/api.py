"""Shared REST API security helpers and error response formatting."""

from math import ceil

from rest_framework import exceptions
from rest_framework.response import Response
from rest_framework.views import exception_handler


def api_exception_handler(exc, context):
    """Return one safe, predictable JSON error shape for API consumers."""
    response = exception_handler(exc, context)
    if response is None:
        return Response(
            {"error": {"code": "server_error", "message": "Something went wrong. Please try again."}},
            status=500,
        )

    if isinstance(exc, exceptions.Throttled):
        wait = ceil(exc.wait) if exc.wait else 60
        response.data = {"error": {"code": "throttled", "message": f"Too many requests. Please try again in {wait} seconds.", "retry_after": wait}}
    elif isinstance(exc, exceptions.ValidationError):
        response.data = {"error": {"code": "validation_error", "message": "Please correct the highlighted fields.", "fields": response.data}}
    elif isinstance(exc, (exceptions.AuthenticationFailed, exceptions.NotAuthenticated)):
        response.data = {"error": {"code": "authentication_error", "message": "Authentication is required or has expired."}}
    elif isinstance(exc, exceptions.PermissionDenied):
        response.data = {"error": {"code": "permission_error", "message": "You do not have permission to perform this action."}}
    else:
        detail = response.data.get("detail", "Request could not be completed.") if isinstance(response.data, dict) else "Request could not be completed."
        response.data = {"error": {"code": "request_error", "message": str(detail)}}
    return response
