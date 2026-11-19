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
  ["Overview", "/manager", LayoutDashboard],
  ["My venue", "/manager/venue", Building2],
  ["Courts", "/manager/courts", UsersRound],
  ["Schedules", "/manager/schedules", CalendarDays],
  ["Bookings", "/manager/bookings", ClipboardList],
];

const adminLinks = [
  ["Platform overview", "/admin", ShieldCheck],
  ["Venues", "/admin#venues", Building2],
  ["Users", "/admin#users", UsersRound],
  ["Reporting", "/admin#reporting", BarChart3],
];

function navigationTitle(area, pathname) {
  if (area === "admin") return "Platform control";
  if (pathname.includes("schedules")) return "Court schedules";
  if (pathname.includes("bookings")) return "Booking management";
  return "Venue workspace";
}

export default function DashboardLayout({ area = "manager" }) {
  const { user } = useAuth();
  const location = useLocation();
  const links = area === "admin" ? adminLinks : managerLinks;
  const title = navigationTitle(area, location.pathname);
  const initials = user?.username?.slice(0, 2).toUpperCase() || "FH";

  return (
    <div className="dashboard-shell">
      <aside className="dashboard-sidebar">
        <NavLink to="/" className="dashboard-brand">
          <BrandMark />
        </NavLink>
        <p className="sidebar-label">
          {area === "admin" ? "Platform control" : "Venue workspace"}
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
          <NavLink to="/">← View public site</NavLink>
        </div>
      </aside>

      <section className="dashboard-content">
        <header className="dashboard-topbar">
          <div>
            <p className="eyebrow">
              {area === "admin" ? "Super admin" : "Venue manager"}
            </p>
            <h1>{title}</h1>
          </div>
          <NavLink
            className="profile-button"
            to="/account"
            aria-label="Profile settings"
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
