import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";

export default function ProtectedRoute({
  roles,
  staffOnly = false,
  superuserOnly = false,
}) {
  const { user, isLoading } = useAuth();
  const location = useLocation();
  if (isLoading)
    return <div className="route-loading">Restoring your secure session…</div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  const hasManagerAccess =
    user.can_manage_venues || user.role === "venue_manager";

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
