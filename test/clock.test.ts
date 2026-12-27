import assert from "node:assert/strict";
import { test } from "node:test";
import { ManualClock } from "../src/index.js";

test("pendingTimers counts timers that have not fired or been cleared", () => {
  const clock = new ManualClock();
  clock.setTimer(() => {}, 10);
  const second = clock.setTimer(() => {}, 20);
  assert.equal(clock.pendingTimers, 2);
  clock.advance(10);
  assert.equal(clock.pendingTimers, 1);
  clock.clearTimer(second);
  assert.equal(clock.pendingTimers, 0);
});
