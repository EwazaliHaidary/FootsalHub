import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { bookingService } from "../../services/bookingService";
import { managementService } from "../../services/managementService";
import { venueService } from "../../services/venueService";
import { FinancePage } from "./RecordsPages";

vi.mock("../../services/bookingService", () => ({ bookingService: { managed: vi.fn() } }));
vi.mock("../../services/managementService", () => ({ managementService: {
  payments: vi.fn(), refunds: vi.fn(), expenses: vi.fn(), recordExpense: vi.fn(),
} }));
vi.mock("../../services/venueService", () => ({ venueService: { managed: vi.fn() } }));

const access = { finance_view: true, expense: true };
const clients = [];
function mount() {
  venueService.managed.mockResolvedValue([{ id: 3, name: "سالن الف", access }, { id: 5, name: "سالن ب", access }]);
  bookingService.managed.mockResolvedValue([]);
  for (const key of ["payments", "refunds", "expenses"]) managementService[key].mockResolvedValue({ results: [] });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  render(<QueryClientProvider client={client}><FinancePage /></QueryClientProvider>);
}
afterEach(() => {
  cleanup(); clients.splice(0).forEach((client) => client.clear());
  localStorage.clear(); onlineManager.setOnline(true); vi.resetAllMocks();
});
async function draft() {
  const form = (await screen.findByRole("heading", { name: "ثبت هزینه" })).closest("form");
  for (const [label, value] of [["عنوان", "چراغ نمونه"], ["دسته", "تجهیزات"], ["مبلغ", "120"]])
    fireEvent.change(within(form).getByLabelText(label), { target: { value } });
  return form;
}
test("an expense draft belongs only to the venue in which it was entered", async () => {
  mount();
  const form = await draft();
  expect(within(form).getByLabelText("عنوان")).toHaveValue("چراغ نمونه");
  fireEvent.change(screen.getByLabelText("انتخاب سالن"), { target: { value: "5" } });
  expect(screen.getByLabelText("عنوان")).toHaveValue("");
  expect(managementService.recordExpense).not.toHaveBeenCalled();
});
test("a failed expense write keeps input and is not queued for reconnection", async () => {
  managementService.recordExpense.mockRejectedValue(new Error("offline"));
  mount();
  const form = await draft();
  onlineManager.setOnline(false);
  fireEvent.submit(form);
  expect(await screen.findByRole("alert")).toHaveTextContent("ثبت مالی تأیید نشد");
  expect(within(form).getByLabelText("عنوان")).toHaveValue("چراغ نمونه");
  await act(async () => { onlineManager.setOnline(true); });
  await waitFor(() => expect(managementService.recordExpense).toHaveBeenCalledExactlyOnceWith(3, expect.objectContaining({ amount: "120" })));
});
test("two submissions during an in-flight write make exactly one request", async () => {
  let finish;
  managementService.recordExpense.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
  mount();
  const form = await draft();
  act(() => { fireEvent.submit(form); fireEvent.submit(form); });
  await waitFor(() => expect(finish).toBeTypeOf("function"));
  expect(managementService.recordExpense).toHaveBeenCalledTimes(1);
  expect(within(form).getByLabelText("عنوان")).toBeDisabled();
  await act(async () => { finish({}); });
  expect(await screen.findByRole("status")).toHaveTextContent("هزینه ثبت شد.");
});
