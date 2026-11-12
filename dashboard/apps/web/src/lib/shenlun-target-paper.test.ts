import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SHENLUN_TARGET_PAPER_ID,
  JIANGSU_TARGET_PAPER_CONTEXT,
  SHENLUN_COMPLETE_PAPER_IDS,
  isShenlunCompletePaperId,
  parseShenlunTargetPaper,
  resolveShenlunPlanHref,
  resolveShenlunTargetPaperWrite,
  selectShenlunCurrentPaperId,
  serializeShenlunTargetPaper,
  shenlunTargetPaperKey,
  type ShenlunTargetPaperContext,
} from "./shenlun-target-paper.ts";

const ZHEJIANG_CONTEXT: ShenlunTargetPaperContext = {
  province: "zhejiang-a",
  completePaperIds: [
    "zhejiang-a-2026",
    "zhejiang-a-2025",
    "zhejiang-a-2024",
    "zhejiang-a-2023",
    "zhejiang-a-2021",
  ],
};

test("target key：江苏保持旧 key，浙江独立后缀", () => {
  assert.equal(shenlunTargetPaperKey("jiangsu-a"), "kg:shenlun-hub:v1:target");
  assert.equal(
    shenlunTargetPaperKey("zhejiang-a"),
    "kg:shenlun-hub:v1:target:zhejiang-a",
  );
});

test("target parse：只接受当前省完整卷；跨省/部分/坏数据回退 null", () => {
  assert.equal(
    parseShenlunTargetPaper(
      serializeShenlunTargetPaper("jiangsu-a-2025"),
      JIANGSU_TARGET_PAPER_CONTEXT,
    ),
    "jiangsu-a-2025",
  );
  assert.equal(
    parseShenlunTargetPaper(
      serializeShenlunTargetPaper("zhejiang-a-2025"),
      ZHEJIANG_CONTEXT,
    ),
    "zhejiang-a-2025",
  );
  assert.equal(
    parseShenlunTargetPaper(
      serializeShenlunTargetPaper("zhejiang-a-2025"),
      JIANGSU_TARGET_PAPER_CONTEXT,
    ),
    null,
    "江苏上下文不得接受浙江卷",
  );
  assert.equal(
    parseShenlunTargetPaper(
      serializeShenlunTargetPaper("jiangsu-a-2025"),
      ZHEJIANG_CONTEXT,
    ),
    null,
    "浙江上下文不得接受江苏卷",
  );
  assert.equal(parseShenlunTargetPaper(null, ZHEJIANG_CONTEXT), null);
  assert.equal(parseShenlunTargetPaper("{bad", ZHEJIANG_CONTEXT), null);
  assert.equal(
    parseShenlunTargetPaper(
      JSON.stringify({ schemaVersion: 2, paperId: "zhejiang-a-2026" }),
      ZHEJIANG_CONTEXT,
    ),
    null,
  );
  assert.equal(
    parseShenlunTargetPaper(
      JSON.stringify({ schemaVersion: 1, paperId: "zhejiang-a-2022" }),
      ZHEJIANG_CONTEXT,
    ),
    null,
    "浙江没有 2022 卷",
  );
  assert.equal(
    parseShenlunTargetPaper(
      JSON.stringify({ schemaVersion: 1, paperId: "" }),
      ZHEJIANG_CONTEXT,
    ),
    null,
  );
});

test("完整卷判定：集合内且前缀匹配当前省", () => {
  assert.equal(
    isShenlunCompletePaperId("jiangsu-a-2025", JIANGSU_TARGET_PAPER_CONTEXT),
    true,
  );
  assert.equal(
    isShenlunCompletePaperId("zhejiang-a-2026", JIANGSU_TARGET_PAPER_CONTEXT),
    false,
  );
  assert.equal(
    isShenlunCompletePaperId("jiangsu-a-2025", {
      province: "jiangsu-a",
      completePaperIds: ["zhejiang-a-2025"],
    }),
    false,
    "调用方误传他省集合时，前缀校验仍拒绝",
  );
  assert.equal(
    isShenlunCompletePaperId("jiangsu-a-2021", JIANGSU_TARGET_PAPER_CONTEXT),
    false,
  );
});

