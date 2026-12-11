import { apiClient } from "./apiClient";

const payload = (response) => response.data;

export const bookingService = {
  availability: (courtId, date) =>
    apiClient
      .get("/bookings/availability/", {
        params: { court_id: courtId, date },
      })
      .then((response) => response.data.available_slots),

  create: (payload) =>
    apiClient.post("/bookings/", payload).then((response) => response.data),

  mine: (page) => apiClient.get("/bookings/", { params: { page } }).then(payload),
  customerSummary: () => apiClient.get("/bookings/summary/").then(payload),

  detail: (id) =>
    apiClient.get(`/bookings/${id}/`).then((response) => response.data),

  managed: (params = {}) =>
    apiClient.get("/bookings/manage/", { params }).then(payload),
  managerSummary: () => apiClient.get("/bookings/manage/summary/").then(payload),

  setStatus: (id, status) =>
    apiClient
      .post(`/bookings/${id}/status/`, { status })
      .then((response) => response.data),

  createManual: (payload) =>
    apiClient
      .post("/bookings/manage/manual/", payload)
      .then((response) => response.data),
};
