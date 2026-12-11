import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Clock3, MapPin, Phone } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import VenueAnnouncementList from "../../components/VenueAnnouncementList";
import { EmptyState } from "../../components/ui";
import { venueService } from "../../services/venueService";

export default function VenueDetailsPage() {
  const { slug } = useParams();
  const {
    data: venue,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["venue", slug],
    queryFn: () => venueService.getBySlug(slug),
  });
  if (isLoading)
    return (
      <div className="page-shell loading-copy">در حال دریافت معلومات سالن…</div>
    );
  if (isError || !venue)
    return (
      <div className="page-shell">
        <EmptyState
          title="سالن پیدا نشد"
          copy="به فهرست سالن‌ها برگردید و دوباره تلاش کنید."
        />
      </div>
    );
  const place = [venue.district, venue.city, venue.province]
    .filter(Boolean)
    .join("، ");
  return (
    <div className="venue-detail">
      <Link className="back-link" to="/venues">
        بازگشت به سالن‌ها <ArrowLeft size={16} />
      </Link>
      <section className="venue-detail-hero">
        <div className="detail-hero-image">
          {venue.image ? (
            <img src={venue.image} alt={venue.name} />
          ) : (
            <div className="venue-image-placeholder">فوتسال هاب</div>
          )}
        </div>
        <div className="detail-hero-copy">
          <p className="eyebrow">سالن فوتسال</p>
          <h1>{venue.name}</h1>
          <p>
            {venue.description || "زمان بازی خود را در این سالن رزرو کنید."}
          </p>
          <p className="detail-location">
            <MapPin size={18} /> {place} · {venue.address}
          </p>
          <a className="detail-location" href={`tel:${venue.phone}`}>
            <Phone size={18} /> {venue.phone}
          </a>
          {venue.courts.length > 0 && (
            <Link className="button button-primary" to={`/book/${venue.slug}`}>
              مشاهده زمان‌های خالی <ArrowLeft size={17} />
            </Link>
          )}
        </div>
      </section>
      <VenueAnnouncementList key={venue.slug} slug={venue.slug} />
      <section className="detail-section">
        <div className="detail-section-heading">
          <p className="eyebrow">زمین‌های این سالن</p>
          <h2>زمین مناسب خود را انتخاب کنید</h2>
          <p>هر نوبت رزرو ۹۰ دقیقه است.</p>
        </div>
        {venue.courts.length ? (
          <div className="court-list">
            {venue.courts.map((court) => (
              <article className="court-card" key={court.id}>
                <div>
                  <h3>{court.name}</h3>
                  <p>{court.description || "زمین فوتسال"}</p>
                  <span className="court-facts">
                    <Clock3 size={16} /> نوبت‌های ۹۰ دقیقه‌ای · قیمت پایه:{" "}
                    {Number(court.price_90_minutes || 0).toLocaleString(
                      "fa-AF",
                    )}{" "}
                    افغانی
                  </span>
                </div>
                <Link
                  className="button button-primary"
                  to={`/book/${venue.slug}?court=${court.id}`}
                >
                  انتخاب زمین <ArrowLeft size={16} />
                </Link>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState
            title="زمین فعالی موجود نیست"
            copy="لطفاً بعداً دوباره بررسی کنید."
          />
        )}
      </section>
    </div>
  );
}
