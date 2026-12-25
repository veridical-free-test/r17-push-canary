import assert from "node:assert/strict";
import { test } from "node:test";
import { backoffDelay, resolveBackoff, retryAfterDelay } from "../src/index.js";

test("delay grows by the factor and stops at the cap", () => {
  const options = resolveBackoff({ baseMs: 100, maxMs: 500, jitter: "none" });
  const delays = [1, 2, 3, 4].map((attempt) => backoffDelay(attempt, options));
  assert.deepEqual(delays, [100, 200, 400, 500]);
});

test("jitter stays inside its range", () => {
  const full = resolveBackoff({ baseMs: 100, jitter: "full", random: () => 0.5 });
  const equal = resolveBackoff({ baseMs: 100, jitter: "equal", random: () => 0.5 });
  assert.equal(backoffDelay(1, full), 50);
  assert.equal(backoffDelay(1, equal), 75);
});

test("invalid input is rejected", () => {
  assert.throws(() => backoffDelay(0), RangeError);
  assert.throws(() => resolveBackoff({ factor: 0.5 }), RangeError);
});

test("a Retry-After date sets the delay", () => {
  const now = Date.parse("Thu, 24 Dec 2026 20:00:00 GMT");
  assert.equal(retryAfterDelay("Thu, 24 Dec 2026 20:00:05 GMT", 1, now), 5_000);
  assert.equal(retryAfterDelay("Thu, 24 Dec 2026 19:00:00 GMT", 1, now), 0);
});

test("a missing Retry-After falls back to the backoff", () => {
  const options = resolveBackoff({ baseMs: 100, jitter: "none" });
  assert.equal(retryAfterDelay(undefined, 2, 0, options), 200);
});
