import { BarChart3, Building2, CalendarDays, ChevronDown, ClipboardList, LayoutDashboard, ShieldCheck, UsersRound } from "lucide-react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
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

export default function DashboardLayout({ area = "manager" }) {
  const location = useLocation();
  const links = area === "admin" ? adminLinks : managerLinks;
  const title = area === "admin" ? "Platform control" : "Venue workspace";
  return (
    <div className="dashboard-shell">
      <aside className="dashboard-sidebar">
        <NavLink to="/" className="dashboard-brand"><BrandMark /></NavLink>
        <p className="sidebar-label">{title}</p>
        <nav>{links.map(([label, href, Icon]) => <NavLink key={href} to={href} end={href === "/manager" || href === "/admin"}><Icon size={18} />{label}</NavLink>)}</nav>
        <div className="sidebar-bottom"><span className="demo-chip">Prototype workspace</span><NavLink to="/">← View public site</NavLink></div>
      </aside>
      <section className="dashboard-content">
        <header className="dashboard-topbar"><div><p className="eyebrow">{area === "admin" ? "Super admin" : "Venue manager"}</p><h1>{location.pathname.includes("schedules") ? "Court schedules" : title}</h1></div><button className="profile-button" aria-label="Open profile menu">FA <ChevronDown size={15} /></button></header>
        <div className="dashboard-page"><Outlet /></div>
      </section>
      <nav className="mobile-dashboard-nav">{links.map(([label, href, Icon]) => <NavLink key={href} to={href} end={href === "/manager" || href === "/admin"}><Icon size={18} /><span>{label}</span></NavLink>)}</nav>
    </div>
  );
}
