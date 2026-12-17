import { apiClient } from "./apiClient";

const asList = (response) =>
  Array.isArray(response.data) ? response.data : response.data.results || [];

export const platformService = {
  overview: () => apiClient.get("/platform/overview/").then((response) => response.data),
  users: (params = {}) => apiClient.get("/platform/users/", { params }).then(asList),
  primaryManagerVenues: () => apiClient.get("/platform/venues/primary-manager/").then(asList),
  assignPrimaryManager: (payload) => apiClient.post("/platform/venues/primary-manager/", payload).then((response) => response.data),
  onboardVenue: (payload) => apiClient.post("/platform/venues/onboard/", payload).then((response) => response.data),
  report: (params = {}) => apiClient.get("/platform/reports/", { params }).then((response) => response.data),
};
