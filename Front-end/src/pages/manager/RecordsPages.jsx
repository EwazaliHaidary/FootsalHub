import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { EmptyState } from "../../components/ui";
import { bookingService } from "../../services/bookingService";
import { managementService } from "../../services/managementService";
import { kabulToday, solarLabel } from "../../utils/solarDate";
import { bookingStatusLabel, paymentMethodLabel } from "../../utils/managementLabels";
import { Notice, ScopeHeader, SolarDateInput } from "./Scope";
import { useVenueScope } from "./useVenueScope";

const money = (value) => `${Number(value || 0).toLocaleString("fa-AF")} افغانی`;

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
  const client = useQueryClient();
  const [payment, setPayment] = useState({ booking_id: "", amount: "", method: "cash", notes: "" });
  const [refund, setRefund] = useState({ payment_id: "", amount: "", notes: "" });
  const [expense, setExpense] = useState({ title: "", category: "", amount: "", expense_date: kabulToday(), description: "" });
  const [success, setSuccess] = useState("");
  const venueId = scope.venue?.id;
  const bookings = useQuery({ queryKey: ["managed-bookings", venueId], queryFn: () => bookingService.managed({ venue: venueId }), enabled: Boolean(venueId) });
  const payments = useQuery({ queryKey: ["payments", venueId], queryFn: () => managementService.payments(venueId), enabled: Boolean(venueId && scope.venue?.access.finance_view) });
  const refunds = useQuery({ queryKey: ["refunds", venueId], queryFn: () => managementService.refunds(venueId), enabled: Boolean(venueId && scope.venue?.access.finance_view) });
  const expenses = useQuery({ queryKey: ["expenses", venueId], queryFn: () => managementService.expenses(venueId), enabled: Boolean(venueId && scope.venue?.access.finance_view) });
  const refresh = () => { client.invalidateQueries({ queryKey: ["managed-bookings"] }); client.invalidateQueries({ queryKey: ["payments", venueId] }); client.invalidateQueries({ queryKey: ["refunds", venueId] }); client.invalidateQueries({ queryKey: ["expenses", venueId] }); client.invalidateQueries({ queryKey: ["venue-dashboard", venueId] }); client.invalidateQueries({ queryKey: ["venue-report"] }); };
  const recordPayment = useMutation({ mutationFn: () => managementService.recordPayment(venueId, payment), onSuccess: () => { setPayment({ booking_id: "", amount: "", method: "cash", notes: "" }); setSuccess("پرداخت ثبت شد."); refresh(); } });
  const recordRefund = useMutation({ mutationFn: () => managementService.recordRefund(venueId, refund), onSuccess: () => { setRefund({ payment_id: "", amount: "", notes: "" }); setSuccess("بازپرداخت ثبت شد."); refresh(); } });
  const recordExpense = useMutation({ mutationFn: () => managementService.recordExpense(venueId, expense), onSuccess: () => { setExpense({ title: "", category: "", amount: "", expense_date: kabulToday(), description: "" }); setSuccess("هزینه ثبت شد."); refresh(); } });
  if (scope.isLoading) return <p className="loading-copy">در حال بارگذاری…</p>;
  if (!scope.venue) return <EmptyState title="سالنی در دسترس نیست" />;
  if (!scope.venue.access.finance_view && !scope.venue.access.payment) return <EmptyState title="به بخش مالی دسترسی ندارید" />;
  return <><ScopeHeader scope={scope} title="پرداخت‌ها و هزینه‌ها" subtitle="همهٔ مبالغ به افغانی و مربوط به همین سالن هستند" /><Notice success={success} error={recordPayment.error || recordRefund.error || recordExpense.error || payments.error || expenses.error} /><div className="dashboard-grid-two">{scope.venue.access.payment && <form className="dashboard-card records-form" onSubmit={(event) => { event.preventDefault(); setSuccess(""); recordPayment.mutate(); }}><h3>ثبت پرداخت رزرو</h3><label>رزرو<select value={payment.booking_id} onChange={(event) => setPayment({ ...payment, booking_id: event.target.value })} required><option value="">انتخاب رزرو</option>{bookings.data?.filter((item) => item.status === "confirmed" || item.status === "completed").map((item) => <option key={item.id} value={item.id}>{item.reference} · {item.customer_name} · باقیمانده {money(item.remaining_balance)}</option>)}</select></label><label>مبلغ<input type="number" min="0.01" step="0.01" value={payment.amount} onChange={(event) => setPayment({ ...payment, amount: event.target.value })} required /></label><label>روش پرداخت<select value={payment.method} onChange={(event) => setPayment({ ...payment, method: event.target.value })}><option value="cash">نقدی</option><option value="bank">بانکی</option><option value="other">دیگر</option></select></label><label>یادداشت<input value={payment.notes} onChange={(event) => setPayment({ ...payment, notes: event.target.value })} /></label><button className="button button-primary" disabled={recordPayment.isPending}>ثبت پرداخت</button></form>}{scope.venue.access.expense && <form className="dashboard-card records-form" onSubmit={(event) => { event.preventDefault(); setSuccess(""); recordExpense.mutate(); }}><h3>ثبت هزینه</h3><label>عنوان<input value={expense.title} onChange={(event) => setExpense({ ...expense, title: event.target.value })} required /></label><label>دسته<input value={expense.category} onChange={(event) => setExpense({ ...expense, category: event.target.value })} required /></label><label>مبلغ<input type="number" min="0.01" step="0.01" value={expense.amount} onChange={(event) => setExpense({ ...expense, amount: event.target.value })} required /></label><SolarDateInput label="تاریخ هزینه" value={expense.expense_date} onChange={(value) => setExpense({ ...expense, expense_date: value })} /><label>شرح<textarea value={expense.description} onChange={(event) => setExpense({ ...expense, description: event.target.value })} /></label><button className="button button-primary" disabled={recordExpense.isPending}>ثبت هزینه</button></form>}</div>{scope.venue.access.finance_view && <><div className="dashboard-grid-two"><section className="dashboard-card"><h3>پرداخت‌های اخیر</h3><div className="table-wrap"><table><thead><tr><th>رزرو</th><th>مبلغ</th><th>روش</th><th>تاریخ</th></tr></thead><tbody>{payments.data?.results.map((item) => <tr key={item.id}><td>{item.booking_id}</td><td>{money(item.amount)}</td><td>{paymentMethodLabel(item.method)}</td><td>{solarLabel(item.paid_at)}</td></tr>)}</tbody></table></div></section><section className="dashboard-card"><h3>هزینه‌های اخیر</h3><div className="table-wrap"><table><thead><tr><th>عنوان</th><th>دسته</th><th>مبلغ</th><th>تاریخ</th></tr></thead><tbody>{expenses.data?.results.map((item) => <tr key={item.id}><td>{item.title}</td><td>{item.category}</td><td>{money(item.amount)}</td><td>{solarLabel(item.expense_date)}</td></tr>)}</tbody></table></div></section></div>{scope.venue.access.expense && <form className="dashboard-card records-form" onSubmit={(event) => { event.preventDefault(); setSuccess(""); recordRefund.mutate(); }}><h3>ثبت بازپرداخت</h3><p>بازپرداخت، تاریخچهٔ پرداخت را حفظ می‌کند.</p><label>پرداخت<select value={refund.payment_id} onChange={(event) => setRefund({ ...refund, payment_id: event.target.value })} required><option value="">انتخاب پرداخت</option>{payments.data?.results.map((item) => <option key={item.id} value={item.id}>{item.id} · رزرو {item.booking_id} · {money(item.amount)}</option>)}</select></label><label>مبلغ<input type="number" min="0.01" step="0.01" value={refund.amount} onChange={(event) => setRefund({ ...refund, amount: event.target.value })} required /></label><label>دلیل<input value={refund.notes} onChange={(event) => setRefund({ ...refund, notes: event.target.value })} required /></label><button className="button button-dark" disabled={recordRefund.isPending}>ثبت بازپرداخت</button></form>}<section className="dashboard-card"><h3>بازپرداخت‌های اخیر</h3><div className="table-wrap"><table><thead><tr><th>پرداخت</th><th>مبلغ</th><th>تاریخ</th><th>دلیل</th></tr></thead><tbody>{refunds.data?.results.map((item) => <tr key={item.id}><td>{item.payment_id}</td><td>{money(item.amount)}</td><td>{solarLabel(item.refunded_at)}</td><td>{item.notes}</td></tr>)}</tbody></table></div></section></>}</>;
}
