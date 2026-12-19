import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { bookingService } from "../../services/bookingService";
import { BookingDetailsPage, CustomerDashboard, MyBookingsPage } from "./CustomerPages";

vi.mock("../../hooks/useAuth", () => ({ useAuth: () => ({ user: { id: 31 } }) }));
vi.mock("../../services/bookingService", () => ({
  bookingService: { mine: vi.fn(), summary: vi.fn(), detail: vi.fn(), setStatus: vi.fn() },
}));

const booking = (id, venue, status = "confirmed") => ({
  id, reference: `FH-${id}`, venue_name: venue, court_name: "زمین اول", start_at: "2090-01-02T11:00:00Z",
  end_at: "2090-01-02T12:30:00Z", duration_minutes: 90, agreed_price: "900", status,
});
const one = booking(23, "سالون صفحه اول");
const two = booking(1, "سالون صفحه دوم");

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  bookingService.mine.mockImplementation(async (page) => page === 1
    ? { results: [one], count: 23, next: "/bookings/?page=2", previous: null }
    : { results: [two], count: 23, next: null, previous: "/bookings/" });
  bookingService.detail.mockResolvedValue(two);
});
afterEach(() => { cleanup(); onlineManager.setOnline(true); vi.restoreAllMocks(); });

function open(path) {
  const query = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={query}>
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/account" element={<CustomerDashboard />} />
        <Route path="/account/bookings" element={<MyBookingsPage />} />
        <Route path="/account/bookings/:id" element={<BookingDetailsPage />} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>);
}

test("opens page two, displays the total, and returns there from the receipt", async () => {
  open("/account/bookings");
  fireEvent.click(await screen.findByRole("link", { name: "بعدی" }));
  expect(await screen.findByText("سالون صفحه دوم")).toBeInTheDocument();
  expect(screen.getByText("۲۳ رزرو")).toBeInTheDocument();
  expect(screen.queryByText("سالون صفحه اول")).not.toBeInTheDocument();
  expect(bookingService.mine.mock.calls).toEqual([[1], [2]]);
  fireEvent.click(screen.getByRole("link", { name: "جزئیات و لغو" }));
  await screen.findByRole("heading", { name: "کارت رزرو فوتسال" });
  fireEvent.click(screen.getByRole("link", { name: "بازگشت به رزروها" }));
  expect(await screen.findByText("صفحهٔ ۲")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("link", { name: "قبلی" }));
  expect(await screen.findByText("سالون صفحه اول")).toBeInTheDocument();
});

test("dashboard uses server totals, not the first page", async () => {
  bookingService.summary.mockResolvedValue({ total: 29, upcoming_count: 25, pending: 4, confirmed: 22, upcoming: [one] });
  open("/account");
  expect(await screen.findByRole("link", { name: "همهٔ رزروها (۲۹)" })).toBeInTheDocument();
  expect(screen.getByText("۲۵")).toBeInTheDocument();
  expect(bookingService.mine).not.toHaveBeenCalled();
});

test("offers a way back to page one from an unavailable page", async () => {
  bookingService.mine.mockRejectedValueOnce({ response: { status: 404 } });
  open("/account/bookings?page=999");
  fireEvent.click(await screen.findByRole("link", { name: "صفحهٔ اول" }));
  expect(await screen.findByText("سالون صفحه اول")).toBeInTheDocument();
});

test.each([
  ["/account", "summary", "آمار رزروها بارگذاری نشد", "سالون صفحه اول"],
  ["/account/bookings?page=2", "mine", "رزروها بارگذاری نشد", "سالون صفحه دوم"],
  ["/account/bookings/1", "detail", "جزئیات رزرو بارگذاری نشد", "سالون صفحه دوم"],
])("offline %s offers a retry and keeps the destination", async (path, action, message, result) => {
  onlineManager.setOnline(false);
  bookingService.summary.mockResolvedValue({ total: 1, upcoming_count: 1, pending: 0, confirmed: 1, upcoming: [one] });
  bookingService[action].mockRejectedValueOnce(new Error("Network unavailable"));
  open(path);
  expect(await screen.findByRole("alert")).toHaveTextContent(message);
  expect(screen.queryByText("رزرو پیدا نشد")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "تلاش دوباره" }));
  expect(await screen.findByText(result)).toBeVisible();
  if (action === "mine") expect(bookingService.mine.mock.calls).toEqual([[2], [2]]);
});

