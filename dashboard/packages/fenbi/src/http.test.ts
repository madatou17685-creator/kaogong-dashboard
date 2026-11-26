import test from "node:test";
import assert from "node:assert/strict";
import { createSerialRateLimiter } from "./http.ts";

test("createSerialRateLimiter enforces gapMs from prior completion to next start", async () => {
  const enqueue = createSerialRateLimiter(150);
  let firstEnd = 0;
  let secondStart = 0;

  await Promise.all([
    enqueue(async () => {
      await new Promise((r) => setTimeout(r, 60));
      firstEnd = Date.now();
    }),
    enqueue(async () => {
      secondStart = Date.now();
    }),
  ]);

  assert.ok(firstEnd > 0 && secondStart > 0);
  assert.ok(
    secondStart - firstEnd >= 135,
    `expected completion-to-start gap >= 135ms, got ${secondStart - firstEnd}ms`,
  );
});

test("createSerialRateLimiter still spaces subsequent call after failure", async () => {
  const enqueue = createSerialRateLimiter(150);
  let firstEnd = 0;
  let secondStart = 0;

  const p1 = enqueue(async () => {
    await new Promise((r) => setTimeout(r, 40));
    firstEnd = Date.now();
    throw new Error("boom");
  }).catch(() => undefined);

  const p2 = enqueue(async () => {
    secondStart = Date.now();
  });

  await Promise.all([p1, p2]);
  assert.ok(
    secondStart - firstEnd >= 135,
    `expected completion-to-start gap >= 135ms after failure, got ${secondStart - firstEnd}ms`,
  );
});
