import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { amountLabel, expenseDate, financeDate, financeTime, readDemoFinance, summarizeDemoFinance } from "./demoFinance";

const number = new Intl.NumberFormat("fa-AF", {useGrouping: false});
const datePeriod = (key) => key.split("/").map((n) => number.format(Number(n))).join("/");

export default function DemoFinancePage() {
  const [period, setPeriod] = useState("day");
  const [id, setId] = useState(null);
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["offline-demo-finance"], queryFn: readDemoFinance, networkMode: "always", retry: false,
    staleTime: Infinity,
  });
  const venueId = id ?? data?.venues[0]?.id;
  const report = data ? summarizeDemoFinance(data, venueId, period) : null;
  const max = report ? Math.max(1, ...report.groups.flatMap((row) => [row.income, row.expense])) : 1;
  return <section className="page-shell dashboard-card" dir="rtl">
    <h1>نمونهٔ مالی سالون</h1>
    <p role="note">فقط برای آزمایش و بررسی محاسبه است. ارقام ساختگی‌اند و به سرور یا رزروهای حساب شما وصل نیستند.</p>
    {isPending && <p role="status">در حال خواندن نمونه از SQLite…</p>}
    {isError && <><p role="alert">گزارش فقط در APK آفلاین نمونه باز می‌شود.</p>
      <button type="button" className="button button-outline" onClick={() => refetch()}>تلاش دوباره</button></>}
    {report && <>
      <div className="form-grid">
        <label>سالون آزمایشی<select value={venueId ?? ""} onChange={(event) => setId(Number(event.target.value))}>
          {data.venues.map((venue) => <option key={venue.id} value={venue.id}>{venue.name}</option>)}
        </select></label>
        <label>بازهٔ نمایش<select value={period} onChange={(event) => setPeriod(event.target.value)}>
          <option value="day">روزانهٔ شمسی</option><option value="month">ماهانهٔ شمسی</option><option value="year">سالانهٔ شمسی</option>
        </select></label>
      </div>
      <dl>
        <dt>دریافتی</dt><dd>{amountLabel(report.totals.income)}</dd>
        <dt>مصارف</dt><dd>{amountLabel(report.totals.expense)}</dd>
        <dt>نتیجهٔ خالص</dt><dd>{amountLabel(report.totals.net)}</dd>
      </dl>
      <h2>دریافتی و مصرف هر بازه</h2>
      <p>دریافتی در تاریخ وصول به وقت کابل ثبت می‌شود، نه روز بازی.</p>
      {report.groups.map((row) => <div className="dashboard-card" key={row.key}>
        <h3><bdi>{datePeriod(row.key)}</bdi></h3>
        <p>دریافتی: {amountLabel(row.income)}</p><meter min="0" max={max} value={row.income} aria-label="دریافتی" />
        <p>مصرف: {amountLabel(row.expense)}</p><meter min="0" max={max} value={row.expense} aria-label="مصرف" />
        <p>{row.net < 0 ? "زیان" : "نتیجهٔ خالص"}: {amountLabel(row.net)}</p>
      </div>)}
      <h2>رسیدهای ساختگی</h2>
      <ul>{report.receipts.map((receipt) => <li key={receipt.reference}>
        <bdi>{receipt.reference}</bdi>{": "}{amountLabel(receipt.amountMinor)}
        {"؛ زمان وصول: "}{financeDate.format(new Date(receipt.receivedAt))}{"، "}{financeTime.format(new Date(receipt.receivedAt))}
      </li>)}</ul>
      <h2>مصارف ساختگی</h2>
      <ul>{report.expenses.map((expense) => <li key={expense.title + expense.date}>
        {expense.title}{": "}{amountLabel(expense.amountMinor)}{"؛ "}{financeDate.format(expenseDate(expense.date))}
      </li>)}</ul>
    </>}
  </section>;
}
