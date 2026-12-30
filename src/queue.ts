import { backoffDelay, resolveBackoff, type BackoffOptions } from "./backoff.js";
import { systemClock, type Clock } from "./clock.js";

export interface Job<T> {
  readonly id: number;
  readonly payload: T;
  attempts: number;
  readyAt: number;
  lastError?: string;
}

export type JobHandler<T> = (payload: T, job: Readonly<Job<T>>) => void | Promise<void>;

export interface QueueOptions<T> {
  handler: JobHandler<T>;
  maxAttempts?: number;
  backoff?: Partial<BackoffOptions>;
  clock?: Clock;
}

export interface RunSummary {
  succeeded: number;
  retried: number;
  failed: number;
}

export class JobQueue<T> {
  private readonly handler: JobHandler<T>;
  private readonly maxAttempts: number;
  private readonly backoff: BackoffOptions;
  private readonly clock: Clock;
  private pending: Job<T>[] = [];
  private readonly dead: Job<T>[] = [];
  private nextId = 1;
  private running = false;

  constructor(options: QueueOptions<T>) {
    this.handler = options.handler;
    this.maxAttempts = options.maxAttempts ?? 3;
    if (!Number.isInteger(this.maxAttempts) || this.maxAttempts < 1) {
      throw new RangeError("maxAttempts must be a positive integer");
    }
    this.backoff = resolveBackoff(options.backoff);
    this.clock = options.clock ?? systemClock;
  }

  enqueue(payload: T, delayMs = 0): number {
    const id = this.nextId++;
    const readyAt = this.clock.now() + Math.max(0, delayMs);
    this.pending.push({ id, payload, attempts: 0, readyAt });
    return id;
  }

  /** Removes a job that has not started yet. */
  cancel(id: number): boolean {
    const index = this.pending.findIndex((job) => job.id === id);
    if (index === -1) return false;
    this.pending.splice(index, 1);
    return true;
  }

  /** Cancels every waiting job whose payload matches. Returns how many were cancelled. */
  cancelWhere(matches: (payload: T) => boolean): number {
    let cancelled = 0;
    for (let i = this.pending.length - 1; i >= 0; i -= 1) {
      const job = this.pending[i];
      if (job !== undefined && matches(job.payload)) {
        this.pending.splice(i, 1);
        cancelled += 1;
      }
    }
    return cancelled;
  }

  get size(): number {
    return this.pending.length;
  }

  deadLetters(): readonly Job<T>[] {
    return [...this.dead];
  }

  /** Puts a dead letter back in the queue, with a fresh set of attempts. */
  retryDead(id: number): boolean {
    const index = this.dead.findIndex((entry) => entry.id === id);
    if (index === -1) return false;
    const [job] = this.dead.splice(index, 1);
    if (job === undefined) return false;
    job.attempts = 0;
    job.lastError = undefined;
    job.readyAt = this.clock.now();
    this.pending.push(job);
    return true;
  }

  /** Runs until the queue is empty. Resolves with the totals of every run. */
  async drain(): Promise<RunSummary> {
    const total: RunSummary = { succeeded: 0, retried: 0, failed: 0 };
    while (this.pending.length > 0) {
      const summary = await this.runDue();
      total.succeeded += summary.succeeded;
      total.retried += summary.retried;
      total.failed += summary.failed;
    }
    return total;
  }

  nextReadyAt(): number | undefined {
    if (this.pending.length === 0) return undefined;
    return Math.min(...this.pending.map((job) => job.readyAt));
  }

  /**
   * Runs, one at a time, every job that is ready when the call starts.
   * A call made while another run is in progress does nothing.
   */
  async runDue(): Promise<RunSummary> {
    const summary: RunSummary = { succeeded: 0, retried: 0, failed: 0 };
    if (this.running) return summary;
    this.running = true;
    try {
      const now = this.clock.now();
      const due = this.pending
        .filter((job) => job.readyAt <= now)
        .sort((a, b) => a.readyAt - b.readyAt || a.id - b.id);
      for (const job of due) {
        // The job may have been cancelled by an earlier handler in this run.
        if (!this.cancel(job.id)) continue;
        await this.runOne(job, summary);
      }
    } finally {
      this.running = false;
    }
    return summary;
  }

  private async runOne(job: Job<T>, summary: RunSummary): Promise<void> {
    job.attempts += 1;
    try {
      await this.handler(job.payload, job);
      summary.succeeded += 1;
    } catch (error) {
      job.lastError = error instanceof Error ? error.message : String(error);
      if (job.attempts >= this.maxAttempts) {
        this.dead.push(job);
        summary.failed += 1;
        return;
      }
      job.readyAt = this.clock.now() + backoffDelay(job.attempts, this.backoff);
      this.pending.push(job);
      summary.retried += 1;
    }
  }
}
