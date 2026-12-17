from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from decimal import Decimal
from threading import Barrier
from uuid import uuid4

from django.db import close_old_connections, connections
from django.test import TransactionTestCase
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User
from venues.models import Court, Venue, VenueMembership
from .models import Booking, Expense, FinanceSubmission, ManagementAudit, Payment, Refund


class FinanceSubmissionTests(TransactionTestCase):
    def setUp(self):
        self.cashier = User.objects.create_user("synthetic-cashier")
        self.venue = Venue.objects.create(name="Synthetic A", slug="synthetic-a", city="Kabul")
        self.other = Venue.objects.create(name="Synthetic B", slug="synthetic-b", city="Kabul")
        VenueMembership.objects.create(venue=self.venue, user=self.cashier, role=VenueMembership.Role.OWNER)
        court = Court.objects.create(venue=self.venue, name="Synthetic court", price_90_minutes=500)
        now = timezone.now()
        self.booking = Booking.objects.create(court=court, start_at=now, end_at=now+timedelta(minutes=90),
                                              duration_minutes=90, status=Booking.Status.CONFIRMED, agreed_price=500)
        self.url = f"/api/bookings/manage/venues/{self.venue.pk}"
        self.api = APIClient()
        self.api.force_authenticate(self.cashier)

    def test_concurrent_retry_records_one_partial_payment_and_audit(self):
        payload = {"booking_id": self.booking.pk, "amount": "200.00", "method": "cash", "request_id": str(uuid4())}
        barrier = Barrier(2)

        def send():
            close_old_connections()
            try:
                api = APIClient()
                api.force_authenticate(self.cashier)
                barrier.wait(timeout=8)
                response = api.post(f"{self.url}/payments/", payload, format="json")
                return response.status_code, response.data
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as worker:
            calls = [worker.submit(send) for _ in range(2)]
            responses = [call.result(timeout=20) for call in calls]
        self.assertEqual(sorted(item[0] for item in responses), [200, 201], responses)
        self.assertEqual(responses[0][1], responses[1][1])
        self.assertEqual(responses[0][1]["remaining"], "300.00")
        self.assertEqual(Payment.objects.get(booking=self.booking).amount, Decimal("200.00"))
        self.assertEqual(ManagementAudit.objects.filter(action="payment_created").count(), 1)
        self.assertEqual(FinanceSubmission.objects.count(), 1)

    def test_expense_and_refund_repeat_without_duplication(self):
        identifier = str(uuid4())
        expense = {"title": "Power fixture", "category": "Utility", "expense_date": str(timezone.localdate()),
                   "amount": "75.00", "request_id": identifier}
        payment = Payment.objects.create(booking=self.booking, amount=200, method="cash",
                                         paid_at=timezone.now(), recorded_by=self.cashier)
        refund = {"payment_id": payment.pk, "amount": "30.00", "notes": "Synthetic fixture", "request_id": identifier}
        for endpoint, payload in (("expenses", expense), ("refunds", refund)):
            first = self.api.post(f"{self.url}/{endpoint}/", payload, format="json")
            replay = self.api.post(f"{self.url}/{endpoint}/", payload, format="json")
            changed = self.api.post(f"{self.url}/{endpoint}/", {**payload, "amount": "35.00"}, format="json")
            self.assertEqual([first.status_code, replay.status_code, changed.status_code], [201, 200, 409])
            self.assertEqual(first.data, replay.data)
        self.assertEqual(Expense.objects.get(venue=self.venue).amount, Decimal("75.00"))
        self.assertEqual(Refund.objects.get(payment=payment).amount, Decimal("30.00"))
        self.assertEqual(ManagementAudit.objects.count(), 2)
        foreign = self.api.post(f"/api/bookings/manage/venues/{self.other.pk}/expenses/", expense, format="json")
        self.assertEqual(foreign.status_code, 404)
        self.assertEqual(FinanceSubmission.objects.count(), 2)

    def test_rejected_payment_does_not_reserve_the_id(self):
        payload = {"booking_id": self.booking.pk, "amount": "501.00", "method": "cash", "request_id": str(uuid4())}
        self.assertEqual(self.api.post(f"{self.url}/payments/", payload, format="json").status_code, 400)
        self.assertFalse(FinanceSubmission.objects.exists())
        self.assertEqual(self.api.post(f"{self.url}/payments/", {**payload, "amount": "100.00"}, format="json").status_code, 201)
