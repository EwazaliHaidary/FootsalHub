import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { authService } from "../../services/authService";
import { ProfileSettingsPage } from "./CustomerPages";

const { setAuthenticatedUser } = vi.hoisted(() => ({ setAuthenticatedUser: vi.fn() }));
vi.mock("../../hooks/useAuth", () => ({ useAuth: () => ({ user: { id: 31 }, setAuthenticatedUser }) }));
vi.mock("../../services/authService", () => ({
  authService: { profile: vi.fn(), updateProfile: vi.fn(), changePassword: vi.fn() },
}));
const account = { id: 31, username: "fixture", first_name: "نام نمونه", last_name: "آزمایشی", email: "", phone_number: "" };
beforeEach(() => {
  vi.resetAllMocks();
  onlineManager.setOnline(true);
  authService.profile.mockResolvedValue(account);
});
afterEach(() => { cleanup(); onlineManager.setOnline(true); });

function open() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={["/account/settings"]}>
    <Routes>
      <Route path="/account/settings" element={<ProfileSettingsPage />} />
      <Route path="/login" element={<h1>ورود آزمایشی</h1>} />
    </Routes>
  </MemoryRouter></QueryClientProvider>);
}

test("a cold offline profile load shows a usable retry on the same page", async () => {
  onlineManager.setOnline(false);
  authService.profile.mockRejectedValueOnce(new Error("Network unavailable"));
  open();
  expect(await screen.findByRole("alert")).toHaveTextContent("حساب بارگذاری نشد");
  fireEvent.click(screen.getByRole("button", { name: "تلاش دوباره" }));
  expect(await screen.findByDisplayValue("نام نمونه")).toBeVisible();
  expect(authService.profile).toHaveBeenCalledTimes(2);
});

test("connection loss keeps edits and does not replay a save on reconnect", async () => {
  authService.updateProfile.mockRejectedValueOnce(new Error("Network unavailable"))
    .mockResolvedValue({ ...account, first_name: "نام تازه" });
  open();
  const field = await screen.findByLabelText("نام", { exact: true });
  fireEvent.change(field, { target: { value: "نام تازه" } });
  onlineManager.setOnline(false);
  fireEvent.click(screen.getByRole("button", { name: "ذخیره حساب" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("پیش از تلاش دوباره");
  expect(field).toHaveValue("نام تازه");
  await act(async () => { onlineManager.setOnline(true); });
  await waitFor(() => expect(authService.profile).toHaveBeenCalledTimes(2));
  expect(authService.updateProfile).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "ذخیره حساب" }));
  await waitFor(() => expect(setAuthenticatedUser).toHaveBeenCalledTimes(1));
  expect(authService.updateProfile.mock.calls).toEqual(Array(2).fill([{
    first_name: "نام تازه", last_name: "آزمایشی", email: "", phone_number: "",
  }]));
});

test("a password change is not queued; only a successful explicit retry signs out", async () => {
  authService.changePassword.mockRejectedValueOnce(new Error("Network unavailable")).mockResolvedValue({});
  open();
  const current = await screen.findByLabelText("رمز عبور کنونی");
  fireEvent.change(current, { target: { value: "Fixture-old-123!" } });
  fireEvent.change(screen.getByLabelText("رمز عبور تازه"), { target: { value: "Fixture-new-123!" } });
  onlineManager.setOnline(false);
  fireEvent.click(screen.getByRole("button", { name: "تغییر رمز عبور" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("پیش از تلاش دوباره");
  expect(setAuthenticatedUser).not.toHaveBeenCalled();
  await act(async () => { onlineManager.setOnline(true); });
  await waitFor(() => expect(authService.profile).toHaveBeenCalledTimes(2));
  expect(authService.changePassword).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "تغییر رمز عبور" }));
  expect(await screen.findByRole("heading", { name: "ورود آزمایشی" })).toBeVisible();
  expect(authService.changePassword).toHaveBeenCalledTimes(2);
  expect(setAuthenticatedUser).toHaveBeenCalledWith(null);
});
