import { apiClient } from "./apiClient";

const base = (venueId) => `/bookings/manage/venues/${venueId}`;
const data = (response) => response.data;

export const managementService = {
  dashboard: (venueId) => apiClient.get(`${base(venueId)}/dashboard/`).then(data),
  customers: (venueId, search = "") => apiClient.get(`${base(venueId)}/customers/`, { params: { search } }).then(data),
  payments: (venueId) => apiClient.get(`${base(venueId)}/payments/`).then(data),
  recordPayment: (venueId, payload) => apiClient.post(`${base(venueId)}/payments/`, payload).then(data),
  refunds: (venueId) => apiClient.get(`${base(venueId)}/refunds/`).then(data),
  recordRefund: (venueId, payload) => apiClient.post(`${base(venueId)}/refunds/`, payload).then(data),
  expenses: (venueId) => apiClient.get(`${base(venueId)}/expenses/`).then(data),
  recordExpense: (venueId, payload) => apiClient.post(`${base(venueId)}/expenses/`, payload).then(data),
  report: (venueId, params) => apiClient.get(`${base(venueId)}/reports/`, { params }).then(data),
  reportExcel: (venueId, params) => apiClient.get(`${base(venueId)}/reports/`, { params: { ...params, export: "xlsx" }, responseType: "blob" }).then((response) => response.data),
};
