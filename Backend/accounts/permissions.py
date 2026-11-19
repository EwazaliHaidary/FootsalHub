from rest_framework.permissions import BasePermission


class IsPlatformAdministrator(BasePermission):
    """Allow only Django superusers into global platform APIs."""

    message = "Platform administrator access is required."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.is_superuser
        )
