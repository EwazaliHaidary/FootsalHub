import { useState } from "react";
import { afghanMonths, solarLabel, solarParts } from "../../utils/solarDate";

const metrics = [
  ["received_payments", "دریافتی", "bg-emerald-600"],
  ["refunds", "بازپرداخت", "bg-amber-500"],
  ["expenses", "مصرف", "bg-violet-500"],
  ["net_cash_result", "خالص", "bg-blue-600"],
];

function minorUnits(value) {
  const [whole, fraction = ""] = value.replace(/^-/, "").split(".");
  return BigInt(whole + fraction.padEnd(2, "0")) * (value.startsWith("-") ? -1n : 1n);
}

const absolute = (n) => n < 0n ? -n : n;
const integers = new Intl.NumberFormat("fa-AF", { maximumFractionDigits: 0 });
const decimals = new Intl.NumberFormat("fa-AF", { minimumIntegerDigits: 2 });
const separator = new Intl.NumberFormat("fa-AF").formatToParts(0.1).find((p) => p.type === "decimal").value;

function afn(value) {
  const cents = absolute(value);
  return `${value < 0n ? "−" : ""}${integers.format(cents / 100n)}${cents % 100n ? separator + decimals.format(cents % 100n) : ""} افغانی`;
}

function buckets(days, group) {
  const rows = new Map();
  for (const day of days) {
    const { year, month } = solarParts(day.date);
    const label = group === "year" ? String(year)
      : group === "month" ? `${afghanMonths[month - 1]} ${year}` : solarLabel(day.date);
    const values = rows.get(label) || metrics.map(() => 0n);
    metrics.forEach(([key], i) => { values[i] += minorUnits(day[key]); });
    rows.set(label, values);
  }
  return [...rows];
}

export default function CashTrend({ days }) {
  const [group, setGroup] = useState("month");
  const rows = buckets(days, group);
  const scale = rows.reduce((max, [, values]) => values.reduce(
    (inner, n) => absolute(n) > inner ? absolute(n) : inner, max), 1n);
  return (
    <section className="dashboard-card">
      <h3>نمودار جریان نقدی</h3>
      <p className="muted">بر اساس تاریخ دریافت، بازپرداخت و مصرف. نتیجهٔ خالص = دریافتی منهای بازپرداخت و مصرف.</p>
      <label>
        گروه‌بندی گزارش نقدی
        <select value={group} onChange={(event) => setGroup(event.target.value)}>
          <option value="day">روزانه</option>
          <option value="month">ماهانهٔ هجری شمسی</option>
          <option value="year">سالانهٔ هجری شمسی</option>
        </select>
      </label>
      {rows.length === 0 ? <p>در این بازه هیچ جریان نقدی ثبت نشده است.</p> :
        <div className="grid gap-4 mt-4">
          {rows.map(([label, values]) => (
            <div key={label} className="grid gap-2">
              <h4>{label}</h4>
              {metrics.map(([key, title, color], i) => (
                <div key={key}>
                  <div className="flex flex-wrap justify-between gap-x-3">
                    <span>{title}</span>
                    <strong dir="auto">{afn(values[i])}</strong>
                  </div>
                  <div aria-hidden="true" className="h-2 rounded bg-slate-200 dark:bg-slate-700">
                    <div className={`h-full rounded ${values[i] < 0n ? "bg-rose-600" : color}`}
                      style={{ width: `${Number(absolute(values[i]) * 1000n / scale) / 10}%` }} />
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>}
    </section>
  );
}
