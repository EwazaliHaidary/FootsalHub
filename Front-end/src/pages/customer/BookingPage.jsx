import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock3,
  MapPin,
} from "lucide-react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useState } from "react";
import { ReservationCard } from "../../components/ReservationCard";
import { venueDate, venueTime } from "../../services/venueTime";
import { EmptyState } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { bookingErrorMessage, bookingNeedsAvailabilityRefresh } from "../../services/bookingFeedback";
import { bookingService } from "../../services/bookingService";
import { venueService } from "../../services/venueService";

export default function BookingPage() {
  const { slug } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: venue, isLoading } = useQuery({
    queryKey: ["venue", slug],
    queryFn: () => venueService.getBySlug(slug),
  });
  const [courtId, setCourtId] = useState(
    Number(searchParams.get("court")) || null,
  );
  const [date, setDate] = useState(() => {
    const requested = searchParams.get("date");
    const today = venueDate();
    return requested && /^\d{4}-\d{2}-\d{2}$/.test(requested) && requested >= today ? requested : today;
  });
  const [slot, setSlot] = useState(null);
  const [created, setCreated] = useState(null);
  const court = venue?.courts.find((item) => item.id === courtId);
  const {
    data: slots = [],
    isLoading: slotsLoading,
    isError: slotsError,
  } = useQuery({
    queryKey: ["availability", courtId, date],
    queryFn: () => bookingService.availability(courtId, date),
    enabled: Boolean(courtId && date),
  });
  const createBooking = useMutation({
    mutationFn: ({ courtId, startAt }) =>
      bookingService.create({ court_id: courtId, start_at: startAt }),
    onSuccess: (booking, selection) => {
      setCreated(booking);
      void queryClient.invalidateQueries({ queryKey: ["my-bookings"] });
      void queryClient.invalidateQueries({
        queryKey: ["availability", selection.courtId, selection.date],
      });
    },
    onError: (error, selection) => {
      if (bookingNeedsAvailabilityRefresh(error)) {
        setSlot(null);
        void queryClient.invalidateQueries({
          queryKey: ["availability", selection.courtId, selection.date],
        });
      }
    },
  });
  const selectCourt = (id) => {
    createBooking.reset();
    setCourtId(id);
    setSlot(null);
  };
  const submit = () => {
    if (!court || !date || !slot || createBooking.isPending) return;
    if (!user) {
      navigate("/login", {
        state: {
          from: { pathname: `/book/${slug}`, search: `?${new URLSearchParams({ court: courtId, date })}` },
        },
      });
      return;
    }
    createBooking.mutate({ courtId, date, startAt: slot });
  };
  if (isLoading)
    return <div className="page-shell loading-copy">Preparing booking…</div>;
  if (!venue)
    return (
      <div className="page-shell">
        <EmptyState
          title="Venue not found"
          copy="Return to explore venues and choose a court."
        />
      </div>
    );
  if (created)
    return (
      <section className="booking-success">
        <CheckCircle2 size={54} />
        <p className="eyebrow">Booking requested</p>
        <h2>Your court is awaiting confirmation.</h2>
        <ReservationCard booking={created} />
        <p className="muted">
          You can review this request and its status in your booking dashboard.
        </p>
        <div className="booking-success-actions">
          <Link className="button button-primary" to="/account/bookings">
            View my bookings <ChevronRight size={17} />
          </Link>
          <Link className="text-link" to="/venues">
            Explore more venues
          </Link>
        </div>
      </section>
    );
  return (
    <div className="booking-page">
      <div className="booking-heading">
        <Link to={`/venues/${slug}`}>← Back to venue</Link>
        <p className="eyebrow">Live booking</p>
        <h1>
          Choose a court, then
          <br />
          <em>make it yours.</em>
        </h1>
        <p>
          Available times update for the exact court, date, schedule and
          existing bookings.
        </p>
      </div>
      <div className="booking-grid">
        <section className="booking-steps">
          <div className="booking-step">
            <span>1</span>
            <div>
              <p className="step-label">Select a court</p>
              <div className="court-select-grid">
                {venue.courts.map((item) => (
                  <button
                    key={item.id}
                    className={`court-choice ${courtId === item.id ? "selected" : ""}`}
                    disabled={!item.isActive || createBooking.isPending}
                    onClick={() => selectCourt(item.id)}
                  >
                    <strong>{item.name}</strong>
                    <small>
                      {item.duration} min ·{" "}
                      {item.isActive ? "Available" : "Unavailable"}
                    </small>
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="booking-step">
            <span>2</span>
            <div>
              <p className="step-label">Pick a date</p>
              <input
                aria-label="Booking date"
                type="date"
                min={venueDate()}
                value={date}
                disabled={createBooking.isPending}
                onChange={(event) => {
                  createBooking.reset();
                  setDate(event.target.value);
                  setSlot(null);
                }}
              />
            </div>
          </div>
          <div className="booking-step">
            <span>3</span>
            <div>
              <p className="step-label">Choose an available time</p>
              {!court ? (
                <p className="muted">
                  Choose a court first to see its availability.
                </p>
              ) : slotsLoading ? (
                <p className="loading-copy">Checking availability…</p>
              ) : slotsError ? (
                <EmptyState
                  title="Availability could not load"
                  copy="Please choose another date or try again."
                />
              ) : slots.length ? (
                <div className="slot-grid">
                  {slots.map((item) => (
                    <button
                      key={item.start_at}
                      className={
                        slot === item.start_at
                          ? "slot-choice selected"
                          : "slot-choice"
                      }
                      disabled={createBooking.isPending}
                      onClick={() => {
                        createBooking.reset();
                        setSlot(item.start_at);
                      }}
                    >
                      {venueTime(item.start_at)}
                      <small>{item.duration_minutes} min</small>
                    </button>
                  ))}
                </div>
              ) : (
                <EmptyState
                  title="No slots are available"
                  copy="Try another date or court."
                />
              )}
            </div>
          </div>
        </section>
        <aside className="booking-summary">
          <p className="eyebrow">Your selection</p>
          <h2>{venue.name}</h2>
          <div className="summary-line">
            <MapPin size={17} />
            <span>{venue.city}</span>
          </div>
          <div className="summary-line">
            <CalendarDays size={17} />
            <span>{date || "Choose a date"}</span>
          </div>
          <div className="summary-line">
            <Clock3 size={17} />
            <span>
              {slot ? venueTime(slot) : "Choose a time"}
              {court ? ` · ${court.duration} min` : ""}
            </span>
          </div>
          <hr />
          <div className="summary-court">
            <span>Court</span>
            <strong>{court?.name || "Not selected"}</strong>
          </div>
          {createBooking.isError && (
            <p className="form-error" role="alert">
              {bookingErrorMessage(createBooking.error)}
            </p>
          )}
          <button
            className="button button-primary button-full"
            disabled={!court || !slot || createBooking.isPending}
            onClick={submit}
          >
            {createBooking.isPending
              ? "Creating booking…"
              : user
                ? "Request booking"
                : "Sign in to book"}{" "}
            <ChevronRight size={17} />
          </button>
        </aside>
      </div>
    </div>
  );
}
