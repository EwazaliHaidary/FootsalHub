import { useQuery } from "@tanstack/react-query";
import { CalendarDays, CheckCircle2, ChevronRight, Clock3, Info, MapPin, ShieldCheck } from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useMemo, useState } from "react";
import { buildDemoSlots, getDateOptions } from "../../data/demoData";
import { EmptyState } from "../../components/ui";
import { venueService } from "../../services/venueService";

export default function BookingPage() {
  const { slug } = useParams();
  const [searchParams] = useSearchParams();
  const { data: venue, isLoading } = useQuery({ queryKey: ["venue", slug], queryFn: () => venueService.getBySlug(slug) });
  const dates = useMemo(() => getDateOptions(), []);
  const [courtId, setCourtId] = useState(searchParams.get("court") || "");
  const [date, setDate] = useState(dates[0]?.value || "");
  const [slot, setSlot] = useState("");
  const [step, setStep] = useState("select");
  if (isLoading) return <div className="page-shell loading-copy">Preparing booking…</div>;
  if (!venue) return <div className="page-shell"><EmptyState title="Venue not found" copy="Return to explore venues and choose a court." /></div>;
  const court = venue.courts.find((item) => item.id === courtId);
  const slots = buildDemoSlots(court, date);
  const selectedDate = dates.find((item) => item.value === date);
  const ready = Boolean(court && date && slot);
  const resetSlot = (nextCourt, nextDate = date) => { setCourtId(nextCourt); setDate(nextDate); setSlot(""); setStep("select"); };
  return <div className="booking-page"><div className="booking-heading"><Link to={`/venues/${slug}`}>← Back to venue</Link><p className="eyebrow">Booking prototype</p><h1>Choose a court, then<br /><em>make it yours.</em></h1><p>Availability is generated from each court’s demo weekly schedule. No booking is submitted or saved.</p></div><div className="prototype-notice"><Info size={18} /><span>This is a UI prototype. Live availability and confirmation will connect when the booking API exists.</span></div>{step === "confirmed" ? <section className="booking-success"><CheckCircle2 size={54} /><p className="eyebrow">Demo confirmation</p><h2>Your booking review is complete.</h2><p>{court.name} at {venue.name} · {selectedDate?.weekday}, {selectedDate?.month} {selectedDate?.day} · {slot}</p><p className="muted">Nothing was persisted because the booking backend has not been implemented.</p><Link className="button button-primary" to="/venues">Explore more venues <ChevronRight size={17} /></Link></section> : <div className="booking-grid"><section className="booking-steps"><div className="booking-step"><span>1</span><div><p className="step-label">Select a court</p><div className="court-select-grid">{venue.courts.map((item) => <button key={item.id} className={`court-choice ${courtId === item.id ? "selected" : ""}`} disabled={!item.isActive} onClick={() => resetSlot(item.id)}><strong>{item.name}</strong><small>{item.duration} min · {item.isActive ? "Available" : "Unavailable"}</small></button>)}</div></div></div><div className="booking-step"><span>2</span><div><p className="step-label">Pick a date</p><div className="date-picker-row">{dates.map((item) => <button key={item.value} className={`date-choice ${date === item.value ? "selected" : ""}`} onClick={() => { setDate(item.value); setSlot(""); setStep("select"); }}><small>{item.weekday}</small><strong>{item.day}</strong><span>{item.month}</span></button>)}</div></div></div><div className="booking-step"><span>3</span><div><p className="step-label">Choose an available time</p>{court ? <div className="slot-grid">{slots.length ? slots.map((item) => <button key={item.time} disabled={!item.available} className={slot === item.time ? "slot-choice selected" : "slot-choice"} onClick={() => { setSlot(item.time); setStep("select"); }}>{item.time}<small>{item.available ? "Available" : "Taken"}</small></button>) : <EmptyState title="No slots are available" copy="Try another date or active court." />}</div> : <p className="muted">Choose a court first to see its available times.</p>}</div></div></section><aside className="booking-summary"><p className="eyebrow">Your selection</p><h2>{venue.name}</h2><div className="summary-line"><MapPin size={17} /><span>{venue.city}</span></div><div className="summary-line"><CalendarDays size={17} /><span>{selectedDate ? `${selectedDate.weekday}, ${selectedDate.month} ${selectedDate.day}` : "Choose a date"}</span></div><div className="summary-line"><Clock3 size={17} /><span>{slot || "Choose a time"}{court ? ` · ${court.duration} min` : ""}</span></div><hr /><div className="summary-court"><span>Court</span><strong>{court?.name || "Not selected"}</strong></div><button className="button button-primary button-full" disabled={!ready} onClick={() => setStep("review")}>{step === "review" ? "Confirm prototype booking" : "Review booking"} <ChevronRight size={17} /></button>{step === "review" && <div className="review-note"><ShieldCheck size={17} />Review the details above, then confirm. This action only shows a demo success state.</div>}</aside></div>}</div>;
}
