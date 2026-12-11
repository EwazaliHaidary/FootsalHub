import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, test, vi } from "vitest";

import { bookingService } from "../../services/bookingService";
import { venueService } from "../../services/venueService";
import BookingPage from "./BookingPage";

vi.mock("../../services/bookingService", () => ({
  bookingService: { availability: vi.fn(), create: vi.fn() },
}));
vi.mock("../../services/venueService", () => ({
  venueService: { getBySlug: vi.fn() },
}));
vi.mock("../../hooks/useAuth", () => ({ useAuth: () => ({user: null}) }));
afterEach(cleanup);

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
  expect(screen.getByText(/۹۰۰ افغانی/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("نام و تخلص"), { target: { value: "Fixture Customer" } });
  fireEvent.change(screen.getByLabelText("شماره تماس"), { target: { value: "0791234562" } });
  const submit = screen.getByRole("button", { name: "ثبت رزرو" });
  fireEvent.click(submit);
  expect(await screen.findByRole("alert")).toHaveTextContent("قیمت تازه را ببینید.");
  expect(bookingService.create.mock.calls[0][0]).toMatchObject({ quoted_price: "900.00", start_at: start });
  expect(submit).toBeDisabled();
  await waitFor(() => expect(bookingService.availability).toHaveBeenCalledTimes(2));
  fireEvent.click(await chooseSlot());
  expect(await screen.findByText(/۸۵۰ افغانی/)).toBeInTheDocument();
});
