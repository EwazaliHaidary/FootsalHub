from rest_framework.exceptions import APIException


class BookingConflict(APIException):
    status_code = 409
    default_detail = "متأسفانه این زمان توسط شخص دیگری رزرو شده است. لطفاً زمان دیگری را انتخاب کنید."
    default_code = "booking_conflict"