test("currentPaper 链：active → completed → target → 该省默认卷", () => {
  assert.equal(
    selectShenlunCurrentPaperId({
      activePaperId: "jiangsu-a-2025",
      completedPaperId: "jiangsu-a-2024",
      targetPaperId: "jiangsu-a-2023",
      context: JIANGSU_TARGET_PAPER_CONTEXT,
    }),
    "jiangsu-a-2025",
  );
  assert.equal(
    selectShenlunCurrentPaperId({
      activePaperId: null,
      completedPaperId: "jiangsu-a-2024",
      targetPaperId: "jiangsu-a-2023",
      context: JIANGSU_TARGET_PAPER_CONTEXT,
    }),
    "jiangsu-a-2024",
  );
  assert.equal(
    selectShenlunCurrentPaperId({
      activePaperId: null,
      completedPaperId: null,
      targetPaperId: "jiangsu-a-2023",
      context: JIANGSU_TARGET_PAPER_CONTEXT,
    }),
    "jiangsu-a-2023",
  );
  assert.equal(
    selectShenlunCurrentPaperId({
      activePaperId: null,
      completedPaperId: null,
      targetPaperId: null,
      context: JIANGSU_TARGET_PAPER_CONTEXT,
    }),
    DEFAULT_SHENLUN_TARGET_PAPER_ID,
  );
  assert.equal(
    selectShenlunCurrentPaperId({
      activePaperId: "zhejiang-a-2025",
      completedPaperId: "jiangsu-a-2024",
      targetPaperId: "zhejiang-a-2023",
      context: ZHEJIANG_CONTEXT,
    }),
    "zhejiang-a-2025",
    "浙江链接受浙江 active",
  );
  assert.equal(
    selectShenlunCurrentPaperId({
      activePaperId: "jiangsu-a-2025",
      completedPaperId: "zhejiang-a-2024",
      targetPaperId: "zhejiang-a-2023",
      context: ZHEJIANG_CONTEXT,
    }),
    "zhejiang-a-2024",
    "江苏 active 在浙江上下文被跳过",
  );
  assert.equal(
    selectShenlunCurrentPaperId({
      activePaperId: null,
      completedPaperId: null,
      targetPaperId: "zhejiang-a-2023",
      context: ZHEJIANG_CONTEXT,
    }),
    "zhejiang-a-2023",
  );
  assert.equal(
    selectShenlunCurrentPaperId({
      activePaperId: null,
      completedPaperId: null,
      targetPaperId: "jiangsu-a-2023",
      context: ZHEJIANG_CONTEXT,
    }),
    "zhejiang-a-2026",
    "他省 target 回退浙江默认卷",
  );
  assert.equal(
    selectShenlunCurrentPaperId({
      activePaperId: "jiangsu-a-2021",
      completedPaperId: "jiangsu-a-2021",
      targetPaperId: "jiangsu-a-2021",
      context: JIANGSU_TARGET_PAPER_CONTEXT,
    }),
    DEFAULT_SHENLUN_TARGET_PAPER_ID,
  );
});

test("计划 href：只映射江苏完整卷；浙江 target 不生成浙江 q4", () => {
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
    resolveShenlunPlanHref("/shenlun/q/jiangsu-a-2025/q4", "zhejiang-a-2026"),
    "/shenlun/q/jiangsu-a-2026/q4",
    "浙江 target 不得映射到浙江 q4（浙江只有 3 题）",
  );
  assert.equal(
    resolveShenlunPlanHref("/shenlun/papers/jiangsu-a-2025", "zhejiang-a-2025"),
    "/shenlun/papers/jiangsu-a-2026",
  );
  assert.equal(
    resolveShenlunPlanHref("/shenlun/bank", "jiangsu-a-2024"),
    "/shenlun/bank",
  );
});

test("连续切省写入：旧闭包不会把 target 写回前一省", () => {
  const sequence = [
    { context: JIANGSU_TARGET_PAPER_CONTEXT, paperId: "jiangsu-a-2025" },
    { context: ZHEJIANG_CONTEXT, paperId: "zhejiang-a-2026" },
    // 切回江苏后仍用浙江的旧回调尝试写入 → 按当前江苏上下文拒绝浙江卷
    { context: JIANGSU_TARGET_PAPER_CONTEXT, paperId: "zhejiang-a-2026" },
    { context: JIANGSU_TARGET_PAPER_CONTEXT, paperId: "jiangsu-a-2024" },
  ];
  const writes = sequence.map((item) =>
    resolveShenlunTargetPaperWrite(item.paperId, item.context),
  );
  assert.deepEqual(writes, [
    { key: "kg:shenlun-hub:v1:target", paperId: "jiangsu-a-2025" },
    {
      key: "kg:shenlun-hub:v1:target:zhejiang-a",
      paperId: "zhejiang-a-2026",
    },
    null,
    { key: "kg:shenlun-hub:v1:target", paperId: "jiangsu-a-2024" },
  ]);
  assert.equal(
    writes.filter((write) => write?.key === "kg:shenlun-hub:v1:target").length,
    2,
    "江苏 key 只被江苏上下文的两次合法写入命中",
  );
});

test("江苏完整卷常量与既有 5 套一致（浙江在独立上下文）", () => {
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
  assert.equal(
    SHENLUN_COMPLETE_PAPER_IDS.some((id) => id.startsWith("zhejiang-a-")),
    false,
  );
});
