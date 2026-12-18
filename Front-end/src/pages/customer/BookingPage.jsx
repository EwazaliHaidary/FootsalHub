import "./bookingForm.css";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock3,
  MapPin,
  Phone,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { z } from "zod";
import { demoClient } from "../../mobile/platform";
import { usesNativeDemoStorage } from "../../mobile/demoStorage";
import { hasQuote, isBookableSlot, quotedPriceLabel, sameSlotQuote } from "../../utils/slotQuote";
import { normalizeAfghanMobile } from "../../utils/afghanMobile";
import { useAuth } from "../../hooks/useAuth";
import { SaveReservationImage } from "../../components/ReservationCard";
import { EmptyState } from "../../components/ui";
import { authService } from "../../services/authService";
import { bookingService } from "../../services/bookingService";
import VenueLoadError from "../../components/VenueLoadError";
import { useVenueDetails } from "../../hooks/useVenueDetails";
import { kabulToday, solarLabel } from "../../utils/solarDate";
import { SolarDateInput } from "../manager/Scope";

function validBookingDate(value, today) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < today) return false;
  const day = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === value;
}
const dateLabel = (value) =>
  value ? solarLabel(value) : "تاریخ را انتخاب کنید";
const timeLabel = (value) =>
  value
    ? new Intl.DateTimeFormat("fa-AF", {
        timeZone: "Asia/Kabul",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(new Date(value))
    : "";
const schema = z.object({
  customer_name: z
    .string()
    .trim()
    .min(2, "نام و تخلص را وارد کنید.")
    .max(150, "نام بیش از حد طولانی است.")
    .regex(/\p{L}/u, "نام معتبر وارد کنید."),
  customer_phone: z
    .string()
    .trim()
    .refine((value) => Boolean(normalizeAfghanMobile(value)), "شماره تماس افغانستان معتبر نیست."),
});
const conflictMessage =
  "متأسفانه این زمان توسط شخص دیگری رزرو شده است. لطفاً زمان دیگری را انتخاب کنید.";
const requestError = (error) => {
  if (error.response?.data?.error?.code === "booking_price_changed")
    return error.response.data.error.message;
  if (error.response?.status === 409) return conflictMessage;
  if (!error.response)
    return "ارتباط با سرور برقرار نشد. پیش از تلاش دوباره، «رزروهای من» را بررسی کنید.";
  if (error.response?.status === 429)
    return "تعداد درخواست‌های شما بیش از حد مجاز است. لطفاً کمی بعد دوباره تلاش کنید.";
  return (
    error.response?.data?.error?.message ||
    "ارتباط با سرور برقرار نشد. لطفاً دوباره تلاش کنید."
  );
};

export default function BookingPage() {
  const { slug } = useParams();
  const { user, isLoading: authLoading } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const initialDay = params.get("date");
  const today = kabulToday();
  const validLinkDay = validBookingDate(initialDay, today);
  const [selectedCourt, setSelectedCourt] = useState(() => {
    const raw = params.get("court") || "";
    if (!/^[1-9][0-9]*$/.test(raw)) return null;
    const id = Number(raw);
    return Number.isSafeInteger(id) ? id : null;
  });
  const [date, setDate] = useState(() => validLinkDay ? initialDay : today);
  const [selectedStart, setSelectedStart] = useState(() =>
    validLinkDay && /^[1-9][0-9]*$/.test(params.get("court") || "") ? params.get("start") : null,
  );
  const [selectedQuote, setSelectedQuote] = useState(null);
  const { data: profile } = useQuery({ queryKey: ["profile", user?.id], queryFn: authService.profile, enabled: Boolean(user) });
  const {
    getValues,
    register,
    handleSubmit,
    setError,
    clearErrors,
    setValue,
    formState: { errors },
  } = useForm({ defaultValues: { customer_name: "", customer_phone: "" } });
  useEffect(() => {
    if (profile?.phone_number && !getValues("customer_phone")) setValue("customer_phone", profile.phone_number);
    const fullName = [profile?.first_name, profile?.last_name].filter(Boolean).join(" ");
    if (fullName && !getValues("customer_name")) setValue("customer_name", fullName);
  }, [getValues, profile, setValue]);
  const { data: venue, isLoading, error, refetch: retryVenue } = useVenueDetails(slug);
  const requestedCourt = venue?.courts.find((item) => item.id === selectedCourt);
  const court = requestedCourt ?? (venue?.courts.length === 1 ? venue.courts[0] : null);
  const courtId = court?.id ?? null;
  const {
    data: slots = [],
    isLoading: slotsLoading,
    isError: slotsError,
    refetch,
  } = useQuery({
    queryKey: ["availability", courtId, date],
    queryFn: () => bookingService.availability(courtId, date),
    enabled: Boolean(court && date),
    staleTime: 0,
    // Distinguish an unavailable connection from a successfully empty schedule.
    networkMode: "always",
    retry: false,
    refetchOnReconnect: true,
  });
  // Restore the time from the link, not the customer's consent to a price.
  const candidate = slotsError || !requestedCourt ? null : slots.find(
    (item) => item.start_at === selectedStart,
  );
  const slot = candidate && isBookableSlot(candidate) ? candidate : null;
  const quoteConfirmed = sameSlotQuote(selectedQuote, slot);
  const missingQuotes = !slotsError && slots.some((item) => item.status === "available" && !hasQuote(item.price));
  const bookingSearch = new URLSearchParams({ date });
  if (court) bookingSearch.set("court", String(court.id));
  if (slot) bookingSearch.set("start", slot.start_at);
  const authState = { from: { pathname: `/book/${slug}`, search: `?${bookingSearch}` } };

  const submitLocked = useRef(false);
  const createBooking = useMutation({
    mutationFn: bookingService.create,
    // Only submit in response to the customer's action, never on reconnect.
    networkMode: "always",
    retry: false,
    onSettled: () => { submitLocked.current = false; },
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ["my-bookings"] });
      queryClient.invalidateQueries({
        queryKey: ["availability", courtId, date],
      });
      navigate("/booking-confirmed", {
        state: { booking: result },
        replace: true,
      });
    },
    onError: (error) => {
      if (error.response?.status === 409) {
        setSelectedStart(null);
        setSelectedQuote(null);
        queryClient.invalidateQueries({
          queryKey: ["availability", courtId, date],
        });
      }
    },
  });
  const submit = (form) => {
    if (!user || submitLocked.current || createBooking.isPending || !court || !quoteConfirmed) return;
    const parsed = schema.safeParse(form);
    if (!parsed.success) {
      parsed.error.issues.forEach((issue) =>
        setError(issue.path[0], { message: issue.message }),
      );
      return;
    }
    submitLocked.current = true;
    createBooking.mutate({
      court_id: court.id,
      start_at: slot.start_at,
      quoted_price: slot.price,
      ...parsed.data,
    });
  };
  if (isLoading)
    return (
      <div className="page-shell loading-copy">در حال آماده‌سازی رزرو…</div>
    );
  if (error || !venue)
    return <VenueLoadError error={error} retry={retryVenue} />;
  return (
    <div className="booking-page">
      <div className="booking-heading">
        <Link className="back-link" to={`/venues/${slug}`}>
          بازگشت به سالن <ArrowLeft size={16} />
        </Link>
        <p className="eyebrow">رزرو زمین</p>
        <h1>زمان بازی خود را انتخاب کنید</h1>
        <p>زمین و تاریخ را انتخاب کنید. هر نوبت ۹۰ دقیقه است.</p>
      </div>
      <div className="booking-grid">
        <section className="booking-steps">
          <div className="booking-step">
            <span>۱</span>
            <div>
              <p className="step-label">زمین بازی</p>
              <div className="court-select-grid">
                {venue.courts.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    className={`court-choice ${courtId === item.id ? "selected" : ""}`}
                    disabled={createBooking.isPending}
                    onClick={() => {
                      if (submitLocked.current) return;
                      setSelectedCourt(item.id);
                      setSelectedStart(null);
                      setSelectedQuote(null);
                      createBooking.reset();
                    }}
                    aria-pressed={courtId === item.id}
                  >
                    <strong>{item.name}</strong>
                    <small>
                      ۹۰ دقیقه · پایه: {quotedPriceLabel(item.price_90_minutes)}
                    </small>
                  </button>
                ))}
              </div>
              {!venue.courts.length && (
                <p className="muted">زمین فعالی موجود نیست.</p>
              )}
            </div>
          </div>
          <div className="booking-step">
            <span>۲</span>
            <div>
              <SolarDateInput
                label="تاریخ بازی"
                value={date}
                disabled={createBooking.isPending}
                onChange={(value) => {
                  if (!submitLocked.current && validBookingDate(value, kabulToday())) {
                    setDate(value);
                    setSelectedStart(null);
                    setSelectedQuote(null);
                    createBooking.reset();
                  }
                }}
              />
              <p className="muted">{dateLabel(date)}</p>
            </div>
          </div>
          <div className="booking-step">
            <span>۳</span>
            <div>
              <p className="step-label">زمان بازی</p>
              {!court ? (
                <p className="muted">نخست زمین بازی را انتخاب کنید.</p>
              ) : slotsLoading ? (
                <p className="loading-copy">در حال بررسی زمان‌ها…</p>
              ) : slotsError ? (
                <>
                  <EmptyState
                    title="زمان‌ها بارگذاری نشد"
                    copy="دوباره تلاش کنید."
                  />
                  <button
                    className="text-link"
                    type="button"
                    onClick={() => refetch()}
                  >
                    تلاش دوباره
                  </button>
                </>
              ) : slots.length ? (
                <>
                  {selectedStart && requestedCourt && !slot && candidate?.status !== "available" && (
                    <p role="status" className="muted">زمان قبلی دیگر خالی نیست. زمان دیگری انتخاب کنید.</p>
                  )}
                  {slot && !quoteConfirmed && (
                    <p id="slot-quote-review" role="status" className="muted">
                      {selectedQuote
                        ? "قیمت این زمان تغییر کرده است. برای تأیید قیمت تازه، زمان مشخص‌شده را دوباره انتخاب کنید."
                        : "زمان قبلی هنوز خالی است. برای تأیید قیمت فعلی، زمان مشخص‌شده را انتخاب کنید."}
                      {" "}<bdi>{timeLabel(slot.start_at)} – {timeLabel(slot.end_at)}</bdi>
                      {" · "}<strong>{quotedPriceLabel(slot.price)}</strong>
                    </p>
                  )}
                  {missingQuotes && <div className="my-2">
                    <p className="muted">زمان بدون قیمت قابل رزرو نیست. قیمت‌ها را دوباره دریافت کنید.</p>
                    <button type="button" className="text-link" disabled={createBooking.isPending} onClick={() => refetch()}>
                      دریافت دوبارهٔ قیمت‌ها
                    </button>
                  </div>}
                  <div className="slot-grid">
                    {slots.map((item) => (
                      <button
                        type="button"
                        key={item.start_at}
                        className={`slot-choice ${quoteConfirmed && slot?.start_at === item.start_at ? "selected" : ""}`}
                        data-quote-review={!quoteConfirmed && slot?.start_at === item.start_at ? "" : undefined}
                        aria-describedby={!quoteConfirmed && slot?.start_at === item.start_at ? "slot-quote-review" : undefined}
                        disabled={!isBookableSlot(item) || createBooking.isPending}
                        onClick={() => {
                          if (submitLocked.current) return;
                          setSelectedCourt(court.id);
                          setSelectedStart(item.start_at);
                          setSelectedQuote({ start_at: item.start_at, status: item.status, price: item.price });
                          createBooking.reset();
                        }}
                        aria-pressed={quoteConfirmed && slot?.start_at === item.start_at}
                      >
                        <strong>
                          {timeLabel(item.start_at)} – {timeLabel(item.end_at)}
                        </strong>
                        <small>
                          {quoteConfirmed && slot?.start_at === item.start_at
                            ? "انتخاب شده"
                            : item.status === "available"
                              ? "خالی"
                              : item.status === "reserved"
                                ? "رزرو شده"
                                : "زمان گذشته"}
                        </small>
                        {item.status === "available" && <small className="slot-price">{quotedPriceLabel(item.price)}</small>}
                        {!quoteConfirmed && slot?.start_at === item.start_at && <small className="slot-quote-label">نیاز به تأیید قیمت</small>}
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <EmptyState
                  title="زمانی موجود نیست"
                  copy="زمین بسته است یا در این تاریخ زمان خالی ندارد."
                />
              )}
            </div>
          </div>
        </section>
        <aside className="booking-summary">
          <p className="eyebrow">خلاصه رزرو</p>
          <h2>{venue.name}</h2>
          <div className="summary-line">
            <MapPin size={17} />{" "}
            {[venue.district, venue.city, venue.province]
              .filter(Boolean)
              .join("، ")}
          </div>
          <div className="summary-line">
            <CalendarDays size={17} /> {dateLabel(date)}
          </div>
          <div className="summary-line">
            <Clock3 size={17} />{" "}
            {slot
              ? `${timeLabel(slot.start_at)} – ${timeLabel(slot.end_at)}`
              : "زمان را انتخاب کنید"}
          </div>
          <div className="summary-court">
            <span>زمین</span>
            <strong>{court?.name || "انتخاب نشده"}</strong>
          </div>
          <div className="summary-court">
            <span>{slot ? "قیمت نهایی ۹۰ دقیقه" : "قیمت پایهٔ ۹۰ دقیقه"}</span>
            <strong>
              {court
                ? quotedPriceLabel(slot ? slot.price : court.price_90_minutes)
                : "—"}
              {slot?.discount_percent > 0 && (
                <small> · {slot.discount_percent.toLocaleString("fa-AF")}٪ تخفیف</small>
              )}
            </strong>
          </div>
          <hr />
          {authLoading ? (
            <p role="status">در حال بازیابی حساب…</p>
          ) : !user || createBooking.error?.response?.status === 401 ? (
            <div className="booking-auth">
              <p>{user ? "نشست شما پایان یافته است. دوباره وارد شوید." : "برای ثبت رزرو، وارد حساب شوید. بعد از ورود به همین انتخاب برمی‌گردید."}</p>
              <Link className="button button-primary" to="/login" state={authState}>ورود برای ثبت رزرو</Link>
              <p><Link className="text-link" to="/register" state={authState}>ساخت حساب</Link></p>
            </div>
          ) : <form onSubmit={(event) => void handleSubmit(submit)(event)} noValidate>
            {demoClient && <p>{usesNativeDemoStorage() ? "این رزرو آزمایشی فقط روی همین دستگاه ذخیره می‌شود." : "این رزرو آزمایشی با بستن پیش‌نمایش پاک می‌شود."}</p>}
            <label htmlFor="customer-name">نام و تخلص</label>
            <input
              id="customer-name"
              autoComplete={demoClient ? "off" : "name"}
              className="text-black/80"
              placeholder="اسم و تخلص "
              {...register("customer_name", {
                onChange: () => clearErrors("customer_name"),
              })}
              aria-invalid={Boolean(errors.customer_name)}
            />
            <p className="form-error">{errors.customer_name?.message}</p>
            <label htmlFor="customer-phone">شماره تماس</label>
            <input
              id="customer-phone"
              type="tel"
              dir="ltr"
              className="text-black/80"
              inputMode="tel"
              autoComplete={demoClient ? "off" : "tel"}
              placeholder="۰۷۰۰۰۰۰۰۰۰"
              {...register("customer_phone", {
                onChange: () => clearErrors("customer_phone"),
              })}
              aria-invalid={Boolean(errors.customer_phone)}
            />
            <p className="form-error">{errors.customer_phone?.message}</p>
            {createBooking.isError && (
              <p className="form-error" role="alert">
                {requestError(createBooking.error)}
              </p>
            )}
            <button
              className="button button-primary button-full"
              type="submit"
              disabled={!quoteConfirmed || createBooking.isPending}
            >
              {createBooking.isPending ? "در حال ثبت رزرو…" : "ثبت رزرو"}{" "}
              <ArrowLeft size={17} />
            </button>
          </form>}
        </aside>
      </div>
    </div>
  );
}

export function BookingConfirmationPage() {
  const booking = useLocation().state?.booking;
  if (!booking)
    return (
      <div className="page-shell">
        <EmptyState
          title="معلومات رزرو در این صفحه موجود نیست"
          copy="برای رزرو تازه، سالن‌های فوتسال را ببینید."
        />
        <Link className="button button-primary" to="/venues">
          مشاهده سالن‌ها
        </Link>
      </div>
    );
  const bookingDate = solarLabel(booking.start_at);
  return (
    <section className="booking-success">
      <CheckCircle2 size={54} />
      <h1>رزرو شما موفقانه ثبت شد</h1>
      <p>
        شماره مرجع: <strong dir="ltr">{booking.reference}</strong>
      </p>
      <dl>
        {!demoClient && <><div>
          <dt>نام و تخلص</dt>
          <dd>{booking.customer_name}</dd>
        </div>
        <div>
          <dt>شماره تماس</dt>
          <dd dir="ltr">{booking.guest_phone}</dd>
        </div></>}
        <div>
          <dt>سالن</dt>
          <dd>{booking.venue_name}</dd>
        </div>
        <div>
          <dt>زمین</dt>
          <dd>{booking.court_name}</dd>
        </div>
        <div>
          <dt>تاریخ</dt>
          <dd>{bookingDate}</dd>
        </div>
        <div>
          <dt>زمان</dt>
          <dd>
            {timeLabel(booking.start_at)} – {timeLabel(booking.end_at)}
          </dd>
        </div>
        <div>
          <dt>قیمت توافق‌شده</dt>
          <dd>
            {Number(booking.agreed_price || 0).toLocaleString("fa-AF")} افغانی
          </dd>
        </div>
        {booking.venue_phone && <div>
          <dt>شماره سالن</dt>
          <dd>
            <a href={`tel:${booking.venue_phone}`}>
              <Phone size={15} /> {booking.venue_phone}
            </a>
          </dd>
        </div>}
      </dl>
      <SaveReservationImage booking={booking} />
      <Link className="button button-primary" to="/venues">
        مشاهده سالن‌های دیگر <ArrowLeft size={16} />
      </Link>
    </section>
  );
}
