import { apiClient } from "./apiClient";

const unwrapUser = (response) => response.data.user;

export const authService = {
  csrf: () => apiClient.get("/auth/csrf/"),
  register: (payload) => apiClient.post("/auth/register/", payload).then(unwrapUser),
  login: (payload) => apiClient.post("/auth/login/", payload).then(unwrapUser),
  me: () => apiClient.get("/auth/me/").then(unwrapUser),
  refresh: () => apiClient.post("/auth/token/refresh/").then(unwrapUser),
  logout: () => apiClient.post("/auth/logout/"),
  profile: () => apiClient.get("/auth/profile/").then((response) => response.data.profile),
  updateProfile: (payload) =>
    apiClient.patch("/auth/profile/", payload).then((response) => response.data.profile),
  changePassword: (payload) => apiClient.post("/auth/password/", payload),
};
