import test from "node:test";
import assert from "node:assert/strict";
import { emptyShenlunHubErrors } from "./shenlun-hub-storage.ts";
import { confirmShenlunHubErrorRecurrence } from "./shenlun-hub-storage.ts";
import {
  emptyShenlunWorkbenchState,
  type ShenlunWorkbenchState,
} from "./shenlun-method-workbench-learning.ts";
import {
  recordShenlunHubErrorCodes,
  summarizeShenlunWorkbenchErrorSync,
} from "./shenlun-error-sync.ts";

function stateWithReview(
  statuses: Record<string, "covered" | "partial" | "missed" | "unverified">,
  causes: Record<string, string>,
): ShenlunWorkbenchState {
  const state = emptyShenlunWorkbenchState(
    "jiangsu-a-2025/q1",
    "2026-11-19.2",
    1_000,
  );
  state.review.statuses = statuses;
  state.review.causes = causes;
  return state;
}

test("summarize：只统计 partial/missed 且有有效 A–H 错因的点", () => {
  const state = stateWithReview(
    { p1: "partial", p2: "missed", p3: "covered", p4: "unverified" },
    { p1: "A1", p2: "B2", p3: "C1", p4: "D1" },
  );
  const errors = emptyShenlunHubErrors();
  const summary = summarizeShenlunWorkbenchErrorSync({
    state,
    pointIds: ["p1", "p2", "p3", "p4"],
    paperId: "jiangsu-a-2025",
    questionId: "q1",
    errors,
  });
  assert.equal(summary.weakPoints, 2);
  assert.deepEqual(summary.uniqueCodes, ["A1", "B2"]);
  assert.deepEqual(summary.missingCodes, ["A1", "B2"]);
  assert.deepEqual(summary.recordedCodes, []);
  assert.deepEqual(summary.perCodePointCount, { A1: 1, B2: 1 });
});

test("summarize：忽略已退休/未知代码，并按 code 去重", () => {
  const state = stateWithReview(
    { p1: "partial", p2: "missed", p3: "missed" },
    { p1: "H2", p2: "A1", p3: "A1" },
  );
  const summary = summarizeShenlunWorkbenchErrorSync({
    state,
    pointIds: ["p1", "p2", "p3"],
    paperId: "jiangsu-a-2025",
    questionId: "q1",
    errors: emptyShenlunHubErrors(),
  });
  assert.equal(summary.weakPoints, 2);
  assert.deepEqual(summary.uniqueCodes, ["A1"]);
  assert.deepEqual(summary.perCodePointCount, { A1: 2 });
});

test("summarize：区分已收录与待同步", () => {
  const state = stateWithReview(
    { p1: "partial", p2: "missed" },
    { p1: "A1", p2: "B2" },
  );
  const errors = recordShenlunHubErrorCodes(
    emptyShenlunHubErrors(),
    "jiangsu-a-2025",
    "q1",
    ["A1"],
    1_000,
  );
  const summary = summarizeShenlunWorkbenchErrorSync({
    state,
    pointIds: ["p1", "p2"],
    paperId: "jiangsu-a-2025",
    questionId: "q1",
    errors,
  });
  assert.deepEqual(summary.recordedCodes, ["A1"]);
  assert.deepEqual(summary.missingCodes, ["B2"]);
});

test("record：只新增未收录项，不累加、不覆盖已有归因/备注", () => {
  const existing = recordShenlunHubErrorCodes(
    emptyShenlunHubErrors(),
    "jiangsu-a-2025",
    "q1",
    ["A1"],
    1_000,
  );
  const key = "jiangsu-a-2025/q1/A1";
  const before = existing.entries[key];
  assert.equal(before?.occurrences, 1);
  const withMeta = {
    ...existing,
    entries: {
      ...existing.entries,
      [key]: { ...before!, cause: "method" as const, note: "已有备注" },
    },
  };
  const next = recordShenlunHubErrorCodes(
    withMeta,
    "jiangsu-a-2025",
    "q1",
    ["A1", "B2", "B2"],
    2_000,
  );
  assert.equal(next.entries[key]?.occurrences, 1);
  assert.equal(next.entries[key]?.cause, "method");
  assert.equal(next.entries[key]?.note, "已有备注");
  assert.equal(next.entries["jiangsu-a-2025/q1/B2"]?.occurrences, 1);
  assert.equal(
    Object.keys(next.entries).length,
    2,
    "同一个 code 只新增一次",
  );
});

test("record：幂等", () => {
  const once = recordShenlunHubErrorCodes(
    emptyShenlunHubErrors(),
    "jiangsu-a-2025",
    "q1",
    ["A1", "B2"],
    1_000,
  );
  const twice = recordShenlunHubErrorCodes(
    once,
    "jiangsu-a-2025",
    "q1",
    ["A1", "B2"],
    2_000,
  );
  assert.deepEqual(twice, once);
});

test("summarize：已收录 code 带次数与复发等级", () => {
  const state = stateWithReview(
    { p1: "partial", p2: "missed" },
    { p1: "A1", p2: "B2" },
  );
  let errors = recordShenlunHubErrorCodes(
    emptyShenlunHubErrors(),
    "jiangsu-a-2025",
    "q1",
    ["A1"],
    1_000,
  );
  errors = confirmShenlunHubErrorRecurrence(
    errors,
    "jiangsu-a-2025/q1/A1",
    2_000,
  );
  const summary = summarizeShenlunWorkbenchErrorSync({
    state,
    pointIds: ["p1", "p2"],
    paperId: "jiangsu-a-2025",
    questionId: "q1",
    errors,
  });
  assert.deepEqual(summary.existing, [
    {
      code: "A1",
      occurrences: 2,
      severity: "recurring",
      lastAt: 2_000,
    },
  ]);
  assert.deepEqual(summary.recurringCodes, ["A1"]);
  assert.deepEqual(summary.missingCodes, ["B2"]);
});
