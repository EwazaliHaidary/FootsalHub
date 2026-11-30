import phonenumbers


def normalize_afghan_phone(value):
    try:
        phone = phonenumbers.parse(str(value).strip(), "AF")
    except phonenumbers.NumberParseException:
        return None
    if phone.country_code != 93 or not phonenumbers.is_valid_number(phone):
        return None
    return phonenumbers.format_number(phone, phonenumbers.PhoneNumberFormat.E164)
