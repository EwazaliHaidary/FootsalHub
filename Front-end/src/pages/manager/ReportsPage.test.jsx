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
      cash_days: [
        { date: "2026-03-20", received_payments: "120.25", refunds: "0.00", expenses: "0.00", net_cash_result: "120.25" },
        { date: "2026-03-21", received_payments: "0.00", refunds: "40.10", expenses: "80.09", net_cash_result: "-120.19" },
      ],
      by_day: {}, by_court: {}, by_status: {}, by_source: {}, peak_hours: {},
    })),
  },
}));

afterEach(() => { cleanup(); vi.useRealTimers(); vi.clearAllMocks(); });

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
    start: expect.any(String), end: expect.any(String), cash_days: "1",
  }));
  expect(screen.getByRole("combobox", { name: "زمین" })).toHaveValue("");
});

test("cash chart groups across the Solar Hijri year boundary and preserves losses", async () => {
  mount();
  const group = await screen.findByRole("combobox", { name: "گروه‌بندی گزارش نقدی" });
  expect(screen.getByRole("heading", { name: "حوت 1404" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "حمل 1405" })).toBeInTheDocument();
  fireEvent.change(group, { target: { value: "day" } });
  expect(screen.getByRole("heading", { name: "29 حوت 1404" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "1 حمل 1405" })).toBeInTheDocument();
  expect(screen.getByText("−۱۲۰٫۱۹ افغانی")).toBeInTheDocument();
  fireEvent.change(group, { target: { value: "year" } });
  expect(screen.getByRole("heading", { name: "1404" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "1405" })).toBeInTheDocument();
  fireEvent.change(screen.getByRole("combobox", { name: "زمین" }), { target: { value: "11" } });
  await screen.findByText(/هزینه‌های مشترک سالن/);
  expect(screen.queryByRole("heading", { name: "نمودار جریان نقدی" })).not.toBeInTheDocument();
});

test("quick ranges use the Kabul day, Solar Hijri month and year, and still allow manual dates", async () => {
  // UTC is on December 16, but Kabul has already entered December 17.
  vi.setSystemTime(new Date("2026-12-16T20:00:00Z"));
  mount();
  await screen.findByText("نتیجهٔ نقدی خالص");
  for (const [name, first] of [
    ["امروز", "2026-12-17"],
    ["این ماه تا امروز", "2026-11-22"],
    ["امسال تا امروز", "2026-03-21"],
  ]) {
    fireEvent.click(screen.getByRole("button", { name }));
    await waitFor(() => expect(managementService.report).toHaveBeenLastCalledWith(1, {
      start: first, end: "2026-12-17", cash_days: "1",
    }));
  }
  expect(await screen.findByText("بازهٔ گزارش: 1 حمل 1405 تا 26 قوس 1405")).toBeInTheDocument();
  fireEvent.change(screen.getByRole("combobox", { name: "از تاریخ روز" }), { target: { value: "2" } });
  await waitFor(() => expect(managementService.report).toHaveBeenLastCalledWith(1, {
    start: "2026-03-22", end: "2026-12-17", cash_days: "1",
  }));
});
