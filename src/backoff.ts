export type Jitter = "none" | "full" | "equal";

export interface BackoffOptions {
  baseMs: number;
  maxMs: number;
  factor: number;
  jitter: Jitter;
  /** Returns a number in [0, 1). Replaceable so that tests can pin it. */
  random: () => number;
}

export const defaultBackoff: BackoffOptions = {
  baseMs: 100,
  maxMs: 30_000,
  factor: 2,
  jitter: "full",
  random: Math.random,
};

export function resolveBackoff(overrides: Partial<BackoffOptions> = {}): BackoffOptions {
  const options = { ...defaultBackoff, ...overrides };
  if (options.baseMs < 0) {
    throw new RangeError("baseMs must not be negative");
  }
  if (options.maxMs < options.baseMs) {
    throw new RangeError("maxMs must be at least baseMs");
  }
  if (options.factor < 1) {
    throw new RangeError("factor must be at least 1");
  }
  return options;
}

/** Delay before the retry that follows the given failed attempt (1 is the first). */
export function backoffDelay(attempt: number, options: BackoffOptions = defaultBackoff): number {
  if (!Number.isInteger(attempt) || attempt < 1) {
    throw new RangeError("attempt must be a positive integer");
  }
  const raw = options.baseMs * options.factor ** (attempt - 1);
  const capped = Math.min(raw, options.maxMs);
  switch (options.jitter) {
    case "none":
      return capped;
    case "full":
      return Math.floor(options.random() * capped);
    case "equal": {
      const half = capped / 2;
      return Math.floor(half + options.random() * half);
    }
  }
}

/** The longest a caller can wait in total across the given number of retries, without jitter. */
export function totalDelayMs(retries: number, options: BackoffOptions = defaultBackoff): number {
  let total = 0;
  for (let attempt = 1; attempt <= retries + 1; attempt += 1) {
    total += backoffDelay(attempt, { ...options, jitter: "none" });
  }
  return total;
}
