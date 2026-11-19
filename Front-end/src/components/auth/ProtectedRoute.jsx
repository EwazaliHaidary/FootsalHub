import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";

export default function ProtectedRoute({ roles, staffOnly = false }) {
  const { user, isLoading } = useAuth();
  const location = useLocation();
  if (isLoading) return <div className="route-loading">Restoring your secure session…</div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if ((staffOnly && !user.is_staff) || (roles && !roles.includes(user.role))) return <Navigate to="/" replace />;
  return <Outlet />;
}
