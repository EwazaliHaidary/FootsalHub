import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, test, vi } from "vitest";
import { bookingService } from "../../services/bookingService";
import { venueService } from "../../services/venueService";
import BookingPage from "../customer/BookingPage";
import VenueDetailsPage from "./VenueDetailsPage";

vi.mock("../../services/venueService", () => ({
  venueService: { getBySlug: vi.fn() },
}));
vi.mock("../../services/bookingService", () => ({
  bookingService: { availability: vi.fn(), create: vi.fn() },
}));
vi.mock("../../hooks/useAuth", () => ({ useAuth: () => ({ user: null }) }));
vi.mock("../../components/VenueAnnouncementList", () => ({ default: () => null }));

const day = "2031-09-20";
const slot = { start_at: day + "T15:30:00Z", end_at: day + "T17:00:00Z", status: "available", price: "700.00" };
const venue = { slug: "fixture", name: "سالن آزمایشی", courts: [{ id: 2, name: "زمین آزمایشی" }] };
const queryClients = [];
const routes = ["/venues/fixture", "/book/fixture", "/book/fixture?court=2&date=" + day + "&start=" + encodeURIComponent(slot.start_at)];

afterEach(() => {
  cleanup();
  queryClients.splice(0).forEach((client) => client.clear());
  onlineManager.setOnline(true);
  vi.resetAllMocks();
});

function visit(entry) {
  const client = new QueryClient();
  queryClients.push(client);
  render(<QueryClientProvider client={client}>
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/book/:slug" element={<BookingPage />} />
        <Route path="/venues/:slug" element={<VenueDetailsPage />} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>);
}

test.each(routes.slice(0, 2))("a missing venue links to the list on %s", async (entry) => {
  venueService.getBySlug.mockRejectedValue({ response: { status: 404 } });
  visit(entry);
  expect(await screen.findByRole("alert")).toHaveTextContent("سالن پیدا نشد");
  expect(screen.getByRole("link", { name: "بازگشت به سالن‌ها" })).toHaveAttribute("href", "/venues");
  expect(screen.queryByRole("button", { name: "تلاش دوباره" })).not.toBeInTheDocument();
  expect(venueService.getBySlug).toHaveBeenCalledTimes(1);
});

test("offline venue detail gives a recovery action without reporting a missing venue", async () => {
  onlineManager.setOnline(false);
  venueService.getBySlug.mockRejectedValueOnce(new Error("Offline")).mockResolvedValueOnce(venue);
  visit(routes[0]);
  expect(await screen.findByRole("alert")).toHaveTextContent("معلومات سالن دریافت نشد");
  expect(screen.queryByText("سالن پیدا نشد")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "تلاش دوباره" }));
  expect(await screen.findByRole("heading", { name: "سالن آزمایشی" })).toBeVisible();
  expect(venueService.getBySlug).toHaveBeenCalledTimes(2);
});

test("booking retry recovers the same date and current price without creating a reservation", async () => {
  venueService.getBySlug.mockRejectedValueOnce({ response: { status: 503 } }).mockResolvedValueOnce(venue);
  bookingService.availability.mockResolvedValue([slot]);
  visit(routes[2]);
  expect(await screen.findByRole("alert")).toHaveTextContent("معلومات سالن دریافت نشد");
  expect(bookingService.availability).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "تلاش دوباره" }));
  expect(await screen.findByRole("button", { name: /۷۰۰ افغانی/ })).toBeVisible();
  expect(bookingService.availability).toHaveBeenCalledWith(2, day);
  expect(bookingService.create).not.toHaveBeenCalled();
});
