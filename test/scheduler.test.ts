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

test("a held task waits only the time it had left", () => {
  const clock = new ManualClock();
  const scheduler = new Scheduler({ clock });
  const log: number[] = [];
  scheduler.once("report", 20, () => void log.push(clock.now()));
  clock.advance(5);
  assert.ok(scheduler.pause("report"));
  clock.advance(100);
  assert.deepEqual(log, []);
  assert.ok(scheduler.resume("report"));
  clock.advance(15);
  assert.deepEqual(log, [120]);
  assert.equal(scheduler.resume("report"), false);
});

test("a held repeating task keeps repeating", () => {
  const clock = new ManualClock();
  const scheduler = new Scheduler({ clock });
  const log: number[] = [];
  scheduler.every("tick", 10, () => void log.push(clock.now()));
  clock.advance(4);
  scheduler.pause("tick");
  scheduler.resume("tick");
  clock.advance(26);
  assert.deepEqual(log, [10, 20, 30]);
});

test("holding or resuming an unknown task changes nothing", () => {
  const scheduler = new Scheduler({ clock: new ManualClock() });
  assert.equal(scheduler.pause("missing"), false);
  assert.equal(scheduler.resume("missing"), false);
  assert.deepEqual(scheduler.scheduled, []);
});

test("a cancelled or replaced task does not come back", () => {
  const clock = new ManualClock();
  const scheduler = new Scheduler({ clock });
  const log: string[] = [];
  scheduler.once("report", 20, () => void log.push("old"));
  scheduler.pause("report");
  assert.ok(scheduler.cancel("report"));
  assert.equal(scheduler.resume("report"), false);
  scheduler.once("report", 20, () => void log.push("old"));
  scheduler.pause("report");
  scheduler.once("report", 5, () => void log.push("new"));
  assert.equal(scheduler.resume("report"), false);
  clock.advance(50);
  assert.deepEqual(log, ["new"]);
});

test("stop drops the held tasks too", () => {
  const clock = new ManualClock();
  const scheduler = new Scheduler({ clock });
  const log: number[] = [];
  scheduler.every("tick", 10, () => void log.push(clock.now()));
  scheduler.pause("tick");
  scheduler.stop();
  assert.equal(scheduler.resume("tick"), false);
  clock.advance(50);
  assert.deepEqual(log, []);
});
