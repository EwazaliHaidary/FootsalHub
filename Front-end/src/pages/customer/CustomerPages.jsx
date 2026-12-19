import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Settings2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";

import { ReservationCard, SaveReservationImage } from "../../components/ReservationCard";
import { EmptyState, MetricCard, Modal, StatusPill } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { authService } from "../../services/authService";
import { bookingService } from "../../services/bookingService";
import "./customerHistory.css";

const requestError = (error) =>
  error.response?.data?.error?.message || "درخواست انجام نشد. لطفاً دوباره تلاش کنید.";

const statusLabel = (status) => ({ pending: "در انتظار", confirmed: "تأیید شده", rejected: "رد شده", cancelled: "لغو شده", completed: "تکمیل شده", no_show: "عدم حضور" })[status] || status;

const dateTime = new Intl.DateTimeFormat("fa-AF", {
    timeZone: "Asia/Kabul",
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
const formatDateTime = (value) => dateTime.format(new Date(value));

const canCancel = (booking) => ["pending", "confirmed"].includes(booking.status) && new Date(booking.start_at) > new Date();

function BookingRows({ bookings, onCancel, cancellingId, page, upcoming = false }) {
  if (!bookings.length) {
    return (
      <EmptyState
        title={upcoming ? "رزرو آینده ندارید" : "هنوز رزروی ثبت نشده است"}
        copy="یک سالن پیدا کنید و زمان بازی خود را رزرو نمایید."
      />
    );
  }

  return (
    <div className="table-wrap">
      <table className="booking-table" role="table" aria-label="رزروهای حساب">
        <thead role="rowgroup">
          <tr role="row">
            <th scope="col">سالون</th>
            <th scope="col">زمین و زمان</th>
            <th scope="col">وضعیت</th>
            <th scope="col">عملیات</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {bookings.map((booking) => (
            <tr key={booking.id} role="row">
              <td role="cell">
                <strong>{booking.venue_name}</strong>
                <small className="history-ref"><bdi>{booking.reference}</bdi></small>
              </td>
              <td role="cell">
                {booking.court_name}
                <br />
                <small>{formatDateTime(booking.start_at)}</small>
              </td>
              <td role="cell">
                <StatusPill status={booking.status}>{statusLabel(booking.status)}</StatusPill>
              </td>
              <td role="cell">
                <div className="row-actions">
                  <Link to={`/account/bookings/${booking.id}`} state={page ? { historyPage: page } : undefined}>جزئیات</Link>
                  <SaveReservationImage booking={booking} />
                  {canCancel(booking) && (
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

const myBookingKey = (userId) => ["my-bookings", userId];
// An offline cold load must yield a real error, not a paused query with no data.
const bookingReadOptions = { networkMode: "always", retry: false, refetchOnReconnect: "always" };
const cancellationError = (error) => error.response ? requestError(error)
  : "ارتباط با سرور برقرار نشد. پیش از تلاش دوباره وضعیت رزرو را بررسی کنید.";
const pageOf = (value) => {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : 1;
};
const historyPath = (page) => page > 1 ? `/account/bookings?page=${page}` : "/account/bookings";
const digits = new Intl.NumberFormat("fa-AF");

function useCancellation(userId) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id) => bookingService.setStatus(id, "cancelled"),
    // A confirmed cancellation is not held for execution later on reconnect.
    networkMode: "always",
    retry: false,
    onSuccess: () => client.invalidateQueries({ queryKey: myBookingKey(userId) }),
  });
}
function confirmCancellation(cancel, booking) {
  if (window.confirm(`رزرو شما در ${booking.venue_name} لغو شود؟`)) cancel.mutate(booking.id);
}

export function CustomerDashboard() {
  const { user } = useAuth();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: [...myBookingKey(user.id), "summary"],
    queryFn: bookingService.summary,
    ...bookingReadOptions,
  });
  const cancel = useCancellation(user.id);
  const metrics = [
    ["آینده", data?.upcoming_count, "رزروهای آینده", "emerald"],
    ["در انتظار", data?.pending, "در انتظار سالن", "amber"],
    ["تأیید شده", data?.confirmed, "همهٔ رزروهای تأیید شده", "blue"],
  ];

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
        <div role="alert">
          <EmptyState title="آمار رزروها بارگذاری نشد" copy="اتصال را بررسی کنید و دوباره تلاش کنید." />
          <button type="button" className="button button-outline" onClick={() => void refetch()}>تلاش دوباره</button>
        </div>
      ) : (
        <>
          <div className="metric-grid">
            {metrics.map(([label, value, trend, tone]) => (
              <MetricCard
                key={label}
                label={label}
                value={digits.format(value)}
                trend={trend}
                tone={tone}
              />
            ))}
          </div>
          {cancel.isError && <p className="form-error" role="alert">{cancellationError(cancel.error)}</p>}
          <section className="dashboard-card recent-table">
            <div className="card-heading">
              <div>
                <p className="eyebrow">پیش رو</p>
                <h3>نزدیک‌ترین رزروهای شما</h3>
              </div>
              <Link className="text-link" to="/account/bookings">همهٔ رزروها ({digits.format(data.total)})</Link>
            </div>
            <BookingRows
              bookings={data.upcoming}
              upcoming
              onCancel={(booking) => confirmCancellation(cancel, booking)}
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
  const [params] = useSearchParams();
  const page = pageOf(params.get("page"));
  useEffect(() => { window.scrollTo(0, 0); }, [page]);
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: [...myBookingKey(user.id), "page", page],
    queryFn: () => bookingService.mine(page),
    ...bookingReadOptions,
  });
  const cancel = useCancellation(user.id);
  const badPage = error?.response?.status === 404 && page > 1;

  return (
    <div className="page-shell customer-page">
      <div className="dashboard-intro">
        <div>
          <p className="eyebrow">رزروهای من</p>
          <h1>همهٔ رزروهای شما</h1>
        </div>
        <Link className="button button-primary" to="/venues">پیدا کردن زمین</Link>
      </div>
      <section className="dashboard-card">
        {cancel.isError && <p className="form-error" role="alert">{cancellationError(cancel.error)}</p>}
        {isLoading ? (
          <p className="loading-copy" role="status">در حال بارگذاری رزروها…</p>
        ) : isError ? (
          <div role="alert">
            <EmptyState title={badPage ? "این صفحهٔ رزروها موجود نیست" : "رزروها بارگذاری نشد"}
              copy={badPage ? "فهرست را از صفحهٔ اول باز کنید." : "اتصال را بررسی کنید و دوباره تلاش کنید."} />
            {badPage ? <Link className="button button-outline" to={historyPath(1)} replace>صفحهٔ اول</Link>
              : <button type="button" className="button button-outline" onClick={() => void refetch()}>تلاش دوباره</button>}
          </div>
        ) : (
          <>
            <p aria-live="polite" className="history-count">{digits.format(data.count)} رزرو</p>
            <BookingRows bookings={data.results} page={page} onCancel={(booking) => confirmCancellation(cancel, booking)}
              cancellingId={cancel.isPending ? cancel.variables : null} />
            {(data.previous || data.next) && <nav className="history-pagination" aria-label="صفحه‌های رزروها">
              {data.previous ? <Link className="button button-outline" rel="prev" to={historyPath(page - 1)}>قبلی</Link> : <span />}
              <span>صفحهٔ {digits.format(page)}</span>
              {data.next ? <Link className="button button-outline" rel="next" to={historyPath(page + 1)}>بعدی</Link> : <span />}
            </nav>}
          </>
        )}
      </section>
    </div>
  );
}

function DetailCancellation({ item, userId, checking, recheck }) {
  const cancel = useCancellation(userId);
  const [review, setReview] = useState(false);
  const locked = useRef(false);
  const unknown = cancel.isError && !cancel.error.response;
  const allowed = canCancel(item);
  const close = () => {
    if (locked.current) return;
    setReview(false);
    if (unknown) void recheck();
  };
  const submit = () => {
    if (locked.current || checking || unknown || !canCancel(item)) return;
    locked.current = true;
    cancel.mutate(item.id, {
      onSuccess: () => setReview(false),
      onSettled: () => { locked.current = false; },
    });
  };

  return <>
    {cancel.isSuccess && <p role="status">رزرو لغو شد.</p>}
    {allowed && !cancel.isSuccess && <button type="button" className="button button-outline" disabled={checking || cancel.isPending}
      onClick={() => { cancel.reset(); setReview(true); }}>لغو این رزرو</button>}
    {review && <Modal title="تأیید لغو رزرو" onClose={close}>
      <div className="modal-form" onKeyDown={(event) => { if (event.key === "Escape") close(); }}>
        <p><bdi>{item.reference}</bdi> · {item.venue_name} · {item.court_name}</p>
        <p>آغاز بازی به وقت کابل: {formatDateTime(item.start_at)}</p>
        <p className="muted">لغو رزرو به معنای بازپرداخت خودکار نیست.</p>
        {cancel.isError && <p className="form-error" role="alert">{cancellationError(cancel.error)}</p>}
        <div className="dashboard-actions">
          <button type="button" className="button button-outline" disabled={cancel.isPending} onClick={close}>
            {unknown ? "بستن و بررسی وضعیت" : "انصراف"}
          </button>
          <button type="button" className="button button-dark" disabled={cancel.isPending || checking || unknown || !allowed} onClick={submit}>
            {cancel.isPending ? "در حال لغو…" : "تأیید لغو"}
          </button>
        </div>
      </div>
    </Modal>}
  </>;
}

export function BookingDetailsPage() {
  const { id } = useParams();
  const { state } = useLocation();
  const backTo = historyPath(pageOf(state?.historyPage));
  const { user } = useAuth();
  const booking = useQuery({
    queryKey: ["my-bookings", user?.id, "detail", id],
    queryFn: () => bookingService.detail(id),
    ...bookingReadOptions,
  });

  if (booking.isLoading) {
    return <div className="page-shell loading-copy">در حال بارگذاری جزئیات رزرو…</div>;
  }
  if (booking.isError) {
    const missing = booking.error?.response?.status === 404;
    return (
      <div className="page-shell">
        <div role="alert">
          <EmptyState title={missing ? "رزرو پیدا نشد" : "جزئیات رزرو بارگذاری نشد"}
            copy={missing ? "به فهرست رزروهای خود برگردید." : "اتصال را بررسی کنید و دوباره تلاش کنید."} />
        </div>
        <Link className="button button-outline" to={backTo}>بازگشت به رزروها</Link>
        {!missing && <button className="button button-primary" type="button" onClick={() => void booking.refetch()}>تلاش دوباره</button>}
      </div>
    );
  }

  const item = booking.data;
  return (
    <div className="page-shell customer-page">
      <Link className="back-link" to={backTo}>
        بازگشت به رزروها
      </Link>
      <ReservationCard booking={item} />
      {item.notes && <p className="muted">یادداشت: {item.notes}</p>}
      <DetailCancellation key={`${user?.id}:${item.id}`} item={item} userId={user?.id} checking={booking.isFetching} recheck={booking.refetch} />
    </div>
  );
}

export function ProfileSettingsPage() {
  const { user, setAuthenticatedUser } = useAuth();
  const navigate = useNavigate();
  const profile = useQuery({
    queryKey: ["profile", user?.id],
    queryFn: authService.profile,
    ...bookingReadOptions,
  });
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

  // Account writes require an explicit submit; never queue them for reconnect.
  const updateProfile = useMutation({
    networkMode: "always",
    retry: false,
    mutationFn: () => authService.updateProfile(Object.fromEntries(
      Object.entries(profileDetails).filter(([key, value]) => !["first_name", "last_name"].includes(key) || value.trim())
    )),
    onSuccess: (updated) => {
      setAuthenticatedUser((current) => ({ ...current, ...updated }));
      profile.refetch();
    },
  });
  const changePassword = useMutation({
    networkMode: "always",
    retry: false,
    mutationFn: () => authService.changePassword(passwords),
    onSuccess: () => {
      setAuthenticatedUser(null);
      navigate("/login", { replace: true });
    },
  });

  if (profile.isLoading) {
    return <div className="page-shell loading-copy">در حال بارگذاری حساب…</div>;
  }
  if (profile.isError && !profile.data) {
    return <div className="page-shell" role="alert">
      <EmptyState title="حساب بارگذاری نشد" copy="اتصال را بررسی کنید و دوباره تلاش کنید." />
      <button type="button" className="button button-outline" onClick={() => void profile.refetch()}>تلاش دوباره</button>
    </div>;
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
            <p className="form-error" role="alert">{updateProfile.error.response ? requestError(updateProfile.error)
              : "ذخیرهٔ معلومات تأیید نشد. پیش از تلاش دوباره، اتصال و معلومات حساب را بررسی کنید."}</p>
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
            <p className="form-error" role="alert">{changePassword.error.response ? requestError(changePassword.error)
              : "تغییر رمز تأیید نشد. پیش از تلاش دوباره، ابتدا بررسی کنید که آیا با رمز تازه می‌توانید وارد شوید."}</p>
          )}
          <button className="button button-dark" disabled={changePassword.isPending}>
            {changePassword.isPending ? "در حال به‌روزرسانی…" : "تغییر رمز عبور"}
          </button>
        </form>
      </div>
    </div>
  );
}
