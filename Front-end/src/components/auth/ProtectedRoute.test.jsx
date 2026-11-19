import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { AuthContext } from "../../context/authContext";
import ProtectedRoute from "./ProtectedRoute";

function renderRoutes(user, roles) {
  return render(
    <AuthContext.Provider
      value={{
        user,
        isLoading: false,
        logout: vi.fn(),
        setAuthenticatedUser: vi.fn(),
      }}
    >
      <MemoryRouter initialEntries={["/secure"]}>
        <Routes>
          <Route element={<ProtectedRoute roles={roles} />}>
            <Route path="/secure" element={<p>Protected content</p>} />
          </Route>
          <Route path="/login" element={<p>Login page</p>} />
          <Route path="/" element={<p>Home page</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe("ProtectedRoute", () => {
  it("redirects anonymous visitors to login", () => {
    renderRoutes(null);

    expect(screen.getByText("Login page")).toBeInTheDocument();
  });

  it("accepts a user with active venue-management access", () => {
    renderRoutes(
      {
        id: 1,
        role: "customer",
        can_manage_venues: true,
        is_staff: false,
        is_superuser: false,
      },
      ["venue_manager"],
    );

    expect(screen.getByText("Protected content")).toBeInTheDocument();
  });
});
