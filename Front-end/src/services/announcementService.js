import { apiClient } from "./apiClient";

const data = (response) => response.data;
const managed = (id) => `/venues/manage/${id}/announcements/`;

export const announcementService = {
  publicList: (slug, page) =>
    apiClient.get(`/venues/${encodeURIComponent(slug)}/announcements/`, { params: { page } }).then(data),
  managedList: (id, page) => apiClient.get(managed(id), { params: { page } }).then(data),
  save: (id, announcementId, fields) => announcementId
    ? apiClient.patch(`${managed(id)}${announcementId}/`, fields).then(data)
    : apiClient.post(managed(id), fields).then(data),
};
