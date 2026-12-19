import { useState } from "react";
import { useManagedVenues } from "../../hooks/useManagedVenues";

export function useVenueScope() {
  const venues = useManagedVenues();
  const [selectedId, setSelectedId] = useState(() => localStorage.getItem("futsalhub-venue") || "");
  const venue = venues.data?.find((item) => String(item.id) === String(selectedId)) || venues.data?.[0];
  const select = (id) => {
    localStorage.setItem("futsalhub-venue", String(id));
    setSelectedId(String(id));
  };
  return { venue, venues: venues.data || [], isLoading: venues.isLoading, select };
}
