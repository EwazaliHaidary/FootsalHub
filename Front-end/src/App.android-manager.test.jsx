import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import App from "./App";
import { authService } from "./services/authService";
import { managementService } from "./services/managementService";
import { venueService } from "./services/venueService";

vi.mock("./mobile/platform", () => ({
  androidClient: true,
  demoClient: false,
  canUseAndroidManager: (user) => Boolean(user?.can_manage_venues && !user?.is_superuser),
}));
vi.mock("./services/authService", () => ({
  authService: { csrf: vi.fn(), me: vi.fn(), login: vi.fn(), logout: vi.fn() },
}));
vi.mock("./services/managementService", () => ({
  managementService: {
    dashboard: vi.fn(async () => ({ metrics: {}, recent_bookings: [] })),
    report: vi.fn(async () => ({
      summary: { bookings: 0, occupancy_rate: 0 },
      by_day: {}, by_court: {}, by_status: {}, by_source: {}, peak_hours: {},
    })),
  },
}));
vi.mock("./services/venueService", () => ({
  venueService: { managed: vi.fn(), public: vi.fn(async () => []), courts: vi.fn(async () => []) },
}));

const manager = { id: 21, username: "manager-example", can_manage_venues: true };

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  window.history.replaceState(null, "", "/#/");
  authService.csrf.mockResolvedValue({ data: { refresh_available: false } });
  authService.me.mockRejectedValue({ response: { status: 401 } });
  authService.logout.mockResolvedValue();
  venueService.managed.mockResolvedValue([{ id: 70, name: "سالن مجاز", access: { view: true, schedule: true } }]);
});
afterEach(cleanup);

async function typeLogin() {
  fireEvent.change(await screen.findByRole("textbox", { name: "شماره تماس، ایمیل یا نام کاربری" }), { target: { value: "example-manager" } });
  fireEvent.change(screen.getByLabelText("رمز عبور"), { target: { value: "test-password-only" } });
  fireEvent.submit(screen.getByLabelText("رمز عبور").closest("form"));
}

test("Android Connect signs a scoped manager in, ignores stale venue selection, and clears data on logout", async () => {
  window.history.replaceState(null, "", "/#/login");
  localStorage.setItem("futsalhub-venue", "999");
  authService.login.mockResolvedValue(manager);
  render(<App />);
  await typeLogin();
  expect(await screen.findByRole("heading", { name: "نمای کلی سالن" })).toBeInTheDocument();
  expect(managementService.dashboard).toHaveBeenLastCalledWith(70);
  expect(managementService.dashboard).not.toHaveBeenCalledWith(999);
  fireEvent.click(screen.getByRole("button", { name: "بخش‌های مدیریت" }));
  const nav = screen.getByRole("navigation", { name: "بخش‌های مدیریت سالن" });
  expect(within(nav).getByRole("link", { name: "زمان‌بندی" })).toBeInTheDocument();
  expect(within(nav).queryByRole("link", { name: "مالی" })).not.toBeInTheDocument();
  expect(within(nav).queryByRole("link", { name: "سالن من" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "خروج از حساب" }));
  expect(await screen.findByRole("textbox", { name: "شماره تماس، ایمیل یا نام کاربری" })).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "نمای کلی سالن" })).not.toBeInTheDocument();
});

test.each([
  ["customer", { id: 22, can_manage_venues: false }],
  ["platform administrator", { id: 23, can_manage_venues: true, is_superuser: true }],
])("Android excludes %s from a direct finance link", async (_role, user) => {
  window.history.replaceState(null, "", "/#/manager/finance");
  authService.me.mockResolvedValue(user);
  render(<App />);
  await waitFor(() => expect(window.location.hash).toBe("#/"));
  expect(venueService.managed).not.toHaveBeenCalled();
  expect(managementService.dashboard).not.toHaveBeenCalled();
});

test("Android Connect manager report uses the current Kabul Solar Hijri year", async () => {
  vi.setSystemTime(new Date("2026-12-16T20:00:00Z"));
  try {
    window.history.replaceState(null, "", "/#/manager/reports");
    authService.me.mockResolvedValue(manager);
    venueService.managed.mockResolvedValue([{ id: 70, name: "سالن مجاز", access: { view: true, report: true } }]);
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "امسال تا امروز" }));
    await waitFor(() => expect(managementService.report).toHaveBeenLastCalledWith(70, {
      start: "2026-03-21", end: "2026-12-17", cash_days: "1",
    }));
    expect(await screen.findByText("بازهٔ گزارش: 1 حمل 1405 تا 26 قوس 1405")).toBeInTheDocument();
  } finally {
    vi.useRealTimers();
  }
});
