import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import { managementService } from "../../services/managementService";
import { FinancePage } from "./RecordsPages";

vi.mock("./useVenueScope", () => ({
  useVenueScope: () => ({
    venue: { id: 12, name: "Synthetic hall", access: { payment: true, finance_view: false } },
    venues: [],
  }),
}));
vi.mock("../../services/bookingService", () => ({
  bookingService: {
    managed: vi.fn().mockResolvedValue([{ id: 91, reference: "SYNTH-91", customer_name: "نمونه", status: "confirmed", remaining_balance: "500" }]),
  },
}));
vi.mock("../../services/managementService", () => ({
  managementService: { recordPayment: vi.fn() },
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
