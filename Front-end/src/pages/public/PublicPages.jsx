import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Check, ChevronRight, Clock3, MapPin, Search, SlidersHorizontal, Sparkles, Star, Trophy, UsersRound } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { testimonials } from "../../data/demoData";
import { venueService } from "../../services/venueService";
import { EmptyState, SectionHeading } from "../../components/ui";

export function VenueCard({ venue, featured = false }) {
  return (
    <article className={`venue-card ${featured ? "venue-card-featured" : ""}`}>
      <div className="venue-image"><img src={venue.image} alt={`${venue.name} futsal court`} /><span className={venue.isActive ? "availability active" : "availability"}>{venue.isActive ? "Open for discovery" : "Temporarily unavailable"}</span></div>
      <div className="venue-card-body"><div className="venue-card-title"><div><h3>{venue.name}</h3><p><MapPin size={14} /> {venue.city}</p></div><span className="court-count">{venue.courts.length} courts</span></div><p className="venue-description">{venue.description}</p><div className="venue-card-footer"><span>{venue.phone}</span><Link to={`/venues/${venue.slug}`} className="text-link">View details <ArrowRight size={16} /></Link></div></div>
    </article>
  );
}

export function HomePage() {
  const { data: venues = [], isLoading } = useQuery({ queryKey: ["venues"], queryFn: venueService.getAll });
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.get("q") || "";
  const submitSearch = (event) => {
    event.preventDefault();
    const input = new FormData(event.currentTarget).get("query");
    setSearchParams(input ? { q: input } : {});
    window.location.assign(`/venues${input ? `?q=${encodeURIComponent(input)}` : ""}`);
  };
  return <>
    <section className="hero-section"><div className="hero-copy"><p className="eyebrow light"><Sparkles size={14} /> Local football, raised</p><h1>Your next great game<br /><em>starts here.</em></h1><p>Find considered futsal venues, choose the right court, and organise play in minutes—not message threads.</p><form className="hero-search" onSubmit={submitSearch}><Search size={20} /><input name="query" defaultValue={query} placeholder="Search a venue or city" aria-label="Search a venue or city" /><button className="button button-primary" type="submit">Explore venues <ArrowRight size={17} /></button></form><div className="hero-proof"><span><strong>86+</strong> partner venues</span><span><strong>15k</strong> players connected</span><span><strong>4.9/5</strong> demo satisfaction</span></div></div><div className="hero-visual"><div className="hero-orbit orbit-one" /><div className="hero-orbit orbit-two" /><img src="https://images.unsplash.com/photo-1575361204480-aadea25e6e68?auto=format&fit=crop&w=1400&q=90" alt="Players on an illuminated futsal pitch" /><div className="hero-float-card"><span className="pulse-dot" /> <div><strong>Tonight, made simple</strong><small>Choose a court that fits your team</small></div></div></div></section>
    <section className="section section-soft"><SectionHeading eyebrow="Made for match days" title="The right venue is closer than you think." copy="A curated starting point for your next five-a-side game." action={<Link className="text-link" to="/venues">Browse all venues <ArrowRight size={16} /></Link>} /><div className="venue-grid">{isLoading ? <p className="loading-copy">Finding great pitches…</p> : venues.filter((venue) => venue.isActive).slice(0, 3).map((venue) => <VenueCard key={venue.id} venue={venue} featured />)}</div></section>
    <section className="section how-section"><div className="how-intro"><p className="eyebrow">A clearer way to play</p><h2>From idea to kickoff in three simple moves.</h2><p>FutsalHub keeps the details visible: court type, local availability, duration, and venue information.</p><Link className="button button-dark" to="/how-it-works">See how it works <ArrowRight size={17} /></Link></div><div className="steps-list">{[["01", "Discover your place", "Compare venues, courts, and the details your team actually cares about.", MapPin], ["02", "Choose your time", "See only the available slots for the court and date you select.", Clock3], ["03", "Arrive ready to play", "Review the booking, share it with your team, and take the pitch.", Trophy]].map(([number, title, copy, Icon]) => <article key={number} className="step-card"><span>{number}</span><Icon size={26} /><h3>{title}</h3><p>{copy}</p></article>)}</div></section>
    <section className="section benefits-section"><div className="benefit-visual"><div className="pitch-lines" /><div className="benefit-note"><UsersRound size={20} /><strong>Built around your team</strong><span>Share a clear plan, not a dozen messages.</span></div></div><div className="benefit-copy"><p className="eyebrow">Play better together</p><h2>Less coordination.<br />More football.</h2><p>Every part of FutsalHub is designed to remove friction from local sport—from finding a court to managing a venue.</p><ul><li><Check size={18} /> Court-specific time availability</li><li><Check size={18} /> Clear venue and contact details</li><li><Check size={18} /> Flexible durations set by each venue</li></ul></div></section>
    <section className="section testimonials-section"><SectionHeading eyebrow="Community voices" title="Good football has a way of bringing people back." copy="The following feedback is demo content for this prototype." /><div className="testimonial-grid">{testimonials.map((item) => <figure key={item.name}><div className="stars">{Array.from({ length: 5 }, (_, index) => <Star key={index} size={15} fill="currentColor" />)}</div><blockquote>“{item.quote}”</blockquote><figcaption><strong>{item.name}</strong><span>{item.role}</span></figcaption></figure>)}</div></section>
    <section className="cta-section"><div><p className="eyebrow light">Ready when your team is</p><h2>Make the next game<br />the easy one.</h2></div><Link className="button button-light" to="/venues">Find a venue <ArrowRight size={17} /></Link></section>
  </>;
}

