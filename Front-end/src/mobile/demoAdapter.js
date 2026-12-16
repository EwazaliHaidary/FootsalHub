import { AxiosError } from "axios";

import { normalizeAfghanMobile } from "../utils/afghanMobile";

import { readDemoStorage, writeDemoStorage } from "./demoStorage";

let account;
let revision;
let storageReady = false;
let signedIn = false;
let passwordSalt;
let passwordDigest;
export const hasDemoAccount = () => {
  try { loadStorage(); } catch { return false; }
  return Boolean(account);
};
const passwordProof = async (salt, password) => {
  const material = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"],
  );
  const proof = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: 100_000, hash: "SHA-256" }, material, 256,
  );
  return Array.from(new Uint8Array(proof)).join(",");
};
const DURATION_MINUTES = 90;
const venues = [["kabuli", "سالون نمونهٔ کابل", "کابل", "شهر نو"], ["parwan", "سالون نمونهٔ پروان", "پروان", "چاریکار"], ["herat", "سالون نمونهٔ هرات", "هرات", "مرکز شهر"]]
  .map(([slug, name, province, city], index) => ({ id: index + 1, slug, name, province, city, district: "",
    address: "آدرس نمونه", phone_number: "", description: "نمونهٔ نمایشی زمین سرپوشیده",
    is_active: true, image_url: null,
    courts: [{ id: index + 1, name: "زمین شمارهٔ ۱", is_active: true, default_booking_duration: DURATION_MINUTES, price_90_minutes: "500.00" }] }));
let records = [];
function loadStorage() {
  if (storageReady) return;
  const snapshot = readDemoStorage();
  if (snapshot.state) {
    account = snapshot.state.account;
    passwordSalt = Uint8Array.from(snapshot.state.salt);
    passwordDigest = snapshot.state.digest;
    records = snapshot.state.records;
  }
  revision = snapshot.revision;
  storageReady = true;
}
function persist(nextAccount, salt, digest, nextRecords) {
  revision = writeDemoStorage(revision, { account: nextAccount, salt: Array.from(salt), digest, records: nextRecords });
}
const MINUTES_PER_DAY = 24 * 60;
const OPEN_MINUTES = 6 * 60;
const CLOSE_MINUTES = MINUTES_PER_DAY + 2 * 60;
const ALTERNATE_RATE_START = 15 * 60;
// Repeat the same opening-anchored example schedule daily. After-midnight slots
// belong to the requested Kabul calendar date, as they do in the live API.
const startMinutes = Array.from(
  { length: Math.floor((CLOSE_MINUTES - OPEN_MINUTES) / DURATION_MINUTES) },
  (_, index) => (OPEN_MINUTES + index * DURATION_MINUTES) % MINUTES_PER_DAY,
).sort((a, b) => a - b);

const available = (court, date) => startMinutes.map((minutes) => {
  const time = [Math.floor(minutes / 60), minutes % 60]
    .map((part) => String(part).padStart(2, "0")).join(":");
  const start_at = `${date}T${time}:00+04:30`;
  const end_at = new Date(Date.parse(start_at) + DURATION_MINUTES * 60_000).toISOString();
  const status = records.some((booking) => booking.court === court && booking.start_at === start_at && booking.status !== "cancelled")
    ? "reserved" : new Date(start_at) <= new Date() ? "past" : "available";
  const price = minutes >= OPEN_MINUTES && minutes < ALTERNATE_RATE_START ? "500.00" : "800.00";
  return { start_at, end_at, status, price, discount_percent: 0 };
});

