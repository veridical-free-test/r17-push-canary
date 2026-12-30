# r17-push-canary

This repository is a test fixture for Veridical.dev's review of pushes. It exists
so that pushes to an open pull request have some ordinary code to change. It is
not a product and it is not meant to be used anywhere else.

## What is in here

A small TypeScript library with no runtime dependencies:

- `src/clock.ts`: a clock interface, the system clock and a manual clock for tests
- `src/backoff.ts`: exponential backoff with jitter
- `src/queue.ts`: an in-memory job queue with retries
- `src/rateLimiter.ts`: a token bucket rate limiter, one bucket per key
- `src/scheduler.ts`: one-off and repeating tasks
- `src/index.ts`: the public exports

`types/node-test.d.ts` declares the few Node test APIs that the tests use, so that
TypeScript is the only development dependency.

## Commands

    npm install
    npm run build
    npm test

Run `npm test` before you open a pull request.
