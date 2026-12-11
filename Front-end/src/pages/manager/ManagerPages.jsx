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
import { useMemo, useState } from "react";

import { BookingPagination } from "../../components/BookingPagination";
import { EmptyState, MetricCard, Modal, StatusPill } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { bookingService } from "../../services/bookingService";
import { venueService } from "../../services/venueService";

import { venueDate, venueLongDate, venueTime } from "../../services/venueTime";

const weekdays = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

const staffRoles = [
  ["receptionist", "Receptionist"],
  ["finance_manager", "Finance manager"],
];

const errorMessage = (error) =>
  error.response?.data?.error?.message || "The request could not be completed.";

const formatDateTime = (value) => `${venueLongDate(value)} · ${venueTime(value)}`;
const today = venueDate;

function useManagedVenues() {
  return useQuery({
    queryKey: ["managed-venues"],
    queryFn: venueService.managed,
  });
}

function selectVenue(venues, selectedVenueId) {
  return (
    venues.find((venue) => String(venue.id) === String(selectedVenueId)) ||
    venues[0] ||
    null
  );
}

function VenuePicker({ venues, value, onChange }) {
  if (venues.length < 2) return null;

  return (
    <label className="select-control venue-picker">
      <span className="sr-only">Select venue</span>
      <select value={value || venues[0].id} onChange={(event) => onChange(event.target.value)}>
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
      title="No managed venue"
      copy="Ask a platform administrator to add you as an active venue manager."
    />
  );
}

