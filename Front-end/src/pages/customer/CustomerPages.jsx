import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Settings2 } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { ReservationCard, SaveReservationImage } from "../../components/ReservationCard";
import { EmptyState, MetricCard, StatusPill } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { authService } from "../../services/authService";
import { bookingService } from "../../services/bookingService";

const requestError = (error) =>
  error.response?.data?.error?.message || "درخواست انجام نشد. لطفاً دوباره تلاش کنید.";

const statusLabel = (status) => ({ pending: "در انتظار", confirmed: "تأیید شده", rejected: "رد شده", cancelled: "لغو شده", completed: "تکمیل شده" })[status] || status;

const formatDateTime = (value) =>
  new Intl.DateTimeFormat("fa-AF", {
    timeZone: "Asia/Kabul",
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));

function BookingRows({ bookings, onCancel, cancellingId }) {
  if (!bookings.length) {
    return (
      <EmptyState
        title="هنوز رزروی ثبت نشده است"
        copy="یک سالن پیدا کنید و زمان بازی خود را رزرو نمایید."
      />
    );
  }

  return (
    <div className="table-wrap">
      <table className="booking-table">
        <thead>
          <tr>
            <th>سالن</th>
            <th>زمین و زمان</th>
            <th>وضعیت</th>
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
                <small>{formatDateTime(booking.start_at)}</small>
              </td>
              <td>
                <StatusPill status={booking.status}>{statusLabel(booking.status)}</StatusPill>
              </td>
              <td>
                <div className="row-actions">
                  <Link to={`/account/bookings/${booking.id}`}>جزئیات</Link>
                  <SaveReservationImage booking={booking} />
                  {["pending", "confirmed"].includes(booking.status) && (
                    <button
                      className="danger"
                      disabled={cancellingId === booking.id}
                      onClick={() => onCancel(booking)}
                    >
                      {cancellingId === booking.id ? "در حال لغو…" : "لغو"}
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

function useMyBookings() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["my-bookings", user?.id],
    queryFn: bookingService.mine,
  });
}

export function CustomerDashboard() {
  const { data: bookings = [], isLoading, isError } = useMyBookings();
  const client = useQueryClient();
  const cancel = useMutation({
    mutationFn: (id) => bookingService.setStatus(id, "cancelled"),
    onSuccess: () => client.invalidateQueries({ queryKey: ["my-bookings"] }),
  });

  const upcoming = bookings.filter(
    (booking) => new Date(booking.start_at) > new Date(),
  );
  const metrics = [
    ["آینده", upcoming.length, "رزروهای آینده", "emerald"],
    [
      "در انتظار",
      bookings.filter((booking) => booking.status === "pending").length,
      "در انتظار سالن",
      "amber",
    ],
    [
      "تأیید شده",
      bookings.filter((booking) => booking.status === "confirmed").length,
      "آمادهٔ بازی",
      "blue",
    ],
  ];

  const requestCancellation = (booking) => {
    if (window.confirm(`رزرو شما در ${booking.venue_name} لغو شود؟`)) {
      cancel.mutate(booking.id);
    }
  };

  return (
    <div className="page-shell customer-page">
      <div className="dashboard-intro">
        <div>
          <p className="eyebrow">روزهای بازی شما</p>
          <h1>رزروهای من</h1>
          <p>زمان‌های رزرو شدهٔ خود را ببینید.</p>
        </div>
        <Link className="button button-primary" to="/venues">
          پیدا کردن زمین
        </Link>
      </div>

      {isLoading ? (
        <p className="loading-copy">در حال بارگذاری رزروها…</p>
      ) : isError ? (
        <EmptyState
          title="رزروها بارگذاری نشد"
          copy="صفحه را تازه کنید و دوباره تلاش کنید."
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
                <p className="eyebrow">پیش رو</p>
                <h3>رزروهای آیندهٔ شما</h3>
              </div>
            </div>
            <BookingRows
              bookings={upcoming.slice(0, 5)}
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
  const { data: bookings = [], isLoading, isError } = useMyBookings();
  const client = useQueryClient();
  const cancel = useMutation({
    mutationFn: (id) => bookingService.setStatus(id, "cancelled"),
    onSuccess: () => client.invalidateQueries({ queryKey: ["my-bookings"] }),
  });

  const requestCancellation = (booking) => {
    if (window.confirm(`رزرو شما در ${booking.venue_name} لغو شود؟`)) {
      cancel.mutate(booking.id);
    }
  };

  return (
    <div className="page-shell customer-page">
      <div className="dashboard-intro">
        <div>
          <p className="eyebrow">رزروهای من</p>
          <h1>همهٔ رزروهای شما</h1>
        </div>
        <Link className="button button-primary" to="/venues">
          پیدا کردن زمین
        </Link>
      </div>
      <section className="dashboard-card">
        {isLoading ? (
          <p className="loading-copy">در حال بارگذاری رزروها…</p>
        ) : isError ? (
          <EmptyState title="رزروها بارگذاری نشد" copy="لطفاً دوباره تلاش کنید." />
        ) : (
          <BookingRows
            bookings={bookings}
            onCancel={requestCancellation}
            cancellingId={cancel.isPending ? cancel.variables : null}
          />
        )}
      </section>
    </div>
  );
}

export function BookingDetailsPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const booking = useQuery({
    queryKey: ["my-bookings", user?.id, "detail", id],
    queryFn: () => bookingService.detail(id),
  });

  if (booking.isLoading) {
    return <div className="page-shell loading-copy">در حال بارگذاری جزئیات رزرو…</div>;
  }
  if (booking.isError) {
    return (
      <div className="page-shell">
        <EmptyState title="رزرو پیدا نشد" copy="به فهرست رزروهای خود برگردید." />
      </div>
    );
  }

  const item = booking.data;
  return (
    <div className="page-shell customer-page">
      <Link className="back-link" to="/account/bookings">
        بازگشت به رزروها
      </Link>
      <ReservationCard booking={item} />
      {item.notes && <p className="muted">یادداشت: {item.notes}</p>}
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
    first_name: profile.data?.first_name || "",
    last_name: profile.data?.last_name || "",
    phone_number: profile.data?.phone_number || "",
  };

  const updateProfile = useMutation({
    mutationFn: () => authService.updateProfile(Object.fromEntries(
      Object.entries(profileDetails).filter(([key, value]) => !["first_name", "last_name"].includes(key) || value.trim())
    )),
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
    return <div className="page-shell loading-copy">در حال بارگذاری حساب…</div>;
  }
  if (profile.isError) {
    return <EmptyState title="حساب بارگذاری نشد" copy="لطفاً دوباره وارد شوید." />;
  }

  return (
    <div className="page-shell customer-page">
      <div className="dashboard-intro">
        <div>
          <p className="eyebrow">تنظیمات حساب</p>
          <h1>معلومات حساب خود را به‌روز کنید</h1>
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
              <p className="eyebrow">حساب</p>
              <h3>معلومات تماس</h3>
            </div>
          </div>
          <div className="form-grid">
            <label>
              {profile.data.login_phone ? "شمارهٔ ورود" : "نام کاربری"}
              <input type="text" dir="ltr" value={profile.data.login_phone || profile.data.username} readOnly />
            </label>
            <label>نام<input value={profileDetails.first_name} autoComplete="given-name"
              onChange={(event) => setDetails({ ...profileDetails, first_name: event.target.value })} /></label>
            <label>نام خانوادگی<input value={profileDetails.last_name} autoComplete="family-name"
              onChange={(event) => setDetails({ ...profileDetails, last_name: event.target.value })} /></label>
            <label>
              ایمیل (اختیاری)
              <input
                type="email"
                value={profileDetails.email}
                onChange={(event) =>
                  setDetails({ ...profileDetails, email: event.target.value })
                }
              />
            </label>
            <label>
              شماره تماس رزرو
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
            {updateProfile.isPending ? "در حال ذخیره…" : "ذخیره حساب"}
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
              <p className="eyebrow">امنیت</p>
              <h3>تغییر رمز عبور</h3>
            </div>
          </div>
          <div className="form-grid">
            <label>
              رمز عبور کنونی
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
              رمز عبور تازه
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
            با تغییر رمز عبور، از همهٔ نشست‌های مرورگر خارج می‌شوید.
          </p>
          {changePassword.isError && (
            <p className="form-error">{requestError(changePassword.error)}</p>
          )}
          <button className="button button-dark" disabled={changePassword.isPending}>
            {changePassword.isPending ? "در حال به‌روزرسانی…" : "تغییر رمز عبور"}
          </button>
        </form>
      </div>
    </div>
  );
}
