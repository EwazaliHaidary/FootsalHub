const image = (id, width = 1200) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=85`;

const weeklySchedule = [
  ["Monday", "06:00", "23:00"],
  ["Tuesday", "06:00", "23:00"],
  ["Wednesday", "06:00", "23:00"],
  ["Thursday", "06:00", "23:00"],
  ["Friday", "06:00", "00:00"],
  ["Saturday", "07:00", "00:00"],
  ["Sunday", "08:00", "22:00"],
].map(([weekday, openingTime, closingTime]) => ({
  weekday,
  openingTime,
  closingTime,
  isClosed: false,
}));

const makeCourt = (id, name, duration, description, isActive = true) => ({
  id,
  name,
  description,
  duration,
  isActive,
  surface: "FIFA-grade artificial turf",
  schedule: weeklySchedule.map((entry) => ({ ...entry })),
});

export const venues = [
  {
    id: "venue-1",
    slug: "urban-pitch-kabul",
    name: "Urban Pitch Kabul",
    city: "Kabul",
    address: "Darulaman Road, District 6",
    phone: "+93 700 123 456",
    email: "play@urbanpitch.demo",
    description:
      "A considered, competition-ready venue with four climate-controlled courts, lounge seating, and a dedicated match-day team.",
    image: image("photo-1575361204480-aadea25e6e68"),
    gallery: [
      image("photo-1575361204480-aadea25e6e68"),
      image("photo-1553778263-73a83bab9b0c"),
      image("photo-1540747913346-19e32dc3e97e"),
    ],
    isActive: true,
    courts: [
      makeCourt("court-1", "Arena One", 90, "Premier indoor pitch with spectator seating."),
      makeCourt("court-2", "Arena Two", 60, "Fast-sided court for weekday leagues."),
      makeCourt("court-3", "The Cage", 90, "High-energy enclosed five-a-side court."),
    ],
  },
  {
    id: "venue-2",
    slug: "northside-football-club",
    name: "Northside Football Club",
    city: "Kabul",
    address: "Airport Road, District 15",
    phone: "+93 701 442 188",
    email: "hello@northside.demo",
    description:
      "A community-focused club where serious football and easy social play share the same excellent facilities.",
    image: image("photo-1553778263-73a83bab9b0c"),
    gallery: [
      image("photo-1553778263-73a83bab9b0c"),
      image("photo-1579952363873-27f3bade9f55"),
      image("photo-1517927033932-b3d18e61fb3a"),
    ],
    isActive: true,
    courts: [
      makeCourt("court-4", "North Court", 90, "Indoor court with broadcast lighting."),
      makeCourt("court-5", "Community Court", 120, "Spacious pitch for extended sessions."),
    ],
  },
  {
    id: "venue-3",
    slug: "summit-sports-house",
    name: "Summit Sports House",
    city: "Herat",
    address: "Gawhar Shad Avenue",
    phone: "+93 702 655 008",
    email: "team@summit.demo",
    description:
      "Purpose-built futsal, refined recovery spaces, and an easy booking experience for teams at every level.",
    image: image("photo-1540747913346-19e32dc3e97e"),
    gallery: [
      image("photo-1540747913346-19e32dc3e97e"),
      image("photo-1579952363873-27f3bade9f55"),
      image("photo-1517927033932-b3d18e61fb3a"),
    ],
    isActive: false,
    courts: [makeCourt("court-6", "Summit Main", 90, "Main show court.", false)],
  },
];

export const testimonials = [
  {
    quote: "FutsalHub makes organising our weekly game feel effortless. Everyone knows where to be and when.",
    name: "Omid Rahimi",
    role: "Weekly captain · demo testimonial",
  },
  {
    quote: "The venue details are genuinely useful. We can pick the right court before anyone leaves home.",
    name: "Farzana Azizi",
    role: "Customer · demo testimonial",
  },
  {
    quote: "It is the first booking flow that feels built for how a venue actually operates.",
    name: "Sami Qaderi",
    role: "Venue manager · demo testimonial",
  },
];

export const managerMetrics = [
  { label: "Total bookings", value: "148", trend: "+12.6%", tone: "emerald" },
  { label: "Today’s bookings", value: "18", trend: "6 remaining", tone: "blue" },
  { label: "Pending review", value: "07", trend: "Needs attention", tone: "amber" },
  { label: "Active courts", value: "03", trend: "All operational", tone: "violet" },
];

const today = new Date();
const isoOffset = (offset) => {
  const date = new Date(today);
  date.setDate(today.getDate() + offset);
  return date.toISOString().slice(0, 10);
};

export const demoBookings = [
  { id: "BK-1048", customer: "Ahmad Karimi", court: "Arena One", date: isoOffset(0), time: "18:00", status: "confirmed", total: "1,800 AFN" },
  { id: "BK-1049", customer: "Layla Noor", court: "Arena Two", date: isoOffset(0), time: "20:30", status: "pending", total: "1,200 AFN" },
  { id: "BK-1050", customer: "Kabul United", court: "The Cage", date: isoOffset(1), time: "19:30", status: "pending", total: "1,800 AFN" },
  { id: "BK-1051", customer: "Hamid Safi", court: "Arena One", date: isoOffset(2), time: "17:00", status: "confirmed", total: "1,800 AFN" },
];

export const demoExceptions = [
  {
    id: "exception-1",
    courtId: "court-1",
    date: isoOffset(4),
    openingTime: "10:00",
    closingTime: "22:00",
    isClosed: false,
    reason: "Private event setup",
  },
  {
    id: "exception-2",
    courtId: "court-2",
    date: isoOffset(7),
    openingTime: null,
    closingTime: null,
    isClosed: true,
    reason: "Court maintenance",
  },
];

export const adminMetrics = [
  { label: "Platform users", value: "2,481", detail: "+8.2% this month" },
  { label: "Live venues", value: "86", detail: "4 awaiting review" },
  { label: "Courts", value: "219", detail: "96% active" },
  { label: "Bookings", value: "1,942", detail: "Demo reporting data" },
];

export const getDateOptions = (days = 10) =>
  Array.from({ length: days }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() + index);
    return {
      value: date.toISOString().slice(0, 10),
      weekday: new Intl.DateTimeFormat("en", { weekday: "short" }).format(date),
      day: new Intl.DateTimeFormat("en", { day: "numeric" }).format(date),
      month: new Intl.DateTimeFormat("en", { month: "short" }).format(date),
    };
  });

export const buildDemoSlots = (court, dateString) => {
  if (!court || !dateString) return [];
  const date = new Date(`${dateString}T12:00:00`);
  const weekday = new Intl.DateTimeFormat("en", { weekday: "long" }).format(date);
  const rule = court.schedule.find((item) => item.weekday === weekday);
  if (!rule || rule.isClosed || !court.isActive) return [];

  const [openHour, openMinute] = rule.openingTime.split(":").map(Number);
  let [closeHour, closeMinute] = rule.closingTime.split(":").map(Number);
  if (closeHour === 0) closeHour = 24;
  const start = openHour * 60 + openMinute;
  const end = closeHour * 60 + closeMinute;
  const slots = [];
  for (let minute = start; minute + court.duration <= end; minute += court.duration) {
    const hour = Math.floor(minute / 60) % 24;
    const formatted = `${String(hour).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
    const seed = `${court.id}-${dateString}-${minute}`.split("").reduce((sum, char) => sum + char.charCodeAt(0), 0);
    slots.push({ time: formatted, available: seed % 7 !== 0 });
  }
  return slots;
};
