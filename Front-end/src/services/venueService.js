import { apiClient } from "./apiClient";

const asList = (response) =>
  Array.isArray(response.data) ? response.data : response.data.results || [];

const normalizeSchedule = (schedule) => ({
  ...schedule,
  openingTime: schedule.opening_time,
  closingTime: schedule.closing_time,
});

const normalizeCourt = (court) => ({
  ...court,
  duration: court.default_booking_duration,
  isActive: court.is_active,
  schedule: (court.schedules || []).map(normalizeSchedule),
});

const normalizeVenue = (venue) => ({
  ...venue,
  image: venue.image_url,
  phone: venue.phone_number,
  isActive: venue.is_active,
  gallery: venue.image_url ? [venue.image_url] : [],
  courts: (venue.courts || []).map(normalizeCourt),
});

const uploadConfig = (payload) =>
  payload instanceof FormData
    ? { headers: { "Content-Type": "multipart/form-data" } }
    : undefined;

export const venueService = {
  getAll: async (params = {}) => {
    const venues = [];
    let next = "/venues/";
    while (next) {
      const response = await apiClient.get(next, { params: next === "/venues/" ? params : undefined });
      venues.push(...asList(response));
      next = response.data.next;
    }
    return venues.map(normalizeVenue);
  },

  getBySlug: (slug) =>
    apiClient
      .get(`/venues/${slug}/`)
      .then((response) => normalizeVenue(response.data)),

  cities: () =>
    apiClient.get("/venues/cities/").then((response) => response.data.cities),

  locations: () =>
    apiClient.get("/venues/locations/").then((response) => response.data.locations),

  managed: () => apiClient.get("/venues/manage/").then(asList),

  updateManaged: (id, payload) =>
    apiClient
      .patch(`/venues/manage/${id}/`, payload, uploadConfig(payload))
      .then((response) => response.data),

  courts: (venueId) =>
    apiClient
      .get(`/venues/manage/${venueId}/courts/`)
      .then(asList)
      .then((courts) => courts.map(normalizeCourt)),

  createCourt: (venueId, payload) =>
    apiClient
      .post(`/venues/manage/${venueId}/courts/`, payload)
      .then((response) => normalizeCourt(response.data)),

  updateCourt: (id, payload) =>
    apiClient
      .patch(`/venues/courts/${id}/`, payload)
      .then((response) => normalizeCourt(response.data)),

  schedules: (courtId) =>
    apiClient.get(`/venues/courts/${courtId}/schedules/`).then(asList),

  createSchedule: (courtId, payload) =>
    apiClient
      .post(`/venues/courts/${courtId}/schedules/`, payload)
      .then((response) => response.data),

  updateSchedule: (id, payload) =>
    apiClient.patch(`/venues/schedules/${id}/`, payload).then((response) => response.data),

  exceptions: (courtId) =>
    apiClient.get(`/venues/courts/${courtId}/exceptions/`).then(asList),

  createException: (courtId, payload) =>
    apiClient
      .post(`/venues/courts/${courtId}/exceptions/`, payload)
      .then((response) => response.data),

  updateException: (id, payload) =>
    apiClient.patch(`/venues/exceptions/${id}/`, payload).then((response) => response.data),

  deleteException: (id) => apiClient.delete(`/venues/exceptions/${id}/`),

  memberships: (venueId) =>
    apiClient.get(`/venues/manage/${venueId}/memberships/`).then(asList),

  createMembership: (venueId, payload) =>
    apiClient
      .post(`/venues/manage/${venueId}/memberships/`, payload)
      .then((response) => response.data),

  updateMembership: (id, payload) =>
    apiClient
      .patch(`/venues/memberships/${id}/`, payload)
      .then((response) => response.data),

  createStaff: (venueId, payload) =>
    apiClient.post(`/venues/manage/${venueId}/staff/`, payload).then((response) => response.data),
};
