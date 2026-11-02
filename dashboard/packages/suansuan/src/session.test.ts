import assert from "node:assert/strict";
import test from "node:test";
import { buildSuansuanBankIndex } from "./bank-index.ts";
import {
  parseSuansuanConfig,
  parseSuansuanQuestionId,
  selectSuansuanSession,
  shuffleSuansuanIds,
  suansuanConfigLabel,
  suansuanDrillHref,
} from "./session.ts";
import { SUANSUAN_FIXTURE_BANK } from "./test-fixtures.ts";
import type { SuansuanConfig } from "./types.ts";

const index = buildSuansuanBankIndex(SUANSUAN_FIXTURE_BANK);

function assignmentConfig(
  overrides: Partial<SuansuanConfig> = {},
): SuansuanConfig {
  return {
    mode: "assignment",
    practiceMode: "practice",
    cohort: 61,
    assignment: 1,
    type: null,
    count: 47,
    seed: "default",
    ids: [],
    ...overrides,
  };
}

test("parseSuansuanQuestionId：解析期/套/题型/序号", () => {
  assert.deepEqual(parseSuansuanQuestionId("ss-61-01-sum-01"), {
    cohort: 61,
    assignment: 1,
    type: "sum",
    index: 1,
  });
  assert.deepEqual(parseSuansuanQuestionId("ss-62-13-assume-15"), {
    cohort: 62,
    assignment: 13,
    type: "assume",
    index: 15,
  });
  assert.equal(parseSuansuanQuestionId("bad-id"), null);
  assert.equal(parseSuansuanQuestionId("ss-63-01-sum-01"), null);
});

test("整套参数：cohort + assignment 必填，count 固定 47", () => {
  const result = parseSuansuanConfig({
    mode: "assignment",
    cohort: "61",
    assignment: "3",
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.config.mode, "assignment");
  assert.equal(result.config.cohort, 61);
  assert.equal(result.config.assignment, 3);
  assert.equal(result.config.count, 47);
  assert.equal(result.config.practiceMode, "practice");
  assert.equal(result.config.seed, "default");
});

test("整套参数：缺 cohort / assignment 越界 / cohort=mixed 均报错", () => {
  for (const params of [
    { mode: "assignment", assignment: "1" },
    { mode: "assignment", cohort: "61" },
    { mode: "assignment", cohort: "61", assignment: "0" },
    { mode: "assignment", cohort: "61", assignment: "15" },
    { mode: "assignment", cohort: "61", assignment: "1.5" },
    { mode: "assignment", cohort: "mixed", assignment: "1" },
  ]) {
    assert.equal(parseSuansuanConfig(params).ok, false, JSON.stringify(params));
  }
});

test("单题型参数：count 1–50，默认 10；cohort 默认 mixed", () => {
  const result = parseSuansuanConfig({ mode: "type", type: "divide" });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.config.count, 10);
  assert.equal(result.config.cohort, "mixed");
  assert.equal(result.config.type, "divide");

  for (const count of ["1", "50"]) {
    const ok = parseSuansuanConfig({ mode: "type", type: "sum", count });
    assert.equal(ok.ok, true, count);
  }
  for (const count of ["0", "51", "1.5", "abc"]) {
    assert.equal(
      parseSuansuanConfig({ mode: "type", type: "sum", count }).ok,
      false,
      count,
    );
  }
  assert.equal(parseSuansuanConfig({ mode: "type", type: "bad" }).ok, false);
  assert.equal(
    parseSuansuanConfig({ mode: "type", type: "sum", cohort: "60" }).ok,
    false,
  );
});

test("错题参数：ids 1–50，去重，格式非法丢弃", () => {
  const result = parseSuansuanConfig({
    mode: "review",
    ids: "ss-61-01-sum-01,ss-61-01-sum-02,ss-61-01-sum-01,bad-id",
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.config.ids, [
    "ss-61-01-sum-01",
    "ss-61-01-sum-02",
  ]);
  assert.equal(result.config.count, 2);
  assert.equal(result.config.cohort, "mixed");

  assert.equal(parseSuansuanConfig({ mode: "review" }).ok, false);
  assert.equal(parseSuansuanConfig({ mode: "review", ids: "bad-id" }).ok, false);
});

test("错题参数：超过 50 个 id 报错", () => {
  const many = Array.from({ length: 51 }, (_, offset) => {
    const assignment = String(Math.floor(offset / 14) + 1).padStart(2, "0");
    const index = String((offset % 14) + 1).padStart(2, "0");
    return `ss-61-${assignment}-divide-${index}`;
  });
  assert.equal(parseSuansuanConfig({ mode: "review", ids: many.join(",") }).ok, false);
});

test("坏 practice / seed / mode 均报错", () => {
  assert.equal(
    parseSuansuanConfig({
      mode: "type",
      type: "sum",
      practice: "fast",
    }).ok,
    false,
  );
  assert.equal(
    parseSuansuanConfig({
      mode: "type",
      type: "sum",
      seed: "bad seed!",
    }).ok,
    false,
  );
  assert.equal(parseSuansuanConfig({ type: "sum" }).ok, false);
  assert.equal(parseSuansuanConfig({ mode: "other" }).ok, false);
});

test("选题：整套 47 题，按库序，不洗牌", () => {
  const result = selectSuansuanSession(index, assignmentConfig());
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.ids.length, 47);
  assert.equal(result.ids[0], "ss-61-01-sum-01");
  assert.equal(result.ids.at(-1), "ss-61-01-assume-15");
  assert.deepEqual(
    result.ids,
    index.questionIds.filter((id) => id.startsWith("ss-61-01-")),
  );
});

