import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { androidClient, demoClient } from "../../mobile/platform";

import { hasUsedAndroidAccount } from "../../mobile/accountHint";

export default function AndroidEntry() {
  const { user, isLoading } = useAuth();
  const location = useLocation();
  if (!androidClient || demoClient) return <Outlet />;
  if (isLoading) return <div className="route-loading">در حال بازیابی حساب…</div>;
  if (user) return <Outlet />;
  const returning = hasUsedAndroidAccount();
  return <Navigate replace to={returning ? "/login" : "/register"} state={{ from: location }} />;
}
