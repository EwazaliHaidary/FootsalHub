import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { bookingService } from "../services/bookingService";
import { CustomerDashboard, MyBookingsPage } from "./customer/CustomerPages";
import { ManagerBookingsPage } from "./manager/ManagerPages";

vi.mock("../hooks/useAuth", () => ({ useAuth: () => ({ user: { id: 1 } }) }));

vi.mock("../services/bookingService", () => ({
  bookingService: { mine: vi.fn(), managed: vi.fn(), customerSummary: vi.fn() },
}));
vi.mock("../services/venueService", () => ({
  venueService: { managed: vi.fn(async () => []) },
}));

const row = {
  id: 1, venue_name: "Test venue", court_name: "Court one",
  customer_name: "Test guest", start_at: "2030-01-01T10:00:00Z", status: "pending",
};
const paged = (page) => ({
  count: 21,
  next: page === 1 ? "/?page=2" : null,
  results: [{ ...row, court_name: page === 1 ? "First court" : "Last court" }],
});

function mount(element) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{element}</MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => vi.resetAllMocks());
afterEach(cleanup);

test("customer can navigate to the booking beyond the first page", async () => {
  bookingService.mine.mockImplementation(async (page) => paged(page));
  mount(<MyBookingsPage />);
  await screen.findByText("First court");
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  await screen.findByText("Last court");
  expect(screen.getByText("Page 2 · 21 bookings")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
});

test("customer dashboard uses the full summary and nearest rows", async () => {
  bookingService.customerSummary.mockResolvedValue({
    upcoming: 21, pending: 8, confirmed: 13, next_bookings: [row],
  });
  mount(<CustomerDashboard />);
  await screen.findByText("Court one");
  expect(screen.getByText("21")).toBeInTheDocument();
  expect(bookingService.mine).not.toHaveBeenCalled();
});

test("manager search preserves its filter and starts again on page one", async () => {
  bookingService.managed.mockImplementation(async ({ page }) => paged(page));
  mount(<ManagerBookingsPage />);
  await screen.findByText("First court");
  fireEvent.click(screen.getByRole("button", { name: "pending" }));
  await screen.findByText("First court");
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  await screen.findByText("Last court");
  expect(bookingService.managed).toHaveBeenLastCalledWith({ page: 2, status: "pending" });
  fireEvent.change(screen.getByPlaceholderText("Search customer or walk-in guest"), {
    target: { value: "Test" },
  });
  await screen.findByText("First court");
  expect(bookingService.managed).toHaveBeenLastCalledWith({ page: 1, status: "pending", search: "Test" });
});
