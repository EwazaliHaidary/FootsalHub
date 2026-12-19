import {
  BarChart3,
  Building2,
  CalendarDays,
  ChevronDown,
  ClipboardList,
  LayoutDashboard,
  Megaphone,
  Menu,
  ShieldCheck,
  UsersRound,
  Wallet,
} from "lucide-react";
import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";

import { useAuth } from "../hooks/useAuth";
import LogoutButton from "../components/auth/LogoutButton";
import { BrandMark } from "../components/ui";
import { useManagedVenues } from "../hooks/useManagedVenues";
import { androidClient } from "../mobile/platform";
import { ThemeButton } from "../mobile/theme";
import "./androidManager.css";


const managerLinks = [
  ["نمای کلی", "/manager", LayoutDashboard, "view"],
  ["سالن من", "/manager/venue", Building2, "settings"],
  ["زمین‌ها", "/manager/courts", UsersRound, "court"],
  ["زمان‌بندی", "/manager/schedules", CalendarDays, "schedule"],
  ["رزروها", "/manager/bookings", ClipboardList, "booking"],
  ["تقویم", "/manager/calendar", CalendarDays, "booking"],
  ["مشتریان", "/manager/customers", UsersRound, "view"],
  ["مالی", "/manager/finance", Wallet, "payment"],
  ["گزارش‌ها", "/manager/reports", BarChart3, "report"],
  ["اعلامیه‌ها", "/manager/announcements", Megaphone, "announcement"],
  ["کارکنان", "/manager/staff", ShieldCheck, "staff"],
];

const adminLinks = [
  ["نمای پلتفرم", "/admin", ShieldCheck],
  ["سالن‌ها", "/admin#venues", Building2],
  ["کاربران", "/admin#users", UsersRound],
  ["گزارش‌ها", "/admin#reporting", BarChart3],
];

function navigationTitle(area, pathname) {
  if (area === "admin") return "مدیریت پلتفرم";
  if (pathname.includes("schedules")) return "برنامهٔ زمین‌ها";
  if (pathname.includes("bookings")) return "مدیریت رزروها";
  return "مدیریت سالن";
}

export default function DashboardLayout({ area = "manager" }) {
  const { user } = useAuth();
  const venuesQuery = useManagedVenues(area === "manager");
  const scopeStatus = venuesQuery.error?.response?.status;
  const refused = scopeStatus === 401 || scopeStatus === 403;
  const managerBlocked = area === "manager" && (venuesQuery.data === undefined || refused);
  const location = useLocation();
  const links = area === "admin" ? adminLinks : managerLinks.filter(([, , , capability]) => capability === "view" || (!managerBlocked && venuesQuery.data?.some((venue) => capability === "payment" ? (venue.access?.payment || venue.access?.finance_view) : venue.access?.[capability])));
  const [menuOpen, setMenuOpen] = useState(false);
  const title = navigationTitle(area, location.pathname);
  const initials = user?.username?.slice(0, 2).toUpperCase() || "FH";

  const dashboard = managerBlocked ? (
    venuesQuery.isError ? <section className="dashboard-card">
      <p role="alert" className="form-error">{refused
        ? "دسترسی به فهرست سالن‌های مدیریتی تأیید نشد."
        : "فهرست سالن‌های مدیریتی بارگیری نشد. اتصال اینترنت را بررسی کن."}</p>
      <button type="button" className="button button-outline" disabled={venuesQuery.isFetching}
        onClick={() => void venuesQuery.refetch()}>دریافت دوبارهٔ سالن‌ها</button>
    </section> : <p role="status" className="loading-copy">در حال دریافت سالن‌های مدیریتی…</p>
  ) : <Outlet />;

  if (androidClient && area === "manager") {
    return (
      <div className="dashboard-shell android-manager" dir="rtl">
        <section className="dashboard-content">
          <header className="dashboard-topbar">
            <div><p className="eyebrow">داشبورد سالن</p><h1>{title}</h1></div>
            <div className="dashboard-account-actions"><ThemeButton /><LogoutButton /></div>
          </header>
          <div className="android-manager-actions">
            <button type="button" className="button button-outline" aria-controls="android-manager-nav"
              aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>
              <Menu aria-hidden="true" size={18} /> بخش‌های مدیریت
            </button>
            <NavLink className="button button-outline" to="/">نمای مشتری</NavLink>
          </div>
          <nav id="android-manager-nav" hidden={!menuOpen} aria-label="بخش‌های مدیریت سالن">
            {links.map(([label, href, Icon]) => (
              <NavLink key={href} to={href} end={href === "/manager"} onClick={() => setMenuOpen(false)}>
                <Icon size={18} aria-hidden="true" /><span>{label}</span>
              </NavLink>
            ))}
          </nav>
          <main className="dashboard-page">{dashboard}</main>
        </section>
      </div>
    );
  }

  return (
    <div className="dashboard-shell" dir="rtl">
      <aside className="dashboard-sidebar">
        <NavLink to="/" className="dashboard-brand">
          <BrandMark />
        </NavLink>
        <p className="sidebar-label">
          {area === "admin" ? "مدیریت پلتفرم" : "مدیریت سالن"}
        </p>
        <nav>
          {links.map(([label, href, Icon]) => (
            <NavLink
              key={href}
              to={href}
              end={href === "/manager" || href === "/admin"}
            >
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <span>{user?.email}</span>
          <NavLink to="/">بازگشت به سایت عمومی</NavLink>
        </div>
      </aside>

      <section className="dashboard-content">
        <header className="dashboard-topbar">
          <div>
            <p className="eyebrow">
              {area === "admin" ? "مدیر کل" : "مدیر سالن"}
            </p>
            <h1>{title}</h1>
          </div>
          <div className="dashboard-account-actions"><LogoutButton /><NavLink
            className="profile-button"
            to="/account"
            aria-label="تنظیمات حساب"
          >
            {initials} <ChevronDown size={15} />
          </NavLink></div>
        </header>
        <div className="dashboard-page">
          {dashboard}
        </div>
      </section>

      <nav className="mobile-dashboard-nav">
        {links.map(([label, href, Icon]) => (
          <NavLink
            key={href}
            to={href}
            end={href === "/manager" || href === "/admin"}
          >
            <Icon size={18} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
