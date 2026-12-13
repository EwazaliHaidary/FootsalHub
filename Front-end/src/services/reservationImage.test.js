import { afterEach, expect, test, vi } from "vitest";
import { createReservationPng, reservationFields } from "./reservationImage";

const booking = {
  id: 41, reference: "FH-00000041", venue_name: "سالون کابل", court_name: "زمین اول",
  start_at: "2030-02-02T15:30:00Z", end_at: "2030-02-02T17:00:00Z",
  duration_minutes: 90, agreed_price: "750.50", status: "confirmed",
  guest_phone: "+93700000000", customer_name: "PRIVATE NAME", notes: "PRIVATE NOTE",
};

test("the PNG fields use the official reference, saved price and Kabul time without contact details", () => {
  const fields = Object.fromEntries(reservationFields(booking));
  expect(fields).toMatchObject({
    "شمارهٔ رزرو": "FH-00000041",
    "شروع (وقت کابل)": "۲۰:۰۰",
    وضعیت: "تأیید شده",
    "مبلغ نهایی": "۷۵۰٫۵ افغانی",
  });
  expect(fields["پایان (وقت کابل)"]).toContain("۲۱:۳۰");
  expect(JSON.stringify(fields)).not.toMatch(/PRIVATE|\+93700000000/);
});

test("an unknown price remains distinct from a legitimately free booking", () => {
  expect(Object.fromEntries(reservationFields({ ...booking, agreed_price: null }))["مبلغ نهایی"]).toBe("در دسترس نیست");
  expect(Object.fromEntries(reservationFields({ ...booking, agreed_price: "0.00" }))["مبلغ نهایی"]).toBe("۰ افغانی");
});

afterEach(() => vi.restoreAllMocks());

const lateBooking = {
  id: 24, reference: "FH-00000024", venue_name: "سالون مهربانان", court_name: "زمین اول",
  start_at: "2027-01-01T19:00:00Z", end_at: "2027-01-01T20:30:00Z",
  duration_minutes: 90, agreed_price: "700.00", status: "confirmed",
  customer_name: "Private Sample", customer_phone: "+93700123456", customer_email: "private@example.test",
};

test("receipt displays both Kabul dates across midnight and never reveals customer details", () => {
  const fields = Object.fromEntries(reservationFields(lateBooking));
  expect(fields).toEqual({
    "شمارهٔ رزرو": "FH-00000024",
    "سالون": "سالون مهربانان",
    "زمین": "زمین اول",
    "تاریخ شروع": "11 جدی 1405",
    "شروع (وقت کابل)": "۲۳:۳۰",
    "پایان (وقت کابل)": "۰۱:۰۰ • 12 جدی 1405",
    "مدت": "۹۰ دقیقه",
    "وضعیت": "تأیید شده",
    "مبلغ نهایی": "۷۰۰ افغانی",
  });
});

test("PNG renderer sets the RTL layout and preserves long venue names across lines", async () => {
  const context = {
    scale: vi.fn(), fillRect: vi.fn(), fillText: vi.fn(),
    measureText: (value) => ({ width: Array.from(value).length * 30 }),
  };
  const canvas = document.createElement("canvas");
  const png = new Blob(["fixture"], { type: "image/png" });
  vi.spyOn(canvas, "getContext").mockReturnValue(context);
  const encode = vi.spyOn(canvas, "toBlob").mockImplementation((callback) => callback(png));
  vi.spyOn(document, "createElement").mockReturnValue(canvas);
  const name = "آ".repeat(31);
  await expect(createReservationPng(reservationFields({ ...lateBooking, venue_name: name }))).resolves.toBe(png);
  expect(context.direction).toBe("rtl");
  expect(context.textAlign).toBe("right");
  expect(canvas.width).toBe(1520);
  expect(canvas.height).toBeGreaterThan(2 * (125 + 9 * 84));
  expect(encode).toHaveBeenCalledWith(expect.any(Function), "image/png");
  const rendered = context.fillText.mock.calls.map(([line]) => line);
  expect(rendered).toContain("آ".repeat(22));
  expect(rendered).toContain("آ".repeat(9));
  expect(rendered).toContain("۰۱:۰۰ • 12 جدی 1405");
  expect(rendered.join(" ")).not.toMatch(/Private Sample|93700123456|private@example\.test/);
});
