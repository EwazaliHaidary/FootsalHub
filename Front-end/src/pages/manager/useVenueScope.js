import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { venueService } from "../../services/venueService";

export function useVenueScope() {
  const venues = useQuery({ queryKey: ["managed-venues"], queryFn: venueService.managed });
  const [selectedId, setSelectedId] = useState(() => localStorage.getItem("futsalhub-venue") || "");
  const venue = venues.data?.find((item) => String(item.id) === String(selectedId)) || venues.data?.[0];
  const select = (id) => {
    localStorage.setItem("futsalhub-venue", String(id));
    setSelectedId(String(id));
  };
  return { venue, venues: venues.data || [], isLoading: venues.isLoading, select };
}
