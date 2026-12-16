import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, test, vi } from "vitest";
import { venueService } from "../../services/venueService";
import { ExploreVenuesPage, HomePage } from "./PublicPages";

vi.mock("../../services/venueService", () => ({
  venueService: { getAll: vi.fn(), locations: vi.fn() },
}));

const clients = [];
const venue = { id: 1, slug: "fixture", name: "سالن آزمایشی", city: "کابل" };
afterEach(() => {
  cleanup();
  clients.splice(0).forEach((client) => client.clear());
  onlineManager.setOnline(true);
  vi.resetAllMocks();
});

function visit(Page, entry) {
  venueService.locations.mockResolvedValue([{ province: "کابل", city: "کابل", district: "مرکز" }]);
  const client = new QueryClient();
  clients.push(client);
  render(<QueryClientProvider client={client}>
    <MemoryRouter initialEntries={[entry]}><Page /></MemoryRouter>
  </QueryClientProvider>);
}

test("offline explore error is not a zero count and retries with the same filters", async () => {
  onlineManager.setOnline(false);
  venueService.getAll.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce([venue]);
  visit(ExploreVenuesPage, "/venues?q=تمرین&city=کابل");
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("دریافت سالن‌ها ممکن نشد");
  expect(screen.queryByText(/سالن پیدا شد/)).not.toBeInTheDocument();
  expect(screen.queryByText("سالنی پیدا نشد")).not.toBeInTheDocument();
  fireEvent.click(within(alert).getByRole("button", { name: "تلاش دوباره" }));
  expect(await screen.findByRole("heading", { name: venue.name })).toBeVisible();
  expect(screen.getByRole("textbox", { name: "جست‌وجوی نام سالن" })).toHaveValue("تمرین");
  expect(venueService.getAll.mock.calls).toEqual([
    [{ search: "تمرین", city: "کابل" }], [{ search: "تمرین", city: "کابل" }],
  ]);
});

test("home retry can recover a successful empty result without residual error", async () => {
  venueService.getAll.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce([]);
  visit(HomePage, "/");
  const alert = await screen.findByRole("alert");
  fireEvent.click(within(alert).getByRole("button", { name: "تلاش دوباره" }));
  expect(await screen.findByText("سالنی پیدا نشد")).toBeVisible();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(venueService.getAll).toHaveBeenCalledTimes(2);
});
