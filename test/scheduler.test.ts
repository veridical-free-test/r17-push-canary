import assert from "node:assert/strict";
import { test } from "node:test";
import { ManualClock, Scheduler } from "../src/index.js";

test("runs one-off and repeating tasks", () => {
  const clock = new ManualClock();
  const scheduler = new Scheduler({ clock });
  const log: string[] = [];
  scheduler.once("first", 15, () => void log.push("once"));
  scheduler.every("tick", 10, () => void log.push("tick"));
  clock.advance(30);
  assert.deepEqual(log, ["tick", "once", "tick", "tick"]);
  assert.deepEqual(scheduler.scheduled, ["tick"]);
  scheduler.stop();
  assert.deepEqual(scheduler.scheduled, []);
});

test("reports errors and keeps the schedule", () => {
  const clock = new ManualClock();
  const failures: string[] = [];
  const scheduler = new Scheduler({ clock, onError: (name) => void failures.push(name) });
  scheduler.every("broken", 5, () => {
    throw new Error("broken");
  });
  clock.advance(10);
  assert.deepEqual(failures, ["broken", "broken"]);
  assert.ok(scheduler.cancel("broken"));
});
