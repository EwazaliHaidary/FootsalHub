"""Central venue-scoped capabilities. Global access belongs to superusers only."""

from .models import VenueMembership


def membership_for(user, venue):
    if not user or not user.is_authenticated:
        return None
    return VenueMembership.objects.filter(venue=venue, user=user, is_active=True).first()


def can(user, venue, capability):
    if not user or not user.is_authenticated:
        return False
    if user.is_superuser:
        return True
    member = membership_for(user, venue)
    if not member:
        return False
    role = member.role
    owner = role == VenueMembership.Role.OWNER
    manager = role == VenueMembership.Role.MANAGER
    primary = manager and member.is_primary_manager
    finance = role == VenueMembership.Role.FINANCE_MANAGER
    receptionist = role == VenueMembership.Role.RECEPTIONIST
    if capability == "view":
        return True
    if capability in {"operations", "court", "schedule", "customer", "announcement"}:
        return owner or manager
    if capability == "settings":
        return owner or primary
    if capability == "staff":
        return owner
    if capability == "booking":
        return owner or manager or receptionist
    if capability == "cancel":
        return owner or manager or member.can_cancel_bookings
    if capability == "finance_view":
        return owner or primary or finance or member.can_view_finances
    if capability == "payment":
        return owner or primary or finance or member.can_record_payments
    if capability == "expense":
        return owner or primary or finance
    if capability == "report":
        return owner or manager or finance
    return False
