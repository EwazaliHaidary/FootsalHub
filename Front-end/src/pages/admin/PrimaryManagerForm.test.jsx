import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { platformService } from "../../services/platformService";
import PrimaryManagerForm from "./PrimaryManagerForm";

vi.mock("../../services/platformService", () => ({
  platformService: { primaryManagerVenues: vi.fn(), assignPrimaryManager: vi.fn() },
}));

const venues = [
  { id: 66, name: "سالون نمونه", city: "کابل", manager_username: null },
  { id: 77, name: "سالون نمونه", city: "هرات", manager_username: "active-manager" },
];

afterEach(cleanup);

beforeEach(() => {
  vi.resetAllMocks();
  platformService.primaryManagerVenues.mockResolvedValue(venues);
});

function showForm() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><PrimaryManagerForm /></QueryClientProvider>);
}

test("selects the actual venue ID and creates its manager without retaining the password", async () => {
  platformService.primaryManagerVenues.mockResolvedValueOnce(venues).mockResolvedValue([
    { ...venues[0], manager_username: "new-manager" }, venues[1],
  ]);
  platformService.assignPrimaryManager.mockResolvedValue({
    venue_id: 66, venue_name: "سالون نمونه", manager_username: "new-manager",
  });
  showForm();
  await screen.findByRole("option", { name: /کابل/ });
  fireEvent.change(screen.getByLabelText("انتخاب سالن"), { target: { value: "66" } });
  fireEvent.change(screen.getByLabelText("نام کاربری مدیر"), { target: { value: "new-manager" } });
  fireEvent.change(screen.getByLabelText("ایمیل مدیر"), { target: { value: "new@example.test" } });
  fireEvent.change(screen.getByLabelText("رمز حساب مدیر"), { target: { value: "Sample-only-64!" } });
  fireEvent.click(screen.getByRole("button", { name: "ثبت مدیر اصلی" }));
  expect(await screen.findByRole("status")).toHaveTextContent("new-manager");
  expect(platformService.assignPrimaryManager).toHaveBeenCalledWith({
    venue_id: 66, new_account: { username: "new-manager", email: "new@example.test", password: "Sample-only-64!" },
  });
  expect(screen.queryByDisplayValue("Sample-only-64!")).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("انتخاب سالن"), { target: { value: "66" } });
  await waitFor(() => expect(screen.getByRole("button", { name: "ثبت مدیر اصلی" })).toBeDisabled());
});

test("shows the existing assignment and prevents replacing it", async () => {
  showForm();
  await screen.findByRole("option", { name: /هرات/ });
  fireEvent.change(screen.getByLabelText("انتخاب سالن"), { target: { value: "77" } });
  expect(screen.getByText("active-manager")).toBeVisible();
  expect(screen.getByRole("button", { name: "ثبت مدیر اصلی" })).toBeDisabled();
  expect(platformService.assignPrimaryManager).not.toHaveBeenCalled();
});

test("supports an existing account and shows server validation errors", async () => {
  platformService.assignPrimaryManager.mockRejectedValue({
    response: { data: { error: { fields: { existing_username: ["حساب فعال پیدا نشد."] } } } },
  });
  showForm();
  await screen.findByRole("option", { name: /کابل/ });
  fireEvent.change(screen.getByLabelText("انتخاب سالن"), { target: { value: "66" } });
  fireEvent.change(screen.getByLabelText("نوع حساب مدیر"), { target: { value: "existing" } });
  fireEvent.change(screen.getByLabelText("نام کاربری مدیر"), { target: { value: "existing-manager" } });
  fireEvent.click(screen.getByRole("button", { name: "ثبت مدیر اصلی" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("حساب فعال پیدا نشد.");
  expect(platformService.assignPrimaryManager).toHaveBeenCalledWith({ venue_id: 66, existing_username: "existing-manager" });
});

