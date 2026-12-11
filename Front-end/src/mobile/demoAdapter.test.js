import { expect, test } from "vitest";
import { demoAdapter } from "./demoAdapter";

test("demo uses only sample records, confirms a selected slot and lists it", async () => {
  const query = async (url, extra = {}) => (await demoAdapter({ method: "get", url, ...extra })).data;
  const venues = await query("/venues/", { params: { province: "کابل" } });
  expect(venues).toHaveLength(1);
  const params = { court_id: venues[0].courts[0].id, date: "2100-02-03" };
  const { slots } = await query("/bookings/availability/", { params });
  const response = await query("/bookings/", {
    method: "post", data: { court_id: params.court_id, start_at: slots[0].start_at, customer_name: "do not retain" },
  });
  expect(response).toMatchObject({status: "confirmed", reference: "DEMO-0001"});
  expect(JSON.stringify(await query("/bookings/"))).not.toContain("do not retain");
  expect((await query("/bookings/availability/", { params })).slots[0].status).toBe("reserved");
  await expect(query("/bookings/", { method: "post", data: {court_id: params.court_id, start_at: slots[0].start_at} })).rejects.toMatchObject({response: { status: 409 }});
});
