import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { SaveReservationImage } from "./ReservationCard";
import { downloadReservationPng } from "../services/reservationImage";

vi.mock("../services/reservationImage", () => ({
  downloadReservationPng: vi.fn(),
  reservationFields: () => [["شمارهٔ رزرو", "FH-41"]],
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const button = (name = "ذخیرهٔ عکس رزرو") => screen.getByRole("button", { name });
const mount = () => render(<SaveReservationImage booking={{ reference: "FH-41" }} />);

test("locks repeated clicks, then directs browser users to Downloads", async () => {
  let finish;
  downloadReservationPng.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
  mount();
  fireEvent.click(button());
  const working = button("در حال ساخت عکس…");
  expect(working.disabled).toBe(true);
  fireEvent.click(working);
  expect(downloadReservationPng).toHaveBeenCalledExactlyOnceWith([["شمارهٔ رزرو", "FH-41"]], "FH-41");
  await act(() => finish("browser-requested"));
  expect(within(screen.getByRole("status")).getByText(/دانلودهای مرورگر/)).toBeTruthy();
  expect(button().disabled).toBe(false);
});

test("an Android acknowledgement is not called a completed write", async () => {
  downloadReservationPng.mockResolvedValue("android-requested");
  mount();
  fireEvent.click(button());
  expect(await screen.findByText(/پس از پیام تأیید/)).toBeTruthy();
  expect(screen.getByRole("status").textContent).toContain("Pictures/FootsalHub");
  expect(screen.getByRole("status").textContent).not.toContain("ذخیره شد");
});

test("a rejected save allows retry and clears the old error upon success", async () => {
  downloadReservationPng.mockRejectedValueOnce(new Error("cancelled")).mockResolvedValueOnce("browser-requested");
  mount();
  fireEvent.click(button());
  expect((await screen.findByRole("alert")).textContent).toContain("عکس ذخیره نشد");
  fireEvent.click(button());
  expect(await screen.findByText(/دانلودهای مرورگر/)).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
});
