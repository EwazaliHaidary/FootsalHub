import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { BookingCalendarPage } from "./CalendarPage";
import { bookingService } from "../../services/bookingService";
import { venueService } from "../../services/venueService";

vi.mock("./useVenueScope", () => ({
  useVenueScope: () => {
    const venue = { id: 2, name: "سالن آزمایشی", access: { booking: true } };
    return { venue, venues: [venue], select: vi.fn(), isLoading: false };
  },
}));
vi.mock("../../services/venueService", () => ({ venueService: { courts: vi.fn(), exceptions: vi.fn() } }));
vi.mock("../../services/bookingService", () => ({ bookingService: { managed: vi.fn(), availability: vi.fn(), createManual: vi.fn() } }));

const start = "2027-05-03T16:00:00+04:30";
const slot = (price, status = "available") => ({ start_at: start, end_at: "2027-05-03T17:30:00+04:30", price, status });
const tender = (value) => new Intl.NumberFormat("fa-AF").format(value);
afterEach(() => { cleanup(); vi.resetAllMocks(); });

function showCalendar({ bookings = [], courtsError = null } = {}){
  venueService.courts.mockResolvedValue([{ id: 7, name: "زمین آزمایشی", schedules: [] }]);
  venueService.exceptions.mockResolvedValue([]);
  if (courtsError) venueService.courts.mockRejectedValueOnce(courtsError);
  bookingService.managed.mockImplementation(() => Promise.resolve(bookings));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><BookingCalendarPage /></QueryClientProvider>);
  return client;
}

async function openBooking(){
  showCalendar();
  fireEvent.click(await screen.findByRole("button", { name: /آزاد · ثبت رزرو/ }));
  const dialog = await screen.findByRole("dialog");
  fireEvent.change(within(dialog).getByLabelText("نام مشتری"), { target: { value: "مشتری آزمایشی" } });
  fireEvent.change(within(dialog).getByLabelText("شماره تماس افغانستان"), { target: { value: "0791234567" } });
  return dialog;
}

