import { apiClient } from "./apiClient";

const unwrapUser = (response) => response.data.user;

export const authService = {
  csrf: () => apiClient.get("/auth/csrf/"),
  register: (payload) => apiClient.post("/auth/register/", payload).then(unwrapUser),
  login: (payload) => apiClient.post("/auth/login/", payload).then(unwrapUser),
  me: () => apiClient.get("/auth/me/").then(unwrapUser),
  refresh: () => apiClient.post("/auth/token/refresh/").then(unwrapUser),
  logout: () => apiClient.post("/auth/logout/"),
};
