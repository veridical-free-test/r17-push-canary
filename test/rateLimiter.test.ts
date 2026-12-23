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

test("acquire waits for the refill and refuses a wait that is too long", async () => {
  const clock = new ManualClock();
  const limiter = new RateLimiter({ capacity: 2, refillPerSecond: 1, clock });
  await limiter.acquire("x", 2);
  await assert.rejects(limiter.acquire("x", 2, 1000), /rate limited for 2000 ms/);
  const waiting = limiter.acquire("x", 1);
  clock.advance(1000);
  await waiting;
  assert.equal(limiter.tryAcquire("x"), false);
});

test("two waiters for one key get one token each, one after the other", async () => {
  const clock = new ManualClock();
  const limiter = new RateLimiter({ capacity: 1, refillPerSecond: 1, clock });
  await limiter.acquire("x");
  let done = 0;
  const first = limiter.acquire("x").then(() => (done += 1));
  const second = limiter.acquire("x").then(() => (done += 1));
  clock.advance(1000);
  await first;
  assert.equal(done, 1);
  clock.advance(1000);
  await second;
  assert.equal(done, 2);
});
