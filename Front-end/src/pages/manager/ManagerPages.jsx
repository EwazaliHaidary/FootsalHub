import VenuePhoto from "../../components/VenuePhoto";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  Check,
  Clock3,
  Edit3,
  ImageUp,
  Plus,
  Search,
  Trash2,
  XCircle,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";

import { EmptyState, MetricCard, Modal, StatusPill } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { hasQuote, isBookableSlot, quotedPriceLabel, sameSlotQuote } from "../../utils/slotQuote";
import { bookingService } from "../../services/bookingService";
import { venueService } from "../../services/venueService";
import { SolarDateInput } from "./Scope";
import { solarLabel } from "../../utils/solarDate";
import { paymentStatusLabel } from "../../utils/managementLabels";

const weekdays = [
  "دوشنبه",
  "سه‌شنبه",
  "چهارشنبه",
  "پنج‌شنبه",
  "جمعه",
  "شنبه",
  "یکشنبه",
];

const staffRoles = [
  ["receptionist", "پذیرش"],
  ["finance_manager", "مدیر مالی"],
];

const errorMessage = (error) =>
  error.response?.data?.error?.message || "درخواست انجام نشد. لطفاً دوباره تلاش کنید.";

const statusLabel = (status) => ({ all: "همه", pending: "در انتظار", confirmed: "تأیید شده", rejected: "رد شده", cancelled: "لغو شده", completed: "تکمیل شده" })[status] || status;

const formatDateTime = (value) =>
  new Intl.DateTimeFormat("fa-AF", {
    timeZone: "Asia/Kabul",
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));

const today = () => {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Kabul", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
};

function useManagedVenues() {
  return useQuery({
    queryKey: ["managed-venues"],
    queryFn: venueService.managed,
  });
}

function selectVenue(venues, selectedVenueId) {
  return (
    venues.find((venue) => String(venue.id) === String(selectedVenueId)) ||
    venues.find((venue) => String(venue.id) === localStorage.getItem("futsalhub-venue")) ||
    venues[0] ||
    null
  );
}

