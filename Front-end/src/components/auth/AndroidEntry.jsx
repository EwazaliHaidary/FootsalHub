import SessionUnavailable from "./SessionUnavailable";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { androidClient, demoClient } from "../../mobile/platform";

import { hasDemoAccount } from "../../mobile/demoAdapter";
import { hasUsedAndroidAccount } from "../../mobile/accountHint";

export default function AndroidEntry() {
  const { user, isLoading, sessionUnavailable, retrySession } = useAuth();
  const location = useLocation();
  if (!androidClient) return <Outlet />;
  if (isLoading) return <div className="route-loading">در حال بازیابی حساب…</div>;
  if (sessionUnavailable) return <SessionUnavailable retry={retrySession} showServerButton />;
  if (user) return <Outlet />;
  const returning = demoClient ? hasDemoAccount() : hasUsedAndroidAccount();
  return <Navigate replace to={returning ? "/login" : "/register"} state={{ from: location }} />;
}
