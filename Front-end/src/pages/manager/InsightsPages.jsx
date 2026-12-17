import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { EmptyState, MetricCard } from "../../components/ui";
import { managementService } from "../../services/managementService";
import {
  addGregorianDays,
  gregorianFromSolar,
  kabulToday,
  solarLabel,
  solarParts,
} from "../../utils/solarDate";
import {
  bookingSourceLabel,
  bookingStatusLabel,
} from "../../utils/managementLabels";
import { Notice, ScopeHeader, SolarDateInput } from "./Scope";
import { useVenueScope } from "./useVenueScope";
import CashTrend from "./CashTrend";

const afn = (value) => `${Number(value || 0).toLocaleString("fa-AF")} افغانی`;

function Bars({ entries }) {
  const max = Math.max(1, ...entries.map(([, count]) => count));
  return (
    <div className="report-bars">
      {entries.length ? (
        entries.map(([label, count]) => (
          <div className="report-bar" key={label}>
            <span>{label}</span>
            <div>
              <i style={{ width: `${Math.max(3, (100 * count) / max)}%` }} />
            </div>
            <strong>{count}</strong>
          </div>
        ))
      ) : (
        <p>در این بازه رزروی ثبت نشده است.</p>
      )}
    </div>
  );
}

export function ManagerDashboardPage() {
  const scope = useVenueScope();
  const dashboard = useQuery({
    queryKey: ["venue-dashboard", scope.venue?.id],
    queryFn: () => managementService.dashboard(scope.venue.id),
    enabled: Boolean(scope.venue),
  });
  const today = kabulToday();
  const report = useQuery({
    queryKey: ["venue-chart", scope.venue?.id],
    queryFn: () =>
      managementService.report(scope.venue.id, {
        start: addGregorianDays(today, -89),
        end: today,
      }),
    enabled: Boolean(scope.venue?.access.report),
  });
  if (scope.isLoading || dashboard.isLoading)
    return <p className="loading-copy">در حال بارگذاری آمار سالن…</p>;
  if (!scope.venue)
    return (
      <EmptyState
        title="سالنی در دسترس نیست"
        copy="مدیر کل باید عضویت شما را فعال کند."
      />
    );
  if (dashboard.isError) return <Notice error={dashboard.error} />;
  const m = dashboard.data.metrics;
  const cards = [
    ["رزروهای امروز", m.today_bookings],
    ["رزروهای آینده", m.upcoming_bookings],
    ["تأییدشده", m.confirmed_bookings],
    ["تکمیل‌شده", m.completed_bookings],
    ["لغوشده", m.cancelled_bookings],
    ["زمان‌های آزاد", m.available_slots],
    ["زمان‌های رزروشده", m.reserved_slots],
    ["زمین‌های فعال", m.active_courts],
    ["اشغال امروز", `${m.occupancy_rate}٪`],
  ];
  if (scope.venue.access.finance_view)
    cards.push(
      ["دریافتی امروز", afn(m.today_received_payments)],
      ["هزینهٔ امروز", afn(m.today_expenses)],
      ["باقیماندهٔ رزروها", afn(m.outstanding_payments)],
    );
  const daily = Object.entries(report.data?.by_day || {});
  const weekly = new Map();
  const monthly = new Map();
  daily.forEach(([date, count]) => {
    const week = addGregorianDays(
      date,
      -new Date(`${date}T12:00:00Z`).getUTCDay(),
    );
    weekly.set(week, (weekly.get(week) || 0) + count);
    const solar = solarLabel(date).split(" ");
    const month = `${solar[1]} ${solar[2]}`;
    monthly.set(month, (monthly.get(month) || 0) + count);
  });
  return (
    <>
      <ScopeHeader
        scope={scope}
        title="نمای کلی سالن"
        subtitle="آمار زندهٔ همین سالن و فعالیت‌های اخیر"
      />
      <div className="metric-grid">
        {cards.map(([label, value]) => (
          <MetricCard key={label} label={label} value={value} tone="emerald" />
        ))}
      </div>
      <div className="dashboard-grid-two">
        <section className="dashboard-card">
          <h3>رزروهای هفتگی</h3>
          <Bars entries={[...weekly].slice(-8)} />
        </section>
        <section className="dashboard-card">
          <h3>رزروهای ماهانه</h3>
          <Bars entries={[...monthly].slice(-4)} />
        </section>
      </div>
      <section className="dashboard-card">
        <h3>فعالیت‌های اخیر</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>مشتری</th>
                <th>زمین</th>
                <th>تاریخ</th>
                <th>وضعیت</th>
              </tr>
            </thead>
            <tbody>
              {dashboard.data.recent_bookings.map((item) => (
                <tr key={item.id}>
                  <td>{item.name}</td>
                  <td>{item.court}</td>
                  <td>{solarLabel(item.start_at)}</td>
                  <td>{bookingStatusLabel(item.status)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

export function ReportsPage() {
  const scope = useVenueScope();
  const [{ start, end }, setRange] = useState(() => {
    const end = kabulToday();
    return { start: addGregorianDays(end, -29), end };
  });
  const choosePeriod = (period) => {
    const today = kabulToday();
    const { year, month } = solarParts(today);
    const first = period === "day" ? today : gregorianFromSolar(year, period === "month" ? month : 1, 1);
    if (first) setRange({ start: first, end: today });
  };
  const [selection, setSelection] = useState(null);
  const venueId = scope.venue?.id;
  const court = selection && selection.venueId === venueId ? selection.court : "";
  const [downloadError, setDownloadError] = useState(null);
  const params = { start, end, ...(court ? { court } : {}) };
  const report = useQuery({
    queryKey: ["venue-report", scope.venue?.id, start, end, court],
    queryFn: () => managementService.report(scope.venue.id, court ? params : { ...params, cash_days: "1" }),
    enabled: Boolean(scope.venue?.access.report),
  });
  const courts = useQuery({
    queryKey: ["courts", scope.venue?.id],
    queryFn: async () =>
      (await import("../../services/venueService")).venueService.courts(
        scope.venue.id,
      ),
    enabled: Boolean(scope.venue),
  });
  const exportExcel = async () => {
    try {
      setDownloadError(null);
      const blob = await managementService.reportExcel(scope.venue.id, params);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `گزارش-${scope.venue.id}-${start}-${end}.xlsx`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setDownloadError(error);
    }
  };
  if (scope.isLoading) return <p className="loading-copy">در حال بارگذاری…</p>;
  if (!scope.venue) return <EmptyState title="سالنی در دسترس نیست" />;
  if (!scope.venue.access.report)
    return <EmptyState title="به گزارش‌ها دسترسی ندارید" />;
  const data = report.data;
  return (
    <>
      <ScopeHeader
        scope={scope}
        title="گزارش‌ها"
        subtitle="آمار رزرو و جریان واقعی نقدی در بازهٔ انتخابی"
      >
        <button
          className="button button-dark"
          onClick={exportExcel}
          disabled={!data}
        >
          دریافت Excel
        </button>
        <button
          className="button button-primary"
          onClick={() => window.print()}
          disabled={!data}
        >
          چاپ / ذخیره PDF
        </button>
      </ScopeHeader>
      <div className="flex flex-wrap gap-2 mb-3" role="group" aria-label="بازه‌های سریع گزارش">
        <button type="button" className="button button-dark" onClick={() => choosePeriod("day")}>امروز</button>
        <button type="button" className="button button-dark" onClick={() => choosePeriod("month")}>این ماه تا امروز</button>
        <button type="button" className="button button-dark" onClick={() => choosePeriod("year")}>امسال تا امروز</button>
      </div>
      <section className="dashboard-card report-filters">
        <SolarDateInput label="از تاریخ" value={start} onChange={(date) => setRange((range) => ({ ...range, start: date }))} />
        <SolarDateInput label="تا تاریخ" value={end} onChange={(date) => setRange((range) => ({ ...range, end: date }))} />
        <label>
          زمین
          <select
            value={court}
            onChange={(event) => setSelection({ venueId, court: event.target.value })}
          >
            <option value="">همهٔ زمین‌ها</option>
            {courts.data?.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
      </section>
      <Notice error={report.error || downloadError} />
      {report.isLoading ? (
        <p className="loading-copy">در حال محاسبهٔ گزارش…</p>
      ) : (
        data && (
          <div className="report-print">
            <p className="muted">بازهٔ گزارش: {solarLabel(start)} تا {solarLabel(end)}</p>
            <div className="metric-grid">
              <MetricCard
                label="تعداد رزرو"
                value={data.summary.bookings}
                tone="emerald"
              />
              <MetricCard
                label="میزان اشغال"
                value={`${data.summary.occupancy_rate}٪`}
                tone="blue"
              />
              {data.finance && (
                <>
                  <MetricCard
                    label="ارزش رزروها"
                    value={afn(data.summary.booking_value)}
                    tone="violet"
                  />
                  <MetricCard
                    label="پرداخت دریافت‌شده"
                    value={afn(data.finance.received_payments)}
                    tone="emerald"
                  />
                  <MetricCard
                    label="باقیمانده"
                    value={afn(data.finance.outstanding_balances)}
                    tone="amber"
                  />
                  <MetricCard
                    label="بازپرداخت"
                    value={afn(data.finance.refunds)}
                    tone="amber"
                  />
                  {data.finance.expenses != null && (
                    <MetricCard label="هزینه‌ها" value={afn(data.finance.expenses)} tone="violet" />
                  )}
                  {data.finance.net_cash_result != null && (
                    <MetricCard label="نتیجهٔ نقدی خالص" value={afn(data.finance.net_cash_result)} tone="blue" />
                  )}
                </>
              )}
            </div>
            {!court && data.finance && Array.isArray(data.cash_days) && <CashTrend days={data.cash_days} />}
            {court && data.finance && <p className="muted">هزینه‌های مشترک سالن و نتیجهٔ نقدی خالص فقط در نمای همهٔ زمین‌ها نمایش داده می‌شوند.</p>}
            <div className="dashboard-grid-two">
              <section className="dashboard-card">
                <h3>رزرو به تفکیک روز</h3>
                <Bars
                  entries={Object.entries(data.by_day).map(([day, count]) => [
                    solarLabel(day),
                    count,
                  ])}
                />
              </section>
              <section className="dashboard-card">
                <h3>رزرو به تفکیک زمین</h3>
                <Bars entries={Object.entries(data.by_court)} />
              </section>
              <section className="dashboard-card">
                <h3>وضعیت رزرو</h3>
                <Bars
                  entries={Object.entries(data.by_status).map(
                    ([key, count]) => [bookingStatusLabel(key), count],
                  )}
                />
              </section>
              <section className="dashboard-card">
                <h3>آنلاین و حضوری</h3>
                <Bars
                  entries={Object.entries(data.by_source).map(
                    ([key, count]) => [bookingSourceLabel(key), count],
                  )}
                />
              </section>
              <section className="dashboard-card">
                <h3>ساعت‌های پُرطرفدار</h3>
                <Bars
                  entries={Object.entries(data.peak_hours).map(
                    ([hour, count]) => [`${hour}:۰۰`, count],
                  )}
                />
              </section>
            </div>
          </div>
        )
      )}
    </>
  );
}