function VenuePicker({ venues, value, onChange, disabled = false }) {
  if (venues.length < 2) return null;

  return (
    <label className="select-control venue-picker">
      <span className="sr-only">انتخاب سالن</span>
      <select disabled={disabled} value={value || localStorage.getItem("futsalhub-venue") || venues[0].id} onChange={(event) => { localStorage.setItem("futsalhub-venue", event.target.value); onChange(event.target.value); }}>
        {venues.map((venue) => (
          <option key={venue.id} value={venue.id}>
            {venue.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function EmptyManagedVenue() {
  return (
    <EmptyState
      title="سالنی برای مدیریت ندارید"
      copy="از مدیر کل بخواهید شما را به‌عنوان مدیر سالن اضافه کند."
    />
  );
}

export function ManagerOverview() {
  const { data: venues = [], isLoading: venuesLoading } = useManagedVenues();
  const { data: bookings = [], isLoading: bookingsLoading } = useQuery({
    queryKey: ["managed-bookings"],
    queryFn: bookingService.managed,
  });

  if (venuesLoading || bookingsLoading) {
    return <p className="loading-copy">در حال بارگذاری مدیریت سالن…</p>;
  }
  if (!venues.length) return <EmptyManagedVenue />;

  const metrics = [
    ["همه رزروها", bookings.length, "سالن‌های زیر مدیریت شما", "emerald"],
    [
      "در انتظار",
      bookings.filter((booking) => booking.status === "pending").length,
      "در انتظار بررسی",
      "amber",
    ],
    [
      "تأیید شده",
      bookings.filter((booking) => booking.status === "confirmed").length,
      "بازی‌های آینده",
      "blue",
    ],
    [
      "امروز",
      bookings.filter((booking) => booking.start_at.slice(0, 10) === today()).length,
      "برنامهٔ امروز",
      "violet",
    ],
  ];

  return (
    <>
      <div className="dashboard-intro">
        <div>
          <p className="eyebrow">{venues[0].name}</p>
          <h2>نمای کلی سالن شما</h2>
          <p>وضعیت رزروهای سالن‌های زیر مدیریت خود را ببینید.</p>
        </div>
      </div>

      <div className="metric-grid">
        {metrics.map(([label, value, trend, tone]) => (
          <MetricCard
            key={label}
            label={label}
            value={value}
            trend={trend}
            tone={tone}
          />
        ))}
      </div>

      <section className="dashboard-card recent-table">
        <div className="card-heading">
          <div>
            <p className="eyebrow">رزروهای آینده</p>
            <h3>فعالیت‌های اخیر</h3>
          </div>
        </div>
        {bookings.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>مشتری</th>
                  <th>زمین</th>
                  <th>زمان</th>
                  <th>وضعیت</th>
                </tr>
              </thead>
              <tbody>
                {bookings.slice(0, 10).map((booking) => (
                  <tr key={booking.id}>
                    <td>{booking.customer_name}</td>
                    <td>{booking.court_name}</td>
                    <td>{formatDateTime(booking.start_at)}</td>
                    <td>
                      <StatusPill status={booking.status}>
                        {statusLabel(booking.status)}
                      </StatusPill>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="هنوز رزروی ثبت نشده است" copy="رزروهای تازه اینجا نمایش داده می‌شوند." />
        )}
      </section>
    </>
  );
}

function StaffMemberships({ venue }) {
  const { user } = useAuth();
  const client = useQueryClient();
  const [draft, setDraft] = useState({ user_identifier: "", role: "receptionist" });
  const memberships = useQuery({
    queryKey: ["venue-memberships", venue.id],
    queryFn: () => venueService.memberships(venue.id),
  });
  const currentMembership = memberships.data?.find(
    (membership) => membership.user_id === user.id,
  );
  const roleChoices =
    currentMembership?.role === "owner"
      ? [["manager", "مدیر"], ...staffRoles]
      : staffRoles;

  const create = useMutation({
    mutationFn: () => venueService.createMembership(venue.id, draft),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ["venue-memberships", venue.id] });
      setDraft({ user_identifier: "", role: roleChoices[0][0] });
    },
  });
  const update = useMutation({
    mutationFn: ({ id, values }) => venueService.updateMembership(id, values),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: ["venue-memberships", venue.id] }),
  });

  return (
    <section className="dashboard-card staff-membership-card">
      <div className="card-heading">
        <div>
          <p className="eyebrow">کارکنان سالن</p>
          <h3>دسترسی کارکنان</h3>
        </div>
      </div>

      <form
        className="inline-form"
        onSubmit={(event) => {
          event.preventDefault();
          create.mutate();
        }}
      >
        <label>
          نام کاربری یا ایمیل
          <input
            value={draft.user_identifier}
            onChange={(event) =>
              setDraft({ ...draft, user_identifier: event.target.value })
            }
            placeholder="staff@example.com"
            required
          />
        </label>
        <label>
          نقش
          <select
            value={draft.role}
            onChange={(event) => setDraft({ ...draft, role: event.target.value })}
          >
            {roleChoices.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button className="button button-primary" disabled={create.isPending}>
          <Plus size={16} /> افزودن کارمند
        </button>
      </form>
      {create.isError && <p className="form-error">{errorMessage(create.error)}</p>}

      {memberships.isLoading ? (
        <p className="loading-copy">در حال بارگذاری کارکنان…</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>شخص</th>
                <th>نقش</th>
                <th>دسترسی</th>
              </tr>
            </thead>
            <tbody>
              {memberships.data?.map((membership) => (
                <MembershipRow
                  key={membership.id}
                  membership={membership}
                  currentRole={currentMembership?.role}
                  roleChoices={roleChoices}
                  isSaving={update.isPending}
                  onUpdate={(id, values) => update.mutate({ id, values })}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function MembershipRow({
  membership,
  currentRole,
  roleChoices,
  isSaving,
  onUpdate,
}) {
  const protectedMembership =
    membership.role === "owner" ||
    (currentRole === "manager" && membership.role === "manager");
  const choices = protectedMembership
    ? [[membership.role, membership.role === "owner" ? "مالک" : "مدیر"], ...roleChoices]
    : roleChoices;

  return (
    <tr>
      <td>
        <strong>{membership.username}</strong>
        <br />
        <small>{membership.email}</small>
      </td>
      <td>
        <select
          value={membership.role}
          disabled={protectedMembership}
          onChange={(event) => onUpdate(membership.id, { role: event.target.value })}
        >
          {choices.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </td>
      <td>
        <button
          className={membership.is_active ? "manager-toggle on" : "manager-toggle"}
          disabled={protectedMembership || isSaving}
          onClick={() =>
            onUpdate(membership.id, { is_active: !membership.is_active })
          }
        >
          <span /> {membership.is_active ? "فعال" : "غیرفعال"}
        </button>
      </td>
    </tr>
  );
}

export function VenueManagementPage() {
  const { data: venues = [], isLoading } = useManagedVenues();
  const client = useQueryClient();
  const [selectedVenueId, setSelectedVenueId] = useState("");
  const [draft, setDraft] = useState(null);
  const writing = useRef(false);
  const venue = selectVenue(venues, selectedVenueId);
  const scoped = draft?.venueId === venue?.id ? draft : null;
  const imageFile = scoped?.imageFile ?? null;
  const logoFile = scoped?.logoFile ?? null;
  const patchDraft = (changes) => setDraft((old) =>
    ({ ...(old?.venueId === venue.id ? old : {}), ...changes, venueId: venue.id }));

  const save = useMutation({
    mutationFn: ({ id, payload }) => venueService.updateManaged(id, payload),
    networkMode: "always",
    retry: false,
    onSettled: () => { writing.current = false; },
    onSuccess: (_data, { id }) => {
      for (const key of ["venues", "featured-venues", "venue"]) client.invalidateQueries({ queryKey: [key] });
      client.invalidateQueries({ queryKey: ["managed-venues"] });
      setDraft((old) => old?.venueId === id ? null : old);
    },
  });

  if (isLoading) return <p className="loading-copy">در حال بارگذاری سالن…</p>;
  if (!venue) return <EmptyManagedVenue />;

  const values = scoped?.values ?? {
    name: venue.name,
    description: venue.description || "",
    phone_number: venue.phone_number,
    email: venue.email || "",
    address: venue.address,
    province: venue.province || "",
    city: venue.city,
    district: venue.district || "",
    latitude: venue.latitude || "",
    longitude: venue.longitude || "",
  };

  const updateField = (event) => {
    const { name, type, checked, value } = event.target;
    patchDraft({ values: { ...values, [name]: type === "checkbox" ? checked : value } });
  };

  const saveVenue = (event) => {
    event.preventDefault();
    if (writing.current || save.isPending) return;
    const payload = imageFile || logoFile ? new FormData() : { ...values, latitude: values.latitude || null, longitude: values.longitude || null };

    if (imageFile || logoFile) {
      Object.entries(values).forEach(([key, value]) => {
        if (value !== "" || !["latitude", "longitude"].includes(key)) payload.append(key, value);
      });
      if (imageFile) payload.append("image", imageFile);
      if (logoFile) payload.append("logo", logoFile);
    }

    writing.current = true;
    save.mutate({ id: venue.id, payload });
  };

  return (
    <>
      <div className="dashboard-intro">
        <div>
          <p className="eyebrow">معلومات سالن</p>
          <h2>مشخصات سالن خود را مدیریت کنید</h2>
          <p>تغییرات برای سالن زیر مدیریت شما ذخیره می‌شود.</p>
        </div>
        <VenuePicker
          venues={venues}
          value={selectedVenueId}
          disabled={save.isPending}
          onChange={(id) => {
            if (writing.current) return;
            setSelectedVenueId(id);
            setDraft(null);
          }}
        />
      </div>

      <div className="venue-admin-grid">
        <section className="dashboard-card venue-preview">
          <VenuePhoto src={venue.image_url} name={venue.name} />
          <div>
            <StatusPill status={venue.is_active ? "active" : "inactive"}>
              {venue.is_active ? "فعال برای مشتریان" : "پنهان از مشتریان"}
            </StatusPill>
            <h3>{values.name}</h3>
            <p>{values.address}</p>
          </div>
        </section>

        <form key={venue.id} className="dashboard-card venue-form" onSubmit={saveVenue}>
          <div className="card-heading">
            <div>
              <p className="eyebrow">معلومات اصلی</p>
              <h3>مشخصات سالن</h3>
            </div>
          </div>
          <div className="form-grid">
            <label>
              نام سالن
              <input name="name" value={values.name} onChange={updateField} required />
            </label>
            <label>
              ایمیل
              <input name="email" type="email" value={values.email} onChange={updateField} />
            </label>
            <label>
              شماره تماس
              <input
                name="phone_number"
                value={values.phone_number}
                onChange={updateField}
                required
              />
            </label>
            <label>
              استان
              <input name="province" value={values.province} onChange={updateField} />
            </label>
            <label>
              شهر
              <input name="city" value={values.city} onChange={updateField} required />
            </label>
            <label>
              ساحه
              <input name="district" value={values.district} onChange={updateField} />
            </label>
            <label className="full-width">
              آدرس
              <input name="address" value={values.address} onChange={updateField} required />
            </label>
            <label>عرض جغرافیایی<input name="latitude" type="number" step="0.000001" value={values.latitude} onChange={updateField} /></label>
            <label>طول جغرافیایی<input name="longitude" type="number" step="0.000001" value={values.longitude} onChange={updateField} /></label>
            <label className="full-width">
              توضیحات
              <textarea
                name="description"
                rows="5"
                value={values.description}
                onChange={updateField}
              />
            </label>
            <label>
              تصویر پوششی سالن
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={save.isPending}
                onChange={(event) => patchDraft({ imageFile: event.target.files?.[0] || null })}
              />
            </label>
            <label>نشان سالن<input type="file" accept="image/jpeg,image/png,image/webp" disabled={save.isPending} onChange={(event) => patchDraft({ logoFile: event.target.files?.[0] || null })} /></label>
          </div>
          {save.isError && <p className="form-error" role="alert">{errorMessage(save.error)}</p>}
          <button className="button button-primary" disabled={save.isPending}>
            <ImageUp size={17} /> {save.isPending ? "در حال ذخیره…" : "ذخیره سالن"}
          </button>
        </form>
      </div>

      {venue.access?.staff && <StaffMemberships venue={venue} />}
    </>
  );
}

function CourtForm({ court, onSubmit, isSaving }) {
  const [draft, setDraft] = useState(
    court
      ? {
          name: court.name,
          description: court.description || "",
          default_booking_duration: court.default_booking_duration,
          price_90_minutes: court.price_90_minutes,
        }
      : { name: "", description: "", default_booking_duration: 90, price_90_minutes: "0.00" },
  );
  const [hasAlternatePrice, setHasAlternatePrice] = useState(court?.alternate_price_90_minutes != null);
  const [alternatePrice, setAlternatePrice] = useState(court?.alternate_price_90_minutes ?? "");
  const [alternateStart, setAlternateStart] = useState(court?.alternate_price_starts_at?.slice(0, 5) || "14:00");
  const [alternateEnd, setAlternateEnd] = useState(court?.alternate_price_ends_at?.slice(0, 5) || "02:00");
  const badAlternate = hasAlternatePrice && alternateStart === alternateEnd;
  const [percent, setPercent] = useState(court?.discount_percent ?? 0);
  const [startsOn, setStartsOn] = useState(court?.discount_starts_on || today);
  const [endsOn, setEndsOn] = useState(court?.discount_ends_on || today);
  const hasDiscount = Number(percent) > 0;
  const badWindow = hasDiscount && endsOn < startsOn;

  const title = court ? "ویرایش زمین" : "افزودن زمین";

  return (
    <form
      className="modal-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (!badWindow && !badAlternate && !isSaving) onSubmit({
          ...draft,
          alternate_price_90_minutes: hasAlternatePrice ? alternatePrice : null,
          alternate_price_starts_at: hasAlternatePrice ? alternateStart : null,
          alternate_price_ends_at: hasAlternatePrice ? alternateEnd : null,
          discount_percent: Number(percent),
          discount_starts_on: hasDiscount ? startsOn : null,
          discount_ends_on: hasDiscount ? endsOn : null,
        });
      }}
    >
      <label>
        نام زمین
        <input
          autoFocus
          value={draft.name}
          onChange={(event) => setDraft({ ...draft, name: event.target.value })}
          required
        />
      </label>
      <label>قیمت پایهٔ هر ۹۰ دقیقه (افغانی)<input type="number" min="0" step="0.01" value={draft.price_90_minutes} onChange={(event) => setDraft({ ...draft, price_90_minutes: event.target.value })} required /></label>
      <label><input type="checkbox" checked={hasAlternatePrice} onChange={(event) => setHasAlternatePrice(event.target.checked)} /> نرخ دوم در ساعت‌های مشخص</label>
      {hasAlternatePrice && <>
        <label>نرخ دوم هر ۹۰ دقیقه (افغانی)<input type="number" min="0" step="0.01" value={alternatePrice} onChange={(event) => setAlternatePrice(event.target.value)} required /></label>
        <div className="form-grid">
          <label>آغاز نرخ دوم<input type="time" dir="ltr" value={alternateStart} onChange={(event) => setAlternateStart(event.target.value)} required /></label>
          <label>پایان نرخ دوم<input type="time" dir="ltr" value={alternateEnd} onChange={(event) => setAlternateEnd(event.target.value)} required /></label>
        </div>
        <p className="muted">قیمت از روی ساعت شروع رزرو به وقت کابل حساب می‌شود. پایان زودتر از آغاز یعنی روز بعد؛ بیرون این بازه نرخ پایه است.</p>
        {badAlternate && <p className="form-error" role="alert">آغاز و پایان نرخ دوم نباید یکسان باشد.</p>}
      </>}
      <label>
        درصد تخفیف (صفر یعنی بدون تخفیف)
        <input type="number" min="0" max="100" step="1" required value={percent} onChange={(event) => setPercent(event.target.value)} />
      </label>
      {hasDiscount && <>
        <div className="form-grid">
          <SolarDateInput label="آغاز تخفیف" value={startsOn} onChange={setStartsOn} />
          <SolarDateInput label="آخرین روز تخفیف" value={endsOn} onChange={setEndsOn} />
        </div>
        <p className="muted">تخفیف روی تاریخ بازی به وقت کابل اعمال می‌شود، شامل روز پایان.</p>
        {badWindow && <p className="form-error" role="alert">روز پایان نباید پیش از آغاز باشد.</p>}
      </>}
      <label>
        توضیحات
        <textarea
          rows="4"
          value={draft.description}
          onChange={(event) => setDraft({ ...draft, description: event.target.value })}
        />
      </label>
      <button className="button button-primary" disabled={isSaving || badWindow || badAlternate}>
        {isSaving ? "در حال ذخیره…" : title}
      </button>
    </form>
  );
}

export function CourtsPage() {
  const { data: venues = [], isLoading: venuesLoading } = useManagedVenues();
  const client = useQueryClient();
  const [selectedVenueId, setSelectedVenueId] = useState("");
  const [modal, setModal] = useState(null);
  const venue = selectVenue(venues, selectedVenueId);
  const courts = useQuery({
    queryKey: ["courts", venue?.id],
    queryFn: () => venueService.courts(venue.id),
    enabled: Boolean(venue),
  });

  const create = useMutation({
    mutationFn: (payload) => venueService.createCourt(venue.id, payload),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ["courts", venue.id] });
      setModal(null);
    },
  });
  const update = useMutation({
    mutationFn: ({ id, payload }) => venueService.updateCourt(id, payload),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ["courts", venue?.id] });
      client.invalidateQueries({ queryKey: ["availability"] });
      client.invalidateQueries({ queryKey: ["venue", venue?.slug] });
      setModal(null);
    },
  });

  if (venuesLoading) return <p className="loading-copy">در حال بارگذاری زمین‌ها…</p>;
  if (!venue) return <EmptyManagedVenue />;

  return (
    <>
      <div className="dashboard-intro">
        <div>
          <p className="eyebrow">مدیریت زمین‌ها</p>
          <h2>زمین‌های سالن خود را تنظیم کنید</h2>
          <p>معلومات زمین و دسترس‌بودن آن را تعیین کنید. رزرو عمومی همیشه ۹۰ دقیقه است.</p>
        </div>
        <div className="dashboard-actions">
          <VenuePicker
            venues={venues}
            value={selectedVenueId}
            onChange={setSelectedVenueId}
          />
          <button className="button button-primary" onClick={() => setModal({})}>
            <Plus size={17} /> افزودن زمین
          </button>
        </div>
      </div>

      {courts.isLoading ? (
        <p className="loading-copy">در حال بارگذاری زمین‌ها…</p>
      ) : courts.data?.length ? (
        <div className="manager-court-grid">
          {courts.data.map((court) => (
            <article className="manager-court-card" key={court.id}>
              <div className="court-icon">
                <Clock3 size={22} />
              </div>
              <div className="card-heading">
                <div>
                  <StatusPill status={court.isActive ? "active" : "inactive"}>
                    {court.isActive ? "فعال" : "غیرفعال"}
                  </StatusPill>
                  <h3>{court.name}</h3>
                  <p>{court.description || "توضیحی ثبت نشده است."}</p>
                </div>
                <button
                  className="icon-button"
                  aria-label={`ویرایش ${court.name}`}
                  onClick={() => setModal(court)}
                >
                  <Edit3 size={17} />
                </button>
              </div>
              <div className="court-meta">
                 <span>مدت رزرو: ۹۰ دقیقه · قیمت: {Number(court.price_90_minutes || 0).toLocaleString("fa-AF")} افغانی</span>
                {court.alternate_price_90_minutes != null && <span>
                  نرخ دوم: {Number(court.alternate_price_90_minutes).toLocaleString("fa-AF")} افغانی · <bdi>{court.alternate_price_starts_at?.slice(0, 5)}–{court.alternate_price_ends_at?.slice(0, 5)}</bdi>
                </span>}
                {court.discount_percent > 0 && <span>
                  تخفیف {court.discount_percent.toLocaleString("fa-AF")}٪ · {solarLabel(court.discount_starts_on)} تا {solarLabel(court.discount_ends_on)}
                </span>}
              </div>
              <button
                className={court.isActive ? "manager-toggle on" : "manager-toggle"}
                disabled={update.isPending}
                onClick={() =>
                  update.mutate({
                    id: court.id,
                    payload: { is_active: !court.isActive },
                  })
                }
              >
                <span /> {court.isActive ? "فعال برای رزرو" : "پنهان از رزرو"}
              </button>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState title="هنوز زمینی ثبت نشده است" copy="برای تنظیم برنامهٔ کاری، نخست یک زمین بسازید." />
      )}

      {modal !== null && (
        <Modal
          title={modal.id ? `ویرایش ${modal.name}` : "افزودن زمین"}
          onClose={() => setModal(null)}
        >
          <CourtForm
            court={modal.id ? modal : null}
            isSaving={create.isPending || update.isPending}
            onSubmit={(payload) => {
              if (modal.id) {
                update.mutate({ id: modal.id, payload });
              } else {
                create.mutate(payload);
              }
            }}
          />
          {(create.isError || update.isError) && (
            <p className="form-error">{errorMessage(create.error || update.error)}</p>
          )}
        </Modal>
      )}
    </>
  );
}

function ScheduleRow({ weekday, schedule, onSave, isSaving }) {
  const [draft, setDraft] = useState({
    weekday,
    opening_time: schedule?.opening_time || "09:00",
    closing_time: schedule?.closing_time || "21:00",
    is_closed: schedule?.is_closed || false,
  });

  return (
    <form
      className={draft.is_closed ? "weekday-row closed" : "weekday-row"}
      onSubmit={(event) => {
        event.preventDefault();
        onSave(draft);
      }}
    >
      <strong>{weekdays[weekday]}</strong>
      <label className="switch-label">
        <input
          type="checkbox"
          checked={!draft.is_closed}
          onChange={(event) => setDraft({ ...draft, is_closed: !event.target.checked })}
        />
        <span /> باز
      </label>
      <input
        aria-label={`زمان بازشدن ${weekdays[weekday]}`}
        type="time"
        disabled={draft.is_closed}
        value={draft.opening_time}
        onChange={(event) => setDraft({ ...draft, opening_time: event.target.value })}
      />
      <span>تا</span>
      <input
        aria-label={`زمان بسته‌شدن ${weekdays[weekday]}`}
        type="time"
        disabled={draft.is_closed}
        value={draft.closing_time}
        onChange={(event) => setDraft({ ...draft, closing_time: event.target.value })}
      />
      <button className="table-action" disabled={isSaving}>
        {isSaving ? "در حال ذخیره…" : schedule ? "ذخیره" : "ایجاد"}
      </button>
    </form>
  );
}

function ExceptionForm({ courtId, onCreated, isSaving, error }) {
  const [draft, setDraft] = useState(() => ({
    date: today(),
    opening_time: "09:00",
    closing_time: "21:00",
    is_closed: false,
    reason: "",
  }));
  const pastDate = draft.date < today();

  return (
    <form
      className="exception-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (pastDate || isSaving) return;
        onCreated(courtId, draft, () =>
          setDraft({
            date: today(),
            opening_time: "09:00",
            closing_time: "21:00",
            is_closed: false,
            reason: "",
          }),
        );
      }}
    >
      <SolarDateInput label="تاریخ استثنا" value={draft.date}
        onChange={(date) => setDraft((current) => ({ ...current, date }))} />
      {pastDate && <p className="form-error" role="alert">تاریخ استثنا نباید پیش از امروز به وقت کابل باشد.</p>}
      <label className="check-label">
        <input
          type="checkbox"
          checked={draft.is_closed}
          onChange={(event) => setDraft({ ...draft, is_closed: event.target.checked })}
        />
        بستن زمین در این روز
      </label>
      <div className="form-grid">
        <label>
          بازشدن
          <input
            type="time"
            disabled={draft.is_closed}
            value={draft.opening_time}
            onChange={(event) =>
              setDraft({ ...draft, opening_time: event.target.value })
            }
          />
        </label>
        <label>
          بسته‌شدن
          <input
            type="time"
            disabled={draft.is_closed}
            value={draft.closing_time}
            onChange={(event) =>
              setDraft({ ...draft, closing_time: event.target.value })
            }
          />
        </label>
      </div>
      <label>
        دلیل
        <textarea
          rows="3"
          value={draft.reason}
          onChange={(event) => setDraft({ ...draft, reason: event.target.value })}
          placeholder="تعطیلی، تعمیر یا برنامهٔ خصوصی"
        />
      </label>
      {error && <p className="form-error">{errorMessage(error)}</p>}
      <button className="button button-primary" disabled={pastDate || isSaving}>
        <Plus size={17} /> {isSaving ? "در حال افزودن…" : "افزودن استثنا"}
      </button>
    </form>
  );
}

export function SchedulesPage() {
  const { data: venues = [], isLoading: venuesLoading } = useManagedVenues();
  const client = useQueryClient();
  const [selectedVenueId, setSelectedVenueId] = useState("");
  const [selectedCourtId, setSelectedCourtId] = useState("");
  const venue = selectVenue(venues, selectedVenueId);
  const courts = useQuery({
    queryKey: ["courts", venue?.id],
    queryFn: () => venueService.courts(venue.id),
    enabled: Boolean(venue),
  });
  const court =
    courts.data?.find((item) => String(item.id) === String(selectedCourtId)) ||
    courts.data?.[0];
  const schedules = useQuery({
    queryKey: ["schedules", court?.id],
    queryFn: () => venueService.schedules(court.id),
    enabled: Boolean(court),
  });
  const exceptions = useQuery({
    queryKey: ["exceptions", court?.id],
    queryFn: () => venueService.exceptions(court.id),
    enabled: Boolean(court),
  });

  const refreshSchedules = () => {
    client.invalidateQueries({ queryKey: ["schedules", court?.id] });
    client.invalidateQueries({ queryKey: ["courts", venue?.id] });
  };
  const saveSchedule = useMutation({
    mutationFn: ({ schedule, payload }) =>
      schedule
        ? venueService.updateSchedule(schedule.id, payload)
        : venueService.createSchedule(court.id, payload),
    onSuccess: refreshSchedules,
  });
  const createException = useMutation({
    mutationFn: ({ courtId, payload }) => venueService.createException(courtId, payload),
    onSuccess: () => client.invalidateQueries({ queryKey: ["exceptions", court?.id] }),
  });
  const deleteException = useMutation({
    mutationFn: venueService.deleteException,
    onSuccess: () => client.invalidateQueries({ queryKey: ["exceptions", court?.id] }),
  });

  const rulesByWeekday = useMemo(
    () => new Map((schedules.data || []).map((schedule) => [schedule.weekday, schedule])),
    [schedules.data],
  );

  if (venuesLoading) return <p className="loading-copy">در حال بارگذاری برنامه‌ها…</p>;
  if (!venue) return <EmptyManagedVenue />;

  return (
    <>
      <div className="dashboard-intro">
        <div>
          <p className="eyebrow">برنامهٔ زمین‌ها</p>
          <h2>ساعت‌های کاری سالن را تعیین کنید</h2>
          <p>برنامهٔ هفتگی برای هر روز هفته است؛ استثنا فقط یک تاریخ را تغییر می‌دهد. ۰۰:۰۰ یعنی نیمه‌شب پایان همان روز.</p>
        </div>
        <VenuePicker
          venues={venues}
          value={selectedVenueId}
          onChange={(id) => {
            setSelectedVenueId(id);
            setSelectedCourtId("");
          }}
        />
      </div>

      {courts.isLoading ? (
        <p className="loading-copy">در حال بارگذاری زمین‌ها…</p>
      ) : !courts.data?.length ? (
        <EmptyState title="هنوز زمینی ثبت نشده است" copy="پیش از تنظیم برنامه، یک زمین بسازید." />
      ) : (
        <>
          <div className="schedule-tabs">
            {courts.data.map((item) => (
              <button
                key={item.id}
                className={item.id === court?.id ? "active" : ""}
                onClick={() => setSelectedCourtId(item.id)}
              >
                {item.name}
                <small>۹۰ دقیقه</small>
              </button>
            ))}
          </div>

          <div className="schedule-layout">
            <section className="dashboard-card">
              <div className="card-heading">
                <div>
                  <p className="eyebrow">برنامهٔ هفتگی</p>
                  <h3>{court?.name}</h3>
                </div>
              </div>
              <div className="weekly-schedule">
                {weekdays.map((_, weekday) => {
                  const schedule = rulesByWeekday.get(weekday);
                  return (
                    <ScheduleRow
                      key={
                        schedule
                          ? `${schedule.id}-${schedule.opening_time}-${schedule.closing_time}-${schedule.is_closed}`
                          : `new-${weekday}`
                      }
                      weekday={weekday}
                      schedule={schedule}
                      isSaving={saveSchedule.isPending}
                      onSave={(payload) =>
                        saveSchedule.mutate({ schedule, payload })
                      }
                    />
                  );
                })}
              </div>
              {saveSchedule.isError && (
                <p className="form-error">{errorMessage(saveSchedule.error)}</p>
              )}
            </section>

            <section className="dashboard-card exception-form-card">
              <div className="card-heading">
                <div>
                  <p className="eyebrow">استثنای تاریخ مشخص</p>
                  <h3>تغییر یک روز</h3>
                </div>
                <CalendarDays size={21} />
              </div>
              <ExceptionForm
                courtId={court.id}
                isSaving={createException.isPending}
                error={createException.error}
                onCreated={(courtId, payload, reset) =>
                  createException.mutate({ courtId, payload }, { onSuccess: reset })
                }
              />
            </section>
          </div>

          <section className="dashboard-card exceptions-table">
            <div className="card-heading">
              <div>
                <p className="eyebrow">استثناهای آینده</p>
                <h3>ساعت‌های کاری ویژه</h3>
              </div>
            </div>
            {exceptions.isLoading ? (
              <p className="loading-copy">در حال بارگذاری استثناها…</p>
            ) : exceptions.data?.length ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>تاریخ</th>
                      <th>ساعت‌ها</th>
                      <th>دلیل</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {exceptions.data.map((exception) => (
                      <tr key={exception.id}>
                        <td>{solarLabel(exception.date)}</td>
                        <td>
                          {exception.is_closed
                            ? "بسته"
                            : `${exception.opening_time} – ${exception.closing_time}`}
                        </td>
                        <td>{exception.reason || "—"}</td>
                        <td>
                          <button
                            className="table-action danger"
                            disabled={deleteException.isPending}
                            onClick={() => {
                              if (window.confirm("این استثنای برنامه حذف شود؟")) {
                                deleteException.mutate(exception.id);
                              }
                            }}
                          >
                            <Trash2 size={16} /> حذف
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState
                title="برای این زمین استثنایی ثبت نشده است"
                copy="برنامهٔ هفتگی اجرا می‌شود."
              />
            )}
          </section>
        </>
      )}
    </>
  );
}

function ManualBookingForm({ venues, onClose }) {
  const client = useQueryClient();
  const submitLocked = useRef(false);
  const [selectedVenueId, setSelectedVenueId] = useState("");
  const [courtId, setCourtId] = useState("");
  const [date, setDate] = useState(today());
  const [quotedSlot, setQuotedSlot] = useState(null);
  const [guest, setGuest] = useState({
    guest_name: "",
    guest_phone: "",
    notes: "",
  });
  const venue = selectVenue(venues, selectedVenueId);
  const courts = useQuery({
    queryKey: ["courts", venue?.id],
    queryFn: () => venueService.courts(venue.id),
    enabled: Boolean(venue),
  });
  const court =
    courts.data?.find((item) => String(item.id) === String(courtId)) ||
    courts.data?.[0];
  const availability = useQuery({
    queryKey: ["availability", court?.id, date],
    queryFn: () => bookingService.availability(court.id, date),
    enabled: Boolean(court && date),
    networkMode: "always",
    retry: false,
  });
  const slotsReady = availability.fetchStatus === "idle" && availability.isSuccess;
  const selectedSlot = availability.data?.find((item) => item.start_at === quotedSlot?.start_at);
  const confirmedQuote = sameSlotQuote(quotedSlot, selectedSlot);
  const missingQuotes = availability.data?.some((item) => item.status === "available" && !hasQuote(item.price));
  const create = useMutation({
    mutationFn: (fields) => bookingService.createManual(fields),
    networkMode: "always",
    retry: false,
    onSettled: () => { submitLocked.current = false; },
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ["managed-bookings"] });
      client.invalidateQueries({ queryKey: ["availability", court?.id, date] });
      onClose();
    },
    onError: (error) => {
      if (error.response?.status === 409) {
        setQuotedSlot(null);
        client.invalidateQueries({ queryKey: ["availability", court?.id, date] });
      }
    },
  });

  const submit = (event) => {
    event.preventDefault();
    if (!court || !slotsReady || !confirmedQuote || create.isPending || submitLocked.current) return;
    submitLocked.current = true;
    const payload = {
      court_id: court.id,
      start_at: quotedSlot.start_at,
      quoted_price: quotedSlot.price,
      notes: guest.notes,
      guest_name: guest.guest_name,
      guest_phone: guest.guest_phone,
    };
    create.mutate(payload);
  };

  return (
    <form className="modal-form" onSubmit={submit}>
      <label>
        سالن
        <select
          value={selectedVenueId || venue?.id || ""}
          onChange={(event) => {
            setSelectedVenueId(event.target.value);
            setCourtId("");
            setQuotedSlot(null);
          }}
        >
          {venues.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        زمین
        <select
          value={courtId || court?.id || ""}
          onChange={(event) => {
            setCourtId(event.target.value);
            setQuotedSlot(null);
          }}
        >
          {courts.data?.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name} · ۹۰ دقیقه
            </option>
          ))}
        </select>
      </label>
      <label>
        تاریخ
        <input
          type="date"
          min={today()}
          value={date}
          onChange={(event) => {
            setDate(event.target.value);
            setQuotedSlot(null);
          }}
          required
        />
      </label>
      <label>
        زمان خالی
        <select disabled={!slotsReady || create.isPending} value={confirmedQuote ? quotedSlot.start_at : ""} onChange={(event) => {
          const chosen = availability.data?.find((slot) => slot.start_at === event.target.value);
          setQuotedSlot(isBookableSlot(chosen) ? chosen : null);
          create.reset();
        }} required>
          <option value="">زمانی را انتخاب کنید</option>
          {availability.data?.filter((slot) => slot.status === "available").map((slot) => (
            <option key={slot.start_at} value={slot.start_at} disabled={!isBookableSlot(slot)}>
              {formatDateTime(slot.start_at)} · {quotedPriceLabel(slot.price)}
            </option>
          ))}
        </select>
      </label>
      <>
          <label>
            نام مشتری حضوری
            <input
              value={guest.guest_name}
              onChange={(event) =>
                setGuest({ ...guest, guest_name: event.target.value })
              }
              required
            />
          </label>
          <label>
            شماره تماس مشتری حضوری
            <input
              value={guest.guest_phone}
              onChange={(event) =>
                setGuest({ ...guest, guest_phone: event.target.value })
              }
              required
            />
          </label>
      </>
      <label>
        یادداشت
        <textarea
          rows="3"
          value={guest.notes}
          onChange={(event) => setGuest({ ...guest, notes: event.target.value })}
        />
      </label>
      {slotsReady && quotedSlot && !confirmedQuote && <p role="status">قیمت یا وضعیت نوبت تغییر کرده است. نوبت را دوباره انتخاب کنید.</p>}
      {missingQuotes && slotsReady && <p role="status">بعضی نوبت‌ها قیمت معتبر ندارند. <button type="button" className="text-link" disabled={create.isPending} onClick={() => availability.refetch()}>دریافت دوبارهٔ قیمت‌ها</button></p>}
      {availability.isLoading && <p className="loading-copy">در حال بررسی زمان‌ها…</p>}
      {availability.isError && (
        <p className="form-error">{errorMessage(availability.error)}</p>
      )}
      {create.isError && <p className="form-error">{errorMessage(create.error)}</p>}
      <button
        className="button button-primary"
        disabled={create.isPending || !slotsReady || !court || !confirmedQuote}
      >
        {create.isPending ? "در حال ثبت…" : "ثبت رزرو تأییدشده"}
      </button>
    </form>
  );
}

