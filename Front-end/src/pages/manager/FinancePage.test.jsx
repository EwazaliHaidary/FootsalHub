import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import { bookingService } from "../../services/bookingService";
import { managementService } from "../../services/managementService";
import { FinancePage } from "./RecordsPages";

const flags = vi.hoisted(() => ({ financeView: false }));
afterEach(() => { cleanup(); onlineManager.setOnline(true); flags.financeView = false; });

vi.mock("./useVenueScope", () => ({
  useVenueScope: () => ({
    venue: { id: 12, name: "Synthetic hall", access: { payment: true, finance_view: flags.financeView } },
    venues: [],
  }),
}));
vi.mock("../../services/bookingService", () => ({
  bookingService: {
    managed: vi.fn().mockResolvedValue([{ id: 91, reference: "SYNTH-91", customer_name: "نمونه", status: "confirmed", remaining_balance: "500" }]),
  },
}));
vi.mock("../../services/managementService", () => ({
  managementService: {
    recordPayment: vi.fn(), payments: vi.fn(),
    expenses: vi.fn().mockResolvedValue({ results: [] }),
    refunds: vi.fn().mockResolvedValue({ results: [] }),
  },
}));

test("an unacknowledged payment can be submitted again without changing its request ID", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  managementService.recordPayment.mockRejectedValueOnce(new Error("response lost")).mockResolvedValueOnce({ id: 21 });
  render(<QueryClientProvider client={client}><FinancePage /></QueryClientProvider>);
  const heading = await screen.findByRole("heading", { name: "ثبت پرداخت رزرو" });
  const form = within(heading.closest("form"));
  await form.findByRole("option", { name: /SYNTH-91/ });
  fireEvent.change(form.getByLabelText("رزرو"), { target: { value: "91" } });
  fireEvent.change(form.getByLabelText("مبلغ"), { target: { value: "200" } });
  fireEvent.click(form.getByRole("button", { name: "ثبت پرداخت" }));
  expect(await screen.findByText(/پاسخ ثبت نرسید/)).toBeVisible();
  fireEvent.click(form.getByRole("button", { name: "ثبت پرداخت" }));
  expect(await screen.findByText("پرداخت ثبت شد.")).toBeVisible();
  const [first, retry] = managementService.recordPayment.mock.calls;
  expect(first[0]).toBe(12);
  expect(first[1].request_id).toMatch(/^[0-9a-f-]{36}$/);
  expect(retry).toEqual(first);
});

test("booking-linked collections show the right court and Kabul time, separate from receipt date", async () => {
  flags.financeView = true;
  const slots = [
    { id: 93, reference: "SYNTH-93", customer_name: "مشتری آزمایشی", status: "completed", court_name: "زمین یک",
      start_at: "2026-12-18T16:00:00Z", end_at: "2026-12-18T17:30:00Z", remaining_balance: "500.00" },
    { id: 94, reference: "SYNTH-94", customer_name: "مشتری آزمایشی", status: "completed", court_name: "زمین دو",
      start_at: "2026-12-18T19:00:00Z", end_at: "2026-12-18T20:30:00Z", remaining_balance: "800.00" },
  ];
  bookingService.managed.mockResolvedValue(slots);
  managementService.payments.mockResolvedValue({ results: [
    { id: 1, booking_id: "94", amount: "100.00", method: "cash", paid_at: "2026-12-20T08:00:00Z" },
    { id: 2, booking_id: 999, amount: "300.00", method: "cash", paid_at: "2026-12-20T08:00:00Z" },
  ] });
  managementService.recordPayment.mockResolvedValueOnce({ id: 42 });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><FinancePage /></QueryClientProvider>);
  const form = within((await screen.findByRole("heading", { name: "ثبت پرداخت رزرو" })).closest("form"));
  const slot = await form.findByRole("option", { name: /SYNTH-94/ });
  expect(slot).toHaveTextContent("زمین دو · 27 قوس 1405، ۲۳:۳۰ تا 28 قوس 1405، ۰۱:۰۰");
  fireEvent.change(form.getByLabelText("رزرو"), { target: { value: "94" } });
  expect(form.getByText(/^وقت بازی/)).toHaveTextContent("زمین دو");
  const receipt = await screen.findByRole("row", { name: /SYNTH-94/ });
  expect(receipt).toHaveTextContent("زمین دو");
  expect(receipt).toHaveTextContent("29 قوس 1405");
  expect(screen.getByRole("columnheader", { name: "تاریخ دریافت" })).toBeVisible();
  expect(screen.getByRole("row", { name: /999/ })).not.toHaveTextContent("زمین دو");
  fireEvent.change(form.getByLabelText("مبلغ"), { target: { value: "250" } });
  fireEvent.click(form.getByRole("button", { name: "ثبت پرداخت" }));
  expect(await screen.findByText("پرداخت ثبت شد.")).toBeVisible();
  expect(managementService.recordPayment).toHaveBeenLastCalledWith(12, expect.objectContaining({ booking_id: "94", amount: "250" }));
});

test("offline finance reads report independent failures and retry instead of showing empty records", async () => {
  flags.financeView = true;
  onlineManager.setOnline(false);
  bookingService.managed.mockRejectedValueOnce(new Error("offline"));
  managementService.payments.mockRejectedValueOnce(new Error("offline"));
  managementService.expenses.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ results: [
    { id: 4, title: "مصرف آزمایشی برق", category: "برق", expense_date: "2026-12-20", amount: "350" },
  ] });
  const client = new QueryClient();
  render(<QueryClientProvider client={client}><FinancePage /></QueryClientProvider>);
  expect(await screen.findByText("فهرست رزروها دریافت نشد.")).toBeVisible();
  expect(await screen.findByText("فهرست پرداخت‌ها دریافت نشد.")).toBeVisible();
  expect(await screen.findByText("فهرست هزینه‌ها دریافت نشد.")).toBeVisible();
  expect(screen.queryByText("هزینه‌ای ثبت نشده است.")).not.toBeInTheDocument();
  expect(await screen.findByText("بازپرداختی ثبت نشده است.")).toBeVisible();
  const form = within(screen.getByRole("heading", { name: "ثبت پرداخت رزرو" }).closest("form"));
  expect(form.getByRole("button", { name: "ثبت پرداخت" })).toBeDisabled();
  const reads = managementService.payments.mock.calls.length;
  fireEvent.click(screen.getByRole("button", { name: "بارگیری دوبارهٔ هزینه‌ها" }));
  expect(await screen.findByText("مصرف آزمایشی برق")).toBeVisible();
  expect(screen.queryByText("فهرست هزینه‌ها دریافت نشد.")).not.toBeInTheDocument();
  expect(managementService.payments).toHaveBeenCalledTimes(reads);
});
