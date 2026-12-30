import assert from "node:assert/strict";
import { test } from "node:test";
import { JobQueue, ManualClock } from "../src/index.js";

test("runs ready jobs in order and leaves delayed ones", async () => {
  const clock = new ManualClock();
  const seen: string[] = [];
  const queue = new JobQueue<string>({ clock, handler: (value) => void seen.push(value) });
  queue.enqueue("a");
  queue.enqueue("later", 1000);
  queue.enqueue("b");
  await queue.runDue();
  assert.deepEqual(seen, ["a", "b"]);
  assert.equal(queue.size, 1);
});

test("retries with backoff, then keeps the job as a dead letter", async () => {
  const clock = new ManualClock();
  const queue = new JobQueue<number>({
    clock,
    maxAttempts: 2,
    backoff: { baseMs: 50, jitter: "none" },
    handler: () => {
      throw new Error("nope");
    },
  });
  queue.enqueue(1);
  assert.deepEqual(await queue.runDue(), { succeeded: 0, retried: 1, failed: 0 });
  assert.equal(queue.nextReadyAt(), 50);
  clock.advance(50);
  assert.deepEqual(await queue.runDue(), { succeeded: 0, retried: 0, failed: 1 });
  assert.equal(queue.deadLetters()[0]?.lastError, "nope");
});

test("a cancelled job does not run", async () => {
  let runs = 0;
  const queue = new JobQueue<null>({ clock: new ManualClock(), handler: () => void runs++ });
  const id = queue.enqueue(null);
  assert.ok(queue.cancel(id));
  await queue.runDue();
  assert.equal(runs, 0);
});

test("puts a dead letter back in the queue", async () => {
  const clock = new ManualClock();
  let broken = true;
  const queue = new JobQueue<string>({
    clock,
    maxAttempts: 1,
    handler: () => {
      if (broken) throw new Error("nope");
    },
  });
  const id = queue.enqueue("a");
  await queue.runDue();
  assert.equal(queue.deadLetters().length, 1);
  broken = false;
  assert.equal(queue.retryDead(id), true);
  assert.deepEqual(await queue.drain(), { succeeded: 1, retried: 0, failed: 0 });
  assert.equal(queue.size, 0);
});
