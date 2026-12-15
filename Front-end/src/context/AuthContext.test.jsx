import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AndroidEntry from "../components/auth/AndroidEntry";
import ProtectedRoute from "../components/auth/ProtectedRoute";
import { AuthProvider } from "./AuthContext";

const mocks = vi.hoisted(() => ({
  platform: { androidClient: false, demoClient: false },
  auth: { csrf: vi.fn(), me: vi.fn(), refresh: vi.fn() },
}));
vi.mock("../mobile/platform", () => mocks.platform);
vi.mock("../services/authService", () => ({ authService: mocks.auth }));

const account = { id: 42, role: "customer" };
const responseError = (status) => ({ response: { status } });

function openHistory(throughAndroidEntry = false) {
  render(<StrictMode><QueryClientProvider client={new QueryClient()}>
    <AuthProvider>
      <MemoryRouter initialEntries={["/account/bookings"]}>
        <Routes>
          <Route element={throughAndroidEntry ? <AndroidEntry /> : <ProtectedRoute />}>
            <Route path="/account/bookings" element={<p>Booking history</p>} />
          </Route>
          <Route path="/login" element={<p>Login page</p>} />
          <Route path="/register" element={<p>Register page</p>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>
  </QueryClientProvider></StrictMode>);
}

afterEach(cleanup);

beforeEach(() => {
  vi.resetAllMocks();
  mocks.platform.androidClient = false;
  mocks.auth.csrf.mockResolvedValue({ data: { refresh_available: true } });
  mocks.auth.me.mockRejectedValue(responseError(401));
  mocks.auth.refresh.mockResolvedValue(account);
});

describe("auth bootstrap", () => {
  it("restores web booking history after an expired access cookie without asking for credentials", async () => {
    openHistory();
    expect(await screen.findByText("Booking history")).toBeInTheDocument();
    expect(mocks.auth.csrf).toHaveBeenCalledTimes(1);
    expect(mocks.auth.refresh).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Login page")).not.toBeInTheDocument();
  });

  it("does not refresh a session that already has a valid access cookie", async () => {
    mocks.auth.me.mockResolvedValue(account);
    openHistory();
    expect(await screen.findByText("Booking history")).toBeInTheDocument();
    expect(mocks.auth.refresh).not.toHaveBeenCalled();
  });

  it("does not consume the refresh limit for an anonymous visitor", async () => {
    mocks.auth.csrf.mockResolvedValue({ data: { refresh_available: false } });
    openHistory();
    expect(await screen.findByText("Login page")).toBeInTheDocument();
    expect(mocks.auth.refresh).not.toHaveBeenCalled();
  });

  it("does not restore an expired or revoked renewal cookie", async () => {
    mocks.auth.refresh.mockRejectedValue(responseError(403));
    openHistory();
    expect(await screen.findByText("Login page")).toBeInTheDocument();
    expect(mocks.auth.refresh).toHaveBeenCalledTimes(1);
  });

  it("does not treat a server outage as an expired access cookie", async () => {
    mocks.auth.me.mockRejectedValue(responseError(503));
    openHistory();
    expect(await screen.findByRole("alert")).toHaveTextContent("بازیابی نشست ممکن نشد");
    expect(screen.queryByText("Login page")).not.toBeInTheDocument();
    expect(mocks.auth.refresh).not.toHaveBeenCalled();
    mocks.auth.me.mockResolvedValue(account);
    fireEvent.click(screen.getByRole("button", { name: "تلاش دوباره" }));
    expect(await screen.findByText("Booking history")).toBeInTheDocument();
    expect(mocks.auth.csrf).toHaveBeenCalledTimes(2);
  });

  it.each([false, true])("keeps the intended page on a failed bootstrap (Android: %s)", async (android) => {
    mocks.platform.androidClient = android;
    mocks.auth.csrf.mockRejectedValueOnce(new Error("Offline"));
    openHistory(android);
    expect(await screen.findByRole("alert")).toBeVisible();
    expect(screen.queryByText("Register page")).not.toBeInTheDocument();
    expect(screen.queryByText("Login page")).not.toBeInTheDocument();
    expect(screen.queryByText("Booking history")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "تلاش دوباره" }));
    expect(await screen.findByText("Booking history")).toBeInTheDocument();
    expect(mocks.auth.refresh).toHaveBeenCalledTimes(1);
  });

  it("does not redirect for a throttled refresh but redirects after a definitive rejection", async () => {
    mocks.auth.refresh.mockRejectedValueOnce(responseError(429)).mockRejectedValueOnce(responseError(403));
    openHistory();
    expect(await screen.findByRole("alert")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "تلاش دوباره" }));
    expect(await screen.findByText("Login page")).toBeInTheDocument();
    expect(mocks.auth.refresh).toHaveBeenCalledTimes(2);
  });

  it("keeps recovery for Android connected to an older backend without a refresh hint", async () => {
    mocks.platform.androidClient = true;
    mocks.auth.csrf.mockResolvedValue({ status: 204, data: "" });
    openHistory();
    expect(await screen.findByText("Booking history")).toBeInTheDocument();
    expect(mocks.auth.refresh).toHaveBeenCalledTimes(1);
  });
});
