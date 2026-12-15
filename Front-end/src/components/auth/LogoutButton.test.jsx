import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { AuthProvider } from "../../context/AuthContext";
import { useAuth } from "../../hooks/useAuth";
import ProtectedRoute from "./ProtectedRoute";
import LogoutButton from "./LogoutButton";

const auth = vi.hoisted(() => ({ csrf: vi.fn(), me: vi.fn(), logout: vi.fn() }));
vi.mock("../../services/authService", () => ({ authService: auth }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });

function Account() {
  const { user } = useAuth();
  return <><p>{user.username}</p><LogoutButton /></>;
}

it("keeps the active account on failure; confirmed retry signs out and clears prior account queries", async () => {
  auth.csrf.mockResolvedValue({});
  auth.me.mockResolvedValue({ id: 4, role: "customer", username: "fixture-account" });
  auth.logout.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({});
  const client = new QueryClient();
  client.setQueryData(["managed-venues"], ["previous account fixture"]);
  render(<QueryClientProvider client={client}><AuthProvider>
    <MemoryRouter initialEntries={["/account"]}><Routes>
      <Route element={<ProtectedRoute />}><Route path="/account" element={<Account />} /></Route>
      <Route path="/" element={<p>Public home</p>} />
      <Route path="/login" element={<p>Login</p>} />
    </Routes></MemoryRouter>
  </AuthProvider></QueryClientProvider>);
  fireEvent.click(await screen.findByRole("button", { name: "خروج از حساب" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("خروج از حساب انجام نشد");
  expect(screen.getByText("fixture-account")).toBeInTheDocument();
  expect(client.getQueryData(["managed-venues"])).toEqual(["previous account fixture"]);
  fireEvent.click(screen.getByRole("button", { name: "خروج از حساب" }));
  expect(await screen.findByText("Login")).toBeInTheDocument();
  expect(client.getQueryData(["managed-venues"])).toBeUndefined();
  expect(auth.logout).toHaveBeenCalledTimes(2);
});