export function ManagerOverview() {
  const { data: venues = [], isLoading: venuesLoading } = useManagedVenues();
  const summary = useQuery({
    queryKey: ["managed-bookings", "summary"],
    queryFn: bookingService.managerSummary,
  });
  if (venuesLoading || summary.isLoading) {
    return <p className="loading-copy">Loading manager workspace…</p>;
  }
  if (summary.isError) {
    return <EmptyState title="Booking summary could not load" copy="Please try again." />;
  }
  if (!venues.length) return <EmptyManagedVenue />;
  const bookings = summary.data.recent_bookings;
  const metrics = [
    ["Total bookings", summary.data.total, "All managed venues", "emerald"],
    ["Pending", summary.data.pending, "Waiting for review", "amber"],
    ["Confirmed", summary.data.confirmed, "Confirmed bookings", "blue"],
    ["Today", summary.data.today, "Scheduled today", "violet"],
  ];
  return (
    <>
      <div className="dashboard-intro">
        <div>
          <p className="eyebrow">{venues[0].name}</p>
          <h2>Your venue at a glance.</h2>
          <p>Live booking activity across the venues you are authorized to manage.</p>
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
            <p className="eyebrow">Bookings</p>
            <h3>Recent activity</h3>
          </div>
        </div>
        {bookings.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Court</th>
                  <th>When</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {bookings.map((booking) => (
                  <tr key={booking.id}>
                    <td>{booking.customer_name}</td>
                    <td>{booking.court_name}</td>
                    <td>{formatDateTime(booking.start_at)}</td>
                    <td>
                      <StatusPill status={booking.status}>
                        {booking.status}
                      </StatusPill>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="No bookings yet" copy="New requests will appear here." />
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
      ? [["manager", "Manager"], ...staffRoles]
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
          <p className="eyebrow">Venue staff</p>
          <h3>Memberships</h3>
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
          Username or email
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
          Role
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
          <Plus size={16} /> Add staff
        </button>
      </form>
      {create.isError && <p className="form-error">{errorMessage(create.error)}</p>}

      {memberships.isLoading ? (
        <p className="loading-copy">Loading staff…</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Person</th>
                <th>Role</th>
                <th>Access</th>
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
    ? [[membership.role, membership.role === "owner" ? "Owner" : "Manager"], ...roleChoices]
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
          <span /> {membership.is_active ? "Active" : "Inactive"}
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
  const [imageFile, setImageFile] = useState(null);
  const venue = selectVenue(venues, selectedVenueId);

  const save = useMutation({
    mutationFn: ({ id, payload }) => venueService.updateManaged(id, payload),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ["managed-venues"] });
      setDraft(null);
      setImageFile(null);
    },
  });

  if (isLoading) return <p className="loading-copy">Loading venue…</p>;
  if (!venue) return <EmptyManagedVenue />;

  const values = draft || {
    name: venue.name,
    description: venue.description || "",
    phone_number: venue.phone_number,
    email: venue.email || "",
    address: venue.address,
    city: venue.city,
    is_active: venue.is_active,
  };

  const updateField = (event) => {
    const { name, type, checked, value } = event.target;
    setDraft({ ...values, [name]: type === "checkbox" ? checked : value });
  };

  const saveVenue = (event) => {
    event.preventDefault();
    const payload = imageFile ? new FormData() : { ...values };

    if (imageFile) {
      Object.entries(values).forEach(([key, value]) => {
        payload.append(key, value);
      });
      payload.append("image", imageFile);
    }

    save.mutate({ id: venue.id, payload });
  };

  return (
    <>
      <div className="dashboard-intro">
        <div>
          <p className="eyebrow">Venue profile</p>
          <h2>Present your venue beautifully.</h2>
          <p>Changes are saved directly to your authorized venue.</p>
        </div>
        <VenuePicker
          venues={venues}
          value={selectedVenueId}
          onChange={(id) => {
            setSelectedVenueId(id);
            setDraft(null);
            setImageFile(null);
          }}
        />
      </div>

      <div className="venue-admin-grid">
        <section className="dashboard-card venue-preview">
          {venue.image_url ? (
            <img src={venue.image_url} alt={venue.name} />
          ) : (
            <div className="venue-image-placeholder">FutsalHub</div>
          )}
          <div>
            <StatusPill status={values.is_active ? "active" : "inactive"}>
              {values.is_active ? "Publicly active" : "Hidden from customers"}
            </StatusPill>
            <h3>{values.name}</h3>
            <p>{values.address}</p>
          </div>
        </section>

        <form className="dashboard-card venue-form" onSubmit={saveVenue}>
          <div className="card-heading">
            <div>
              <p className="eyebrow">Core information</p>
              <h3>Venue details</h3>
            </div>
          </div>
          <div className="form-grid">
            <label>
              Venue name
              <input name="name" value={values.name} onChange={updateField} required />
            </label>
            <label>
              Email
              <input name="email" type="email" value={values.email} onChange={updateField} />
            </label>
            <label>
              Phone number
              <input
                name="phone_number"
                value={values.phone_number}
                onChange={updateField}
                required
              />
            </label>
            <label>
              City
              <input name="city" value={values.city} onChange={updateField} required />
            </label>
            <label className="full-width">
              Address
              <input name="address" value={values.address} onChange={updateField} required />
            </label>
            <label className="full-width">
              Description
              <textarea
                name="description"
                rows="5"
                value={values.description}
                onChange={updateField}
              />
            </label>
            <label>
              Venue image
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => setImageFile(event.target.files?.[0] || null)}
              />
            </label>
            <label className="check-label">
              <input
                name="is_active"
                type="checkbox"
                checked={values.is_active}
                onChange={updateField}
              />
              Visible to customers
            </label>
          </div>
          {save.isError && <p className="form-error">{errorMessage(save.error)}</p>}
          <button className="button button-primary" disabled={save.isPending}>
            <ImageUp size={17} /> {save.isPending ? "Saving…" : "Save venue"}
          </button>
        </form>
      </div>

      <StaffMemberships venue={venue} />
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
        }
      : { name: "", description: "", default_booking_duration: 90 },
  );

  const title = court ? "Edit court" : "Add court";

  return (
    <form
      className="modal-form"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(draft);
      }}
    >
      <label>
        Court name
        <input
          autoFocus
          value={draft.name}
          onChange={(event) => setDraft({ ...draft, name: event.target.value })}
          required
        />
      </label>
      <label>
        Default booking duration
        <select
          value={draft.default_booking_duration}
          onChange={(event) =>
            setDraft({
              ...draft,
              default_booking_duration: Number(event.target.value),
            })
          }
        >
          <option value="60">60 minutes</option>
          <option value="90">90 minutes</option>
          <option value="120">120 minutes</option>
        </select>
      </label>
      <label>
        Description
        <textarea
          rows="4"
          value={draft.description}
          onChange={(event) => setDraft({ ...draft, description: event.target.value })}
        />
      </label>
      <button className="button button-primary" disabled={isSaving}>
        {isSaving ? "Saving…" : title}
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
      setModal(null);
    },
  });

  if (venuesLoading) return <p className="loading-copy">Loading courts…</p>;
  if (!venue) return <EmptyManagedVenue />;

  return (
    <>
      <div className="dashboard-intro">
        <div>
          <p className="eyebrow">Court management</p>
          <h2>Every pitch, configured with intent.</h2>
          <p>Set court information, booking duration, and public availability.</p>
        </div>
        <div className="dashboard-actions">
          <VenuePicker
            venues={venues}
            value={selectedVenueId}
            onChange={setSelectedVenueId}
          />
          <button className="button button-primary" onClick={() => setModal({})}>
            <Plus size={17} /> Add court
          </button>
        </div>
      </div>

      {courts.isLoading ? (
        <p className="loading-copy">Loading courts…</p>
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
                    {court.isActive ? "Active" : "Inactive"}
                  </StatusPill>
                  <h3>{court.name}</h3>
                  <p>{court.description || "No description provided."}</p>
                </div>
                <button
                  className="icon-button"
                  aria-label={`Edit ${court.name}`}
                  onClick={() => setModal(court)}
                >
                  <Edit3 size={17} />
                </button>
              </div>
              <div className="court-meta">
                <span>{court.duration} minute default</span>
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
                <span /> {court.isActive ? "Active for booking" : "Hidden from booking"}
              </button>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState title="No courts yet" copy="Create a court to start configuring schedules." />
      )}

      {modal !== null && (
        <Modal
          title={modal.id ? `Edit ${modal.name}` : "Add a court"}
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
        <span /> Open
      </label>
      <input
        aria-label={`${weekdays[weekday]} opening time`}
        type="time"
        disabled={draft.is_closed}
        value={draft.opening_time}
        onChange={(event) => setDraft({ ...draft, opening_time: event.target.value })}
      />
      <span>to</span>
      <input
        aria-label={`${weekdays[weekday]} closing time`}
        type="time"
        disabled={draft.is_closed}
        value={draft.closing_time}
        onChange={(event) => setDraft({ ...draft, closing_time: event.target.value })}
      />
      <button className="table-action" disabled={isSaving}>
        {isSaving ? "Saving…" : schedule ? "Save" : "Create"}
      </button>
    </form>
  );
}

function ExceptionForm({ courtId, onCreated, isSaving, error }) {
  const [draft, setDraft] = useState({
    date: "",
    opening_time: "09:00",
    closing_time: "21:00",
    is_closed: false,
    reason: "",
  });

  return (
    <form
      className="exception-form"
      onSubmit={(event) => {
        event.preventDefault();
        onCreated(courtId, draft, () =>
          setDraft({
            date: "",
            opening_time: "09:00",
            closing_time: "21:00",
            is_closed: false,
            reason: "",
          }),
        );
      }}
    >
      <label>
        Date
        <input
          type="date"
          min={today()}
          value={draft.date}
          onChange={(event) => setDraft({ ...draft, date: event.target.value })}
          required
        />
      </label>
      <label className="check-label">
        <input
          type="checkbox"
          checked={draft.is_closed}
          onChange={(event) => setDraft({ ...draft, is_closed: event.target.checked })}
        />
        Close this court for the day
      </label>
      <div className="form-grid">
        <label>
          Open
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
          Close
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
        Reason
        <textarea
          rows="3"
          value={draft.reason}
          onChange={(event) => setDraft({ ...draft, reason: event.target.value })}
          placeholder="Private event, maintenance, or holiday"
        />
      </label>
      {error && <p className="form-error">{errorMessage(error)}</p>}
      <button className="button button-primary" disabled={isSaving}>
        <Plus size={17} /> {isSaving ? "Adding…" : "Add exception"}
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

  if (venuesLoading) return <p className="loading-copy">Loading schedules…</p>;
  if (!venue) return <EmptyManagedVenue />;

  return (
    <>
      <div className="dashboard-intro">
        <div>
          <p className="eyebrow">Court schedules</p>
          <h2>Set the rhythm of your venue.</h2>
          <p>Weekly hours apply by weekday; exceptions override one specific date.</p>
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
        <p className="loading-copy">Loading courts…</p>
      ) : !courts.data?.length ? (
        <EmptyState title="No courts yet" copy="Create a court before setting schedules." />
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
                <small>{item.duration} min</small>
              </button>
            ))}
          </div>

          <div className="schedule-layout">
            <section className="dashboard-card">
              <div className="card-heading">
                <div>
                  <p className="eyebrow">Regular weekly schedule</p>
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
                  <p className="eyebrow">Special date exception</p>
                  <h3>Override one day</h3>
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
                <p className="eyebrow">Upcoming exceptions</p>
                <h3>Special operating hours</h3>
              </div>
            </div>
            {exceptions.isLoading ? (
              <p className="loading-copy">Loading exceptions…</p>
            ) : exceptions.data?.length ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Hours</th>
                      <th>Reason</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {exceptions.data.map((exception) => (
                      <tr key={exception.id}>
                        <td>{exception.date}</td>
                        <td>
                          {exception.is_closed
                            ? "Closed"
                            : `${exception.opening_time} – ${exception.closing_time}`}
                        </td>
                        <td>{exception.reason || "—"}</td>
                        <td>
                          <button
                            className="table-action danger"
                            disabled={deleteException.isPending}
                            onClick={() => {
                              if (window.confirm("Remove this schedule exception?")) {
                                deleteException.mutate(exception.id);
                              }
                            }}
                          >
                            <Trash2 size={16} /> Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState
                title="No exceptions for this court"
                copy="Regular weekly hours are currently in effect."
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
  const [selectedVenueId, setSelectedVenueId] = useState("");
  const [courtId, setCourtId] = useState("");
  const [date, setDate] = useState(today());
  const [startAt, setStartAt] = useState("");
  const [guest, setGuest] = useState({
    customer_id: "",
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
  });
  const create = useMutation({
    mutationFn: bookingService.createManual,
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ["managed-bookings"] });
      onClose();
    },
  });

  const submit = (event) => {
    event.preventDefault();
    const customerId = guest.customer_id.trim();
    const payload = {
      court_id: court.id,
      start_at: startAt,
      notes: guest.notes,
      ...(customerId
        ? { customer_id: Number(customerId) }
        : {
            guest_name: guest.guest_name,
            guest_phone: guest.guest_phone,
          }),
    };
    create.mutate(payload);
  };

  return (
    <form className="modal-form" onSubmit={submit}>
      <label>
        Venue
        <select
          value={selectedVenueId || venue?.id || ""}
          onChange={(event) => {
            setSelectedVenueId(event.target.value);
            setCourtId("");
            setStartAt("");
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
        Court
        <select
          value={courtId || court?.id || ""}
          onChange={(event) => {
            setCourtId(event.target.value);
            setStartAt("");
          }}
        >
          {courts.data?.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name} · {item.duration} min
            </option>
          ))}
        </select>
      </label>
      <label>
        Date
        <input
          type="date"
          min={today()}
          value={date}
          onChange={(event) => {
            setDate(event.target.value);
            setStartAt("");
          }}
          required
        />
      </label>
      <label>
        Available start time
        <select value={startAt} onChange={(event) => setStartAt(event.target.value)} required>
          <option value="">Choose a time</option>
          {availability.data?.map((slot) => (
            <option key={slot.start_at} value={slot.start_at}>
              {formatDateTime(slot.start_at)} · {slot.duration_minutes} min
            </option>
          ))}
        </select>
      </label>
      <label>
        Registered customer ID (optional)
        <input
          inputMode="numeric"
          value={guest.customer_id}
          onChange={(event) =>
            setGuest({ ...guest, customer_id: event.target.value })
          }
          placeholder="Leave blank for a walk-in"
        />
      </label>
      {!guest.customer_id && (
        <>
          <label>
            Walk-in guest name
            <input
              value={guest.guest_name}
              onChange={(event) =>
                setGuest({ ...guest, guest_name: event.target.value })
              }
              required
            />
          </label>
          <label>
            Walk-in guest phone
            <input
              value={guest.guest_phone}
              onChange={(event) =>
                setGuest({ ...guest, guest_phone: event.target.value })
              }
            />
          </label>
        </>
      )}
      <label>
        Notes
        <textarea
          rows="3"
          value={guest.notes}
          onChange={(event) => setGuest({ ...guest, notes: event.target.value })}
        />
      </label>
      {availability.isLoading && <p className="loading-copy">Checking availability…</p>}
      {availability.isError && (
        <p className="form-error">{errorMessage(availability.error)}</p>
      )}
      {create.isError && <p className="form-error">{errorMessage(create.error)}</p>}
      <button
        className="button button-primary"
        disabled={create.isPending || availability.isLoading || !court}
      >
        {create.isPending ? "Creating…" : "Create confirmed booking"}
      </button>
    </form>
  );
}

