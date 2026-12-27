export type TimerHandle = unknown;

export interface Clock {
  now(): number;
  setTimer(fn: () => void, delayMs: number): TimerHandle;
  clearTimer(handle: TimerHandle): void;
}

export const systemClock: Clock = {
  now: () => Date.now(),
  setTimer: (fn, delayMs) => setTimeout(fn, delayMs),
  clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

interface PendingTimer {
  dueAt: number;
  fn: () => void;
}

/** A clock that only moves when told to, so that tests stay deterministic. */
export class ManualClock implements Clock {
  private current: number;
  private nextId = 1;
  private readonly timers = new Map<number, PendingTimer>();

  constructor(start = 0) {
    this.current = start;
  }

  now(): number {
    return this.current;
  }

  setTimer(fn: () => void, delayMs: number): TimerHandle {
    const id = this.nextId++;
    this.timers.set(id, { dueAt: this.current + Math.max(0, delayMs), fn });
    return id;
  }

  clearTimer(handle: TimerHandle): void {
    this.timers.delete(handle as number);
  }

  /** Moves time forward and fires every timer that falls due, earliest first. */
  advance(ms: number): void {
    if (ms < 0) {
      throw new RangeError("cannot move time backwards");
    }
    const target = this.current + ms;
    for (;;) {
      const next = this.earliest(target);
      if (next === undefined) break;
      const [id, timer] = next;
      this.timers.delete(id);
      this.current = timer.dueAt;
      timer.fn();
    }
    this.current = target;
  }

  /** How many timers are still waiting to fire. */
  get pendingTimers(): number {
    return this.timers.size;
  }

  private earliest(limit: number): [number, PendingTimer] | undefined {
    let best: [number, PendingTimer] | undefined;
    for (const entry of this.timers) {
      if (entry[1].dueAt > limit) continue;
      if (best === undefined || entry[1].dueAt < best[1].dueAt) {
        best = entry;
      }
    }
    return best;
  }
}
