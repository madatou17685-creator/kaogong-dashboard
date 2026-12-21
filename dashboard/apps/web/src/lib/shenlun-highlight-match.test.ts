import assert from "node:assert/strict";
import test from "node:test";
import type { ShenlunMethodCandidate } from "@kg/tutorial/shenlun-method-model";
import {
  findCandidateSpanInParagraph,
  matchUserHighlightsToModel,
  type HighlightMaterialLike,
  type UserMaterialHighlight,
} from "./shenlun-highlight-match.ts";

const SAMPLE_MATERIALS: readonly HighlightMaterialLike[] = [
  {
    materialId: "m1",
    paragraphs: [
      {
        paragraphId: "p1",
        text: "去年夏天，老李开着小货车走遍全镇。由于冷链仓储设施缺失，农产品采后损耗率高达28%；同时，品牌同质化严重，缺乏统一地理标志认证。",
      },
    ],
  },
];

const SAMPLE_CANDIDATES: readonly ShenlunMethodCandidate[] = [
  {
    candidateId: "c-trap-1",
    materialId: "m1",
    paragraphId: "p1",
    quote: "去年夏天，老李开着小货车走遍全镇",
    role: "background",
    pointId: null,
    trap: "background",
    note: "人物背景铺垫直接砍掉",
  },
  {
    candidateId: "c-pt-1",
    materialId: "m1",
    paragraphId: "p1",
    quote: "冷链仓储设施缺失，农产品采后损耗率高达28%",
    role: "problem",
    pointId: "pt-1",
    trap: null,
    note: "提炼为：冷链物流基础设施薄弱、损耗高",
  },
  {
    candidateId: "c-pt-2",
    materialId: "m1",
    paragraphId: "p1",
    quote: "品牌同质化严重，缺乏统一地理标志认证",
    role: "problem",
    pointId: "pt-2",
    trap: null,
    note: "提炼为：品牌辨识度不足、缺少标准认证",
  },
];

test("findCandidateSpanInParagraph locates exact and whitespace-tolerant spans", () => {
  const text = SAMPLE_MATERIALS[0]!.paragraphs[0]!.text;
  const exact = findCandidateSpanInParagraph(text, "冷链仓储设施缺失");
  assert.ok(exact);
  assert.equal(text.slice(exact.start, exact.end), "冷链仓储设施缺失");

  const spaced = findCandidateSpanInParagraph(
    "冷链  仓储\n设施缺失",
    "冷链仓储设施缺失",
  );
  assert.ok(spaced);
  assert.equal(spaced.start, 0);
  assert.equal(spaced.end, "冷链  仓储\n设施缺失".length);
});

test("matchUserHighlightsToModel classifies hits, misses, traps, and neutral highlights", () => {
  const para = SAMPLE_MATERIALS[0]!.paragraphs[0]!.text;
  const hitStart = para.indexOf("冷链仓储设施缺失");
  const trapStart = para.indexOf("老李开着小货车");

  const highlights: UserMaterialHighlight[] = [
    {
      id: "h1",
      materialId: "m1",
      paragraphId: "p1",
      start: hitStart,
      end: hitStart + "冷链仓储设施缺失".length,
      quote: "冷链仓储设施缺失",
    },
    {
      id: "h2",
      materialId: "m1",
      paragraphId: "p1",
      start: trapStart,
      end: trapStart + "老李开着小货车".length,
      quote: "老李开着小货车",
    },
  ];

  const res = matchUserHighlightsToModel(
    highlights,
    SAMPLE_MATERIALS,
    SAMPLE_CANDIDATES,
  );
  assert.equal(res.totalPoints, 2);
  assert.equal(res.hitPointCount, 1);
  assert.equal(res.missedPointCount, 1);
  assert.equal(res.hitPointCandidates.length, 1);
  assert.equal(res.hitPointCandidates[0]!.candidateId, "c-pt-1");
  assert.equal(res.missedPointCandidates.length, 1);
  assert.equal(res.missedPointCandidates[0]!.candidateId, "c-pt-2");
  assert.equal(res.hitTrapCandidates.length, 1);
  assert.equal(res.hitTrapCandidates[0]!.candidateId, "c-trap-1");
  assert.equal(res.hitRate, 50);
  assert.equal(res.gradedHighlights[0]!.kind, "hit");
  assert.equal(res.gradedHighlights[1]!.kind, "trap");
});

test("matchUserHighlightsToModel aggregates multi-candidate points by unique pointId without false sibling misses", () => {
  const materials: readonly HighlightMaterialLike[] = [
    {
      materialId: "m6",
      paragraphs: [
        {
          paragraphId: "p1",
          text: "科技、发改等部门协同推进，出台行动计划并给予财政资金支持。同时实行市场化运作，建立有进有出的动态管理机制。",
        },
      ],
    },
  ];
  const candidates: readonly ShenlunMethodCandidate[] = [
    {
      candidateId: "c-org-1",
      materialId: "m6",
      paragraphId: "p1",
      quote: "科技、发改等部门协同推进",
      role: "measure",
      pointId: "q1-p1",
      trap: null,
      note: "组织领导：部门协同",
    },
    {
      candidateId: "c-org-2",
      materialId: "m6",
      paragraphId: "p1",
      quote: "出台行动计划并给予财政资金支持",
      role: "measure",
      pointId: "q1-p1",
      trap: null,
      note: "组织领导：政策与财政",
    },
    {
      candidateId: "c-mkt-1",
      materialId: "m6",
      paragraphId: "p1",
      quote: "实行市场化运作",
      role: "measure",
      pointId: "q1-p2",
      trap: null,
      note: "市场化运作",
    },
    {
      candidateId: "c-mkt-2",
      materialId: "m6",
      paragraphId: "p1",
      quote: "建立有进有出的动态管理机制",
      role: "measure",
      pointId: "q1-p2",
      trap: null,
      note: "动态管理机制",
    },
  ];
  const text = materials[0]!.paragraphs[0]!.text;
  const h1Start = text.indexOf("科技、发改等部门协同推进");
  const h2Start = text.indexOf("实行市场化运作");

  // 2 个采分点各有 2 条候选句，考生每点各划中 1 句应算 2/2 (100%)，且不把同点另一句报成漏点
  const res = matchUserHighlightsToModel(
    [
      {
        id: "h1",
        materialId: "m6",
        paragraphId: "p1",
        start: h1Start,
        end: h1Start + "科技、发改等部门协同推进".length,
        quote: "科技、发改等部门协同推进",
      },
      {
        id: "h2",
        materialId: "m6",
        paragraphId: "p1",
        start: h2Start,
        end: h2Start + "实行市场化运作".length,
        quote: "实行市场化运作",
      },
    ],
    materials,
    candidates,
  );

  assert.equal(res.totalPoints, 2);
  assert.equal(res.hitPointCount, 2);
  assert.equal(res.missedPointCount, 0);
  assert.equal(res.hitRate, 100);
  assert.equal(res.missedPointCandidates.length, 0);
  assert.equal(res.pointGroups.length, 2);
  assert.equal(res.pointGroups[0]!.otherCandidates.length, 1);
});
