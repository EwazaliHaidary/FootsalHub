import SessionUnavailable from "./SessionUnavailable";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { canUseAndroidManager } from "../../mobile/platform";

export default function ProtectedRoute({
  roles,
  staffOnly = false,
  superuserOnly = false,
  androidManager = false,
}) {
  const { user, isLoading, sessionUnavailable, retrySession } = useAuth();
  const location = useLocation();
  if (isLoading)
    return <div className="route-loading">در حال بازیابی نشست امن شما…</div>;
  if (sessionUnavailable) return <SessionUnavailable retry={retrySession} showServerButton={androidManager} />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  const hasManagerAccess = user.can_manage_venues || user.is_superuser;

  if (androidManager && !canUseAndroidManager(user)) return <Navigate to="/" replace />;
  if (staffOnly && !user.is_staff) return <Navigate to="/" replace />;
  if (superuserOnly && !user.is_superuser) return <Navigate to="/" replace />;
  if (roles?.includes("venue_manager") && !hasManagerAccess) {
    return <Navigate to="/" replace />;
  }
  if (roles && !roles.includes("venue_manager") && !roles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}
