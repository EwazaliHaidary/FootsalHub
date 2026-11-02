import { venues } from "../data/demoData";

// No public Django REST endpoints exist yet. Keep demo data behind this service
// so real API calls can replace these functions without rewriting UI components.
export const venueService = {
  getAll: async () => venues,
  getBySlug: async (slug) => venues.find((venue) => venue.slug === slug) ?? null,
};
