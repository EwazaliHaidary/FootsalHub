import { ArrowDownLeft, CalendarDays, ChevronRight, House, MapPin, Search, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { BrandMark } from "../components/ui";
import { useAuth } from "../hooks/useAuth";
import { demoClient } from "./platform";

export default function MobileLayout() {
  const { user, logout } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [exitFailed, setExitFailed] = useState(false);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  const parent = pathname.startsWith("/book/") || pathname.startsWith("/venues/") ? "/venues"
    : pathname.startsWith("/account/bookings/") ? "/account/bookings" : "/";
  const topLevel = ["/", "/venues", "/account", "/account/bookings"].includes(pathname);
  return <div className="mobile-client" dir="rtl">
    <header className="app-top">
      {topLevel ? <Link to="/" aria-label="صفحهٔ اصلی"><BrandMark /></Link>
        : <button type="button" className="app-back" onClick={() => navigate(parent)}><ChevronRight size={20} /> بازگشت</button>}
      <span className="app-tag"><i /> {demoClient ? "نسخهٔ نمایشی" : "رزرو فوتسال"}</span>
    </header>
    {demoClient && <p className="app-demo" role="note">سالون‌ها و رزروها ساختگی‌اند. معلومات واقعی وارد نکنید.</p>}
    <main key={pathname} className="app-main"><Outlet />
      {!demoClient && user && pathname === "/account" && <div className="app-settings">
        <Link className="button button-outline" to="/account/settings">تنظیمات حساب</Link>
        <button type="button" className="button button-outline" disabled={signingOut} onClick={async () => {
          setSigningOut(true);
          setExitFailed(false);
          try { await logout(); navigate("/", { replace: true }); }
          catch { setExitFailed(true); }
          finally { setSigningOut(false); }
        }}>{signingOut ? "در حال خروج…" : "خروج از حساب"}</button>
        {exitFailed && <p className="form-error" role="alert">خروج از حساب انجام نشد. اتصال را بررسی کنید و دوباره کوشش کنید.</p>}
      </div>}
    </main>
    <nav className="app-tabs" aria-label="منوی اپ">
      {[[House, "/", "خانه", true], [Search, "/venues", "سالون‌ها", false],
        [CalendarDays, "/account/bookings", "رزروهای من", false],
        [UserRound, user ? "/account" : "/login", "حساب من", true]].map(([Icon, to, label, end]) =>
        <NavLink key={label} end={end} to={to}><Icon size={23} aria-hidden="true" /><span>{label}</span></NavLink>)}
    </nav>
  </div>;
}

export function MobileHome() {
  const navigate = useNavigate();
  return <div className="app-home">
    <section className="app-hero" style={{ "--app-hero": `url(${import.meta.env.BASE_URL}futsal-hero.webp)` }}>
      <div className="app-hero-copy">
        <p>زمین آماده است. تیم‌تان چطور؟</p>
        <h1>بازی بعدی‌تان<br /><em>از اینجا شروع می‌شود.</em></h1>
        <Link className="app-primary" to="/venues">پیدا کردن سالون <ArrowDownLeft size={21} aria-hidden="true" /></Link>
      </div>
    </section>
    <form className="app-search" onSubmit={(event) => {
      event.preventDefault();
      const name = new FormData(event.currentTarget).get("q")?.trim();
      navigate(name ? `/venues?${new URLSearchParams({ q: name })}` : "/venues");
    }}>
      <Search size={21} aria-hidden="true" />
      <input name="q" aria-label="نام سالون یا شهر" placeholder="نام سالون یا شهر" type="search" />
      <button type="submit">جست‌وجو</button>
    </form>
    <section className="app-nearby" aria-label="جست‌وجو بر اساس ولایت">
      <p className="eyebrow">موقعیت</p><h2>کجا بازی می‌کنید؟</h2>
      <div>{["کابل", "پروان", "هرات", "بلخ"].map((province) =>
        <Link key={province} to={`/venues?${new URLSearchParams({ province })}`}><MapPin size={17} aria-hidden="true" />{province}</Link>)}</div>
    </section>
  </div>;
}
