import hashlib

from rest_framework.throttling import SimpleRateThrottle

from .phone import normalize_afghan_phone


class PublicBookingIPThrottle(SimpleRateThrottle):
    scope = "public_booking"

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


class BookingPhoneThrottle(SimpleRateThrottle):
    scope = "booking_phone"

    def get_cache_key(self, request, view):
        phone = normalize_afghan_phone(request.data.get("customer_phone", ""))
        if not phone:
            return None
        digest = hashlib.sha256(phone.encode("ascii")).hexdigest()
        return self.cache_format % {"scope": self.scope, "ident": digest}
