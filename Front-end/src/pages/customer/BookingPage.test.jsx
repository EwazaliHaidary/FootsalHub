import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, test, vi } from "vitest";
import BookingPage from "./BookingPage";
import { bookingService } from "../../services/bookingService";
import { venueService } from "../../services/venueService";

vi.mock("../../hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: 1 } }),
}));
vi.mock("../../services/bookingService", () => ({
  bookingService: { availability: vi.fn(), create: vi.fn() },
}));
vi.mock("../../services/venueService", () => ({
  venueService: { getBySlug: vi.fn() },
}));

afterEach(cleanup);

test("when a requested slot is gone, the page shows why and reloads the times", async () => {
  const startAt = "2030-01-02T12:00:00Z";
  venueService.getBySlug.mockResolvedValue({
    name: "Example Arena",
    city: "Kabul",
    courts: [{ id: 2, name: "Court 2", duration: 60, isActive: true }],
  });
  bookingService.availability
    .mockResolvedValueOnce([{ start_at: startAt, duration_minutes: 60 }])
    .mockResolvedValue([]);
  bookingService.create.mockRejectedValue({
    response: {
      status: 400,
      data: { error: { fields: { start_at: ["That slot was just booked."] } } },
    },
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/book/example?court=2"]}>
        <Routes>
          <Route path="/book/:slug" element={<BookingPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );

  fireEvent.click(await screen.findByRole("button", { name: /60 min$/ }));
  const submit = screen.getByRole("button", { name: /request booking/i });
  fireEvent.click(submit);
  expect(await screen.findByRole("alert")).toHaveTextContent("That slot was just booked.");
  await waitFor(() => expect(bookingService.availability).toHaveBeenCalledTimes(2));
  expect(bookingService.create).toHaveBeenCalledWith({ court_id: 2, start_at: startAt });
  expect(await screen.findByText(/no slots are available/i)).toBeInTheDocument();
  expect(submit).toBeDisabled();
});

test("completed reservation request opens a Dari card and a link to booking history", async () => {
  const startAt = "2030-01-02T12:00:00Z";
  venueService.getBySlug.mockResolvedValue({
    name: "Example Arena", city: "Kabul",
    courts: [{ id: 2, name: "Court 2", duration: 90, isActive: true }],
  });
  bookingService.availability.mockResolvedValue([{ start_at: startAt, duration_minutes: 90 }]);
  bookingService.create.mockResolvedValue({
    id: 19, venue_name: "Example Arena", court_name: "Court 2", status: "pending",
    start_at: startAt, end_at: "2030-01-02T13:30:00Z", duration_minutes: 90,
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/book/example?court=2&date=2030-01-02"]}>
        <Routes><Route path="/book/:slug" element={<BookingPage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: /90 min$/ }));
  fireEvent.click(screen.getByRole("button", { name: /request booking/i }));
  expect(await screen.findByRole("region", { name: "کارت رزرو فوتسال" })).toHaveAttribute("dir", "rtl");
  expect(screen.getByRole("button", { name: "ذخیرهٔ عکس رزرو" })).toBeEnabled();
  expect(screen.getByRole("link", { name: /view my bookings/i })).toHaveAttribute("href", "/account/bookings");
  expect(bookingService.availability).toHaveBeenCalledWith(2, "2030-01-02");
});
