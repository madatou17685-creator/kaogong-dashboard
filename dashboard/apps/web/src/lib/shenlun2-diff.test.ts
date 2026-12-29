import assert from "node:assert/strict";
import test from "node:test";
import { computeRevisionEvolution, diffShenlunDrafts } from "./shenlun2-diff.ts";

test("diffShenlunDrafts computes Chinese character edits and charDelta", () => {
  const before = "南京推出沉浸体验项目，吸引了非常多的年轻市民和游客前来参观游玩。";
  const after = "南京打造沉浸展陈，吸引年轻人重读经典。";
  const res = diffShenlunDrafts(before, after);

  assert.equal(res.beforeChars, before.length);
  assert.equal(res.afterChars, after.length);
  assert.equal(res.charDelta, after.length - before.length);
  assert.ok(res.charDelta < 0);
  assert.ok(res.deletedChars > 0);
  assert.ok(res.insertedChars > 0);

  // Reconstructing before and after from segments must be lossless
  const rebuiltBefore = res.segments
    .filter((s) => s.kind !== "insert")
    .map((s) => s.text)
    .join("");
  const rebuiltAfter = res.segments
    .filter((s) => s.kind !== "delete")
    .map((s) => s.text)
    .join("");
  assert.equal(rebuiltBefore, before);
  assert.equal(rebuiltAfter, after);
});

test("computeRevisionEvolution tracks hit-rate lift and 25-grid redline recovery (Leap #3)", () => {
  const evo = computeRevisionEvolution({
    beforeAttempt: { charCount: 215, gridCells: 230 },
    afterAttempt: { charCount: 186, gridCells: 194 },
    wordLimitMax: 200,
    totalItems: 5,
    beforeReviewed: [
      { status: "covered" },
      { status: "covered" },
      { status: "missed" },
      { status: "missed" },
      { status: "partial" },
    ],
    afterReviewed: [
      { status: "covered" },
      { status: "covered" },
      { status: "covered" },
      { status: "covered" },
      { status: "partial" },
    ],
    beforeAiScore: 13,
    afterAiScore: 17,
  });

  assert.equal(evo.charDelta, -29);
  assert.equal(evo.cellsDelta, -36);
  assert.equal(evo.redLineStatus, "recovered");
  assert.equal(evo.coverageSource, "reviewed");
  assert.equal(evo.beforeCoveragePct, 40);
  assert.equal(evo.afterCoveragePct, 80);
  assert.equal(evo.coverageDeltaPct, 40);
  assert.equal(evo.aiScoreDelta, 4);
});

test("diffShenlunDrafts handles identical and empty texts", () => {
  const same = diffShenlunDrafts("一字未改。", "一字未改。");
  assert.equal(same.charDelta, 0);
  assert.equal(same.insertedChars, 0);
  assert.equal(same.deletedChars, 0);
  assert.equal(same.segments.length, 1);
  assert.equal(same.segments[0]?.kind, "equal");

  const empty = diffShenlunDrafts("", "新增内容");
  assert.equal(empty.beforeChars, 0);
  assert.equal(empty.afterChars, 4);
  assert.equal(empty.insertedChars, 4);
});

test("diffShenlunDrafts falls back to sentence-level LCS on very long texts", () => {
  const shared = "材料指出基层治理必须坚持以人民为中心的发展思想。";
  const before = `${"甲句先分析旧问题。".repeat(250)}${shared}${"乙句末尾补充说明。".repeat(20)}`;
  const after = `${"丙句先提出新对策。".repeat(250)}${shared}${"乙句末尾补充说明。".repeat(20)}`;
  const res = diffShenlunDrafts(before, after);

  // 句级切分应保留共享句为 equal，而不是整段标全删全增
  assert.ok(res.segments.some((s) => s.kind === "equal" && s.text.includes(shared)));
  const rebuiltBefore = res.segments
    .filter((s) => s.kind !== "insert")
    .map((s) => s.text)
    .join("");
  const rebuiltAfter = res.segments
    .filter((s) => s.kind !== "delete")
    .map((s) => s.text)
    .join("");
  assert.equal(rebuiltBefore, before);
  assert.equal(rebuiltAfter, after);
});

test("computeRevisionEvolution tracks hit-rate lift and 25-grid redline recovery (Leap #3)", () => {
  const evo = computeRevisionEvolution({
    beforeAttempt: { charCount: 215, gridCells: 230 },
    afterAttempt: { charCount: 186, gridCells: 194 },
    wordLimitMax: 200,
    totalItems: 5,
    beforeReviewed: [
      { status: "covered" },
      { status: "covered" },
      { status: "missed" },
      { status: "missed" },
      { status: "partial" },
    ],
    afterReviewed: [
      { status: "covered" },
      { status: "covered" },
      { status: "covered" },
      { status: "covered" },
      { status: "partial" },
    ],
    beforeAiScore: 13,
    afterAiScore: 17,
  });

  assert.equal(evo.charDelta, -29);
  assert.equal(evo.cellsDelta, -36);
  assert.equal(evo.redLineStatus, "recovered");
  assert.equal(evo.coverageSource, "reviewed");
  assert.equal(evo.beforeCoveragePct, 40);
  assert.equal(evo.afterCoveragePct, 80);
  assert.equal(evo.coverageDeltaPct, 40);
  assert.equal(evo.aiScoreDelta, 4);
});
