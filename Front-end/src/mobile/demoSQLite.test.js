import { webcrypto } from "node:crypto";
import { afterEach, expect, test, vi } from "vitest";

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

test("bundled offline demo restores account and bookings after process reload, and never confirms failed writes", async () => {
  vi.stubGlobal("crypto", webcrypto);
  vi.stubGlobal("location", { origin: "https://footsalhub-demo.invalid", pathname: "/__fh_app/index.html" });
  let snapshot = { revision: 0, state: null };
  let writable = true;
  const prompt = vi.fn((cmd, body) => {
    if (cmd === "fh-demo-sqlite-read-v1") return JSON.stringify(snapshot);
    expect(cmd).toBe("fh-demo-sqlite-write-v1");
    const request = JSON.parse(body);
    if (request.revision !== snapshot.revision || !writable) return null;
    snapshot = { revision: snapshot.revision + 1, state: request.state };
    return String(snapshot.revision);
  });
  vi.stubGlobal("prompt", prompt);

  const boot = async () => {
    vi.resetModules();
    const { demoAdapter, hasDemoAccount } = await import("./demoAdapter");
    return { hasDemoAccount, call: async (url, opts = {}) => (await demoAdapter({ url, method: "get", ...opts })).data };
  };
  const account = { first_name: "آزمایش", last_name: "نمونه", phone_number: "0791234567",
    password: "Fixture-Not-Real123", password_confirm: "Fixture-Not-Real123" };
  const reservation = { court_id: 1, start_at: "2100-02-03T15:00:00+04:30", customer_name: "مشتری تست",
    customer_phone: account.phone_number };
  const app = await boot();
  expect(app.hasDemoAccount()).toBe(false);
  await app.call("/auth/register/", { method: "post", data: account });
  writable = false;
  await expect(app.call("/bookings/", { method: "post", data: reservation })).rejects.toMatchObject({response: {status: 503}});
  expect((await app.call("/bookings/")).count).toBe(0);
  writable = true;
  const booked = await app.call("/bookings/", { method: "post", data: reservation });
  expect(booked).toMatchObject({reference: "DEMO-0001", agreed_price: "800.00"});
  expect(JSON.stringify(snapshot)).not.toContain(account.password);
  expect(JSON.stringify(snapshot)).not.toContain(reservation.customer_name);

  const reopened = await boot();
  expect(reopened.hasDemoAccount()).toBe(true);
  await expect(reopened.call("/bookings/")).rejects.toMatchObject({response: {status: 401}});
  const creds = { identifier: account.phone_number, password: account.password };
  await expect(reopened.call("/auth/login/", { method: "post", data: {...creds, password:"incorrect"} }))
    .rejects.toMatchObject({response: {status: 400}});
  await reopened.call("/auth/login/", { method: "post", data: creds });
  expect((await reopened.call("/bookings/")).results).toEqual([booked]);
  await reopened.call("/bookings/1/status/", { method: "patch", data: {status:"cancelled"} });
  const next = await boot();
  await next.call("/auth/login/", { method: "post", data: creds });
  expect((await next.call("/bookings/")).results[0].status).toBe("cancelled");
});
