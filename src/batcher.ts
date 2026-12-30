import { systemClock, type Clock } from "./clock.js";

export interface BatcherOptions<T> {
  maxItems: number;
  maxWaitMs: number;
  onBatch: (items: readonly T[]) => void | Promise<void>;
  clock?: Clock;
}

/** Collects items and hands them on in batches: when a batch is full, or when its oldest item has waited long enough. */
export class Batcher<T> {
  private items: T[] = [];
  private firstAt: number | undefined;
  private readonly clock: Clock;

  constructor(private readonly options: BatcherOptions<T>) {
    if (!Number.isInteger(options.maxItems) || options.maxItems < 1) {
      throw new RangeError("maxItems must be a positive integer");
    }
    this.clock = options.clock ?? systemClock;
  }

  get size(): number {
    return this.items.length;
  }

  /** Adds one item. Sends the batch when it is full. */
  async add(item: T): Promise<void> {
    if (this.items.length >= this.options.maxItems) {
      await this.flush();
      return;
    }
    if (this.items.length === 0) this.firstAt = this.clock.now();
    this.items.push(item);
  }

  /** True when the oldest item has waited for maxWaitMs or longer. */
  isDue(): boolean {
    if (this.firstAt === undefined) return false;
    return this.clock.now() - this.firstAt >= this.options.maxWaitMs;
  }

  /** Sends what is waiting. Items added while the batch is being sent wait for the next one. */
  async flush(): Promise<number> {
    if (this.items.length === 0) return 0;
    const batch = this.items;
    await this.options.onBatch(batch);
    this.items = [];
    this.firstAt = undefined;
    return batch.length;
  }
}
