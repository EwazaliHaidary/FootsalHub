import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { authService } from "../services/authService";
import { androidClient } from "../mobile/platform";
import { AuthContext } from "./authContext";

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const [sessionUnavailable, setSessionUnavailable] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const bootRequest = useRef(null);

  useEffect(() => {
    let active = true;
    if (bootRequest.current?.attempt !== attempt) {
      const request = authService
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
      bootRequest.current = { attempt, request };
    }
    bootRequest.current.request
      .then((result) => { if (active) setUser(result); })
      .catch((error) => {
        if (!active) return;
        const status = error.response?.status;
        setUser(null);
        // Transport, throttling and server failures do not prove the session has ended.
        setSessionUnavailable(!status || status === 408 || status === 429 || status >= 500);
      })
      .finally(() => { if (active) setIsLoading(false); });
    return () => { active = false; };
  }, [attempt]);

  const value = useMemo(
    () => ({
      user,
      isLoading,
      sessionUnavailable,
      retrySession: () => {
        setSessionUnavailable(false);
        setIsLoading(true);
        setAttempt((previous) => previous + 1);
      },
      setAuthenticatedUser: (result) => {
        if (user?.id !== result?.id) queryClient.clear();
        setSessionUnavailable(false);
        setUser(result);
      },
      logout: async () => {
        await authService.logout();
        queryClient.clear();
        setUser(null);
      },
    }),
    [user, isLoading, sessionUnavailable, queryClient],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
