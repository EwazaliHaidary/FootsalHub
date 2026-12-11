import { AxiosError } from "axios";

export const demoGuest = { customer_name: "بازیکن آزمایشی", customer_phone: "0700000000" };
const account = { id: 1, username: "demo", first_name: "بازیکن آزمایشی" };
const venues = [["kabuli", "سالون نمونهٔ کابل", "کابل", "شهر نو"], ["parwan", "سالون نمونهٔ پروان", "پروان", "چاریکار"], ["herat", "سالون نمونهٔ هرات", "هرات", "مرکز شهر"]]
  .map(([slug, name, province, city], index) => ({ id: index + 1, slug, name, province, city, district: "",
    address: "آدرس نمونه", phone_number: "", description: "نمونهٔ نمایشی زمین سرپوشیده",
    is_active: true, image_url: `${import.meta.env.BASE_URL}futsal-hero.webp`,
    courts: [{ id: index + 1, name: "زمین شمارهٔ ۱", is_active: true, default_booking_duration: 90, price_90_minutes: "800.00" }] }));
const records = [];
const available = (court, date) => [8, 10, 12, 14, 16, 18, 20, 22].map((hour) => {
  const start_at = `${date}T${String(hour).padStart(2, "0")}:00:00+04:30`;
  const end_at = new Date(new Date(start_at).valueOf() + 5_400_000).toISOString();
  const status = records.some((booking) => booking.court === court && booking.start_at === start_at && booking.status !== "cancelled")
    ? "reserved" : new Date(start_at) <= new Date() ? "past" : "available";
  return { start_at, end_at, status, price: hour >= 18 ? "720.00" : "800.00", discount_percent: hour >= 18 ? 10 : 0 };
});

export async function demoAdapter(config) {
  const { method, url, params = {} } = config;
  const payload = typeof config.data === "string" ? JSON.parse(config.data) : config.data || {};
  const ok = (data) => ({ status: 200, statusText: "OK", data, headers: {}, config });
  const fail = (status, message) => { throw new AxiosError(message, undefined, config, undefined, { ...ok({error: {message}}), status }); };
  if (url === "/auth/me/") return ok({user: account});
  if (url === "/auth/csrf/" || url === "/auth/logout/") return ok({});
  if (url === "/venues/locations/") return ok({locations: venues.map(({province, city, district}) => ({province, city, district}))});
  if (url === "/venues/") return ok(venues.filter((venue) => Object.entries(params).every(([key, value]) =>
    key === "search" ? [venue.name, venue.city, venue.province].join(" ").includes(value) : venue[key] === value)));
  const venue = venues.find((item) => url === `/venues/${item.slug}/`);
  if (venue) return ok(venue);
  if (url.endsWith("/announcements/")) return ok({results: [], count: 0});
  if (url === "/bookings/availability/") return ok({slots: available(params.court_id, params.date)});
  if (url === "/bookings/summary/") {
    const upcoming = records.filter((booking) => ["pending", "confirmed"].includes(booking.status) && new Date(booking.start_at) > new Date())
      .sort((a, b) => new Date(a.start_at) - new Date(b.start_at));
    return ok({total: records.length, pending: 0, confirmed: records.filter((row) => row.status === "confirmed").length,
      upcoming_count: upcoming.length, upcoming: upcoming.slice(0, 5)});
  }
  if (url === "/bookings/" && method === "get") {
    const pageSize = 20;
    const page = Number(params.page || 1);
    const offset = (page - 1) * pageSize;
    if (page > 1 && offset >= records.length) return fail(404, "این صفحه موجود نیست.");
    const ordered = [...records].sort((a, b) => new Date(b.start_at) - new Date(a.start_at) || b.id - a.id);
    return ok({count: records.length, next: offset + pageSize < records.length ? `?page=${page + 1}` : null,
      previous: page > 1 ? `?page=${page - 1}` : null, results: ordered.slice(offset, offset + pageSize)});
  }
  if (url === "/bookings/" && method === "post") {
    const selected = venues.find((item) => item.id === payload.court_id);
    const slot = selected && available(selected.id, payload.start_at.slice(0, 10)).find((item) => item.start_at === payload.start_at);
    if (slot?.status !== "available") return fail(409, "این زمان دیگر آزاد نیست.");
    const id = records.length + 1;
    const booking = { id, reference: `DEMO-${String(id).padStart(4,"0")}`, court: selected.id, venue_name: selected.name,
      court_name: selected.courts[0].name, start_at: slot.start_at, end_at: slot.end_at,
      duration_minutes: 90, status: "confirmed", agreed_price: slot.price };
    records.push(booking);
    return ok(booking);
  }
  const match = url.match(/^\/bookings\/(\d+)\/(status\/)?$/);
  const booking = records.find((item) => item.id === Number(match?.[1]));
  if (booking && match[2] && payload.status === "cancelled") {
    booking.status = "cancelled";
    return ok({...booking});
  }
  if (booking) return ok({...booking});
  return fail(404, "این بخش در نسخهٔ نمایشی فعال نیست.");
}
