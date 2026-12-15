import { CalendarDays, House, Search, UserRound } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { Link } from "react-router-dom";

const inSection = (path, root) => path === root || path.startsWith(`${root}/`);
const tabFor = (path) => {
  if (inSection(path, "/account/bookings") || path === "/booking-confirmed") return 2;
  if (inSection(path, "/account") || path === "/login" || path === "/register") return 3;
  if (inSection(path, "/venues") || path.startsWith("/book/")) return 1;
  return 0;
};

export default function FootballTabs({ pathname, user }) {
  const nav = useRef(null);
  const ball = useRef(null);
  const animation = useRef(null);
  const prior = useRef(null);
  const path = pathname.toLowerCase().replace(/\/+$/, "") || "/";
  const active = tabFor(path);

  useLayoutEffect(() => {
    const dot = ball.current;
    const dock = nav.current;
    const target = dock.children[active];
    const place = (animate) => {
      const dockRect = dock.getBoundingClientRect();
      const tabRect = target.getBoundingClientRect();
      if (!dockRect.width || !tabRect.width) return;
      const left = tabRect.left - dockRect.left + tabRect.width / 2 - dot.offsetWidth / 2;
      const old = prior.current;
      const from = old == null ? left : dot.getBoundingClientRect().left - dockRect.left;
      animation.current?.cancel();
      animation.current = null;
      dot.style.left = `${left}px`;
      dot.style.visibility = "visible";
      prior.current = left;
      const dx = from - left;
      if (!animate || Math.abs(dx) < 2 || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || !dot.animate) return;
      const spin = Math.sign(-dx);
      animation.current = dot.animate([
        { offset: 0, transform: `translate(${dx}px,0) rotate(0deg)`, easing: "ease-out" },
        { offset: .24, transform: `translate(${dx * .63}px,-43px) rotate(${spin * 120}deg)`, easing: "ease-in" },
        { offset: .48, transform: `translate(${dx * .20}px,0) rotate(${spin * 240}deg) scale(1.13,.84)`, easing: "ease-out" },
        { offset: .60, transform: `translate(${dx * .10}px,-18px) rotate(${spin * 295}deg)`, easing: "ease-in" },
        { offset: .73, transform: `translate(${dx * .04}px,0) rotate(${spin * 340}deg) scale(1.1,.9)`, easing: "ease-out" },
        { offset: .83, transform: `translate(0,-8px) rotate(${spin * 360}deg)`, easing: "ease-in" },
        { offset: .95, transform: "translate(0,0) scale(1.06,.94)" },
        { offset: 1, transform: "none" },
      ], { duration: 770 });
    };
    place(true);
    let measuredWidth = dock.getBoundingClientRect().width;
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => {
      const width = dock.getBoundingClientRect().width;
      if (width === measuredWidth) return;
      measuredWidth = width;
      // A rotation invalidates the in-flight coordinates. Re-center now;
      // the next navigation still gets its normal bounce.
      place(false);
    }) : null;
    observer?.observe(dock);
    return () => observer?.disconnect();
  }, [active]);

  useLayoutEffect(() => () => animation.current?.cancel(), []);

  const items = [[House, "/", "خانه"], [Search, "/venues", "سالون‌ها"],
    [CalendarDays, "/account/bookings", "رزروهای من"],
    [UserRound, user ? "/account" : "/login", "حساب من"]];
  return <nav ref={nav} className="app-tabs" aria-label="منوی اپ">
    {items.map(([Icon, to, label], index) =>
      <Link key={label} to={to} className={index === active ? "selected-tab" : undefined}
        aria-current={index === active ? (path === to ? "page" : "location") : undefined}>
        <Icon size={22} aria-hidden="true" /><span>{label}</span>
      </Link>)}
    <span ref={ball} className="app-tab-ball" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="18" height="18">
        <circle cx="12" cy="12" r="10" fill="#f4ffe0" stroke="#13382a" strokeWidth="1.3"/>
        <path d="m12 7 4.5 3.3-1.7 5.2H9.2l-1.7-5.2Z M12 2v5m4.5 3.3 4.3-1.5m-6 6.7 2.7 4m-8.3-4-2.8 4m1.1-9.2L3.2 8.8" fill="#13382a" stroke="#13382a" strokeWidth="1.2"/>
      </svg>
    </span>
  </nav>;
}
