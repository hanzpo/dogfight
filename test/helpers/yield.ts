import { afterEach } from "vitest";

// A file of long synchronous flights never lets the worker read the runner's
// replies, and the runner's 60 s reply timer then fails a passing run on CI.
afterEach(() => new Promise<void>(resolve => setImmediate(resolve)));
