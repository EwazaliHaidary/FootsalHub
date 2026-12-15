import { useQuery } from "@tanstack/react-query";
import { venueService } from "../services/venueService";

export function useVenueDetails(slug) {
  return useQuery({
    queryKey: ["venue", slug],
    queryFn: () => venueService.getBySlug(slug),
    // Attempt the request even if the WebView reports offline so it can present
    // a useful error instead of pausing the first load with no result.
    networkMode: "always",
    retry: false,
    refetchOnReconnect: true,
  });
}
