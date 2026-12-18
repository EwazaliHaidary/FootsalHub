import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { bookingService } from "../../services/bookingService";
import { useAuth } from "../../hooks/useAuth";
import { venueService } from "../../services/venueService";
import { kabulToday } from "../../utils/solarDate";
import BookingPage from "./BookingPage";

vi.mock("../../services/bookingService", () => ({
  bookingService: { availability: vi.fn(), create: vi.fn() },
}));
vi.mock("../../services/venueService", () => ({
  venueService: { getBySlug: vi.fn() },
}));
vi.mock("../../hooks/useAuth", () => ({ useAuth: vi.fn() }));
vi.mock("../../services/authService", () => ({ authService: { profile: vi.fn().mockResolvedValue({}) } }));
beforeEach(() => {
  vi.clearAllMocks();
  useAuth.mockReturnValue({ user: { id: 42 } });
});
afterEach(() => { cleanup(); onlineManager.setOnline(true); });

test("booking sends the selected sale price and requires re-selection if it changes", async () => {
  const start = "2030-01-02T15:30:00Z";
  const slot = { status: "available", start_at: start, end_at: "2030-01-02T17:00:00Z", price: "900.00", discount_percent: 10 };
  venueService.getBySlug.mockResolvedValue({
    name: "سالن کابل", city: "کابل", courts: [{ id: 2, name: "زمین اول", isActive: true, price_90_minutes: "1000.00" }],
  });
  bookingService.availability
    .mockResolvedValueOnce([slot]).mockResolvedValue([{ ...slot, price: "850.00", discount_percent: 15 }]);
  bookingService.create.mockRejectedValue({
    response: { status: 409, data: { error: { code: "booking_price_changed", message: "قیمت تازه را ببینید." } } },
  });
  const query = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={query}>
    <MemoryRouter initialEntries={["/book/kabul?court=2"]}>
      <Routes><Route path="/book/:slug" element={<BookingPage />} /></Routes>
    </MemoryRouter>
  </QueryClientProvider>);

  const chooseSlot = () => screen.findByRole("button", { name: /۲۰:۰۰.*خالی/ });
  fireEvent.click(await chooseSlot());
  expect(screen.getByRole("button", { name: /۹۰۰ افغانی/ })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("نام و تخلص"), { target: { value: "Fixture Customer" } });
  fireEvent.change(screen.getByLabelText("شماره تماس"), { target: { value: "0791234562" } });
  const submit = screen.getByRole("button", { name: "ثبت رزرو" });
  fireEvent.click(submit);
  expect(await screen.findByRole("alert")).toHaveTextContent("قیمت تازه را ببینید.");
  expect(bookingService.create.mock.calls[0][0]).toMatchObject({ quoted_price: "900.00", start_at: start });
  expect(submit).toBeDisabled();
  await waitFor(() => expect(bookingService.availability).toHaveBeenCalledTimes(2));
  fireEvent.click(await chooseSlot());
  expect(await screen.findByRole("button", { name: /۸۵۰ افغانی/ })).toBeInTheDocument();
});

function LoginDestination() {
  const { state } = useLocation();
  return <output aria-label="return-to">{state.from.pathname}{state.from.search}</output>;
}

function renderBooking(entry) {
  const query = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={query}>
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/book/:slug" element={<BookingPage />} />
        <Route path="/login" element={<LoginDestination />} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>);
  return query;
}

const resumedSlot = {
  start_at: "2030-01-02T15:30:00Z", end_at: "2030-01-02T17:00:00Z", price: "850.00",
};
const fixtureVenue = {
  name: "سالن کابل", city: "کابل", courts: [{ id: 2, name: "زمین اول", price_90_minutes: "1000.00" }],
};
const entry = "/book/kabul?court=2&date=2030-01-02";

test("a visitor can browse slots but must sign in and the choice is retained", async () => {
  useAuth.mockReturnValue({ user: null });
  venueService.getBySlug.mockResolvedValue(fixtureVenue);
  bookingService.availability.mockResolvedValue([{ ...resumedSlot, status: "available" }]);
  renderBooking(entry);
  fireEvent.click(await screen.findByRole("button", { name: /۲۰:۰۰.*خالی/ }));
  expect(screen.queryByRole("button", { name: "ثبت رزرو" })).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "ساخت حساب" })).toBeVisible();
  fireEvent.click(screen.getByRole("link", { name: "ورود برای ثبت رزرو" }));
  const [path, search] = screen.getByLabelText("return-to").textContent.split("?");
  expect(path).toBe("/book/kabul");
  expect(Object.fromEntries(new URLSearchParams(search))).toEqual({
    date: "2030-01-02", court: "2", start: resumedSlot.start_at,
  });
  expect(bookingService.create).not.toHaveBeenCalled();
});

