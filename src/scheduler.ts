import { systemClock, type Clock, type TimerHandle } from "./clock.js";

export type Task = () => void | Promise<void>;

export interface SchedulerOptions {
  clock?: Clock;
  onError?: (name: string, error: unknown) => void;
}

interface Entry {
  task: Task;
  dueAt: number;
  intervalMs?: number;
}

export class Scheduler {
  private readonly clock: Clock;
  private readonly onError: (name: string, error: unknown) => void;
  private readonly timers = new Map<string, TimerHandle>();
  private readonly entries = new Map<string, Entry>();
  private readonly paused = new Map<string, Entry & { leftMs: number }>();

  constructor(options: SchedulerOptions = {}) {
    this.clock = options.clock ?? systemClock;
    this.onError = options.onError ?? (() => {});
  }

  /** Runs a task once. Reusing a name replaces the earlier task. */
  once(name: string, delayMs: number, task: Task): void {
    this.cancel(name);
    const handle = this.clock.setTimer(() => {
      this.timers.delete(name);
      this.entries.delete(name);
      this.run(name, task);
    }, delayMs);
    this.timers.set(name, handle);
    this.entries.set(name, { task, dueAt: this.clock.now() + delayMs });
  }

  /** Runs a task repeatedly. The first run happens after one full interval. */
  every(name: string, intervalMs: number, task: Task): void {
    if (intervalMs <= 0) {
      throw new RangeError("intervalMs must be positive");
    }
    this.cancel(name);
    const arm = (): void => {
      const handle = this.clock.setTimer(() => {
        // Arm the next run first, so that the task can cancel itself.
        arm();
        this.run(name, task);
      }, intervalMs);
      this.timers.set(name, handle);
      this.entries.set(name, { task, dueAt: this.clock.now() + intervalMs, intervalMs });
    };
    arm();
  }

  /** Holds a task and remembers how long it still had to wait. */
  pause(name: string): boolean {
    const entry = this.entries.get(name);
    if (entry === undefined) return false;
    const leftMs = Math.max(0, entry.dueAt - this.clock.now());
    this.cancel(name);
    this.paused.set(name, { ...entry, leftMs });
    return true;
  }

  /** Lets a held task go on after the time it still had to wait. */
  resume(name: string): boolean {
    const held = this.paused.get(name);
    if (held === undefined) return false;
    this.paused.delete(name);
    const { task, intervalMs, leftMs } = held;
    if (intervalMs === undefined) {
      this.once(name, leftMs, task);
    } else {
      this.once(name, leftMs, () => {
        this.every(name, intervalMs, task);
        return task();
      });
    }
    return true;
  }

  /** Drops a task, also one that is held. */
  cancel(name: string): boolean {
    const wasHeld = this.paused.delete(name);
    const handle = this.timers.get(name);
    if (handle === undefined) return wasHeld;
    this.clock.clearTimer(handle);
    this.timers.delete(name);
    this.entries.delete(name);
    return true;
  }

  /** Drops every task, also those that are held. */
  stop(): void {
    for (const name of [...this.timers.keys(), ...this.paused.keys()]) {
      this.cancel(name);
    }
  }

  /** The names of the tasks that have a running timer, in order. */
  get scheduled(): string[] {
    return [...this.timers.keys()].sort();
  }

  private run(name: string, task: Task): void {
    try {
      const result = task();
      if (result instanceof Promise) {
        result.catch((error: unknown) => this.onError(name, error));
      }
    } catch (error) {
      this.onError(name, error);
    }
  }
}
