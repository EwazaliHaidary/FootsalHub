import { expect, test } from "vitest";
import { reservationFields } from "./reservationImage";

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
