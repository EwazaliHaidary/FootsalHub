"""Keep a safe replay of an acknowledged financial write, not its input."""
import hashlib
import json

from django.db import transaction
from rest_framework import status
from rest_framework.exceptions import APIException
from rest_framework.response import Response

from .models import FinanceSubmission


class FinanceSubmissionConflict(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "این شناسه قبلاً برای معلومات مالی متفاوت استفاده شده است."


@transaction.atomic
def submit_finance(venue, actor, operation, validated, write):
    data = dict(validated)
    request_id = data.pop("request_id", None)
    if request_id is None:
        return Response(write(data), status=status.HTTP_201_CREATED)
    # DRF has already normalized decimals, dates and choices; preserve complete datetime precision.
    digest = hashlib.sha256(json.dumps(data, sort_keys=True, ensure_ascii=False, default=str).encode("utf8")).hexdigest()
    receipt, created = FinanceSubmission.objects.get_or_create(
        venue=venue, actor=actor, operation=operation, request_id=request_id,
        defaults={"digest": digest},
    )
    if not created:
        if receipt.digest != digest:
            raise FinanceSubmissionConflict()
        return Response(receipt.result, status=status.HTTP_200_OK)
    receipt.result = write(data)
    receipt.save(update_fields=["result"])
    # The financial entry, audit and replay receipt are committed together.
    return Response(receipt.result, status=status.HTTP_201_CREATED)
