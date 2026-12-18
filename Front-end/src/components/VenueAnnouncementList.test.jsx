import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import VenueAnnouncementList from "./VenueAnnouncementList";
import { announcementService } from "../services/announcementService";

vi.mock("../services/announcementService", () => ({ announcementService: { publicList: vi.fn() } }));

let client;
const response = (title, next = null) => ({
  next,
  results: [{ id: 1, title, body: "متن آزمایشی" }],
});
afterEach(() => {
  cleanup();
  client?.clear();
  vi.useRealTimers();
  vi.resetAllMocks();
});
function show() {
  client = new QueryClient();
  render(<QueryClientProvider client={client}><VenueAnnouncementList slug="fixture" /></QueryClientProvider>);
}
async function tick(ms = 5) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

test("Kabul midnight drops yesterday's page and reloads page one while the view remains open", async () => {
  vi.useFakeTimers();
  // 23:59:59.900 in Kabul, while still December 18 in UTC.
  vi.setSystemTime(new Date("2026-12-18T19:29:59.900Z"));
  let finish;
  announcementService.publicList
    .mockResolvedValueOnce(response("اعلامیهٔ امروز", "/test-page-2"))
    .mockResolvedValueOnce(response("آخرین صفحهٔ امروز"))
    .mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  show();
  await tick();
  expect(screen.getByText("اعلامیهٔ امروز")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "بعدی" }));
  await tick();
  expect(screen.getByText("آخرین صفحهٔ امروز")).toBeVisible();
  expect(announcementService.publicList.mock.calls).toEqual([["fixture", 1], ["fixture", 2]]);
  await tick(89);
  expect(screen.getByText("آخرین صفحهٔ امروز")).toBeVisible();
  await tick(2);
  expect(screen.queryByText("آخرین صفحهٔ امروز")).not.toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent("در حال دریافت");
  expect(announcementService.publicList.mock.calls).toEqual([["fixture", 1], ["fixture", 2], ["fixture", 1]]);
  await act(async () => { finish(response("اعلامیهٔ روز تازه")); });
  await tick();
  expect(screen.getByText("اعلامیهٔ روز تازه")).toBeVisible();
});

test("returning after suspended timers fetches today's notices and does not show stale content on failure", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-18T15:00:00Z"));
  announcementService.publicList
    .mockResolvedValueOnce(response("اعلامیهٔ پایان‌یافته"))
    .mockRejectedValueOnce(new Error("unavailable"))
    .mockResolvedValueOnce(response("اعلامیهٔ جدید"));
  show();
  await tick();
  expect(screen.getByText("اعلامیهٔ پایان‌یافته")).toBeVisible();
  // Jump the wall clock without firing timers, as if the device were suspended.
  vi.setSystemTime(new Date("2026-12-19T09:00:00Z"));
  fireEvent(window, new Event("pageshow"));
  await tick();
  expect(screen.queryByText("اعلامیهٔ پایان‌یافته")).not.toBeInTheDocument();
  expect(screen.getByRole("alert")).toHaveTextContent("اعلامیه‌ها بارگیری نشدند");
  fireEvent.click(screen.getByRole("button", { name: "تلاش دوباره" }));
  await tick();
  expect(screen.getByText("اعلامیهٔ جدید")).toBeVisible();
});
