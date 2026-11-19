import { apiClient } from "./apiClient";

const asList = (response) =>
  Array.isArray(response.data) ? response.data : response.data.results || [];

export const platformService = {
  overview: () => apiClient.get("/platform/overview/").then((response) => response.data),
  users: (params = {}) => apiClient.get("/platform/users/", { params }).then(asList),
};
