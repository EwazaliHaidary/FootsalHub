import { useQuery } from "@tanstack/react-query";
import { venueService } from "../services/venueService";

export function useManagedVenues(enabled = true) {
  return useQuery({
    queryKey: ["managed-venues"],
    queryFn: venueService.managed,
    enabled,
    networkMode: "always",
    retry: false,
    refetchOnReconnect: "always",
  });
}
