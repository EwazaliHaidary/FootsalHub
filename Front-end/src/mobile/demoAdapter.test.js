import { webcrypto } from "node:crypto";
import { afterEach, expect, test, vi } from "vitest";
import { demoAdapter } from "./demoAdapter";

afterEach(() => vi.unstubAllGlobals());

test("demo gates private records, validates a test account and confirms the selected time-band price", async () => {
  vi.stubGlobal("crypto", webcrypto);
  const query = async (url, extra = {}) => (await demoAdapter({ method: "get", url, ...extra })).data;
  const post = (url, data) => query(url, { method: "post", data });
  const account = { first_name: "مشتری", last_name: "آزمایشی", phone_number: "۰۷۹۱۲۳۴۵۶۷",
    password: "Fixture-Only-Pass1", password_confirm: "Fixture-Only-Pass1" };
  await expect(query("/bookings/")).rejects.toMatchObject({response: { status: 401 }});
  await expect(post("/auth/register/", {...account, phone_number: "1234"})).rejects.toMatchObject({response: { status: 400 }});
  expect((await post("/auth/register/", account)).user.phone_number).toBe("+93791234567");
  expect(JSON.stringify(await query("/auth/me/"))).not.toContain(account.password);

  const venues = await query("/venues/", { params: { province: "کابل" } });
  expect(venues).toHaveLength(1);
  const params = { court_id: venues[0].courts[0].id, date: "2100-02-03" };
  const { slots } = await query("/bookings/availability/", { params });
  const morning = slots.find((slot) => slot.start_at.includes("T06:00:00"));
  expect(morning.price).toBe("500.00");
  expect(slots.find((slot) => slot.start_at.includes("T15:00:00")).price).toBe("700.00");
  const reservation = { court_id: params.court_id, start_at: morning.start_at, customer_name: "do not retain",
    customer_phone: "0791234568" };
  await expect(post("/bookings/", {...reservation, customer_phone: "1234"})).rejects.toMatchObject({response: { status: 400 }});
  const response = await post("/bookings/", reservation);
  expect(response).toMatchObject({status: "confirmed", reference: "DEMO-0001", agreed_price: "500.00"});
  expect(JSON.stringify(await query("/bookings/"))).not.toContain("do not retain");
  expect((await query("/bookings/availability/", { params })).slots.find((slot) => slot.start_at === morning.start_at).status).toBe("reserved");
  await expect(post("/bookings/", reservation)).rejects.toMatchObject({response: { status: 409 }});

  await post("/auth/logout/");
  await expect(query("/bookings/")).rejects.toMatchObject({response: { status: 401 }});
  await expect(post("/auth/login/", { identifier: account.phone_number, password: "bad-password" })).rejects.toMatchObject({response: { status: 400 }});
  await post("/auth/login/", { identifier: account.phone_number, password: account.password });
  expect((await query("/bookings/")).count).toBe(1);
});
