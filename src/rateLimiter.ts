import { systemClock, type Clock } from "./clock.js";

export interface RateLimiterOptions {
  /** Largest burst a single key may take. */
  capacity: number;
  /** Tokens added to each bucket per second. */
  refillPerSecond: number;
  clock?: Clock;
}

interface Bucket {
  tokens: number;
  updatedAt: number;
}

export class RateLimiter {
  private readonly capacity: number;
  private readonly refillPerMs: number;
  private readonly clock: Clock;
  private readonly buckets = new Map<string, Bucket>();

  constructor(options: RateLimiterOptions) {
    if (options.capacity <= 0) {
      throw new RangeError("capacity must be positive");
    }
    if (options.refillPerSecond <= 0) {
      throw new RangeError("refillPerSecond must be positive");
    }
    this.capacity = options.capacity;
    this.refillPerMs = options.refillPerSecond / 1000;
    this.clock = options.clock ?? systemClock;
  }

  tryAcquire(key: string, cost = 1): boolean {
    this.checkCost(cost);
    const bucket = this.refill(key);
    if (bucket.tokens < cost) return false;
    bucket.tokens -= cost;
    return true;
  }

  /** Milliseconds until a request of this cost would be allowed. */
  retryAfterMs(key: string, cost = 1): number {
    this.checkCost(cost);
    const bucket = this.refill(key);
    if (bucket.tokens >= cost) return 0;
    return Math.ceil((cost - bucket.tokens) / this.refillPerMs);
  }

  /**
   * Waits until a request of this cost is allowed, then takes its tokens.
   * Rejects when the wait would be longer than maxWaitMs.
   */
  async acquire(key: string, cost = 1, maxWaitMs = Infinity): Promise<void> {
    const deadline = this.clock.now() + maxWaitMs;
    // Another caller may take the tokens while this one waits, so ask again after every wait.
    while (!this.tryAcquire(key, cost)) {
      // The clock may have moved since the check above, so never wait or refuse with 0 ms.
      const waitMs = Math.max(1, this.retryAfterMs(key, cost));
      if (this.clock.now() + waitMs > deadline) {
        throw new Error(`rate limited for ${waitMs} ms`);
      }
      await new Promise<void>((resolve) => {
        this.clock.setTimer(resolve, waitMs);
      });
    }
  }

  /** Drops buckets that have refilled completely. Returns how many were dropped. */
  prune(): number {
    let dropped = 0;
    for (const key of [...this.buckets.keys()]) {
      if (this.refill(key).tokens >= this.capacity) {
        this.buckets.delete(key);
        dropped += 1;
      }
    }
    return dropped;
  }

  get trackedKeys(): number {
    return this.buckets.size;
  }

  private checkCost(cost: number): void {
    if (cost <= 0 || cost > this.capacity) {
      throw new RangeError("cost must be above 0 and no larger than capacity");
    }
  }

  private refill(key: string): Bucket {
    const now = this.clock.now();
    let bucket = this.buckets.get(key);
    if (bucket === undefined) {
      bucket = { tokens: this.capacity, updatedAt: now };
      this.buckets.set(key, bucket);
      return bucket;
    }
    const elapsed = Math.max(0, now - bucket.updatedAt);
    bucket.tokens = Math.min(this.capacity, bucket.tokens + elapsed * this.refillPerMs);
    bucket.updatedAt = now;
    return bucket;
  }
}
