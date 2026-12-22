import assert from "node:assert/strict";
import { test } from "node:test";
import { ManualClock, RateLimiter } from "../src/index.js";

test("limits each key separately and refills over time", () => {
  const clock = new ManualClock();
  const limiter = new RateLimiter({ capacity: 2, refillPerSecond: 1, clock });
  assert.ok(limiter.tryAcquire("x"));
  assert.ok(limiter.tryAcquire("x"));
  assert.equal(limiter.tryAcquire("x"), false);
  assert.ok(limiter.tryAcquire("y"));
  assert.equal(limiter.retryAfterMs("x"), 1000);
  clock.advance(1000);
  assert.ok(limiter.tryAcquire("x"));
});

test("prune drops only full buckets", () => {
  const clock = new ManualClock();
  const limiter = new RateLimiter({ capacity: 5, refillPerSecond: 1, clock });
  limiter.tryAcquire("small", 1);
  limiter.tryAcquire("big", 5);
  clock.advance(1000);
  assert.equal(limiter.prune(), 1);
  assert.equal(limiter.trackedKeys, 1);
});
