import { Menu, X } from "lucide-react";
import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { BrandMark } from "../components/ui";
import { useAuth } from "../hooks/useAuth";

const links = [["صفحه اصلی", "/"], ["سالن‌های فوتسال", "/venues"], ["چگونه کار می‌کند؟", "/how-it-works"], ["درباره ما", "/about"]];

export default function PublicLayout() {
  const [isOpen, setIsOpen] = useState(false);
  const { user } = useAuth();
  const managerDestination = user?.is_superuser ? "/admin" : "/manager";
  return <div className="public-shell" dir="rtl">
    <header className="public-header">
      <NavLink to="/" onClick={() => setIsOpen(false)}><BrandMark /></NavLink>
      <nav className={isOpen ? "public-nav open" : "public-nav"} aria-label="فهرست اصلی">
        {links.map(([label, href]) => <NavLink key={href} to={href} onClick={() => setIsOpen(false)}>{label}</NavLink>)}
        <NavLink className="mobile-manager-link" to={user?.can_manage_venues || user?.is_superuser ? managerDestination : "/login"} onClick={() => setIsOpen(false)}>ورود مدیران</NavLink>
      </nav>
      <div className="header-actions"><NavLink className="text-button" to={user?.can_manage_venues || user?.is_superuser ? managerDestination : "/login"}>ورود مدیران</NavLink><NavLink className="button button-primary" to="/venues">رزرو زمین</NavLink></div>
      <button type="button" className="mobile-menu-button" aria-label={isOpen ? "بستن فهرست" : "باز کردن فهرست"} aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>{isOpen ? <X /> : <Menu />}</button>
    </header>
    <main><Outlet /></main>
    <footer className="site-footer"><div><BrandMark /><p>زمین بازی‌تان را آسان و سریع رزرو کنید.</p></div><div className="footer-links"><NavLink to="/venues">سالن‌ها</NavLink><NavLink to="/how-it-works">راهنما</NavLink><NavLink to="/contact">تماس</NavLink><NavLink to="/login">ورود مدیران</NavLink></div><small>© {new Date().getFullYear()} فوتسال هاب</small></footer>
  </div>;
}
