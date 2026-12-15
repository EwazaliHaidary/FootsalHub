import { Menu, X } from "lucide-react";
import { Suspense, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { BrandMark } from "../components/ui";
import LogoutButton from "../components/auth/LogoutButton";
import { useAuth } from "../hooks/useAuth";
import FootballTabs from "../mobile/FootballTabs";
import "./webFootballTabs.css";

const links = [["صفحه اصلی", "/"], ["سالن‌های فوتسال", "/venues"], ["چگونه کار می‌کند؟", "/how-it-works"], ["درباره ما", "/about"]];

export default function PublicLayout() {
  const [isOpen, setIsOpen] = useState(false);
  const { user } = useAuth();
  const { pathname } = useLocation();
  const canManage = user?.can_manage_venues || user?.is_superuser;
  const destination = canManage ? (user.is_superuser ? "/admin" : "/manager") : (user ? "/account" : "/login");
  const accountLabel = canManage ? "مدیریت سالون" : (user ? "حساب من" : "ورود به حساب");
  return <div className="public-shell" dir="rtl">
    <header className="public-header">
      <NavLink to="/" onClick={() => setIsOpen(false)}><BrandMark /></NavLink>
      <nav className={isOpen ? "public-nav open" : "public-nav"} aria-label="فهرست اصلی">
        {links.map(([label, href]) => <NavLink key={href} to={href} onClick={() => setIsOpen(false)}>{label}</NavLink>)}
        <NavLink className="mobile-manager-link" to={destination} onClick={() => setIsOpen(false)}>{accountLabel}</NavLink>
      </nav>
      <div className="header-actions"><NavLink className="text-button" to={destination}>{accountLabel}</NavLink><NavLink className="button button-primary" to="/venues">رزرو زمین</NavLink></div>
      <button type="button" className="mobile-menu-button" aria-label={isOpen ? "بستن فهرست" : "باز کردن فهرست"} aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>{isOpen ? <X /> : <Menu />}</button>
    </header>
    {user && (pathname === "/account" || pathname.startsWith("/account/")) && <div className="page-shell"><LogoutButton /></div>}
    <main><Suspense fallback={<div className="route-loading">در حال بارگذاری فوتسال هاب…</div>}><Outlet /></Suspense></main>
    <footer className="site-footer"><div><BrandMark /><p>زمین بازی‌تان را آسان و سریع رزرو کنید.</p></div><div className="footer-links"><NavLink to="/venues">سالن‌ها</NavLink><NavLink to="/how-it-works">راهنما</NavLink><NavLink to="/contact">تماس</NavLink><NavLink to={user ? "/account" : "/login"}>{user ? "حساب من" : "ورود به حساب"}</NavLink></div><small>© {new Date().getFullYear()} فوتسال هاب</small></footer>
    <div className="web-football-dock"><FootballTabs pathname={pathname} user={user} /></div>
  </div>;
}
