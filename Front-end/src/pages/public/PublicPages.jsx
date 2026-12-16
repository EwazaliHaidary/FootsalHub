import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Clock3, MapPin, Phone, Search } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { EmptyState, SectionHeading } from "../../components/ui";
import { venueService } from "../../services/venueService";

function VenueCard({ venue }) {
  const place = [venue.district, venue.city, venue.province].filter(Boolean).join("، ");
  return <article className="venue-card">
    <div className="venue-image">
      {venue.image ? <img src={venue.image} alt={venue.name} loading="lazy" /> : <div className="venue-image-placeholder" aria-label="تصویر سالن موجود نیست">فوتسال هاب</div>}
    </div>
    <div className="venue-card-body">
      <h3>{venue.name}</h3>
      <p className="venue-place"><MapPin size={16} /> {place || venue.address}</p>
      <p className="venue-description">{venue.description || venue.address}</p>
      <p className="venue-address">{venue.address}</p>
      <div className="venue-card-footer">
        <span><Phone size={14} /> {venue.phone}</span>
        <Link className="text-link" to={`/venues/${venue.slug}`}>مشاهده زمان‌های خالی <ArrowLeft size={16} /></Link>
      </div>
    </div>
  </article>;
}

function VenueResults({ venues, loading, error, retrying, onRetry, limit }) {
  if (loading) return <div className="venue-grid" aria-label="در حال بارگذاری سالن‌ها">{[1, 2, 3].map((key) => <div key={key} className="venue-skeleton" />)}</div>;
  if (error) return <div role="alert">
    <EmptyState title="دریافت سالن‌ها ممکن نشد" copy="اتصال خود را بررسی کنید و دوباره تلاش کنید." />
    <button type="button" className="button button-outline" disabled={retrying} onClick={onRetry}>
      {retrying ? "در حال دریافت…" : "تلاش دوباره"}
    </button>
  </div>;
  if (!venues.length) return <EmptyState title="سالنی پیدا نشد" copy="موقعیت یا نام دیگری را امتحان کنید." />;
  return <div className="venue-grid">{venues.slice(0, limit).map((venue) => <VenueCard key={venue.id} venue={venue} />)}</div>;
}

export function HomePage() {
  const navigate = useNavigate();
  const { data: venues = [], isLoading, isError, isFetching, refetch } = useQuery({ networkMode: "always", retry: false, queryKey: ["featured-venues"], queryFn: () => venueService.getAll() });
  const { data: locations = [] } = useQuery({ queryKey: ["venue-locations"], queryFn: venueService.locations });
  const cities = [...new Set(locations.map((item) => item.city).filter(Boolean))];
  const submitSearch = (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const query = form.get("query")?.trim();
    const city = form.get("city");
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (city) params.set("city", city);
    navigate(params.size ? `/venues?${params}` : "/venues");
  };
  return <>
    <section className="hero-section">
      <div className="hero-copy">
        <p className="eyebrow light">فوتسال هاب · رزرو آسان زمین</p>
        <h1>زمین فوتسال موردنظر خود را <em>پیدا کنید</em></h1>
        <p>سالن‌های نزدیک خود را ببینید، زمان خالی را انتخاب کنید و با حساب خود رزرو نمایید.</p>
        <form className="hero-search" onSubmit={submitSearch} role="search">
          <Search size={20} />
          <input name="query" aria-label="نام سالن یا شهر" placeholder="نام سالن یا شهر را بنویسید" />
          <label className="sr-only" htmlFor="hero-city">موقعیت خود را انتخاب کنید</label>
          <select id="hero-city" name="city" defaultValue="" aria-label="موقعیت خود را انتخاب کنید"><option value="">همه شهرها</option>{cities.map((city) => <option key={city} value={city}>{city}</option>)}</select>
          <button className="button button-primary" type="submit">جست‌وجوی سالن‌ها <ArrowLeft size={17} /></button>
        </form>
        <div className="hero-proof"><span><strong>۹۰ دقیقه بازی</strong> زمان‌های روشن و مشخص</span><span><strong>یک حساب برای همهٔ رزروها</strong> تاریخچه در وب و اندروید</span></div>
      </div>
      <div className="hero-visual"><img src="/futsal-hero.webp" alt="زمین فوتسال" /></div>
    </section>
    <section className="section section-soft">
      <SectionHeading eyebrow="سالن‌های فوتسال" title="همین حالا زمان بازی خود را رزرو کنید" copy="سالن‌های فعال را بررسی کنید و زمان مناسب خود را بیابید." action={<Link className="text-link" to="/venues">مشاهده همه سالن‌ها <ArrowLeft size={16} /></Link>} />
      <VenueResults venues={venues} loading={isLoading} error={isError} retrying={isFetching} onRetry={() => refetch({ cancelRefetch: false })} limit={3} />
    </section>
    <section className="section how-section">
      <div className="how-intro"><p className="eyebrow">چگونه کار می‌کند؟</p><h2>از پیدا کردن زمین تا آغاز بازی</h2><p>همه چیز در سه گام ساده انجام می‌شود.</p><Link className="button button-dark" to="/venues">پیدا کردن سالن <ArrowLeft size={17} /></Link></div>
      <div className="steps-list">
        {[["۰۱", "موقعیت خود را انتخاب کنید", "استان، شهر یا ساحهٔ دلخواه را انتخاب کنید.", MapPin], ["۰۲", "زمان خالی را ببینید", "زمین و تاریخ را انتخاب کنید و زمان‌های ۹۰ دقیقه‌ای را بررسی نمایید.", Clock3], ["۰۳", "رزرو را ثبت کنید", "وارد حساب شوید، معلومات تماس را بررسی کنید و تأیید رزرو را بگیرید.", Phone]].map(([number, title, copy, Icon]) => <div className="step-card" key={number}><span>{number}</span><Icon size={24} /><h3>{title}</h3><p>{copy}</p></div>)}
      </div>
    </section>
  </>;
}