export function ExploreVenuesPage() {
  const { data: venues = [], isLoading, isError } = useQuery({ queryKey: ["venues"], queryFn: venueService.getAll });
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.get("q") || "";
  const city = searchParams.get("city") || "all";
  const sort = searchParams.get("sort") || "featured";
  const setFilter = (key, value) => { const next = new URLSearchParams(searchParams); value && value !== "all" ? next.set(key, value) : next.delete(key); setSearchParams(next); };
  const filtered = venues.filter((venue) => `${venue.name} ${venue.city}`.toLowerCase().includes(query.toLowerCase()) && (city === "all" || venue.city === city)).sort((a, b) => sort === "name" ? a.name.localeCompare(b.name) : Number(b.isActive) - Number(a.isActive));
  const cities = [...new Set(venues.map((venue) => venue.city))];
  return <div className="page-shell"><section className="page-hero"><p className="eyebrow">Explore venues</p><h1>Find a pitch worth<br /><em>showing up for.</em></h1><p>Search and compare local courts before you commit the group chat.</p></section><section className="listing-toolbar"><label className="search-control"><Search size={18} /><input value={query} onChange={(event) => setFilter("q", event.target.value)} placeholder="Venue name or city" /></label><label className="select-control"><MapPin size={17} /><select value={city} onChange={(event) => setFilter("city", event.target.value)}><option value="all">All cities</option>{cities.map((item) => <option key={item} value={item}>{item}</option>)}</select></label><label className="select-control"><SlidersHorizontal size={17} /><select value={sort} onChange={(event) => setFilter("sort", event.target.value)}><option value="featured">Recommended</option><option value="name">Name A–Z</option></select></label></section><div className="listing-meta"><span>{filtered.length} venue{filtered.length !== 1 ? "s" : ""} found</span><span>Availability is shown from demo data.</span></div>{isLoading && <p className="loading-copy">Loading venues…</p>}{isError && <EmptyState title="We could not load venues" copy="Please try again shortly." />}{!isLoading && !isError && (filtered.length ? <div className="venue-grid listing-grid">{filtered.map((venue) => <VenueCard key={venue.id} venue={venue} />)}</div> : <EmptyState title="No venues match that search" copy="Try another city or clear the search." />)}</div>;
}

export function InfoPage({ type }) {
  const pages = {
    "how-it-works": ["How it works", "A calmer booking flow for players and better visibility for venues.", "Every available time is calculated for the exact court and date selected. This prototype demonstrates the interface; a future API will provide live availability."],
    about: ["About FutsalHub", "A better local football ritual starts with a better first step.", "FutsalHub is a product concept for connecting players and venue operators through an elegant, practical booking experience."],
    contact: ["Contact", "Questions, partnership ideas, or venue enquiries?", "This contact area is presented as a prototype until a support API or mail workflow is connected."],
  };
  const [eyebrow, title, copy] = pages[type];
  return <section className="info-page"><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p>{copy}</p>{type === "contact" && <a className="button button-primary" href="mailto:hello@futsalhub.demo">Email the demo team <ChevronRight size={17} /></a>}</section>;
}
