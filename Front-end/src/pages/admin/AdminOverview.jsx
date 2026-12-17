import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, ExternalLink, ShieldCheck, UsersRound } from "lucide-react";
import { useState } from "react";

import { EmptyState, MetricCard, StatusPill } from "../../components/ui";
import { platformService } from "../../services/platformService";
import { venueService } from "../../services/venueService";
import PrimaryManagerForm from "./PrimaryManagerForm";

const djangoAdminUrl =
  import.meta.env.VITE_DJANGO_ADMIN_URL || "http://localhost:8001/admin/";

export default function AdminOverview() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [onboarding, setOnboarding] = useState({ name: "", slug: "", phone_number: "", address: "", province: "", city: "", district: "", ownerMode: "new", ownerUsername: "", ownerEmail: "", ownerPassword: "", ownerIdentifier: "", is_active: true });
  const [onboarded, setOnboarded] = useState("");
  const createVenue = useMutation({
    mutationFn: () => platformService.onboardVenue({
      venue: { name: onboarding.name, slug: onboarding.slug, phone_number: onboarding.phone_number, address: onboarding.address, province: onboarding.province, city: onboarding.city, district: onboarding.district, is_active: onboarding.is_active },
      ...(onboarding.ownerMode === "new" ? { owner: { username: onboarding.ownerUsername, email: onboarding.ownerEmail, password: onboarding.ownerPassword } } : { owner_identifier: onboarding.ownerIdentifier }),
    }),
    onSuccess: (result) => { setOnboarded(`${result.venue.name} ساخته شد و مالک آن ${result.owner.username} است.`); setOnboarding({ name: "", slug: "", phone_number: "", address: "", province: "", city: "", district: "", ownerMode: "new", ownerUsername: "", ownerEmail: "", ownerPassword: "", ownerIdentifier: "", is_active: true }); queryClient.invalidateQueries({ queryKey: ["platform-overview"] }); queryClient.invalidateQueries({ queryKey: ["platform-users"] }); },
  });
  const toggleVenue = useMutation({ mutationFn: ({ id, is_active }) => venueService.updateManaged(id, { is_active }), onSuccess: () => queryClient.invalidateQueries({ queryKey: ["platform-overview"] }) });
  const overview = useQuery({
    queryKey: ["platform-overview"],
    queryFn: platformService.overview,
  });
  const users = useQuery({
    queryKey: ["platform-users", search],
    queryFn: () => platformService.users(search ? { search } : {}),
  });
  const platformReport = useQuery({ queryKey: ["platform-report"], queryFn: () => platformService.report() });

  if (overview.isLoading) {
    return <p className="loading-copy">در حال بارگذاری پلتفرم…</p>;
  }
  if (overview.isError) {
    return (
      <EmptyState
        title="معلومات پلتفرم بارگذاری نشد"
        copy="صفحه را تازه کنید یا دوباره وارد شوید."
      />
    );
  }

  const { metrics, venues } = overview.data;
  const cards = [
    ["کاربران ثبت‌شده", metrics.users, "همه حساب‌ها", "emerald"],
    ["سالن‌ها", metrics.active_venues, `${metrics.venues} در مجموع`, "blue"],
    [
      "رزروها",
      metrics.bookings.total,
      `${metrics.bookings.today} امروز`,
      "violet",
    ],
    ["در انتظار بررسی", metrics.bookings.pending, "در انتظار مدیران", "amber"],
  ];

  return (
    <>
      <div className="dashboard-intro">
        <div>
          <p className="eyebrow">مدیریت پلتفرم</p>
          <h2>نمای کلی فوتسال هاب</h2>
          <p>
            آمار پلتفرم را ببینید و مدیر اصلی هر سالن را تعیین کنید. برای مدیریت پیشرفتهٔ کاربران، پنل Django در دسترس است.
          </p>
        </div>
        <a
          className="button button-dark"
          href={djangoAdminUrl}
          target="_blank"
          rel="noreferrer"
        >
          باز کردن مدیریت Django <ExternalLink size={16} />
        </a>
      </div>

      <div className="metric-grid admin-metric-grid">
        {cards.map(([label, value, trend, tone]) => (
          <MetricCard
            key={label}
            label={label}
            value={value}
            trend={trend}
            tone={tone}
          />
        ))}
      </div>

      <PrimaryManagerForm />

      <form className="dashboard-card records-form" onSubmit={(event) => { event.preventDefault(); setOnboarded(""); createVenue.mutate(); }}>
        <h3>ثبت سالن و مالک</h3>
        <p>این عملیات سالن و عضویت مالک را یک‌جا ثبت می‌کند.</p>
        <div className="form-grid">
          {[["name", "نام سالن"], ["slug", "شناسهٔ لاتین سالن"], ["phone_number", "شماره تماس"], ["address", "آدرس"], ["province", "ولایت"], ["city", "شهر"], ["district", "ناحیه"]].map(([key, label]) => <label key={key}>{label}<input value={onboarding[key]} onChange={(event) => setOnboarding({ ...onboarding, [key]: event.target.value })} required={["name", "slug", "phone_number", "address", "city"].includes(key)} /></label>)}
          <label>حساب مالک<select value={onboarding.ownerMode} onChange={(event) => setOnboarding({ ...onboarding, ownerMode: event.target.value })}><option value="new">ساخت حساب تازه</option><option value="existing">انتخاب حساب موجود</option></select></label>
          {onboarding.ownerMode === "new" ? <><label>نام کاربری مالک<input value={onboarding.ownerUsername} onChange={(event) => setOnboarding({ ...onboarding, ownerUsername: event.target.value })} required /></label><label>ایمیل مالک<input type="email" value={onboarding.ownerEmail} onChange={(event) => setOnboarding({ ...onboarding, ownerEmail: event.target.value })} required /></label><label>رمز عبور ابتدایی<input type="password" value={onboarding.ownerPassword} onChange={(event) => setOnboarding({ ...onboarding, ownerPassword: event.target.value })} required /></label></> : <label>نام کاربری یا ایمیل حساب موجود<input value={onboarding.ownerIdentifier} onChange={(event) => setOnboarding({ ...onboarding, ownerIdentifier: event.target.value })} required /></label>}
        </div>
        <label className="check-label"><input type="checkbox" checked={onboarding.is_active} onChange={(event) => setOnboarding({ ...onboarding, is_active: event.target.checked })} /> فعال‌سازی در سایت عمومی</label>
        {createVenue.isError && <p role="alert" className="form-error">{createVenue.error.response?.data?.error?.message || "ثبت سالن انجام نشد."}</p>}
        {onboarded && <p role="status" className="success-copy">{onboarded}</p>}
        <button className="button button-primary" disabled={createVenue.isPending}>ثبت سالن و مالک</button>
      </form>

      <div className="dashboard-grid-two">
        <section className="dashboard-card">
          <div className="card-heading">
            <div>
              <p className="eyebrow">سالن‌ها</p>
              <h3>سالن‌های تازه به‌روزشده</h3>
            </div>
            <Building2 size={21} />
          </div>
          <div className="compact-list">
            {venues.map((venue) => (
              <div key={venue.id}>
                <div>
                  <strong>{venue.name}</strong>
                  <span>
                    {venue.city} · {venue.court_count} زمین
                  </span>
                </div>
                <StatusPill status={venue.is_active ? "active" : "inactive"}>
                  {venue.is_active ? "فعال" : "غیرفعال"}
                </StatusPill>
                <button className="button button-light" disabled={toggleVenue.isPending} onClick={() => toggleVenue.mutate({ id: venue.id, is_active: !venue.is_active })}>{venue.is_active ? "غیرفعال‌سازی" : "فعال‌سازی"}</button>
              </div>
            ))}
          </div>
        </section>

        <section className="dashboard-card admin-callout">
          <ShieldCheck size={30} />
          <p className="eyebrow">دسترسی</p>
          <h3>معلومات پلتفرم محافظت می‌شود</h3>
          <p>
            این بخش تنها برای مدیران کل است. مدیر سالن فقط معلومات سالن‌های زیر مدیریت خود را می‌بیند.
          </p>
        </section>
      </div>

      <section id="reporting" className="dashboard-card">
        <div className="card-heading"><h3>گزارش ۳۰ روز اخیر پلتفرم</h3></div>
        {platformReport.isLoading ? <p className="loading-copy">در حال محاسبهٔ گزارش…</p> : platformReport.data ? <><div className="metric-grid"><MetricCard label="رزروها" value={platformReport.data.bookings} tone="blue" /><MetricCard label="پرداخت واقعی" value={`${Number(platformReport.data.received_payments).toLocaleString("fa-AF")} افغانی`} tone="emerald" /><MetricCard label="هزینه‌ها" value={`${Number(platformReport.data.expenses).toLocaleString("fa-AF")} افغانی`} tone="amber" /><MetricCard label="نتیجهٔ نقدی خالص" value={`${Number(platformReport.data.net_cash_result).toLocaleString("fa-AF")} افغانی`} tone="violet" /></div><div className="table-wrap"><table><thead><tr><th>سالن</th><th>تعداد رزرو</th></tr></thead><tbody>{platformReport.data.by_venue.map((row) => <tr key={row.court__venue_id}><td>{row.court__venue__name}</td><td>{row.bookings}</td></tr>)}</tbody></table></div></> : <p className="form-error">گزارش بارگذاری نشد.</p>}
      </section>

      <section className="dashboard-card">
        <div className="card-heading">
          <div>
            <p className="eyebrow">کاربران</p>
            <h3>حساب‌های تازه</h3>
          </div>
          <UsersRound size={21} />
        </div>
        <label className="search-control">
          <span className="sr-only">جست‌وجوی حساب‌ها</span>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="جست‌وجوی نام کاربری یا ایمیل"
          />
        </label>
        {users.isLoading ? (
          <p className="loading-copy">در حال بارگذاری حساب‌ها…</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>حساب</th>
                  <th>نقش</th>
                  <th>وضعیت</th>
                  <th>تاریخ عضویت</th>
                </tr>
              </thead>
              <tbody>
                {users.data?.map((user) => (
                  <tr key={user.id}>
                    <td>
                      <strong>{user.username}</strong>
                      <br />
                      <small>{user.email}</small>
                    </td>
                    <td>{user.is_superuser ? "مدیر کل" : user.role === "venue_manager" ? "کارمند سالن" : "مشتری"}</td>
                    <td>
                      <StatusPill
                        status={user.is_active ? "active" : "inactive"}
                      >
                        {user.is_active ? "فعال" : "غیرفعال"}
                      </StatusPill>
                    </td>
                    <td>{new Date(user.date_joined).toLocaleDateString("fa-AF", { timeZone: "Asia/Kabul" })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
