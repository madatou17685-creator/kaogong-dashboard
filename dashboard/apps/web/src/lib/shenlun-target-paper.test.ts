import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SHENLUN_TARGET_PAPER_ID,
  parseShenlunTargetPaper,
  resolveShenlunPlanHref,
  selectShenlunCurrentPaperId,
  serializeShenlunTargetPaper,
  SHENLUN_COMPLETE_PAPER_IDS,
} from "./shenlun-target-paper.ts";

test("target parse：只接受完整卷；坏 JSON / 非 v1 / 部分卷回退 null", () => {
  assert.equal(
    parseShenlunTargetPaper(serializeShenlunTargetPaper("jiangsu-a-2025")),
    "jiangsu-a-2025",
  );
  assert.equal(parseShenlunTargetPaper(null), null);
  assert.equal(parseShenlunTargetPaper("{bad"), null);
  assert.equal(
    parseShenlunTargetPaper(
      JSON.stringify({ schemaVersion: 2, paperId: "jiangsu-a-2025" }),
    ),
    null,
  );
  assert.equal(
    parseShenlunTargetPaper(
      JSON.stringify({ schemaVersion: 1, paperId: "jiangsu-a-2021" }),
    ),
    null,
  );
  assert.equal(
    parseShenlunTargetPaper(
      JSON.stringify({ schemaVersion: 1, paperId: "" }),
    ),
    null,
  );
});

test("currentPaper 链：active → 最近 completed → target → 2026", () => {
  assert.equal(
    selectShenlunCurrentPaperId({
      activePaperId: "jiangsu-a-2025",
      completedPaperId: "jiangsu-a-2024",
      targetPaperId: "jiangsu-a-2023",
    }),
    "jiangsu-a-2025",
  );
  assert.equal(
    selectShenlunCurrentPaperId({
      activePaperId: null,
      completedPaperId: "jiangsu-a-2024",
      targetPaperId: "jiangsu-a-2023",
    }),
    "jiangsu-a-2024",
  );
  assert.equal(
    selectShenlunCurrentPaperId({
      activePaperId: null,
      completedPaperId: null,
      targetPaperId: "jiangsu-a-2023",
    }),
    "jiangsu-a-2023",
  );
  assert.equal(
    selectShenlunCurrentPaperId({
      activePaperId: null,
      completedPaperId: null,
      targetPaperId: null,
    }),
    DEFAULT_SHENLUN_TARGET_PAPER_ID,
  );
  assert.equal(
    selectShenlunCurrentPaperId({
      activePaperId: "jiangsu-a-2021",
      completedPaperId: "jiangsu-a-2021",
      targetPaperId: "jiangsu-a-2021",
    }),
    DEFAULT_SHENLUN_TARGET_PAPER_ID,
  );
});

test("计划 href：目标卷映射 q1–q4 与整卷复盘，不改源 href", () => {
  assert.equal(
    resolveShenlunPlanHref("/shenlun/q/jiangsu-a-2025/q3", "jiangsu-a-2026"),
    "/shenlun/q/jiangsu-a-2026/q3",
  );
  assert.equal(
    resolveShenlunPlanHref("/shenlun/papers/jiangsu-a-2025", "jiangsu-a-2024"),
    "/shenlun/papers/jiangsu-a-2024",
  );
  assert.equal(
    resolveShenlunPlanHref("/shenlun/q/jiangsu-a-2025/q1", null),
    "/shenlun/q/jiangsu-a-2026/q1",
  );
  assert.equal(
    resolveShenlunPlanHref("/shenlun/bank", "jiangsu-a-2024"),
    "/shenlun/bank",
  );
});

test("完整卷常量与当前题库 5 套一致", () => {
  assert.deepEqual(
    [...SHENLUN_COMPLETE_PAPER_IDS],
    [
      "jiangsu-a-2026",
      "jiangsu-a-2025",
      "jiangsu-a-2024",
      "jiangsu-a-2023",
      "jiangsu-a-2022",
    ],
  );
});
