import {
  BarChart3,
  Building2,
  CalendarDays,
  ChevronDown,
  ClipboardList,
  LayoutDashboard,
  Megaphone,
  ShieldCheck,
  UsersRound,
  Wallet,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { NavLink, Outlet, useLocation } from "react-router-dom";

import { useAuth } from "../hooks/useAuth";
import LogoutButton from "../components/auth/LogoutButton";
import { BrandMark } from "../components/ui";
import { venueService } from "../services/venueService";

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
  const venuesQuery = useQuery({ queryKey: ["managed-venues"], queryFn: venueService.managed, enabled: area === "manager" });
  const location = useLocation();
  const links = area === "admin" ? adminLinks : managerLinks.filter(([, , , capability]) => capability === "view" || venuesQuery.data?.some((venue) => capability === "payment" ? (venue.access?.payment || venue.access?.finance_view) : venue.access?.[capability]));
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
          <div className="dashboard-account-actions"><LogoutButton /><NavLink
            className="profile-button"
            to="/account"
            aria-label="تنظیمات حساب"
          >
            {initials} <ChevronDown size={15} />
          </NavLink></div>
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
