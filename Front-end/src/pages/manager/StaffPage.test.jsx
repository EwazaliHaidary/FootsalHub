import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { venueService } from "../../services/venueService";
import { StaffPage } from "./StaffPage";

vi.mock("../../services/venueService", () => ({ venueService: {
  managed: vi.fn(), memberships: vi.fn(), createStaff: vi.fn(), updateMembership: vi.fn(),
} }));
const clients = [];
function mount(members = []) {
  venueService.managed.mockResolvedValue([{ id: 1, name: "سالن الف", access: { staff: true } }, { id: 2, name: "سالن ب", access: { staff: true } }]);
  venueService.memberships.mockResolvedValue(members);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  render(<QueryClientProvider client={client}><StaffPage /></QueryClientProvider>);
}
async function draft() {
  const field = await screen.findByLabelText("نام کاربری");
  fireEvent.change(field, { target: { value: "fixture-staff" } });
  fireEvent.change(screen.getByLabelText("ایمیل"), { target: { value: "fixture@example.invalid" } });
  fireEvent.change(screen.getByLabelText("رمز عبور ابتدایی"), { target: { value: "Fixture-only-483!" } });
  return field.closest("form");
}
afterEach(() => { cleanup(); clients.splice(0).forEach((client) => client.clear()); localStorage.clear(); onlineManager.setOnline(true); vi.resetAllMocks(); });

test("the next venue gets a blank staff draft, including the temporary password", async () => {
  mount();
  await draft();
  fireEvent.change(screen.getByLabelText("انتخاب سالن"), { target: { value: "2" } });
  expect(screen.getByLabelText("نام کاربری")).toHaveValue("");
  expect(screen.getByLabelText("رمز عبور ابتدایی")).toHaveValue("");
  expect(venueService.createStaff).not.toHaveBeenCalled();
});
test("submitting twice while creating an account uses one request and locks venue selection", async () => {
  let resolve;
  venueService.createStaff.mockImplementation(() => new Promise((r) => { resolve = r; }));
  mount();
  const form = await draft();
  act(() => { fireEvent.submit(form); fireEvent.submit(form); });
  await waitFor(() => expect(resolve).toBeTypeOf("function"));
  expect(venueService.createStaff).toHaveBeenCalledExactlyOnceWith(1, expect.objectContaining({ username: "fixture-staff" }));
  expect(screen.getByLabelText("انتخاب سالن")).toBeDisabled();
  await act(async () => { resolve({}); });
  await waitFor(() => expect(screen.getByLabelText("رمز عبور ابتدایی")).toHaveValue(""));
});
test("offline creation isn't replayed, retains nonsecret draft and clears the temporary password", async () => {
  venueService.createStaff.mockRejectedValue(new Error("offline"));
  mount();
  const form = await draft();
  onlineManager.setOnline(false);
  fireEvent.submit(form);
  expect(await screen.findByRole("alert")).toHaveTextContent("تأیید نشد");
  expect(screen.getByLabelText("نام کاربری")).toHaveValue("fixture-staff");
  expect(screen.getByLabelText("رمز عبور ابتدایی")).toHaveValue("");
  await act(async () => { onlineManager.setOnline(true); });
  expect(venueService.createStaff).toHaveBeenCalledTimes(1);
});

test("a primary manager row is labeled and cannot be edited by the venue owner", async () => {
  mount([{ id: 3, username: "primary-manager", role: "manager", is_primary_manager: true, is_active: true }]);
  const row = (await screen.findByText("مدیر اصلی سالن")).closest("tr");
  expect(row).toHaveTextContent("تغییر فقط از پنل پلتفرم");
  expect(row.querySelector("input, select, button")).toBeNull();
  expect(venueService.updateMembership).not.toHaveBeenCalled();
});
