import { expect, test } from "vitest";
import { prepareFinanceSubmission } from "./financeSubmission";

test("an unchanged financial submission preserves its ID after a lost response", () => {
  const draft = { booking_id: "12", amount: "300.00", method: "cash" };
  const first = prepareFinanceSubmission(null, 1, draft);
  expect(first.request_id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  expect(prepareFinanceSubmission(first, 1, { ...draft })).toBe(first);
  expect(prepareFinanceSubmission(first, 2, draft).request_id).not.toBe(first.request_id);
  expect(prepareFinanceSubmission(first, 1, { ...draft, amount: "400.00" }).request_id).not.toBe(first.request_id);
  expect(prepareFinanceSubmission(null, 1, draft).request_id).not.toBe(first.request_id);
});
