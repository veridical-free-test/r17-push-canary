import assert from "node:assert/strict";
import { test } from "node:test";
import { backoffDelay, resolveBackoff } from "../src/index.js";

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
