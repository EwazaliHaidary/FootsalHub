import axios from "axios";
import { androidClient, demoClient } from "../mobile/platform";
import { demoAdapter } from "../mobile/demoAdapter";

export const apiClient = axios.create({
  baseURL: androidClient ? "/api" : import.meta.env.VITE_API_BASE_URL || "http://localhost:8001/api",
  ...(demoClient ? { adapter: demoAdapter } : {}),
  timeout: 10000,
  withCredentials: true,
  headers: { "Content-Type": "application/json" },
});

const csrfToken = () => document.cookie.split("; ").find((entry) => entry.startsWith("csrftoken="))?.split("=")[1];

apiClient.interceptors.request.use((config) => {
  if (!["get", "head", "options"].includes(config.method?.toLowerCase())) {
    const token = csrfToken();
    if (token) config.headers["X-CSRFToken"] = decodeURIComponent(token);
  }
  return config;
});

let refreshRequest;
let logoutRequest;
export const refreshSession = () =>
  (refreshRequest ??= apiClient.post("/auth/token/refresh/").finally(() => { refreshRequest = undefined; }));

export const endSession = () => {
  // Send logout after any active renewal, so the server receives the rotated cookie.
  logoutRequest ??= Promise.resolve(refreshRequest)
    .catch(() => undefined)
    .then(() => apiClient.post("/auth/logout/"))
    .finally(() => { logoutRequest = undefined; });
  return logoutRequest;
};

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const request = error.config;
    const isAuthEndpoint = ["/auth/login/", "/auth/register/", "/auth/token/refresh/", "/auth/logout/", "/auth/me/"].some((path) => request?.url?.includes(path));
    if (error.response?.status !== 401 || request?._retry || isAuthEndpoint || logoutRequest) return Promise.reject(error);

    request._retry = true;
    try {
      await refreshSession();
      if (logoutRequest) return Promise.reject(error);
      return apiClient(request);
    } catch (refreshError) {
      return Promise.reject(refreshError);
    }
  },
);
