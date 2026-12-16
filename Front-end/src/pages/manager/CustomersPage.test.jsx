import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { managementService } from "../../services/managementService";
import { venueService } from "../../services/venueService";
import { CustomersPage } from "./RecordsPages";

vi.mock("../../services/managementService", () => ({ managementService: { customers: vi.fn() } }));
vi.mock("../../services/venueService", () => ({ venueService: { managed: vi.fn() } }));

const venues = [{ id: 3, name: "سالن الف" }, { id: 5, name: "سالن ب" }];
const fixture = { name: "مشتری آزمایشی", phone: "0700000000", bookings: [{ id: 98, start_at: "2031-05-12T06:00:00Z", status: "confirmed" }] };
const clients = [];

function mount() {
  venueService.managed.mockResolvedValue(venues);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, networkMode: "always" } } });
  clients.push(client);
  render(<QueryClientProvider client={client}><CustomersPage /></QueryClientProvider>);
}

afterEach(() => {
  cleanup();
  clients.splice(0).forEach((client) => client.clear());
  localStorage.clear();
  onlineManager.setOnline(true);
  vi.resetAllMocks();
});

test("switching the managed venue closes the previous venue's customer history", async () => {
  managementService.customers.mockImplementation(async (id) => ({ results: id === 3 ? [fixture] : [] }));
  mount();
  fireEvent.click(await screen.findByText(fixture.name));
  expect(await screen.findByText("FH-00000098")).toBeVisible();
  fireEvent.change(screen.getByLabelText("انتخاب سالن"), { target: { value: "5" } });
  expect(screen.queryByText("FH-00000098")).not.toBeInTheDocument();
  expect(await screen.findByText("مشتری پیدا نشد")).toBeVisible();
  expect(managementService.customers).toHaveBeenLastCalledWith(5, "");
});

test("a failed customer search is not empty and can retry the same search", async () => {
  managementService.customers.mockResolvedValueOnce({ results: [] })
    .mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ results: [fixture] });
  mount();
  await screen.findByText("مشتری پیدا نشد");
  onlineManager.setOnline(false);
  fireEvent.change(screen.getByLabelText("جست‌وجوی مشتری"), { target: { value: "آزمایشی" } });
  expect(await screen.findByRole("alert")).toBeVisible();
  expect(screen.queryByText("مشتری پیدا نشد")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "تلاش دوباره" }));
  expect(await screen.findByRole("button", { name: fixture.name })).toBeVisible();
  expect(managementService.customers).toHaveBeenLastCalledWith(3, "آزمایشی");
});
