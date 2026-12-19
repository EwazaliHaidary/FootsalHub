import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { EmptyState } from "../../components/ui";
import { bookingService } from "../../services/bookingService";
import { prepareFinanceSubmission } from "../../utils/financeSubmission";
import { managementService } from "../../services/managementService";
import { kabulToday, solarLabel } from "../../utils/solarDate";
import { bookingStatusLabel, paymentMethodLabel } from "../../utils/managementLabels";
import { Notice, ScopeHeader, SolarDateInput } from "./Scope";
import { useVenueScope } from "./useVenueScope";

const money = (value) => `${Number(value || 0).toLocaleString("fa-AF")} افغانی`;

const slotClock = new Intl.DateTimeFormat("fa-AF", {
  timeZone: "Asia/Kabul", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

function paymentSlot(item) {
  if (!item?.start_at || !item.end_at) return "";
  const start = new Date(item.start_at);
  const end = new Date(item.end_at);
  if (!Number.isFinite(+start) || !Number.isFinite(+end) || +end <= +start) return "";
  const startDay = solarLabel(start.toISOString());
  const endDay = solarLabel(end.toISOString());
  return [
    item.court_name,
    `${startDay}، ${slotClock.format(start)} تا ${startDay === endDay ? "" : `${endDay}، `}${slotClock.format(end)}`,
  ].filter(Boolean).join(" · ");
}

export function CustomersPage() {
  const scope = useVenueScope();
  if (scope.isLoading) return <p className="loading-copy">در حال بارگذاری…</p>;
  if (!scope.venue) return <EmptyState title="سالنی در دسترس نیست" />;
  return <>
    <ScopeHeader scope={scope} title="مشتریان" subtitle="مشتریان از معلومات رزروهای همین سالن گردآوری می‌شوند" />
    <VenueCustomers key={scope.venue.id} venueId={scope.venue.id} />
  </>;
}

function VenueCustomers({ venueId }) {
  const [search, setSearch] = useState("");
  const [selectedPhone, setSelectedPhone] = useState(null);
  const query = useQuery({
    queryKey: ["customers", venueId, search],
    queryFn: () => managementService.customers(venueId, search),
    networkMode: "always",
    retry: false,
  });
  const customers = query.isSuccess ? query.data.results : [];
  const selected = customers.find((customer) => customer.phone === selectedPhone);
  return <>
    <section className="dashboard-card">
      <label className="search-control">
        <span className="sr-only">جست‌وجوی مشتری</span>
        <input value={search} onChange={(event) => { setSearch(event.target.value); setSelectedPhone(null); }} placeholder="جست‌وجوی نام یا شماره تماس" />
      </label>
      {query.isLoading ? <p className="loading-copy" role="status">در حال بارگذاری مشتریان…</p> : query.isError ? <>
        <p className="form-error" role="alert">فهرست مشتریان دریافت نشد. اتصال را بررسی کنید.</p>
        <button type="button" className="button button-light" disabled={query.isFetching} onClick={() => query.refetch({ cancelRefetch: false })}>تلاش دوباره</button>
      </> : !customers.length ? <EmptyState title="مشتری پیدا نشد" /> : <div className="table-wrap">
        <table>
          <thead><tr><th>نام</th><th>شماره تماس</th><th>رزروها</th><th>تکمیل‌شده</th><th>لغوشده</th><th>آخرین رزرو</th></tr></thead>
          <tbody>{customers.map((customer) => <tr key={customer.phone} className="clickable-row" onClick={() => setSelectedPhone(customer.phone)}>
            <td><button type="button" className="text-link">{customer.name}</button></td>
            <td dir="ltr">{customer.phone}</td><td>{customer.total_bookings}</td><td>{customer.completed_bookings}</td><td>{customer.cancelled_bookings}</td><td>{solarLabel(customer.last_booking_at)}</td>
          </tr>)}</tbody>
        </table>
      </div>}
    </section>
    {selected && <section className="dashboard-card">
      <div className="card-heading"><h3>سابقهٔ {selected.name}</h3><button type="button" className="button button-light" onClick={() => setSelectedPhone(null)}>بستن</button></div>
      <div className="table-wrap"><table>
        <thead><tr><th>رزرو</th><th>تاریخ</th><th>وضعیت</th></tr></thead>
        <tbody>{selected.bookings.map((booking) => <tr key={booking.id}><td>FH-{String(booking.id).padStart(8, "0")}</td><td>{solarLabel(booking.start_at)}</td><td>{bookingStatusLabel(booking.status)}</td></tr>)}</tbody>
      </table></div>
    </section>}
  </>;
}

export function FinancePage() {
  const scope = useVenueScope();
  if (scope.isLoading) return <p className="loading-copy">در حال بارگذاری…</p>;
  if (!scope.venue) return <EmptyState title="سالنی در دسترس نیست" />;
  if (!scope.venue.access.finance_view && !scope.venue.access.payment) return <EmptyState title="به بخش مالی دسترسی ندارید" />;
  return <VenueFinance key={scope.venue.id} scope={scope} />;
}

// Offline first loads must fail visibly instead of waiting for a reconnect.
const financeRead = { networkMode: "always", retry: false, refetchOnReconnect: true };

function LedgerReadState({ query, label, description, empty }) {
  if (query.isError) return <div>
    <p className="form-error" role="alert">{label} دریافت نشد.{query.data && " معلومات قبلی ممکن است به‌روز نباشد."}</p>
    <button type="button" className="button button-light" disabled={query.isFetching} onClick={() => void query.refetch()}>بارگیری دوبارهٔ {description}</button>
  </div>;
  if (query.isPending) return <p className="loading-copy" role="status">در حال بارگیری {description}…</p>;
  if (empty) return <p className="muted">{empty}</p>;
  return null;
}

function VenueFinance({ scope }) {
  const client = useQueryClient();
  const writing = useRef(false);
  const attempts = useRef({});
  const [payment, setPayment] = useState({ booking_id: "", amount: "", method: "cash", notes: "" });
  const [refund, setRefund] = useState({ payment_id: "", amount: "", notes: "" });
  const [expense, setExpense] = useState({ title: "", category: "", amount: "", expense_date: kabulToday(), description: "" });
  const [success, setSuccess] = useState("");
  const venueId = scope.venue?.id;
  const bookings = useQuery({ ...financeRead, queryKey: ["managed-bookings", venueId], queryFn: () => bookingService.managed({ venue: venueId }), enabled: Boolean(venueId) });
  const payments = useQuery({ ...financeRead, queryKey: ["payments", venueId], queryFn: () => managementService.payments(venueId), enabled: Boolean(venueId && scope.venue?.access.finance_view) });
  const refunds = useQuery({ ...financeRead, queryKey: ["refunds", venueId], queryFn: () => managementService.refunds(venueId), enabled: Boolean(venueId && scope.venue?.access.finance_view) });
  const expenses = useQuery({ ...financeRead, queryKey: ["expenses", venueId], queryFn: () => managementService.expenses(venueId), enabled: Boolean(venueId && scope.venue?.access.finance_view) });
  const refresh = () => { client.invalidateQueries({ queryKey: ["managed-bookings"] }); client.invalidateQueries({ queryKey: ["payments", venueId] }); client.invalidateQueries({ queryKey: ["refunds", venueId] }); client.invalidateQueries({ queryKey: ["expenses", venueId] }); client.invalidateQueries({ queryKey: ["venue-dashboard", venueId] }); client.invalidateQueries({ queryKey: ["venue-report"] }); };
  const record = (form, send, payload) => {
    const attempt = prepareFinanceSubmission(attempts.current[form], venueId, payload);
    attempts.current[form] = attempt;
    return send(venueId, { ...payload, request_id: attempt.request_id });
  };
  const recordPayment = useMutation({ networkMode: "always", retry: false, onSettled: () => { writing.current = false; }, mutationFn: () => record("payment", managementService.recordPayment, payment), onSuccess: () => { delete attempts.current.payment; setPayment({ booking_id: "", amount: "", method: "cash", notes: "" }); setSuccess("پرداخت ثبت شد."); refresh(); } });
  const recordRefund = useMutation({ networkMode: "always", retry: false, onSettled: () => { writing.current = false; }, mutationFn: () => record("refund", managementService.recordRefund, refund), onSuccess: () => { delete attempts.current.refund; setRefund({ payment_id: "", amount: "", notes: "" }); setSuccess("بازپرداخت ثبت شد."); refresh(); } });
  const recordExpense = useMutation({ networkMode: "always", retry: false, onSettled: () => { writing.current = false; }, mutationFn: () => record("expense", managementService.recordExpense, expense), onSuccess: () => { delete attempts.current.expense; setExpense({ title: "", category: "", amount: "", expense_date: kabulToday(), description: "" }); setSuccess("هزینه ثبت شد."); refresh(); } });
  const saving = recordPayment.isPending || recordRefund.isPending || recordExpense.isPending;
  const submit = (mutation) => (event) => {
    event.preventDefault();
    if (writing.current) return;
    writing.current = true;
    setSuccess("");
    for (const item of [recordPayment, recordRefund, recordExpense]) if (item !== mutation) item.reset();
    mutation.mutate();
  };
  const bookingById = new Map((bookings.data || []).map((item) => [String(item.id), item]));
  const payable = (bookings.data || []).filter((item) => item.status === "confirmed" || item.status === "completed");
  const selectedSlot = paymentSlot(bookingById.get(payment.booking_id));
  const writeError = recordPayment.error || recordRefund.error || recordExpense.error;
  const financeError = writeError && !writeError.response
    ? { response: { data: { error: { message: "پاسخ ثبت نرسید. در همین صفحه و بدون تغییر معلومات دوباره تلاش کنید. اگر صفحه را بسته‌اید، ابتدا سابقهٔ سالن را بررسی کنید." } } } }
    : writeError;
  return <><ScopeHeader scope={scope} venuePickerDisabled={saving} title="پرداخت‌ها و هزینه‌ها" subtitle="همهٔ مبالغ به افغانی و مربوط به همین سالن هستند" /><Notice success={success} error={financeError} /><div className="dashboard-grid-two">{scope.venue.access.payment && <form className="dashboard-card records-form" onSubmit={submit(recordPayment)}><h3>ثبت پرداخت رزرو</h3><LedgerReadState query={bookings} label="فهرست رزروها" description="رزروها" empty={!payable.length && "رزروی برای ثبت پرداخت یافت نشد."} /><label>رزرو<select disabled={saving || !payable.length} value={payment.booking_id} onChange={(event) => setPayment({ ...payment, booking_id: event.target.value })} required><option value="">انتخاب رزرو</option>{payable.map((item) => <option key={item.id} value={item.id}>{[item.reference, paymentSlot(item), item.customer_name, `باقیمانده ${money(item.remaining_balance)}`].filter(Boolean).join(" · ")}</option>)}</select></label>{selectedSlot && <p className="muted">وقت بازی: {selectedSlot}</p>}<label>مبلغ<input disabled={saving} type="number" min="0.01" step="0.01" value={payment.amount} onChange={(event) => setPayment({ ...payment, amount: event.target.value })} required /></label><label>روش پرداخت<select disabled={saving} value={payment.method} onChange={(event) => setPayment({ ...payment, method: event.target.value })}><option value="cash">نقدی</option><option value="bank">بانکی</option><option value="other">دیگر</option></select></label><label>یادداشت<input disabled={saving} value={payment.notes} onChange={(event) => setPayment({ ...payment, notes: event.target.value })} /></label><button className="button button-primary" disabled={saving || !payable.some((item) => String(item.id) === payment.booking_id)}>ثبت پرداخت</button></form>}{scope.venue.access.expense && <form className="dashboard-card records-form" onSubmit={submit(recordExpense)}><h3>ثبت هزینه</h3><label>عنوان<input disabled={saving} value={expense.title} onChange={(event) => setExpense({ ...expense, title: event.target.value })} required /></label><label>دسته<input disabled={saving} value={expense.category} onChange={(event) => setExpense({ ...expense, category: event.target.value })} required /></label><label>مبلغ<input disabled={saving} type="number" min="0.01" step="0.01" value={expense.amount} onChange={(event) => setExpense({ ...expense, amount: event.target.value })} required /></label><SolarDateInput disabled={saving} label="تاریخ هزینه" value={expense.expense_date} onChange={(value) => setExpense({ ...expense, expense_date: value })} /><label>شرح<textarea disabled={saving} value={expense.description} onChange={(event) => setExpense({ ...expense, description: event.target.value })} /></label><button className="button button-primary" disabled={saving}>ثبت هزینه</button></form>}</div>{scope.venue.access.finance_view && <><div className="dashboard-grid-two"><section className="dashboard-card"><h3>پرداخت‌های اخیر</h3><LedgerReadState query={payments} label="فهرست پرداخت‌ها" description="پرداخت‌ها" empty={!payments.data?.results.length && "پرداختی ثبت نشده است."} /><div className="table-wrap"><table><thead><tr><th>رزرو</th><th>مبلغ</th><th>روش</th><th>تاریخ دریافت</th></tr></thead><tbody>{payments.data?.results.map((item) => {
        const booking = bookingById.get(String(item.booking_id));
        const slot = paymentSlot(booking);
        return <tr key={item.id}><td><bdi>{booking?.reference || item.booking_id}</bdi>{slot && <div><small className="muted">{slot}</small></div>}</td><td>{money(item.amount)}</td><td>{paymentMethodLabel(item.method)}</td><td>{solarLabel(item.paid_at)}</td></tr>;
      })}</tbody></table></div></section><section className="dashboard-card"><h3>هزینه‌های اخیر</h3><LedgerReadState query={expenses} label="فهرست هزینه‌ها" description="هزینه‌ها" empty={!expenses.data?.results.length && "هزینه‌ای ثبت نشده است."} /><div className="table-wrap"><table><thead><tr><th>عنوان</th><th>دسته</th><th>مبلغ</th><th>تاریخ</th></tr></thead><tbody>{expenses.data?.results.map((item) => <tr key={item.id}><td>{item.title}</td><td>{item.category}</td><td>{money(item.amount)}</td><td>{solarLabel(item.expense_date)}</td></tr>)}</tbody></table></div></section></div>{scope.venue.access.expense && <form className="dashboard-card records-form" onSubmit={submit(recordRefund)}><h3>ثبت بازپرداخت</h3><p>بازپرداخت، تاریخچهٔ پرداخت را حفظ می‌کند.</p><label>پرداخت<select disabled={saving || !payments.data?.results.length} value={refund.payment_id} onChange={(event) => setRefund({ ...refund, payment_id: event.target.value })} required><option value="">انتخاب پرداخت</option>{payments.data?.results.map((item) => <option key={item.id} value={item.id}>{item.id} · رزرو {item.booking_id} · {money(item.amount)}</option>)}</select></label><label>مبلغ<input disabled={saving} type="number" min="0.01" step="0.01" value={refund.amount} onChange={(event) => setRefund({ ...refund, amount: event.target.value })} required /></label><label>دلیل<input disabled={saving} value={refund.notes} onChange={(event) => setRefund({ ...refund, notes: event.target.value })} required /></label><button className="button button-dark" disabled={saving || !payments.data?.results.some((item) => String(item.id) === refund.payment_id)}>ثبت بازپرداخت</button></form>}<section className="dashboard-card"><h3>بازپرداخت‌های اخیر</h3><LedgerReadState query={refunds} label="فهرست بازپرداخت‌ها" description="بازپرداخت‌ها" empty={!refunds.data?.results.length && "بازپرداختی ثبت نشده است."} /><div className="table-wrap"><table><thead><tr><th>پرداخت</th><th>مبلغ</th><th>تاریخ</th><th>دلیل</th></tr></thead><tbody>{refunds.data?.results.map((item) => <tr key={item.id}><td>{item.payment_id}</td><td>{money(item.amount)}</td><td>{solarLabel(item.refunded_at)}</td><td>{item.notes}</td></tr>)}</tbody></table></div></section></>}</>;
}
