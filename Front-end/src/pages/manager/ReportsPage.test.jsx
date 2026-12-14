import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { managementService } from "../../services/managementService";
import { ReportsPage } from "./InsightsPages";

vi.mock("./useVenueScope", () => ({
  useVenueScope: () => {
    const venues = [{ id: 1, name: "سالن اول", access: { report: true } }, { id: 2, name: "سالن دوم", access: { report: true } }];
    const [selected, select] = useState("1");
    return { venues, venue: venues.find(({ id }) => id === Number(selected)), select };
  },
}));
vi.mock("../../services/venueService", () => ({
  venueService: { courts: async (venue) => [{ id: venue + 10, name: venue === 1 ? "زمین اول" : "زمین دوم" }] },
}));
vi.mock("../../services/managementService", () => ({
  managementService: {
    report: vi.fn(async (_venue, params) => ({
      summary: { bookings: 1, occupancy_rate: 50, booking_value: "900" },
      finance: {
        received_payments: "300", refunds: "50", outstanding_balances: "650",
        ...(params.court ? {} : { expenses: "80", net_cash_result: "870" }),
      },
      by_day: {}, by_court: {}, by_status: {}, by_source: {}, peak_hours: {},
    })),
  },
}));

afterEach(() => { cleanup(); vi.clearAllMocks(); });

function mount() {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <ReportsPage />
  </QueryClientProvider>);
}

test("individual court reports do not show venue-wide expenses or net cash", async () => {
  mount();
  expect(await screen.findByText("نتیجهٔ نقدی خالص")).toBeInTheDocument();
  await screen.findByRole("option", { name: "زمین اول" });
  fireEvent.change(screen.getByRole("combobox", { name: "زمین" }), { target: { value: "11" } });
  expect(await screen.findByText(/هزینه‌های مشترک سالن/)).toBeInTheDocument();
  expect(screen.queryByText("نتیجهٔ نقدی خالص")).not.toBeInTheDocument();
  expect(screen.queryByText("هزینه‌ها")).not.toBeInTheDocument();
  expect(screen.getByText("پرداخت دریافت‌شده")).toBeInTheDocument();
  expect(managementService.report).toHaveBeenLastCalledWith(1, expect.objectContaining({ court: "11" }));
});

test("switching venues does not send the old venue's court in the report request", async () => {
  mount();
  await screen.findByRole("option", { name: "زمین اول" });
  fireEvent.change(screen.getByRole("combobox", { name: "زمین" }), { target: { value: "11" } });
  await waitFor(() => expect(managementService.report).toHaveBeenLastCalledWith(1, expect.objectContaining({ court: "11" })));
  fireEvent.change(screen.getByRole("combobox", { name: "انتخاب سالن" }), { target: { value: "2" } });
  await screen.findByRole("option", { name: "زمین دوم" });
  await waitFor(() => expect(managementService.report).toHaveBeenLastCalledWith(2, {
    start: expect.any(String), end: expect.any(String),
  }));
  expect(screen.getByRole("combobox", { name: "زمین" })).toHaveValue("");
});