test.each(["available", "reserved"])("post-auth selection reflects the current %s slot", async (status) => {
  venueService.getBySlug.mockResolvedValue(fixtureVenue);
  bookingService.availability.mockResolvedValue([{ ...resumedSlot, status }]);
  renderBooking(`${entry}&start=${encodeURIComponent(resumedSlot.start_at)}`);
  if (status === "available") {
    const time = await screen.findByRole("button", { name: /۸۵۰ افغانی/ });
    const submit = screen.getByRole("button", { name: "ثبت رزرو" });
    expect(submit).toBeDisabled();
    expect(time).toHaveAttribute("aria-pressed", "false");
    expect(time).toHaveAttribute("data-quote-review");
    expect(time).toHaveAccessibleDescription(/۲۰:۰۰.*۸۵۰ افغانی/);
    expect(screen.getByRole("status")).toHaveTextContent("۸۵۰ افغانی");
    fireEvent.click(time);
    expect(time).not.toHaveAttribute("data-quote-review");
    expect(time).toHaveAttribute("aria-pressed", "true");
    expect(submit).toBeEnabled();
  } else {
    expect(await screen.findByText("زمان قبلی دیگر خالی نیست. زمان دیگری انتخاب کنید.")).toBeVisible();
    expect(screen.getByRole("button", { name: "ثبت رزرو" })).toBeDisabled();
  }
  expect(bookingService.create).not.toHaveBeenCalled();
});

test.each(["2030-02-30", "2030-99-99", "2020-01-01"])("bad date (%s) falls back to Kabul today without restoring a slot", async (invalidDate) => {
  venueService.getBySlug.mockResolvedValue(fixtureVenue);
  bookingService.availability.mockResolvedValue([{ ...resumedSlot, status: "available" }]);
  renderBooking(`/book/kabul?court=2&date=${invalidDate}&start=${encodeURIComponent(resumedSlot.start_at)}`);
  expect(await screen.findByRole("button", { name: /۲۰:۰۰.*خالی/ })).toHaveAttribute("aria-pressed", "false");
  expect(bookingService.availability).toHaveBeenCalledWith(2, kabulToday());
  expect(screen.getByRole("button", { name: "ثبت رزرو" })).toBeDisabled();
});

test("a stale court link falls back to the only court without restoring the old court's slot", async () => {
  venueService.getBySlug.mockResolvedValue(fixtureVenue);
  bookingService.availability.mockResolvedValue([{ ...resumedSlot, status: "available" }]);
  renderBooking(`/book/kabul?court=999&date=2030-01-02&start=${encodeURIComponent(resumedSlot.start_at)}`);
  expect(await screen.findByRole("button", { name: /زمین اول/ })).toHaveAttribute("aria-pressed", "true");
  expect(await screen.findByRole("button", { name: /۲۰:۰۰.*خالی/ })).toHaveAttribute("aria-pressed", "false");
  expect(bookingService.availability).toHaveBeenCalledWith(2, "2030-01-02");
  expect(screen.getByRole("button", { name: "ثبت رزرو" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: /۲۰:۰۰.*خالی/ }));
  expect(screen.getByRole("button", { name: "ثبت رزرو" })).toBeEnabled();
});

test("offline availability shows a retry rather than claiming the venue has no slots", async () => {
  onlineManager.setOnline(false);
  venueService.getBySlug.mockResolvedValue(fixtureVenue);
  bookingService.availability.mockRejectedValueOnce(new Error("Offline"))
    .mockResolvedValue([{ ...resumedSlot, status: "available" }]);
  renderBooking(entry);
  expect(await screen.findByText("زمان‌ها بارگذاری نشد")).toBeVisible();
  expect(screen.queryByText("زمانی موجود نیست")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "تلاش دوباره" }));
  expect(await screen.findByRole("button", { name: /۲۰:۰۰.*خالی/ })).toBeVisible();
  expect(bookingService.availability).toHaveBeenLastCalledWith(2, "2030-01-02");
});

