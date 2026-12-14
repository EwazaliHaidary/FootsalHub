import { afterEach, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import AuthPage from "./AuthPage";
import { authService } from "../../services/authService";

const auth = vi.hoisted(() => ({ isLoading: true, setAuthenticatedUser: vi.fn() }));
vi.mock("../../hooks/useAuth", () => ({ useAuth: () => auth }));
vi.mock("../../services/authService", () => ({
  authService: { login: vi.fn(), register: vi.fn() },
}));
afterEach(() => { cleanup(); vi.resetAllMocks(); auth.isLoading = true; });

const wrap = (mode) => <MemoryRouter><AuthPage mode={mode} /></MemoryRouter>;
const set = (label, value) => fireEvent.change(screen.getByLabelText(label, { exact: true }), {
  target: { value },
});

test.each([
  ["login", "ورود", { identifier: "0760000091", password: "SyntheticPassword!" }],
  ["register", "ساخت حساب", {
    first_name: "آزمون", last_name: "ساختگی", phone_number: "0760000091",
    password: "SyntheticPassword!", password_confirm: "SyntheticPassword!",
  }],
])("%s waits for initial session and CSRF before submitting", async (mode, button, values) => {
  authService[mode].mockResolvedValue({ id: 1 });
  const { container, rerender } = render(wrap(mode));
  if (mode === "register") {
    set("نام", values.first_name);
    set("نام خانوادگی", values.last_name);
    set("شماره تماس", values.phone_number);
    fireEvent.change(container.querySelector('input[name="password_confirm"]'), { target: { value: values.password_confirm } });
  } else set("شماره تماس، ایمیل یا نام کاربری", values.identifier);
  fireEvent.change(container.querySelector('input[name="password"]'), { target: { value: values.password } });

  expect(container.querySelector('button[type="submit"]')).toBeDisabled();
  fireEvent.submit(container.querySelector("form"));
  await waitFor(() => expect(authService[mode]).not.toHaveBeenCalled());

  auth.isLoading = false;
  rerender(wrap(mode));
  expect(screen.getByRole("button", { name: button, exact: true })).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: button, exact: true }));
  await waitFor(() => expect(authService[mode]).toHaveBeenCalledOnce());
  expect(authService[mode]).toHaveBeenCalledWith(expect.objectContaining(values));
});
