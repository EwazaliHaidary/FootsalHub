import { useQuery } from "@tanstack/react-query";
import { Building2, ExternalLink, ShieldCheck, UsersRound } from "lucide-react";
import { useState } from "react";

import { EmptyState, MetricCard, StatusPill } from "../../components/ui";
import { platformService } from "../../services/platformService";

const djangoAdminUrl =
  import.meta.env.VITE_DJANGO_ADMIN_URL || "http://localhost:8001/admin/";

export default function AdminOverview() {
  const [search, setSearch] = useState("");
  const overview = useQuery({
    queryKey: ["platform-overview"],
    queryFn: platformService.overview,
  });
  const users = useQuery({
    queryKey: ["platform-users", search],
    queryFn: () => platformService.users(search ? { search } : {}),
  });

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
            آمار پلتفرم را اینجا ببینید. برای ویرایش‌های مدیریتی و مدیریت کاربران از بخش مدیریت Django استفاده کنید.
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
                    <td>{user.is_superuser ? "مدیر کل" : user.role}</td>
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
