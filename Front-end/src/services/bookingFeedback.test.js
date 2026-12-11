import assert from "node:assert/strict";
import { test } from "vitest";
import {
  bookingErrorMessage,
  bookingNeedsAvailabilityRefresh,
} from "./bookingFeedback.js";

const apiError = (status, error) => ({ response: { status, data: { error } } });

test("a stale slot displays the API's specific message and refreshes availability", () => {
  const error = apiError(400, {
    code: "validation_error",
    message: "Please correct the highlighted fields.",
    fields: { start_at: ["This slot is no longer available."] },
  });
  assert.equal(bookingErrorMessage(error), "This slot is no longer available.");
  assert.equal(bookingNeedsAvailabilityRefresh(error), true);
});

test("other validation failures don't invalidate availability", () => {
  const error = apiError(400, { code: "validation_error", fields: { court_id: ["Invalid court."] } });
  assert.match(bookingErrorMessage(error), /Check your court/);
  assert.equal(bookingNeedsAvailabilityRefresh(error), false);
});

test("network failures keep the selection and show retry guidance", () => {
  const error = new Error("Network error");
  assert.match(bookingErrorMessage(error), /try again/);
  assert.equal(bookingNeedsAvailabilityRefresh(error), false);
});
