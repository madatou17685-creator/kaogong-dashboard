import test from "node:test";
import assert from "node:assert/strict";
import { prefersReducedMotion, scrollIntoViewSafe } from "./motion.ts";

interface WindowLike {
  matchMedia?: (query: string) => { matches: boolean };
}

function withWindow<T>(value: WindowLike | undefined, run: () => T): T {
  const globalRecord = globalThis as unknown as { window?: WindowLike };
  const previous = globalRecord.window;
  if (value === undefined) delete globalRecord.window;
  else globalRecord.window = value;
  try {
    return run();
  } finally {
    if (previous === undefined) delete globalRecord.window;
    else globalRecord.window = previous;
  }
}

test("motion: 无 window 时按不减少处理", () => {
  withWindow(undefined, () => {
    assert.equal(prefersReducedMotion(), false);
  });
});

test("motion: matchMedia 命中 reduce 时用 auto", () => {
  withWindow(
    { matchMedia: () => ({ matches: true }) },
    () => {
      assert.equal(prefersReducedMotion(), true);
      const calls: ScrollIntoViewOptions[] = [];
      const el = {
        scrollIntoView: (options: ScrollIntoViewOptions) => calls.push(options),
      } as unknown as Element;
      scrollIntoViewSafe(el, { block: "center" });
      assert.equal(calls[0]?.behavior, "auto");
      assert.equal(calls[0]?.block, "center");
    },
  );
});

test("motion: 未命中 reduce 时保持 smooth", () => {
  withWindow(
    { matchMedia: () => ({ matches: false }) },
    () => {
      const calls: ScrollIntoViewOptions[] = [];
      const el = {
        scrollIntoView: (options: ScrollIntoViewOptions) => calls.push(options),
      } as unknown as Element;
      scrollIntoViewSafe(el, { block: "start" });
      assert.equal(calls[0]?.behavior, "smooth");
    },
  );
});