export function ExploreVenuesPage() {
  const [params, setParams] = useSearchParams();
  const filters = { search: params.get("q") || "", province: params.get("province") || "", city: params.get("city") || "", district: params.get("district") || "" };
  const { data: venues = [], isLoading, isError, isFetching, refetch } = useQuery({ networkMode: "always", retry: false, queryKey: ["venues", filters.search, filters.province, filters.city, filters.district], queryFn: () => venueService.getAll(Object.fromEntries(Object.entries(filters).filter(([, value]) => value))) });
  const { data: locations = [] } = useQuery({ queryKey: ["venue-locations"], queryFn: venueService.locations });
  const options = (field, matching) => [...new Set(locations.filter(matching).map((item) => item[field]).filter(Boolean))];
  const setFilter = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    if (key === "province") { next.delete("city"); next.delete("district"); }
    if (key === "city") next.delete("district");
    setParams(next);
  };
  return <div className="page-shell">
    <section className="page-hero"><p className="eyebrow">جست‌وجوی سالن‌ها</p><h1>زمین مناسب بازی خود را پیدا کنید</h1><p>موقعیت خود را انتخاب کنید و سالن‌های فعال را ببینید.</p></section>
    <div className="listing-toolbar">
      <label className="search-control"><Search size={18} /><input value={filters.search} onChange={(event) => setFilter("q", event.target.value)} placeholder="نام سالن یا شهر" aria-label="جست‌وجوی نام سالن" /></label>
      <label className="select-control"><span>استان</span><select value={filters.province} onChange={(event) => setFilter("province", event.target.value)}><option value="">همه استان‌ها</option>{options("province", () => true).map((value) => <option key={value}>{value}</option>)}</select></label>
      <label className="select-control"><span>شهر</span><select value={filters.city} onChange={(event) => setFilter("city", event.target.value)}><option value="">همه شهرها</option>{options("city", (item) => !filters.province || item.province === filters.province).map((value) => <option key={value}>{value}</option>)}</select></label>
      <label className="select-control"><span>ساحه</span><select value={filters.district} onChange={(event) => setFilter("district", event.target.value)}><option value="">همه ساحه‌ها</option>{options("district", (item) => (!filters.province || item.province === filters.province) && (!filters.city || item.city === filters.city)).map((value) => <option key={value}>{value}</option>)}</select></label>
    </div>
    <div className="listing-meta"><span aria-live="polite">{!isLoading && !isError ? `${venues.length.toLocaleString("fa-AF")} سالن پیدا شد` : ""}</span><button type="button" className="text-link clear-filters" onClick={() => setParams({})}>پاک کردن فیلترها</button></div>
    <VenueResults venues={venues} loading={isLoading} error={isError} retrying={isFetching} onRetry={() => refetch({ cancelRefetch: false })} />
  </div>;
}

export function InfoPage({ type }) {
  const content = {
    "how-it-works": ["چگونه رزرو کنیم؟", "سالن و زمین را انتخاب کنید، زمان خالی را ببینید. برای ثبت رزرو وارد حساب شوید یا حساب تازه بسازید."],
    about: ["درباره فوتسال هاب", "فوتسال هاب یافتن و رزرو زمین فوتسال را برای همه آسان می‌سازد."],
    contact: ["تماس با ما", "برای پرسش دربارهٔ یک سالن، شماره تماس آن را در صفحهٔ سالن ببینید."],
  };
  const [title, copy] = content[type];
  return <section className="info-page"><h1>{title}</h1><p>{copy}</p><Link className="button button-primary" to="/venues">مشاهده سالن‌ها</Link></section>;
}