export function ManagerBookingsPage() {
  const { data: venues = [] } = useManagedVenues();
  const client = useQueryClient();
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [selectedVenueId, setSelectedVenueId] = useState("");
  const [courtId, setCourtId] = useState("");
  const [source, setSource] = useState("");
  const [date, setDate] = useState("");
  const venue = selectVenue(venues, selectedVenueId);
  const courts = useQuery({ queryKey: ["courts", venue?.id], queryFn: () => venueService.courts(venue.id), enabled: Boolean(venue) });
  const [manualOpen, setManualOpen] = useState(false);
  const bookings = useQuery({
    queryKey: ["managed-bookings", venue?.id, filter, search, courtId, source, date],
    queryFn: () =>
      bookingService.managed({
        ...(filter !== "all" ? { status: filter } : {}),
        ...(search ? { search } : {}),
        ...(venue ? { venue: venue.id } : {}),
        ...(courtId ? { court: courtId } : {}),
        ...(source ? { source } : {}),
        ...(date ? { date } : {}),
      }),
  });
  const updateStatus = useMutation({
    mutationFn: ({ id, status }) => bookingService.setStatus(id, status),
    onSuccess: () => client.invalidateQueries({ queryKey: ["managed-bookings"] }),
  });

  return (
    <>
      <div className="dashboard-intro">
        <div>
          <p className="eyebrow">مدیریت رزروها</p>
          <h2>رزروهای سالن را مدیریت کنید</h2>
          <p>رزروها را ببینید، لغو کنید یا برای مشتری حضوری رزرو بسازید.</p>
        </div>
        <button
          className="button button-primary"
          disabled={!venues.length}
          onClick={() => setManualOpen(true)}
        >
          <Plus size={17} /> رزرو حضوری
        </button>
        <VenuePicker venues={venues} value={selectedVenueId} onChange={(id) => { setSelectedVenueId(id); setCourtId(""); }} />
      </div>

      <section className="dashboard-card">
        <div className="booking-filters">
          <label className="search-control">
            <Search size={17} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="جست‌وجوی نام مشتری"
            />
          </label>
          <div className="filter-tabs">
            {["all", "pending", "confirmed", "completed", "rejected", "cancelled"].map((status) => (
              <button
                key={status}
                className={filter === status ? "active" : ""}
                onClick={() => setFilter(status)}
              >
                {statusLabel(status)}
              </button>
            ))}
          </div>
          <label>زمین<select value={courtId} onChange={(event) => setCourtId(event.target.value)}><option value="">همهٔ زمین‌ها</option>{courts.data?.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label>منبع<select value={source} onChange={(event) => setSource(event.target.value)}><option value="">همه</option><option value="online">آنلاین</option><option value="manager">حضوری</option></select></label>
          {date ? <><SolarDateInput label="تاریخ" value={date} onChange={setDate} /><button className="button button-light" onClick={() => setDate("")}>پاک‌کردن تاریخ</button></> : <button className="button button-light" onClick={() => setDate(today())}>فیلتر تاریخ</button>}
        </div>

        {bookings.isLoading ? (
          <p className="loading-copy">در حال بارگذاری رزروها…</p>
        ) : bookings.data?.length ? (
          <div className="table-wrap">
            <table className="booking-table">
              <thead>
                <tr>
                  <th>رزرو</th>
                  <th>مشتری</th>
                  <th>شماره تماس</th>
                  <th>زمین و زمان</th>
                  <th>وضعیت</th>
                  <th>پرداخت</th>
                  <th>عملیات</th>
                </tr>
              </thead>
              <tbody>
                {bookings.data.map((booking) => (
                  <tr key={booking.id}>
                    <td>#{booking.id}</td>
                    <td>{booking.customer_name}</td>
                    <td dir="ltr">{booking.customer_phone || "—"}</td>
                    <td>
                      {booking.court_name}
                      <br />
                      <small>{formatDateTime(booking.start_at)}</small>
                    </td>
                    <td>
                      <StatusPill status={booking.status}>
                        {statusLabel(booking.status)}
                      </StatusPill>
                    </td>
                    <td>{booking.payment_status ? `${paymentStatusLabel(booking.payment_status)} · ${Number(booking.remaining_balance).toLocaleString("fa-AF")} افغانی` : "—"}</td>
                    <td>
                      <div className="row-actions">
                        {booking.status === "pending" && (
                          <>
                            <button
                              disabled={updateStatus.isPending}
                              onClick={() =>
                                updateStatus.mutate({
                                  id: booking.id,
                                  status: "confirmed",
                                })
                              }
                            >
                              <Check size={15} /> تأیید
                            </button>
                            <button
                              className="danger"
                              disabled={updateStatus.isPending}
                              onClick={() =>
                                updateStatus.mutate({
                                  id: booking.id,
                                  status: "rejected",
                                })
                              }
                            >
                              <XCircle size={15} /> رد
                            </button>
                          </>
                        )}
                        {booking.status === "confirmed" && (
                          <>{venue?.access.cancel && <button
                            className="danger"
                            disabled={updateStatus.isPending}
                            onClick={() => {
                              if (window.confirm("این رزرو لغو شود؟")) {
                                updateStatus.mutate({
                                  id: booking.id,
                                  status: "cancelled",
                                });
                              }
                            }}
                          >
                            لغو
                          </button>}{venue?.access.court && <button disabled={updateStatus.isPending || new Date(booking.end_at) > new Date()} onClick={() => updateStatus.mutate({ id: booking.id, status: "completed" })}>تکمیل</button>}</>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="رزروی پیدا نشد" copy="فیلتر دیگری را انتخاب کنید." />
        )}
        {updateStatus.isError && (
          <p className="form-error">{errorMessage(updateStatus.error)}</p>
        )}
      </section>

      {manualOpen && (
        <Modal title="ثبت رزرو حضوری" onClose={() => setManualOpen(false)}>
          <ManualBookingForm venues={venues} onClose={() => setManualOpen(false)} />
        </Modal>
      )}
    </>
  );
}