export async function demoAdapter(config) {
  const { method, url, params = {} } = config;
  const payload = typeof config.data === "string" ? JSON.parse(config.data) : config.data || {};
  const ok = (data) => ({ status: 200, statusText: "OK", data, headers: {}, config });
  const fail = (status, message) => { throw new AxiosError(message, undefined, config, undefined, { ...ok({error: {message}}), status }); };
  const storageError = () => fail(503, "ذخیرهٔ آفلاین در دسترس نیست؛ برنامه را بسته و دوباره باز کنید.");
  try { loadStorage(); } catch { return storageError(); }
  const unauthenticated = () => fail(401, "برای این کار وارد حساب آزمایشی شوید.");
  if (url === "/auth/csrf/") return ok({});
  if (url === "/auth/logout/") {
    signedIn = false;
    return ok({});
  }
  if (url === "/auth/register/") {
    if (account) return fail(400, "حساب آزمایشی از قبل ساخته شده است؛ وارد شوید.");
    const phone = normalizeAfghanMobile(payload.phone_number);
    const first = payload.first_name?.trim();
    const last = payload.last_name?.trim();
    if (!phone || !/\p{L}/u.test(first || "") || !/\p{L}/u.test(last || "")
        || typeof payload.password !== "string" || payload.password.length < 8
        || payload.password !== payload.password_confirm) {
      return fail(400, "نام، نام خانوادگی، شمارهٔ موبایل افغانستان و رمز معتبر وارد کنید.");
    }
    if (!globalThis.crypto?.subtle) return fail(400, "برای تست ثبت‌نام Android System WebView را به‌روز کنید.");
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const digest = await passwordProof(salt, payload.password);
    if (account) return fail(400, "حساب آزمایشی از قبل ساخته شده است؛ وارد شوید.");
    const nextAccount = { id: 1, username: "demo", first_name: first, last_name: last, phone_number: phone };
    try { persist(nextAccount, salt, digest, records); } catch { return storageError(); }
    passwordSalt = salt;
    passwordDigest = digest;
    account = nextAccount;
    signedIn = true;
    return ok({user: account});
  }
  if (url === "/auth/login/") {
    const valid = account && normalizeAfghanMobile(payload.identifier) === account.phone_number
      && typeof payload.password === "string" && await passwordProof(passwordSalt, payload.password) === passwordDigest;
    if (!valid) return fail(400, "شماره یا رمز آزمایشی درست نیست. نخست یک حساب آزمایشی بسازید.");
    signedIn = true;
    return ok({user: account});
  }
  if (url === "/auth/me/" || url === "/auth/token/refresh/") return signedIn ? ok({user: account}) : unauthenticated();
  if (url === "/auth/profile/") return signedIn && method === "get"
    ? ok({profile: account}) : fail(400, "این عملیات در حساب آزمایشی در دسترس نیست.");
  if (url === "/venues/locations/") return ok({locations: venues.map(({province, city, district}) => ({province, city, district}))});
  if (url === "/venues/") return ok(venues.filter((venue) => Object.entries(params).every(([key, value]) =>
    key === "search" ? [venue.name, venue.city, venue.province].join(" ").includes(value) : venue[key] === value)));
  const venue = venues.find((item) => url === `/venues/${item.slug}/`);
  if (venue) return ok(venue);
  if (url.endsWith("/announcements/")) return ok({results: [], count: 0});
  if (url === "/bookings/availability/") return ok({slots: available(params.court_id, params.date)});
  if (url.startsWith("/bookings/") && !signedIn) return unauthenticated();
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
    const slot = selected && available(selected.id, String(payload.start_at ?? "").slice(0, 10)).find((item) => item.start_at === payload.start_at);
    if (slot?.status !== "available") return fail(409, "این زمان دیگر آزاد نیست.");
    if (!normalizeAfghanMobile(payload.customer_phone) || !/\p{L}/u.test(payload.customer_name ?? "")) {
      return fail(400, "نام و شمارهٔ موبایل افغانستان معتبر وارد کنید.");
    }
    const id = records.length + 1;
    const booking = { id, reference: `DEMO-${String(id).padStart(4,"0")}`, court: selected.id, venue_name: selected.name,
      court_name: selected.courts[0].name, start_at: slot.start_at, end_at: slot.end_at,
      duration_minutes: DURATION_MINUTES, status: "confirmed", agreed_price: slot.price };
    const nextRecords = [...records, booking];
    try { persist(account, passwordSalt, passwordDigest, nextRecords); } catch { return storageError(); }
    records = nextRecords;
    return ok(booking);
  }
  const match = url.match(/^\/bookings\/(\d+)\/(status\/)?$/);
  const booking = records.find((item) => item.id === Number(match?.[1]));
  if (booking && match[2] && payload.status === "cancelled") {
    const cancelled = {...booking, status: "cancelled"};
    const nextRecords = records.map((item) => item.id === booking.id ? cancelled : item);
    try { persist(account, passwordSalt, passwordDigest, nextRecords); } catch { return storageError(); }
    records = nextRecords;
    return ok(cancelled);
  }
  if (booking) return ok({...booking});
  return fail(404, "این بخش در نسخهٔ نمایشی فعال نیست.");
}
