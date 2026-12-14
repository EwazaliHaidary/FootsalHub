import { useEffect, useMemo, useRef, useState } from "react";
import { authService } from "../services/authService";
import { androidClient } from "../mobile/platform";
import { AuthContext } from "./authContext";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const bootRequest = useRef(null);

  useEffect(() => {
    let active = true;
    bootRequest.current ??= authService
      .csrf()
      .then(({ data } = {}) => {
        const renewalHint = data?.refresh_available;
        // Older servers did not return a hint. Keep the existing Android recovery for them.
        const canTryRenewal = renewalHint === true || (androidClient && typeof renewalHint !== "boolean");
        return authService.me().catch((error) => {
          if (canTryRenewal && error.response?.status === 401) return authService.refresh();
          throw error;
        });
      });
    bootRequest.current
      .then((result) => { if (active) setUser(result); })
      .catch(() => { if (active) setUser(null); })
      .finally(() => { if (active) setIsLoading(false); });
    return () => { active = false; };
  }, []);

  const value = useMemo(
    () => ({
      user,
      isLoading,
      setAuthenticatedUser: setUser,
      logout: async () => {
        if (androidClient) {
          await authService.logout();
          setUser(null);
          return;
        }
        try {
          await authService.logout();
        } finally {
          setUser(null);
        }
      },
    }),
    [user, isLoading],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
