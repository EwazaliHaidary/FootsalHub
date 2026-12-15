import { useState } from "react";
import { useAuth } from "../../hooks/useAuth";

export default function LogoutButton() {
  const { logout } = useAuth();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  return <div>
    <button type="button" className="button button-outline" disabled={pending} onClick={async () => {
      setPending(true);
      setFailed(false);
      try {
        await logout();
      } catch {
        setFailed(true);
      } finally {
        setPending(false);
      }
    }}>{pending ? "در حال خروج…" : "خروج از حساب"}</button>
    {failed && <p className="form-error" role="alert">خروج از حساب انجام نشد. اتصال را بررسی کنید و دوباره کوشش کنید.</p>}
  </div>;
}
