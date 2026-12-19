import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, test, vi } from "vitest";
import { AndroidThemeProvider } from "../mobile/theme";
import AnnouncementsPage from "../pages/manager/AnnouncementsPage";
import { announcementService } from "../services/announcementService";
import { venueService } from "../services/venueService";
import DashboardLayout from "./DashboardLayout";

const platform = vi.hoisted(() => ({ android: false }));
vi.mock("../mobile/platform", () => ({
  get androidClient() { return platform.android; },
}));
vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: 12, username: "example-manager" }, logout: vi.fn() }),
}));
vi.mock("../services/venueService", () => ({ venueService: { managed: vi.fn() } }));
vi.mock("../services/announcementService", () => ({ announcementService: { managedList: vi.fn() } }));

const venue = { id: 50, name: "سالن نمونه", slug: "sample", access: { view: true, announcement: true } };
const mount = (area = "manager") => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { staleTime: 60_000 } } })}>
    <AndroidThemeProvider>
    <MemoryRouter initialEntries={["/"]}>
      <Routes><Route element={<DashboardLayout area={area} />}>
        <Route index element={area === "manager" ? <AnnouncementsPage /> : <h2>نمونهٔ مدیریت کل</h2>} />
      </Route></Routes>
    </MemoryRouter>
    </AndroidThemeProvider>
  </QueryClientProvider>,
);
afterEach(() => { cleanup(); onlineManager.setOnline(true); vi.resetAllMocks(); });

test.each([false, true])("manager can retry a venue list failure (Android Connect: %s)", async (android) => {
  platform.android = android;
  // An ordinary offline event must not leave this page waiting without feedback.
  onlineManager.setOnline(false);
  venueService.managed.mockRejectedValueOnce(new Error("Connection lost")).mockResolvedValue([venue]);
  announcementService.managedList.mockResolvedValue({ results: [] });
  mount();
  expect(await screen.findByRole("alert")).toHaveTextContent("فهرست سالن‌های مدیریتی بارگیری نشد");
  expect(screen.queryByText("سالنی با اجازهٔ مدیریت اعلامیه در دسترس نیست.")).not.toBeInTheDocument();
  expect(announcementService.managedList).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "دریافت دوبارهٔ سالن‌ها" }));
  expect(await screen.findByRole("button", { name: "ذخیرهٔ اعلامیه" })).toBeInTheDocument();
  expect(await screen.findByText("هنوز اعلامیه‌ای نیست.")).toBeInTheDocument();
  expect(venueService.managed).toHaveBeenCalledTimes(2);
  expect(announcementService.managedList).toHaveBeenCalledWith(50, 1);
});

test("a successful empty manager list is not an outage and does not query another venue", async () => {
  platform.android = false;
  venueService.managed.mockResolvedValue([]);
  mount();
  expect(await screen.findByText("سالنی با اجازهٔ مدیریت اعلامیه در دسترس نیست.")).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(announcementService.managedList).not.toHaveBeenCalled();
});

test("a permission refusal does not mount a venue screen", async () => {
  platform.android = false;
  venueService.managed.mockRejectedValue({ response: { status: 403 } });
  mount();
  expect(await screen.findByRole("alert")).toHaveTextContent("دسترسی به فهرست سالن‌های مدیریتی تأیید نشد");
  expect(announcementService.managedList).not.toHaveBeenCalled();
});

test("the platform administration page does not need the manager venue list", async () => {
  mount("admin");
  expect(await screen.findByRole("heading", { name: "نمونهٔ مدیریت کل" })).toBeInTheDocument();
  expect(venueService.managed).not.toHaveBeenCalled();
});