test("选题：单题型 count 上限；同 seed 同序，异 seed 不同序", () => {
  const config = parseSuansuanConfig({
    mode: "type",
    type: "assume",
    count: "10",
    seed: "abc",
  });
  assert.equal(config.ok, true);
  if (!config.ok) return;
  const first = selectSuansuanSession(index, config.config);
  const second = selectSuansuanSession(index, config.config);
  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  if (!first.ok || !second.ok) return;
  assert.equal(first.ids.length, 10);
  assert.equal(new Set(first.ids).size, 10);
  assert.deepEqual(first.ids, second.ids);

  const other = selectSuansuanSession(index, {
    ...config.config,
    seed: "abd",
  });
  assert.equal(other.ok, true);
  if (!other.ok) return;
  assert.notDeepEqual(other.ids, first.ids);
});

test("选题：单题型按期数/作业过滤，数量不足时返回可选题", () => {
  const config = parseSuansuanConfig({
    mode: "type",
    type: "compare",
    cohort: "61",
    assignment: "1",
    count: "10",
    seed: "x",
  });
  assert.equal(config.ok, true);
  if (!config.ok) return;
  const result = selectSuansuanSession(index, config.config);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.ids.length, 4);
  assert.ok(result.ids.every((id) => id.startsWith("ss-61-01-compare-")));
});

test("选题：review 保留顺序、过滤未知题；全未知报错", () => {
  const config = parseSuansuanConfig({
    mode: "review",
    ids: "ss-61-01-sum-02,ss-62-14-sum-01,ss-61-01-sum-01",
  });
  assert.equal(config.ok, true);
  if (!config.ok) return;
  const result = selectSuansuanSession(index, config.config);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.ids, ["ss-61-01-sum-02", "ss-61-01-sum-01"]);
  assert.deepEqual(result.droppedUnknown, ["ss-62-14-sum-01"]);

  const missing = selectSuansuanSession(index, {
    ...config.config,
    ids: ["ss-62-14-sum-01"],
    count: 1,
  });
  assert.equal(missing.ok, false);
});

test("shuffleSuansuanIds：不修改输入，同 seed 可复现", () => {
  const ids = ["a", "b", "c", "d", "e"];
  const first = shuffleSuansuanIds(ids, "seed");
  const second = shuffleSuansuanIds(ids, "seed");
  assert.deepEqual(first, second);
  assert.deepEqual(ids, ["a", "b", "c", "d", "e"]);
  assert.deepEqual([...first].sort(), [...ids].sort());
});

test("drill href 可往返；标签符合口径", () => {
  const assignment = assignmentConfig({ assignment: 1, practiceMode: "timed" });
  const href = suansuanDrillHref(assignment);
  const roundTrip = parseSuansuanConfig(
    new URL(href, "http://127.0.0.1").searchParams,
  );
  assert.equal(roundTrip.ok, true);
  if (roundTrip.ok) assert.deepEqual(roundTrip.config, assignment);

  const review = parseSuansuanConfig({
    mode: "review",
    ids: "ss-61-01-sum-01,ss-61-01-sum-02",
    seed: "r",
  });
  assert.equal(review.ok, true);
  if (!review.ok) return;
  const reviewHref = suansuanDrillHref(review.config);
  const reviewRoundTrip = parseSuansuanConfig(
    new URL(reviewHref, "http://127.0.0.1").searchParams,
  );
  assert.equal(reviewRoundTrip.ok, true);
  if (reviewRoundTrip.ok) {
    assert.deepEqual(reviewRoundTrip.config.ids, review.config.ids);
  }

  assert.equal(suansuanConfigLabel(assignmentConfig()), "61期作业一 · 整套");
  assert.equal(
    suansuanConfigLabel(
      assignmentConfig({ practiceMode: "timed", assignment: 14 }),
    ),
    "61期作业十四 · 整套 · 计时",
  );
  assert.equal(
    suansuanConfigLabel({
      ...assignmentConfig(),
      mode: "type",
      cohort: "mixed",
      assignment: null,
      type: "divide",
      count: 10,
      practiceMode: "practice",
    }),
    "混合 · 除法拆分 · 10 题",
  );
  assert.equal(
    suansuanConfigLabel({
      ...assignmentConfig(),
      mode: "review",
      cohort: "mixed",
      assignment: null,
      type: null,
      count: 3,
      ids: ["ss-61-01-sum-01", "ss-61-01-sum-02", "ss-61-01-sum-03"],
    }),
    "错题重练 · 3 题",
  );
});
