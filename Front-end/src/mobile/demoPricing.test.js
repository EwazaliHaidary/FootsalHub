// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { demoAdapter } from "./demoAdapter";

const date = "2027-01-12";
const nextDate = "2027-01-13";
const phone = "0791234567";
const available = async (day) => (await demoAdapter({
  method: "get", url: "/bookings/availability/", params: { court_id: 1, date: day },
})).data.slots;
const at = (slots, time) => slots.find(({ start_at }) => start_at.slice(11, 16) === time);

beforeEach(() => vi.useFakeTimers({ toFake: ["Date"] }).setSystemTime(new Date("2027-01-10T08:00:00+04:30")));
afterEach(() => vi.useRealTimers());

describe("offline sample rates and Kabul calendar", () => {
  it("shows the real 90-minute grid and rates for the example hours", async () => {
    const slots = await available(date);
    expect(slots.map(({ start_at }) => start_at.slice(11, 16))).toEqual([
      "00:00", "06:00", "07:30", "09:00", "10:30", "12:00", "13:30",
      "15:00", "16:30", "18:00", "19:30", "21:00", "22:30",
    ]);
    expect(at(slots, "06:00").price).toBe("500.00");
    expect(at(slots, "13:30").price).toBe("500.00");
    expect(at(slots, "15:00").price).toBe("700.00");
    expect(at(slots, "22:30").price).toBe("700.00");
    const midnight = at(await available(nextDate), "00:00");
    expect(midnight).toMatchObject({
      start_at: `${nextDate}T00:00:00+04:30`,
      end_at: new Date(`${nextDate}T01:30:00+04:30`).toISOString(),
      price: "700.00",
    });
    for (const slot of slots) {
      expect(new Date(slot.end_at) - new Date(slot.start_at)).toBe(90 * 60_000);
    }
    for (let i = 1; i < slots.length; i++) {
      expect(Date.parse(slots[i].start_at)).toBeGreaterThanOrEqual(Date.parse(slots[i - 1].end_at));
    }
  });

  it("saves the displayed rate and keeps each booking on its Kabul date", async () => {
    await demoAdapter({ method: "post", url: "/auth/register/", data: {
      first_name: "نام", last_name: "آزمایشی", phone_number: phone,
      password: "Fictional-fixture-01", password_confirm: "Fictional-fixture-01",
    } });

    for (const [day, time, price] of [
      [date, "13:30", "500.00"], [date, "15:00", "700.00"], [nextDate, "00:00", "700.00"],
    ]) {
      const slot = at(await available(day), time);
      expect(slot).toMatchObject({ status: "available", price });
      const { data: saved } = await demoAdapter({ method: "post", url: "/bookings/", data: {
        court_id: 1, start_at: slot.start_at, customer_phone: phone, customer_name: "کاربر آزمایشی",
      } });
      expect(saved).toMatchObject({
        agreed_price: price, start_at: slot.start_at, end_at: slot.end_at, duration_minutes: 90,
      });
      const { data: detail } = await demoAdapter({ method: "get", url: `/bookings/${saved.id}/` });
      expect(detail.agreed_price).toBe(price);
      expect(at(await available(day), time).status).toBe("reserved");
    }
    const { data: history } = await demoAdapter({ method: "get", url: "/bookings/" });
    expect(history.results.map(({ agreed_price }) => agreed_price)).toEqual(["700.00", "700.00", "500.00"]);
  });
});
