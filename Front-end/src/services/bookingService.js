import { apiClient } from "./apiClient";

const asList = (response) =>
  Array.isArray(response.data) ? response.data : response.data.results || [];

export const bookingService = {
  availability: (courtId, date) =>
    apiClient
      .get("/bookings/availability/", {
        params: { court_id: courtId, date },
      })
      .then((response) => response.data.slots),

  create: (payload) =>
    apiClient.post("/bookings/", payload).then((response) => response.data),

  mine: (page = 1) => apiClient.get("/bookings/", { params: { page } }).then(({ data }) => data),

  summary: () => apiClient.get("/bookings/summary/").then(({ data }) => data),

  detail: (id) =>
    apiClient.get(`/bookings/${id}/`).then((response) => response.data),

  managed: async (params = {}) => {
    const bookings = [];
    let next = "/bookings/manage/";
    while (next) {
      const response = await apiClient.get(next, { params: next === "/bookings/manage/" ? params : undefined });
      bookings.push(...asList(response));
      next = response.data.next;
    }
    return bookings;
  },

  updateNotes: (id, notes) => apiClient.patch(`/bookings/${id}/`, { notes }).then((response) => response.data),

  setStatus: (id, status) =>
    apiClient
      .post(`/bookings/${id}/status/`, { status })
      .then((response) => response.data),

  createManual: (payload) =>
    apiClient
      .post("/bookings/manage/manual/", payload)
      .then((response) => response.data),
};
