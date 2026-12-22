import { systemClock, type Clock, type TimerHandle } from "./clock.js";

export type Task = () => void | Promise<void>;

export interface SchedulerOptions {
  clock?: Clock;
  onError?: (name: string, error: unknown) => void;
}

export class Scheduler {
  private readonly clock: Clock;
  private readonly onError: (name: string, error: unknown) => void;
  private readonly timers = new Map<string, TimerHandle>();

  constructor(options: SchedulerOptions = {}) {
    this.clock = options.clock ?? systemClock;
    this.onError = options.onError ?? (() => {});
  }

  /** Runs a task once. Reusing a name replaces the earlier task. */
  once(name: string, delayMs: number, task: Task): void {
    this.cancel(name);
    const handle = this.clock.setTimer(() => {
      this.timers.delete(name);
      this.run(name, task);
    }, delayMs);
    this.timers.set(name, handle);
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
    };
    arm();
  }

  cancel(name: string): boolean {
    const handle = this.timers.get(name);
    if (handle === undefined) return false;
    this.clock.clearTimer(handle);
    this.timers.delete(name);
    return true;
  }

  stop(): void {
    for (const name of [...this.timers.keys()]) {
      this.cancel(name);
    }
  }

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
