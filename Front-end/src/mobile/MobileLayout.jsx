import { ArrowDownLeft, ChevronRight, MapPin, Search } from "lucide-react";
import { Suspense, useEffect, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { BrandMark } from "../components/ui";
import { useAuth } from "../hooks/useAuth";
import { canUseAndroidManager, demoClient } from "./platform";
import FootballTabs from "./FootballTabs";
import AndroidServerButton from "./AndroidServerButton";
import { ThemeButton } from "./theme";

export default function MobileLayout() {
  const { user, logout } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [exitFailed, setExitFailed] = useState(false);
  const { pathname, state } = useLocation();
  const navigate = useNavigate();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  const historyPage = Number.isSafeInteger(state?.historyPage) && state.historyPage > 1 ? `?page=${state.historyPage}` : "";
  const parent = pathname.startsWith("/book/") || pathname.startsWith("/venues/") ? "/venues"
    : pathname.startsWith("/account/bookings/") ? `/account/bookings${historyPage}` : "/";
  const topLevel = ["/", "/venues", "/account", "/account/bookings"].includes(pathname);
  return <div className="mobile-client" dir="rtl">
    <header className="app-top">
      {topLevel ? <Link to="/" aria-label="صفحهٔ اصلی"><BrandMark /></Link>
        : <button type="button" className="app-back" onClick={() => navigate(parent)}><ChevronRight size={20} /> بازگشت</button>}
      <div className="app-top-end"><span className="app-tag"><i /> {demoClient ? "نمایشی" : "رزرو فوتسال"}</span><AndroidServerButton /><ThemeButton /></div>
    </header>
    {demoClient && <p className="app-demo" role="note">سالون‌ها و رزروها ساختگی‌اند. معلومات واقعی وارد نکنید.</p>}
    <main key={pathname} className="app-main">
      <Suspense fallback={<div className="route-loading">در حال بارگذاری…</div>}><Outlet /></Suspense>
      {user && pathname === "/account" && <div className="app-settings">
        {canUseAndroidManager(user) && <Link className="button button-primary" to="/manager">داشبورد سالن</Link>}
        {!demoClient && <Link className="button button-outline" to="/account/settings">تنظیمات حساب</Link>}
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
    <FootballTabs pathname={pathname} user={user} />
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
    {demoClient && <Link className="button button-outline" to="/demo-finance">باز کردن نمونهٔ مالی سالون</Link>}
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