test.each(["/account", "/account/bookings?page=2"])(
  "reviewing a cancellation from %s does not submit it or queue a retry",
  async (path) => {
    bookingService.summary.mockResolvedValue({ total: 1, upcoming_count: 1, pending: 0, confirmed: 1, upcoming: [two] });
    bookingService.setStatus.mockRejectedValue(new Error("Network unavailable"));
    open(path);
    expect(screen.queryByRole("button", { name: "لغو" })).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole("link", { name: "جزئیات و لغو" }));
    expect(bookingService.setStatus).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "لغو این رزرو" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByText(/سالون صفحه دوم/)).toHaveTextContent("FH-1");
    expect(bookingService.setStatus).not.toHaveBeenCalled();
    onlineManager.setOnline(false);
    fireEvent.click(dialog.getByRole("button", { name: "تأیید لغو" }));
    expect(await dialog.findByRole("alert")).toHaveTextContent("پیش از تلاش دوباره");
    expect(bookingService.setStatus.mock.calls).toEqual([[1, "cancelled"]]);
    await act(async () => { onlineManager.setOnline(true); });
    await waitFor(() => expect(bookingService.detail).toHaveBeenCalledTimes(2));
    expect(bookingService.setStatus).toHaveBeenCalledTimes(1);
  },
);

test("details reviews the exact booking before submitting one cancellation", async () => {
  let finish;
  bookingService.detail.mockResolvedValueOnce(two).mockResolvedValue({ ...two, status: "cancelled" });
  bookingService.setStatus.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  open("/account/bookings/1");
  fireEvent.click(await screen.findByRole("button", { name: "لغو این رزرو" }));
  let dialog = within(screen.getByRole("dialog", { name: "تأیید لغو رزرو" }));
  expect(dialog.getByText(/سالون صفحه دوم/)).toHaveTextContent("FH-1");
  expect(dialog.getByText(/به وقت کابل/)).toBeVisible();
  expect(dialog.getByText(/بازپرداخت خودکار نیست/)).toBeVisible();
  fireEvent.click(dialog.getByRole("button", { name: "انصراف" }));
  expect(bookingService.setStatus).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "لغو این رزرو" }));
  dialog = within(screen.getByRole("dialog"));
  const confirm = dialog.getByRole("button", { name: "تأیید لغو" });
  fireEvent.click(confirm);
  fireEvent.click(confirm);
  await waitFor(() => expect(bookingService.setStatus.mock.calls).toEqual([[1, "cancelled"]]));
  await act(async () => finish({ ...two, status: "cancelled" }));
  expect(await screen.findByText("رزرو لغو شد.")).toBeVisible();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "لغو این رزرو" })).not.toBeInTheDocument();
});

test("when the reply is lost, details checks the booking before offering another cancellation", async () => {
  bookingService.detail.mockResolvedValueOnce(two).mockResolvedValue({ ...two, status: "cancelled" });
  bookingService.setStatus.mockRejectedValueOnce(new Error("response lost"));
  open("/account/bookings/1");
  fireEvent.click(await screen.findByRole("button", { name: "لغو این رزرو" }));
  const dialog = within(screen.getByRole("dialog"));
  fireEvent.click(dialog.getByRole("button", { name: "تأیید لغو" }));
  expect(await dialog.findByRole("alert")).toHaveTextContent("پیش از تلاش دوباره");
  expect(dialog.getByRole("button", { name: "تأیید لغو" })).toBeDisabled();
  fireEvent.click(dialog.getByRole("button", { name: "بستن و بررسی وضعیت" }));
  await waitFor(() => expect(bookingService.detail).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(screen.queryByRole("button", { name: "لغو این رزرو" })).not.toBeInTheDocument());
  expect(bookingService.setStatus).toHaveBeenCalledTimes(1);
});

test.each([{ status: "cancelled" }, { start_at: "2020-01-01T12:00:00Z" }])(
  "details does not offer cancellation for historical or already cancelled bookings (%o)", async (state) => {
    bookingService.detail.mockResolvedValue({ ...two, ...state });
    open("/account/bookings/1");
    await screen.findByRole("heading", { name: "کارت رزرو فوتسال" });
    expect(screen.queryByRole("button", { name: "لغو این رزرو" })).not.toBeInTheDocument();
  },
);