test("after a changed quote, refreshes the calendar and waits for explicit approval of the new price", async () => {
  bookingService.availability.mockResolvedValueOnce([slot("500.00")]).mockResolvedValue([slot("700.00")]);
  bookingService.createManual.mockRejectedValueOnce({ response: { status: 409, data: { error: { code: "booking_price_changed", message: "قیمت تغییر کرده است." } } } }).mockResolvedValue({ id: 1 });
  const dialog = await openBooking();
  expect(within(dialog).getByText(new RegExp(tender(500)))).toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole("button", { name: "ثبت رزرو" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  await waitFor(() => expect(bookingService.availability).toHaveBeenCalledTimes(2));
  expect(bookingService.createManual).toHaveBeenCalledTimes(1);
  fireEvent.click(await screen.findByRole("button", { name: /آزاد · ثبت رزرو/ }));
  const reopened = await screen.findByRole("dialog");
  expect(within(reopened).getByText(new RegExp(tender(700)))).toBeInTheDocument();
  expect(within(reopened).getByLabelText("نام مشتری")).toHaveValue("مشتری آزمایشی");
  fireEvent.click(within(reopened).getByRole("button", { name: "ثبت رزرو" }));
  await waitFor(() => expect(bookingService.createManual).toHaveBeenLastCalledWith(expect.objectContaining({ court_id: 7, quoted_price: "700.00", start_at: start, guest_phone: "0791234567" })));
});

test("a slot taken by another customer is disabled after a conflict", async () => {
  bookingService.availability.mockResolvedValueOnce([slot("500.00")]).mockResolvedValue([slot("500.00", "reserved")]);
  bookingService.createManual.mockRejectedValue({ response: { status: 409, data: { error: { code: "booking_conflict", message: "این زمان گرفته شده است." } } } });
  const dialog = await openBooking();
  fireEvent.click(within(dialog).getByRole("button", { name: "ثبت رزرو" }));
  expect(await screen.findByRole("button", { name: /رزروشده/ })).toBeDisabled();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(bookingService.createManual).toHaveBeenCalledTimes(1);
});

test("shows a non-conflict rejection inside the calendar dialog", async () => {
  bookingService.availability.mockResolvedValue([slot("500.00")]);
  bookingService.createManual.mockRejectedValue({ response: { status: 400, data: { error: { message: "شماره معتبر نیست." } } } });
  const dialog = await openBooking();
  fireEvent.click(within(dialog).getByRole("button", { name: "ثبت رزرو" }));
  expect(await within(dialog).findByRole("alert")).toHaveTextContent("شماره معتبر نیست.");
  expect(bookingService.availability).toHaveBeenCalledTimes(1);
});


test("shows each calendar quote and blocks unavailable prices without treating zero as missing", async () => {
  bookingService.availability.mockResolvedValue([
    slot("0.00"),
    { ...slot(null), start_at: "2027-05-03T17:30:00+04:30", end_at: "2027-05-03T19:00:00+04:30" },
  ]);
  showCalendar();
  const noQuote = await screen.findByRole("button", { name: /قیمت در دسترس نیست/ });
  expect(noQuote).toBeDisabled();
  const free = screen.getByRole("button", { name: new RegExp(tender(0) + " افغانی") });
  expect(free).not.toBeDisabled();
  fireEvent.click(free);
  const dialog = await screen.findByRole("dialog");
  expect(within(dialog).getByText(new RegExp(tender(0) + " افغانی"))).toBeInTheDocument();
  expect(bookingService.createManual).not.toHaveBeenCalled();
});

test("a refreshed quote disables a calendar dialog until the manager reselects", async () => {
  bookingService.availability.mockResolvedValue([slot("500.00")]);
  const client = showCalendar();
  fireEvent.click(await screen.findByRole("button", {name: /آزاد · ثبت رزرو/}));
  const dialog = screen.getByRole("dialog");
  expect(within(dialog).getByRole("button", {name: "ثبت رزرو"})).not.toBeDisabled();
  await act(async () => client.setQueriesData({ queryKey: ["calendar-slots"] }, [slot("800.00")]));
  await waitFor(() => expect(within(dialog).getByRole("button", {name: "ثبت رزرو"})).toBeDisabled());
  expect(within(dialog).getByRole("status")).toHaveTextContent("دوباره انتخاب");
  expect(bookingService.createManual).not.toHaveBeenCalled();
});

test("the week does not claim zero bookings before the request finishes or when it fails", async () => {
  let fail;
  const pending = new Promise((_, reject) => { fail = reject; });
  bookingService.managed.mockResolvedValueOnce([]).mockImplementationOnce(() => pending);
  bookingService.availability.mockResolvedValue([]);
  showCalendar();
  await screen.findByText("رزروی برای این روز ثبت نشده است");
  fireEvent.click(screen.getByRole("button", { name: "هفتگی" }));
  expect(await screen.findByText("در حال دریافت رزروهای این بازه…")).toBeInTheDocument();
  expect(screen.queryByText(/رزرو تأییدشده/)).not.toBeInTheDocument();
  await act(async () => fail(new Error("unavailable")));
  expect(await screen.findByRole("alert")).toHaveTextContent("رزروهای این بازه دریافت نشد");
  expect(screen.queryByText(/رزرو تأییدشده/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "تلاش دوباره: رزروهای این بازه" }));
  expect(await screen.findAllByText(/0 رزرو تأییدشده/)).toHaveLength(7);
});

test("failed availability is not a closed day and the manager can retry without losing the bookings panel", async () => {
  bookingService.availability.mockRejectedValueOnce(new Error("unavailable")).mockResolvedValue([slot("500.00")]);
  showCalendar();
  expect(await screen.findByRole("alert")).toHaveTextContent("زمان‌های زمین دریافت نشد");
  expect(screen.queryByText("این روز بسته است یا زمانی تعریف نشده است")).not.toBeInTheDocument();
  expect(await screen.findByText("رزروی برای این روز ثبت نشده است")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "تلاش دوباره: زمان‌های زمین" }));
  expect(await screen.findByRole("button", { name: /آزاد · ثبت رزرو/ })).not.toBeDisabled();
});

test("a failed courts request does not say no courts are registered", async () => {
  bookingService.availability.mockResolvedValue([slot("500.00")]);
  showCalendar({ courtsError: new Error("unavailable") });
  expect(await screen.findByRole("alert")).toHaveTextContent("زمین‌ها دریافت نشد");
  expect(screen.getByLabelText("زمین")).toBeDisabled();
  expect(screen.queryByText("زمینی ثبت نشده است")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "تلاش دوباره: زمین‌ها" }));
  expect(await screen.findByRole("button", { name: /آزاد · ثبت رزرو/ })).not.toBeDisabled();
  expect(screen.getByLabelText("زمین")).not.toBeDisabled();
});
