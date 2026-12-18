import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { EmptyState, Modal } from "../../components/ui";
import { bookingService } from "../../services/bookingService";
import { venueService } from "../../services/venueService";
import { addGregorianDays, gregorianFromSolar, kabulToday, solarLabel, solarParts } from "../../utils/solarDate";
import { hasQuote, isBookableSlot, quotedPriceLabel, sameSlotQuote } from "../../utils/slotQuote";
import { bookingStatusLabel, paymentStatusLabel } from "../../utils/managementLabels";
import { Notice, ScopeHeader, SolarDateInput } from "./Scope";
import { useVenueScope } from "./useVenueScope";

const hour = (value) => new Intl.DateTimeFormat("fa-AF", { timeZone: "Asia/Kabul", hour: "2-digit", minute: "2-digit" }).format(new Date(value));

export function BookingCalendarPage() {
  const scope = useVenueScope();
  const client = useQueryClient();
  const [date, setDate] = useState(kabulToday());
  const [mode, setMode] = useState("day");
  const [courtId, setCourtId] = useState("");
  const submitLocked = useRef(false);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [guest, setGuest] = useState({ guest_name: "", guest_phone: "", notes: "" });
  const [notes, setNotes] = useState("");
  const [success, setSuccess] = useState("");
  const venueId = scope.venue?.id;
  const courts = useQuery({ queryKey: ["courts", venueId], queryFn: () => venueService.courts(venueId), enabled: Boolean(venueId) });
  const court = courts.data?.find((item) => String(item.id) === String(courtId)) || courts.data?.[0];
  const exceptions = useQuery({ queryKey: ["exceptions", court?.id], queryFn: () => venueService.exceptions(court.id), enabled: Boolean(court) });
  const solar = solarParts(date);
  const weekOffset = (new Date(`${date}T12:00:00Z`).getUTCDay() + 1) % 7;
  const rangeStart = mode === "month" ? gregorianFromSolar(solar.year, solar.month, 1) : mode === "week" ? addGregorianDays(date, -weekOffset) : date;
  const nextSolar = solar.month === 12 ? { year: solar.year + 1, month: 1 } : { year: solar.year, month: solar.month + 1 };
  const rangeEnd = mode === "month" ? addGregorianDays(gregorianFromSolar(nextSolar.year, nextSolar.month, 1), -1) : addGregorianDays(rangeStart, mode === "week" ? 6 : 0);
  const bookings = useQuery({ queryKey: ["calendar-bookings", venueId, rangeStart, rangeEnd, courtId], queryFn: () => bookingService.managed({ venue: venueId, start: rangeStart, end: rangeEnd, ...(courtId ? { court: courtId } : {}) }), enabled: Boolean(venueId) });
  const availability = useQuery({ queryKey: ["calendar-slots", court?.id, date], queryFn: () => bookingService.availability(court.id, date), enabled: Boolean(court && mode === "day") });
  const refresh = () => { client.invalidateQueries({ queryKey: ["calendar-bookings"] }); client.invalidateQueries({ queryKey: ["calendar-slots"] }); client.invalidateQueries({ queryKey: ["managed-bookings"] }); client.invalidateQueries({ queryKey: ["venue-dashboard"] }); };
  const slotsReady = availability.fetchStatus === "idle" && availability.isSuccess;
  const currentSlot = availability.data?.find((slot) => slot.start_at === selectedSlot?.start_at);
  const canSubmitSlot = slotsReady && mode === "day" && selectedSlot?.courtId === court?.id
    && selectedSlot?.date === date && sameSlotQuote(selectedSlot, currentSlot);
  const missingQuotes = availability.data?.some((slot) => slot.status === "available" && !hasQuote(slot.price));
  const create = useMutation({
    mutationFn: (fields) => bookingService.createManual(fields),
    retry: false,
    networkMode: "always",
    onSettled: () => { submitLocked.current = false; },
    onSuccess: () => {
      setSelectedSlot(null);
      setGuest({ guest_name: "", guest_phone: "", notes: "" });
      setSuccess("رزرو حضوری ثبت شد.");
      refresh();
    },
    onError: (error) => {
      if (error.response?.status === 409) {
        setSelectedSlot(null);
        // Keep the entered name and phone. The manager must actively choose a fresh
        // slot/price, never automatically resubmit a stale quote.
        refresh();
      }
    },
  });
  const submitManual = (event) => {
    event.preventDefault();
    if (!court || !canSubmitSlot || create.isPending || submitLocked.current) return;
    submitLocked.current = true;
    create.mutate({ court_id: court.id, start_at: selectedSlot.start_at, quoted_price: selectedSlot.price, ...guest });
  };
  const saveNotes = useMutation({ mutationFn: () => bookingService.updateNotes(selectedBooking.id, notes), onSuccess: (updated) => { setSelectedBooking(updated); setSuccess("یادداشت ذخیره شد."); refresh(); } });
  const setStatus = useMutation({ mutationFn: (status) => bookingService.setStatus(selectedBooking.id, status), onSuccess: (updated) => { setSelectedBooking(updated); setSuccess("وضعیت رزرو تغییر کرد."); refresh(); } });
  if (scope.isLoading) return <p className="loading-copy">در حال بارگذاری تقویم…</p>;
  if (!scope.venue) return <EmptyState title="سالنی در دسترس نیست" />;
  const bookingsOn = (iso) => bookings.data?.filter((item) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kabul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(item.start_at)) === iso) || [];
  const days = Array.from({ length: mode === "week" ? 7 : Math.round((new Date(`${rangeEnd}T12:00:00Z`) - new Date(`${rangeStart}T12:00:00Z`)) / 86400000) + 1 }, (_, index) => addGregorianDays(rangeStart, index));
  const movePeriod = (direction) => {
    if (mode === "month") {
      const index = solar.year * 12 + solar.month - 1 + direction;
      setDate(gregorianFromSolar(Math.floor(index / 12), index % 12 + 1, 1));
    } else setDate(addGregorianDays(date, direction * (mode === "week" ? 7 : 1)));
  };
  const isClosed = (day) => {
    if (!courtId && (courts.data?.length || 0) > 1) return false;
    const exception = exceptions.data?.find((item) => item.date === day);
    if (exception) return exception.is_closed;
    const weekday = (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
    const weekly = court?.schedules?.find((item) => item.weekday === weekday);
    if (weekly) return weekly.is_closed;
    const previousDay = addGregorianDays(day, -1);
    const prior = exceptions.data?.find((item) => item.date === previousDay)
      || court?.schedules?.find((item) => item.weekday === (weekday + 6) % 7);
    if (!prior || prior.is_closed || !prior.opening_time || !prior.closing_time) return true;
    const minutes = (value) => value.split(":").slice(0, 2).reduce((total, piece) => total * 60 + Number(piece), 0);
    const start = minutes(prior.opening_time);
    const end = minutes(prior.closing_time);
    if (end === 0 || end >= start) return true;
    const firstAfterMidnight = start + 90 * Math.ceil((1440 - start) / 90) - 1440;
    return firstAfterMidnight + 90 > end;
  };
  return <><ScopeHeader scope={scope} title="تقویم رزروها" subtitle="زمان‌های آزاد، رزروشده و بسته را در تقویم هجری خورشیدی ببینید" /><Notice error={(!selectedSlot && create.error) || saveNotes.error || setStatus.error} success={success} /><section className="dashboard-card calendar-controls"><div className="filter-tabs">{[["day", "روزانه"], ["week", "هفتگی"], ["month", "ماهانه"]].map(([value, label]) => <button key={value} className={mode === value ? "active" : ""} onClick={() => setMode(value)}>{label}</button>)}</div><div className="calendar-navigation"><button className="button button-light" onClick={() => movePeriod(-1)}>قبلی</button><SolarDateInput label="تاریخ" value={date} onChange={setDate} /><button className="button button-light" onClick={() => movePeriod(1)}>بعدی</button></div><label>زمین<select disabled={!courts.isSuccess} value={courtId} onChange={(event) => setCourtId(event.target.value)}><option value="">همهٔ زمین‌ها</option>{courts.data?.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label></section>{mode === "day" ? <div className="dashboard-grid-two"><section className="dashboard-card"><h3>زمان‌های {court?.name || "زمین"} · {solarLabel(date)}</h3><CalendarQuery query={courts} label="زمین‌ها">{!court ? <EmptyState title="زمینی ثبت نشده است" /> : <CalendarQuery query={availability} label="زمان‌های زمین">{availability.data?.length ? <>{missingQuotes && <p role="status">بعضی نوبت‌ها قیمت معتبر ندارند. <button type="button" className="text-link" disabled={!slotsReady} onClick={() => availability.refetch()}>دریافت دوبارهٔ قیمت‌ها</button></p>}<div className="slot-calendar">{availability.data.map((slot) => <button key={slot.start_at} className={`calendar-slot ${slot.status}`} disabled={!slotsReady || !isBookableSlot(slot) || !scope.venue.access.booking || create.isPending} onClick={() => { create.reset(); setSuccess(""); setSelectedSlot({ ...slot, courtId: court.id, date }); }}><strong>{hour(slot.start_at)} – {hour(slot.end_at)}</strong><span>{slot.status === "available" ? "آزاد · ثبت رزرو" : slot.status === "reserved" ? "رزروشده" : slot.status === "past" ? "گذشته" : "بسته"}</span>{slot.status === "available" && <small>{quotedPriceLabel(slot.price)}</small>}</button>)}</div></> : <EmptyState title="این روز بسته است یا زمانی تعریف نشده است" />}</CalendarQuery>}</CalendarQuery></section><section className="dashboard-card"><h3>رزروهای {solarLabel(date)}</h3><CalendarQuery query={bookings} label="رزروهای این روز"><BookingList rows={bookingsOn(date)} onSelect={(item) => { setSelectedBooking(item); setNotes(item.notes || ""); }} /></CalendarQuery></section></div> : <section className="dashboard-card"><h3>{mode === "week" ? "نمای هفتگی" : "نمای ماهانه"}</h3><CalendarQuery query={courts} label="زمین‌ها"><CalendarQuery query={bookings} label="رزروهای این بازه">{court ? <><CalendarQuery query={exceptions} label="استثناهای ساعت کاری" /><div className="calendar-grid">{days.map((day) => <button className="calendar-day" key={day} onClick={() => { setDate(day); setMode("day"); }}><strong>{solarLabel(day)}</strong><span>{exceptions.isSuccess && isClosed(day) ? "بسته · " : ""}{bookingsOn(day).filter((item) => item.status === "confirmed").length} رزرو تأییدشده</span><small>{bookingsOn(day).filter((item) => item.status === "completed").length} تکمیل · {bookingsOn(day).filter((item) => item.status === "cancelled").length} لغو</small></button>)}</div></> : <EmptyState title="زمینی ثبت نشده است" />}</CalendarQuery></CalendarQuery></section>}{selectedSlot && <Modal title={`رزرو حضوری · ${solarLabel(date)} ${hour(selectedSlot.start_at)}`} onClose={() => { if (!create.isPending) setSelectedSlot(null); }}>
      <form className="modal-form" onSubmit={submitManual}>
      <p><strong>مبلغ این نوبت:</strong> {quotedPriceLabel(selectedSlot.price)}</p>
      <Notice error={create.error} />
      {!availability.isSuccess && <CalendarQuery query={availability} label="زمان‌های زمین" />}{slotsReady && !canSubmitSlot && <p role="status">قیمت یا وضعیت نوبت تغییر کرده است. این فرم را ببندید و نوبت را دوباره انتخاب کنید.</p>}
      <label>نام مشتری<input value={guest.guest_name} onChange={(event) => setGuest({ ...guest, guest_name: event.target.value })} required minLength={2} /></label><label>شماره تماس افغانستان<input value={guest.guest_phone} onChange={(event) => setGuest({ ...guest, guest_phone: event.target.value })} required /></label><label>یادداشت<textarea value={guest.notes} onChange={(event) => setGuest({ ...guest, notes: event.target.value })} /></label><button className="button button-primary" disabled={create.isPending || !canSubmitSlot}>ثبت رزرو</button></form></Modal>}{selectedBooking && <Modal title={selectedBooking.reference} onClose={() => setSelectedBooking(null)}><div className="booking-modal-facts"><p><strong>مشتری:</strong> {selectedBooking.customer_name} · <span dir="ltr">{selectedBooking.customer_phone}</span></p><p><strong>زمین:</strong> {selectedBooking.court_name}</p><p><strong>تاریخ:</strong> {solarLabel(selectedBooking.start_at)} · {hour(selectedBooking.start_at)}</p><p><strong>وضعیت:</strong> {bookingStatusLabel(selectedBooking.status)}</p>{selectedBooking.payment_status && <p><strong>پرداخت:</strong> {paymentStatusLabel(selectedBooking.payment_status)} · باقیمانده {selectedBooking.remaining_balance} افغانی</p>}</div><form className="modal-form" onSubmit={(event) => { event.preventDefault(); saveNotes.mutate(); }}><label>یادداشت رزرو<textarea value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={500} /></label><button className="button button-light" disabled={saveNotes.isPending}>ذخیرهٔ یادداشت</button></form><div className="dashboard-actions">{selectedBooking.status === "confirmed" && <>{scope.venue.access.cancel && <button className="button button-dark" onClick={() => { if (window.confirm("این رزرو لغو شود؟")) setStatus.mutate("cancelled"); }}>لغو رزرو</button>}{scope.venue.access.court && <button className="button button-primary" disabled={new Date(selectedBooking.end_at) > new Date()} onClick={() => setStatus.mutate("completed")}>ثبت تکمیل بازی</button>}</>}</div></Modal>}</>;
}

// A failed or paused request is not an empty calendar. Keep the other
// panels usable and let the manager retry just the missing data.
function CalendarQuery({ query, label, children }) {
  if (query.isSuccess) return children ?? null;
  if (query.fetchStatus === "paused") return <p role="status">اتصال برقرار نیست. دریافت {label} پس از اتصال ادامه می‌یابد.</p>;
  if (query.isError && !query.isFetching) return <div>
    <p role="alert">{label} دریافت نشد.</p>
    <button type="button" className="button button-light" onClick={() => query.refetch()}>تلاش دوباره: {label}</button>
  </div>;
  return <p role="status" className="loading-copy">در حال دریافت {label}…</p>;
}

function BookingList({ rows, onSelect }) {
  return rows.length ? <div className="compact-list">{rows.map((item) => <button className="calendar-booking" key={item.id} onClick={() => onSelect(item)}><strong>{hour(item.start_at)} · {item.customer_name}</strong><span>{item.court_name} · {bookingStatusLabel(item.status)}</span></button>)}</div> : <EmptyState title="رزروی برای این روز ثبت نشده است" />;
}
