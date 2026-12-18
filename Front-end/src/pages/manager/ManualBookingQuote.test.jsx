import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { ManagerBookingsPage } from "./ManagerPages";
import { bookingService } from "../../services/bookingService";
import { venueService } from "../../services/venueService";

vi.mock("../../services/venueService", () => ({ venueService: { managed: vi.fn(), courts: vi.fn() } }));
vi.mock("../../services/bookingService", () => ({ bookingService: { managed: vi.fn(), availability: vi.fn(), createManual: vi.fn() } }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });

const start = "2030-02-02T15:30:00Z";
const slot = (price, start_at = start) => ({ start_at, status: "available", price });

test("walk-in booking shows valid prices, refuses missing quotes and requires a new selection after a refresh", async () => {
  venueService.managed.mockResolvedValue([{ id: 2, name: "سالن آزمایشی", access: { booking: true } }]);
  venueService.courts.mockResolvedValue([{ id: 5, name: "زمین آزمایشی" }]);
  bookingService.managed.mockResolvedValue([]);
  bookingService.availability.mockResolvedValue([slot("500.00"), slot(null, "2030-02-02T17:00:00Z")]);
  bookingService.createManual.mockResolvedValue({ id: 42 });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><ManagerBookingsPage /></QueryClientProvider>);
  const open = screen.getByRole("button", { name: "رزرو حضوری" });
  await waitFor(() => expect(open).not.toBeDisabled());
  fireEvent.click(open);
  const dialog = screen.getByRole("dialog");
  expect(await within(dialog).findByRole("option", { name: /قیمت در دسترس نیست/ })).toBeDisabled();
  const time = within(dialog).getByLabelText("زمان خالی");
  fireEvent.change(time, { target: { value: start } });
  fireEvent.change(within(dialog).getByLabelText("نام مشتری حضوری"), { target: { value: "مشتری نمونه" } });
  fireEvent.change(within(dialog).getByLabelText("شماره تماس مشتری حضوری"), { target: { value: "0790000000" } });
  const send = within(dialog).getByRole("button", { name: "ثبت رزرو تأییدشده" });
  expect(send).not.toBeDisabled();
  await act(async () => client.setQueriesData({ queryKey: ["availability"] }, [slot("800.00")]));
  await waitFor(() => expect(send).toBeDisabled());
  expect(time).toHaveValue("");
  expect(bookingService.createManual).not.toHaveBeenCalled();
  fireEvent.change(time, { target: { value: start } });
  fireEvent.click(send);
  await waitFor(() => expect(bookingService.createManual).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    court_id: 5, start_at: start, quoted_price: "800.00", guest_phone: "0790000000",
  })));
});