test("a booking connection failure is reported and reconnect never submits it automatically", async () => {
  venueService.getBySlug.mockResolvedValue(fixtureVenue);
  bookingService.availability.mockResolvedValue([{ ...resumedSlot, status: "available" }]);
  bookingService.create.mockRejectedValue(new Error("Offline"));
  renderBooking(entry);
  fireEvent.click(await screen.findByRole("button", { name: /۲۰:۰۰.*خالی/ }));
  fireEvent.change(screen.getByLabelText("نام و تخلص"), { target: { value: "Fixture Customer" } });
  fireEvent.change(screen.getByLabelText("شماره تماس"), { target: { value: "0791234562" } });
  onlineManager.setOnline(false);
  fireEvent.click(screen.getByRole("button", { name: "ثبت رزرو" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("ارتباط با سرور برقرار نشد");
  expect(bookingService.create).toHaveBeenCalledTimes(1);
  await act(async () => { onlineManager.setOnline(true); });
  await waitFor(() => expect(bookingService.availability).toHaveBeenCalledTimes(2));
  expect(bookingService.create).toHaveBeenCalledTimes(1);
});

test("a slow booking keeps the court, date and slot fixed until the server answers", async () => {
  venueService.getBySlug.mockResolvedValue({
    ...fixtureVenue, courts: [...fixtureVenue.courts, { id: 3, name: "زمین دوم", price_90_minutes: "700.00" }],
  });
  const later = { start_at: "2030-01-02T17:00:00Z", end_at: "2030-01-02T18:30:00Z", price: "700.00" };
  bookingService.availability.mockResolvedValue([
    { ...resumedSlot, status: "available" }, { ...later, status: "available" },
  ]);
  let finishRequest;
  bookingService.create.mockImplementation(() => new Promise((_, reject) => { finishRequest = reject; }));
  renderBooking(entry);
  fireEvent.click(await screen.findByRole("button", { name: /۲۰:۰۰.*خالی/ }));
  fireEvent.change(screen.getByLabelText("نام و تخلص"), { target: { value: "Fixture Customer" } });
  fireEvent.change(screen.getByLabelText("شماره تماس"), { target: { value: "0791234562" } });
  const submit = screen.getByRole("button", { name: "ثبت رزرو" });
  fireEvent.click(submit);
  fireEvent.click(submit);
  expect(await screen.findByRole("button", { name: "در حال ثبت رزرو…" })).toBeDisabled();
  const secondCourt = screen.getByRole("button", { name: /زمین دوم/ });
  const dayPicker = screen.getByRole("combobox", { name: "تاریخ بازی روز" });
  const secondSlot = screen.getByRole("button", { name: /^۲۱:۳۰.*خالی/ });
  for (const field of [secondCourt, dayPicker, secondSlot]) expect(field).toBeDisabled();
  fireEvent.click(secondCourt);
  fireEvent.click(secondSlot);
  expect(bookingService.availability).toHaveBeenCalledTimes(1);
  expect(bookingService.create).toHaveBeenCalledTimes(1);
  expect(bookingService.create.mock.calls[0][0]).toMatchObject({ court_id: 2, start_at: resumedSlot.start_at, quoted_price: "850.00" });
  await act(async () => finishRequest({ response: { status: 409 } }));
  expect(await screen.findByRole("alert")).toBeVisible();
  expect(secondCourt).toBeEnabled();
  expect(dayPicker).toBeEnabled();
  expect(screen.getByLabelText("نام و تخلص")).toHaveValue("Fixture Customer");
  expect(screen.getByRole("button", { name: "ثبت رزرو" })).toBeDisabled();
  expect(bookingService.create).toHaveBeenCalledTimes(1);
});

test("every available time shows its own quoted price before selection", async () => {
  useAuth.mockReturnValue({ user: null });
  venueService.getBySlug.mockResolvedValue(fixtureVenue);
  bookingService.availability.mockResolvedValue([
    { ...resumedSlot, status: "available", price: "500.00" },
    { ...resumedSlot, start_at: "2030-01-02T17:00:00Z", end_at: "2030-01-02T18:30:00Z", status: "available", price: "800.00" },
    { ...resumedSlot, start_at: "2030-01-02T18:30:00Z", end_at: "2030-01-02T20:00:00Z", status: "reserved", price: "999.00" },
  ]);
  renderBooking(entry);
  expect(await screen.findByRole("button", { name: /۲۰:۰۰.*۵۰۰ افغانی/ })).toHaveAttribute("aria-pressed", "false");
  expect(screen.getByRole("button", { name: /۲۱:۳۰.*۸۰۰ افغانی/ })).toHaveAttribute("aria-pressed", "false");
  expect(screen.getByRole("button", { name: /رزرو شده/ })).toBeDisabled();
  expect(screen.queryByText(/۹۹۹ افغانی/)).not.toBeInTheDocument();
  expect(bookingService.create).not.toHaveBeenCalled();
});

test("a resumed slot without a valid server quote requires a refresh and explicit confirmation", async () => {
  venueService.getBySlug.mockResolvedValue(fixtureVenue);
  bookingService.availability.mockResolvedValueOnce([
    { ...resumedSlot, status: "available", price: undefined },
    { ...resumedSlot, start_at: "2030-01-02T17:00:00Z", end_at: "2030-01-02T18:30:00Z", status: "available", price: " " },
    { ...resumedSlot, start_at: "2030-01-02T18:30:00Z", end_at: "2030-01-02T20:00:00Z", status: "available", price: "-500.00" },
  ]).mockResolvedValue([{ ...resumedSlot, status: "available", price: "850.00" }]);
  renderBooking(`${entry}&start=${encodeURIComponent(resumedSlot.start_at)}`);
  const retry = await screen.findByRole("button", { name: "دریافت دوبارهٔ قیمت‌ها" });
  for (const item of screen.getAllByRole("button", { name: /قیمت در دسترس نیست/ })) {
    expect(item).toBeDisabled();
    expect(item).toHaveAttribute("aria-pressed", "false");
  }
  expect(screen.getByRole("button", { name: "ثبت رزرو" })).toBeDisabled();
  expect(bookingService.create).not.toHaveBeenCalled();
  fireEvent.click(retry);
  const refreshed = await screen.findByRole("button", { name: /۸۵۰ افغانی/ });
  expect(refreshed).toHaveAttribute("aria-pressed", "false");
  expect(screen.getByRole("button", { name: "ثبت رزرو" })).toBeDisabled();
  fireEvent.click(refreshed);
  expect(screen.getByRole("button", { name: "ثبت رزرو" })).toBeEnabled();
});

test("a confirmed zero server quote is selectable and not replaced with a base charge", async () => {
  venueService.getBySlug.mockResolvedValue(fixtureVenue);
  bookingService.availability.mockResolvedValue([{ ...resumedSlot, status: "available", price: "0.00" }]);
  bookingService.create.mockRejectedValue(new Error("Synthetic stopping point"));
  renderBooking(entry);
  fireEvent.click(await screen.findByRole("button", { name: /خالی.*۰ افغانی/ }));
  fireEvent.change(screen.getByLabelText("نام و تخلص"), { target: { value: "Fixture Customer" } });
  fireEvent.change(screen.getByLabelText("شماره تماس"), { target: { value: "0791234562" } });
  fireEvent.click(screen.getByRole("button", { name: "ثبت رزرو" }));
  await waitFor(() => expect(bookingService.create.mock.calls[0]?.[0]).toMatchObject({ quoted_price: "0.00" }));
});

test("a background refresh cannot change the confirmed fee without another selection", async () => {
  venueService.getBySlug.mockResolvedValue(fixtureVenue);
  const original = { ...resumedSlot, price: "0.00", status: "available" };
  bookingService.availability.mockResolvedValue([original]);
  bookingService.create.mockResolvedValue({ id: 42 });
  const query = renderBooking(entry);
  fireEvent.click(await screen.findByRole("button", { name: /خالی.*۰ افغانی/ }));
  fireEvent.change(screen.getByLabelText("نام و تخلص"), { target: { value: "Fixture Customer" } });
  fireEvent.change(screen.getByLabelText("شماره تماس"), { target: { value: "0791234562" } });
  const submit = screen.getByRole("button", { name: "ثبت رزرو" });
  expect(submit).toBeEnabled();
  await act(async () => query.setQueriesData({ queryKey: ["availability"] }, [{ ...original, price: "0" }]));
  expect(submit).toBeEnabled();
  await act(async () => query.setQueriesData({ queryKey: ["availability"] }, [{ ...original, price: "800.00" }]));
  const notice = await screen.findByText(/برای تأیید قیمت تازه/);
  expect(notice).toBeVisible();
  expect(notice).toHaveTextContent(/۲۰:۰۰.*۸۰۰ افغانی/);
  const reviewed = screen.getByRole("button", { name: /۸۰۰ افغانی.*نیاز به تأیید قیمت/ });
  expect(reviewed).toHaveAccessibleDescription(/برای تأیید قیمت تازه/);
  expect(reviewed).toHaveAttribute("aria-pressed", "false");
  expect(submit).toBeDisabled();
  expect(screen.getByLabelText("شماره تماس")).toHaveValue("0791234562");
  fireEvent.submit(submit.closest("form"));
  await act(async () => {});
  expect(bookingService.create).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: /خالی.*۸۰۰ افغانی/ }));
  fireEvent.click(submit);
  await waitFor(() => expect(bookingService.create).toHaveBeenCalledTimes(1));
  expect(bookingService.create.mock.calls[0][0]).toMatchObject({
    quoted_price: "800.00", start_at: resumedSlot.start_at, customer_phone: "0791234562",
  });
});
