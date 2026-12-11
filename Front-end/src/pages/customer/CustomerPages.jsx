import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Settings2 } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { BookingPagination } from "../../components/BookingPagination";
import { ReservationCard, SaveReservationImage } from "../../components/ReservationCard";
import { venueLongDate, venueTime } from "../../services/venueTime";
import { EmptyState, MetricCard, StatusPill } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { authService } from "../../services/authService";
import { bookingService } from "../../services/bookingService";

const requestError = (error) =>
  error.response?.data?.error?.message || "We could not complete that request.";

function BookingRows({ bookings, onCancel, cancellingId }) {
  if (!bookings.length) {
    return (
      <EmptyState
        title="No bookings yet"
        copy="Choose a venue and reserve a court for your next match."
      />
    );
  }

  return (
    <div className="table-wrap">
      <table className="booking-table">
        <thead>
          <tr>
            <th>Venue</th>
            <th>Court & time</th>
            <th>Status</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {bookings.map((booking) => (
            <tr key={booking.id}>
              <td>
                <strong>{booking.venue_name}</strong>
              </td>
              <td>
                {booking.court_name}
                <br />
                <small>{venueLongDate(booking.start_at)} · {venueTime(booking.start_at)}</small>
              </td>
              <td>
                <StatusPill status={booking.status}>{booking.status}</StatusPill>
              </td>
              <td>
                <div className="row-actions">
                  <Link to={`/account/bookings/${booking.id}`}>Details</Link>
                  <SaveReservationImage booking={booking} />
                  {["pending", "confirmed"].includes(booking.status) && (
                    <button
                      className="danger"
                      disabled={cancellingId === booking.id}
                      onClick={() => onCancel(booking)}
                    >
                      {cancellingId === booking.id ? "Cancelling…" : "Cancel"}
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function CustomerDashboard() {
  const { user } = useAuth();
  const { data: summary, isLoading, isError } = useQuery({
    queryKey: ["my-bookings", user?.id, "summary"],
    queryFn: bookingService.customerSummary,
  });
  const client = useQueryClient();
  const cancel = useMutation({
    mutationFn: (id) => bookingService.setStatus(id, "cancelled"),
    onSuccess: () => client.invalidateQueries({ queryKey: ["my-bookings"] }),
  });
  const metrics = [
    ["Upcoming", summary?.upcoming, "Future bookings", "emerald"],
    ["Pending", summary?.pending, "Waiting for venue", "amber"],
    ["Confirmed", summary?.confirmed, "Confirmed bookings", "blue"],
  ];
  const requestCancellation = (booking) => {
    if (window.confirm(`Cancel your booking at ${booking.venue_name}?`)) {
      cancel.mutate(booking.id);
    }
  };

  return (
    <div className="page-shell customer-page">
      <div className="dashboard-intro">
        <div>
          <p className="eyebrow">Your match days</p>
          <h1>Booking dashboard</h1>
          <p>Track your booking requests and confirmed court times.</p>
        </div>
        <Link className="button button-primary" to="/venues">
          Find a court
        </Link>
      </div>

      {isLoading ? (
        <p className="loading-copy">Loading your bookings…</p>
      ) : isError ? (
        <EmptyState
          title="Bookings could not load"
          copy="Refresh the page and try again."
        />
      ) : (
        <>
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
          {cancel.isError && <p className="form-error">{requestError(cancel.error)}</p>}
          <section className="dashboard-card recent-table">
            <div className="card-heading">
              <div>
                <p className="eyebrow">Coming up</p>
                <h3>Your next bookings</h3>
              </div>
            </div>
            <BookingRows
              bookings={summary.next_bookings}
              onCancel={requestCancellation}
              cancellingId={cancel.isPending ? cancel.variables : null}
            />
          </section>
        </>
      )}
    </div>
  );
}

export function MyBookingsPage() {
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, isFetching } = useQuery({
    queryKey: ["my-bookings", user?.id, page],
    queryFn: () => bookingService.mine(page),
  });
  const client = useQueryClient();
  const cancel = useMutation({
    mutationFn: (id) => bookingService.setStatus(id, "cancelled"),
    onSuccess: () => client.invalidateQueries({ queryKey: ["my-bookings"] }),
  });

  const requestCancellation = (booking) => {
    if (window.confirm(`Cancel your booking at ${booking.venue_name}?`)) {
      cancel.mutate(booking.id);
    }
  };

  return (
    <div className="page-shell customer-page">
      <div className="dashboard-intro">
        <div>
          <p className="eyebrow">My bookings</p>
          <h1>Every booking, in one place.</h1>
        </div>
        <Link className="button button-primary" to="/venues">
          Find a court
        </Link>
      </div>
      <section className="dashboard-card">
        {isLoading ? (
          <p className="loading-copy">Loading bookings…</p>
        ) : isError ? (
          <EmptyState title="Bookings could not load" copy="Please try again." />
        ) : (
          <BookingRows
            bookings={data.results}
            onCancel={requestCancellation}
            cancellingId={cancel.isPending ? cancel.variables : null}
          />
        )}
        <BookingPagination data={data} page={page} onPage={setPage} busy={isFetching} />
      </section>
    </div>
  );
}

export function BookingDetailsPage() {
  const { user } = useAuth();
  const { id } = useParams();
  const booking = useQuery({
    queryKey: ["my-bookings", user?.id, "detail", id],
    queryFn: () => bookingService.detail(id),
  });

  if (booking.isLoading) {
    return <div className="page-shell loading-copy">Loading booking details…</div>;
  }
  if (booking.isError) {
    return (
      <div className="page-shell">
        <EmptyState title="Booking not found" copy="Return to your booking history." />
      </div>
    );
  }

  const item = booking.data;
  return (
    <div className="page-shell customer-page">
      <Link className="back-link" to="/account/bookings">
        ← My bookings
      </Link>
      <ReservationCard booking={item} />
      {item.notes && <p className="muted" dir="rtl">یادداشت: {item.notes}</p>}
    </div>
  );
}

export function ProfileSettingsPage() {
  const { user, setAuthenticatedUser } = useAuth();
  const navigate = useNavigate();
  const profile = useQuery({ queryKey: ["profile", user?.id], queryFn: authService.profile });
  const [details, setDetails] = useState(null);
  const [passwords, setPasswords] = useState({
    current_password: "",
    new_password: "",
  });

  const profileDetails = details || {
    email: profile.data?.email || "",
    phone_number: profile.data?.phone_number || "",
  };

  const updateProfile = useMutation({
    mutationFn: () => authService.updateProfile(profileDetails),
    onSuccess: (updated) => {
      setAuthenticatedUser((current) => ({ ...current, ...updated }));
      profile.refetch();
    },
  });
  const changePassword = useMutation({
    mutationFn: () => authService.changePassword(passwords),
    onSuccess: () => {
      setAuthenticatedUser(null);
      navigate("/login", { replace: true });
    },
  });

  if (profile.isLoading) {
    return <div className="page-shell loading-copy">Loading profile…</div>;
  }
  if (profile.isError) {
    return <EmptyState title="Profile could not load" copy="Please sign in again." />;
  }

  return (
    <div className="page-shell customer-page">
      <div className="dashboard-intro">
        <div>
          <p className="eyebrow">Account settings</p>
          <h1>Keep your details current.</h1>
        </div>
        <Settings2 size={24} />
      </div>
      <div className="venue-admin-grid">
        <form
          className="dashboard-card venue-form"
          onSubmit={(event) => {
            event.preventDefault();
            updateProfile.mutate();
          }}
        >
          <div className="card-heading">
            <div>
              <p className="eyebrow">Profile</p>
              <h3>Contact details</h3>
            </div>
          </div>
          <div className="form-grid">
            <label>
              Username
              <input value={profile.data.username} disabled />
            </label>
            <label>
              Email
              <input
                type="email"
                value={profileDetails.email}
                onChange={(event) =>
                  setDetails({ ...profileDetails, email: event.target.value })
                }
                required
              />
            </label>
            <label>
              Phone number
              <input
                value={profileDetails.phone_number}
                onChange={(event) =>
                  setDetails({
                    ...profileDetails,
                    phone_number: event.target.value,
                  })
                }
              />
            </label>
          </div>
          {updateProfile.isError && (
            <p className="form-error">{requestError(updateProfile.error)}</p>
          )}
          <button className="button button-primary" disabled={updateProfile.isPending}>
            {updateProfile.isPending ? "Saving…" : "Save profile"}
          </button>
        </form>

        <form
          className="dashboard-card venue-form"
          onSubmit={(event) => {
            event.preventDefault();
            changePassword.mutate();
          }}
        >
          <div className="card-heading">
            <div>
              <p className="eyebrow">Security</p>
              <h3>Change password</h3>
            </div>
          </div>
          <div className="form-grid">
            <label>
              Current password
              <input
                type="password"
                autoComplete="current-password"
                value={passwords.current_password}
                onChange={(event) =>
                  setPasswords({
                    ...passwords,
                    current_password: event.target.value,
                  })
                }
                required
              />
            </label>
            <label>
              New password
              <input
                type="password"
                autoComplete="new-password"
                value={passwords.new_password}
                onChange={(event) =>
                  setPasswords({ ...passwords, new_password: event.target.value })
                }
                required
              />
            </label>
          </div>
          <p className="muted">
            Changing your password signs you out of all browser sessions.
          </p>
          {changePassword.isError && (
            <p className="form-error">{requestError(changePassword.error)}</p>
          )}
          <button className="button button-dark" disabled={changePassword.isPending}>
            {changePassword.isPending ? "Updating…" : "Change password"}
          </button>
        </form>
      </div>
    </div>
  );
}
