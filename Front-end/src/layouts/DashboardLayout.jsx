import {
  BarChart3,
  Building2,
  CalendarDays,
  ChevronDown,
  ClipboardList,
  LayoutDashboard,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { NavLink, Outlet, useLocation } from "react-router-dom";

import { useAuth } from "../hooks/useAuth";
import { BrandMark } from "../components/ui";

const managerLinks = [
  ["نمای کلی", "/manager", LayoutDashboard],
  ["سالن من", "/manager/venue", Building2],
  ["زمین‌ها", "/manager/courts", UsersRound],
  ["زمان‌بندی", "/manager/schedules", CalendarDays],
  ["رزروها", "/manager/bookings", ClipboardList],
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
  const location = useLocation();
  const links = area === "admin" ? adminLinks : managerLinks;
  const title = navigationTitle(area, location.pathname);
  const initials = user?.username?.slice(0, 2).toUpperCase() || "FH";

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
          <NavLink
            className="profile-button"
            to="/account"
            aria-label="تنظیمات حساب"
          >
            {initials} <ChevronDown size={15} />
          </NavLink>
        </header>
        <div className="dashboard-page">
          <Outlet />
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