export function ManagerBookingsPage() {
  const { data: venues = [] } = useManagedVenues();
  const client = useQueryClient();
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [manualOpen, setManualOpen] = useState(false);
  const bookings = useQuery({
    queryKey: ["managed-bookings", filter, search, page],
    queryFn: () =>
      bookingService.managed({
        page,
        ...(filter !== "all" ? { status: filter } : {}),
        ...(search ? { search } : {}),
      }),
  });
  const updateStatus = useMutation({
    mutationFn: ({ id, status }) => bookingService.setStatus(id, status),
    onSuccess: () => {
      setPage(1);
      return client.invalidateQueries({ queryKey: ["managed-bookings"] });
    },
  });

  return (
    <>
      <div className="dashboard-intro">
        <div>
          <p className="eyebrow">Booking management</p>
          <h2>Keep match day on track.</h2>
          <p>Approve, reject, cancel, or create bookings for your venues.</p>
        </div>
        <button
          className="button button-primary"
          disabled={!venues.length}
          onClick={() => setManualOpen(true)}
        >
          <Plus size={17} /> Manual booking
        </button>
      </div>

      <section className="dashboard-card">
        <div className="booking-filters">
          <label className="search-control">
            <Search size={17} />
            <input
              value={search}
              onChange={(event) => { setSearch(event.target.value); setPage(1); }}
              placeholder="Search customer or walk-in guest"
            />
          </label>
          <div className="filter-tabs">
            {["all", "pending", "confirmed", "rejected", "cancelled"].map((status) => (
              <button
                key={status}
                className={filter === status ? "active" : ""}
                onClick={() => { setFilter(status); setPage(1); }}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        {bookings.isLoading ? (
          <p className="loading-copy">Loading bookings…</p>
        ) : bookings.isError ? (
          <EmptyState title="Bookings could not load" copy="Please try again." />
        ) : bookings.data?.results.length ? (
          <div className="table-wrap">
            <table className="booking-table">
              <thead>
                <tr>
                  <th>Booking</th>
                  <th>Customer</th>
                  <th>Court & time</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {bookings.data.results.map((booking) => (
                  <tr key={booking.id}>
                    <td>#{booking.id}</td>
                    <td>{booking.customer_name}</td>
                    <td>
                      {booking.court_name}
                      <br />
                      <small>{formatDateTime(booking.start_at)}</small>
                    </td>
                    <td>
                      <StatusPill status={booking.status}>
                        {booking.status}
                      </StatusPill>
                    </td>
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
                              <Check size={15} /> Approve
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
                              <XCircle size={15} /> Reject
                            </button>
                          </>
                        )}
                        {booking.status === "confirmed" && (
                          <button
                            className="danger"
                            disabled={updateStatus.isPending}
                            onClick={() => {
                              if (window.confirm("Cancel this booking?")) {
                                updateStatus.mutate({
                                  id: booking.id,
                                  status: "cancelled",
                                });
                              }
                            }}
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="No bookings match" copy="Try a different filter." />
        )}
        <BookingPagination data={bookings.data} page={page} onPage={setPage} busy={bookings.isFetching} />
        {updateStatus.isError && (
          <p className="form-error">{errorMessage(updateStatus.error)}</p>
        )}
      </section>

      {manualOpen && (
        <Modal title="Create a manual booking" onClose={() => setManualOpen(false)}>
          <ManualBookingForm venues={venues} onClose={() => setManualOpen(false)} />
        </Modal>
      )}
    </>
  );
}
