import { expect, test } from "vitest";
import { reservationFields } from "./reservationImage";
import { venueDate, venueTime } from "./venueTime";

test("Kabul date switches after local midnight, even if UTC is still yesterday", () => {
  expect(venueDate("2030-02-02T19:44:00Z")).toBe("2030-02-03");
  expect(venueDate("2030-02-02T19:15:00Z")).toBe("2030-02-02");
  expect(venueTime("2030-02-02T15:30:00Z")).toBe("۲۰:۰۰");
});

test("receipt includes local reservation details, status and stored price, not contact data", () => {
  const booking = {
    id: 41, venue_name: "سالون کابل", court_name: "زمین اول",
    start_at: "2030-02-02T15:30:00Z", end_at: "2030-02-02T17:00:00Z",
    duration_minutes: 90, final_price: "750.00", status: "pending",
    guest_phone: "+93700000000", notes: "PRIVATE",
  };
  const fields = Object.fromEntries(reservationFields(booking));
  expect(fields).toMatchObject({
    "شمارهٔ رزرو": "41", سالون: "سالون کابل", زمین: "زمین اول",
    "شروع (وقت کابل)": "۲۰:۰۰", مدت: "90 دقیقه",
    وضعیت: "در انتظار تأیید", "مبلغ نهایی": "750.00 افغانی",
  });
  expect(fields["پایان (وقت کابل)"]).toContain("۲۱:۳۰");
  expect(JSON.stringify(fields)).not.toMatch(/PRIVATE|\+93700000000/);
  expect(Object.fromEntries(reservationFields({ ...booking, final_price: null }))["مبلغ نهایی"]).toBe("ثبت نشده");
});
