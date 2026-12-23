import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveBackoff, totalDelayMs } from "../src/backoff.js";

test("the total counts exactly the retries asked for", () => {
  const options = resolveBackoff({ baseMs: 100, maxMs: 500 });
  assert.equal(totalDelayMs(0, options), 0);
  assert.equal(totalDelayMs(3, options), 700);
});
