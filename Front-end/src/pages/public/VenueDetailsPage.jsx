import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  Clock3,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { EmptyState, StatusPill } from "../../components/ui";
import { venueService } from "../../services/venueService";

export default function VenueDetailsPage() {
  const { slug } = useParams();
  const { data: venue, isLoading } = useQuery({
    queryKey: ["venue", slug],
    queryFn: () => venueService.getBySlug(slug),
  });
  if (isLoading)
    return (
      <div className="page-shell loading-copy">Loading venue details…</div>
    );
  if (!venue)
    return (
      <div className="page-shell">
        <EmptyState
          title="Venue not found"
          copy="Try returning to the venue directory."
        />
      </div>
    );
  return (
    <div className="venue-detail">
      <Link className="back-link" to="/venues">
        <ArrowLeft size={16} /> All venues
      </Link>
      <section className="venue-detail-hero">
        <div className="detail-hero-image">
          {venue.gallery[0] ? (
            <img src={venue.gallery[0]} alt={venue.name} />
          ) : (
            <div className="venue-image-placeholder">FutsalHub</div>
          )}
        </div>
        <div className="detail-hero-copy">
          <StatusPill status={venue.isActive ? "active" : "inactive"}>
            {venue.isActive ? "Available to explore" : "Unavailable right now"}
          </StatusPill>
          <h1>{venue.name}</h1>
          <p>{venue.description}</p>
          <div className="detail-location">
            <MapPin size={18} />
            {venue.address}, {venue.city}
          </div>
          <div className="detail-contact">
            <a href={`tel:${venue.phone}`}>
              <Phone size={16} /> {venue.phone}
            </a>
            {venue.email && (
              <a href={`mailto:${venue.email}`}>
                <Mail size={16} /> {venue.email}
              </a>
            )}
          </div>
        </div>
      </section>
      <section className="gallery-strip">
        {venue.gallery.slice(1).map((src, index) => (
          <img
            key={src}
            src={src}
            alt={`${venue.name} facility view ${index + 2}`}
          />
        ))}
        <div className="gallery-info">
          <ShieldCheck size={22} />
          <span>Venue information</span>
        </div>
      </section>
      <section className="detail-section">
        <div className="detail-section-heading">
          <p className="eyebrow">Choose your court</p>
          <h2>Spaces built for a good match.</h2>
          <p>Durations and court information are live from FutsalHub.</p>
        </div>
        <div className="court-list">
          {venue.courts.map((court) => (
            <article key={court.id} className="court-card">
              <div>
                <StatusPill status={court.isActive ? "active" : "inactive"}>
                  {court.isActive ? "Active" : "Offline"}
                </StatusPill>
                <h3>{court.name}</h3>
                <p>{court.description}</p>
                <div className="court-facts">
                  <span>
                    <Clock3 size={16} /> {court.duration}-minute sessions
                  </span>
                  <span>
                    <Check size={16} /> Court-specific availability
                  </span>
                </div>
              </div>
              <Link
                className={
                  court.isActive
                    ? "button button-primary"
                    : "button button-disabled"
                }
                to={
                  court.isActive ? `/book/${venue.slug}?court=${court.id}` : "#"
                }
                onClick={(event) => !court.isActive && event.preventDefault()}
              >
                {court.isActive ? (
                  <>
                    Book this court <ArrowRight size={16} />
                  </>
                ) : (
                  "Unavailable"
                )}
              </Link>
            </article>
          ))}
        </div>
      </section>
      <section className="schedule-note">
        <CalendarDays size={22} />
        <div>
          <strong>Availability is court-specific.</strong>
          <p>
            Select a court, then a date, to see its available time slots and
            default session duration.
          </p>
        </div>
      </section>
    </div>
  );
}
