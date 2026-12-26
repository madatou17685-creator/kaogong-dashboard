import assert from "node:assert/strict";
import test from "node:test";
import {
  LEARNING_MAX_FUTURE_SKEW_MS,
  LEARNING_MIN_TIMESTAMP_MS,
  parseOptionalBoundedFinite,
  parseOptionalNonNegativeFinite,
  parseOptionalPositiveFinite,
  parseOptionalTimestampMs,
  validateDrillRunMetrics,
  validateShenlunPref,
  validateSuansuanRunMetrics,
} from "./api-validation.ts";

const NOW = Date.UTC(2026, 11, 26, 10, 0, 0);

test("validateShenlunPref: province 缺值、非法类型或越界字符串全部拒绝（400）", () => {
  const invalidValues: unknown[] = [
    undefined,
    null,
    "",
    "beijing",
    "guokao",
    123,
    true,
    [],
    {},
  ];
  for (const val of invalidValues) {
    const res = validateShenlunPref("province", val);
    assert.equal(res.ok, false, `期望拒绝 province=${JSON.stringify(val)}`);
  }

  for (const valid of [
    "all",
    "jiangsu-a",
    "zhejiang-a",
    "guangdong",
    "guangdong-shishi",
    "guangdong-xianzhen",
  ]) {
    const res = validateShenlunPref("province", valid);
    assert.equal(res.ok, true, `期望接受 province=${valid}`);
  }
});

test("validateShenlunPref: 其他 pref key 校验数组/对象与白名单", () => {
  assert.equal(validateShenlunPref("unknown_key", "x").ok, false);
  assert.equal(validateShenlunPref(null, "x").ok, false);
  assert.equal(validateShenlunPref("arsenal_stars", undefined).ok, false);
  assert.equal(validateShenlunPref("arsenal_stars", "not-array").ok, false);
  assert.equal(validateShenlunPref("arsenal_stars", ["a1"]).ok, true);
  assert.equal(validateShenlunPref("arsenal_srs", []).ok, false);
  assert.equal(validateShenlunPref("arsenal_srs", { a1: { due: 1 } }).ok, true);
});

test("parseOptionalTimestampMs: 拒绝小数、过旧与远未来时间戳，防止污染 FSRS due_at", () => {
  assert.deepEqual(parseOptionalTimestampMs(undefined, NOW), {
    ok: true,
    value: undefined,
  });
  assert.deepEqual(parseOptionalTimestampMs(null, NOW), {
    ok: true,
    value: undefined,
  });
  assert.deepEqual(parseOptionalTimestampMs(NOW, NOW), {
    ok: true,
    value: NOW,
  });
  assert.equal(
    parseOptionalTimestampMs(NOW + LEARNING_MAX_FUTURE_SKEW_MS, NOW).ok,
    true,
  );
  // 超出 5 分钟未来偏移
  assert.equal(
    parseOptionalTimestampMs(NOW + LEARNING_MAX_FUTURE_SKEW_MS + 1, NOW).ok,
    false,
  );
  // 远未来（2099 年）
  assert.equal(
    parseOptionalTimestampMs(Date.UTC(2099, 0, 1), NOW).ok,
    false,
  );
  // 早于 2020-01-01 或负数
  assert.equal(
    parseOptionalTimestampMs(LEARNING_MIN_TIMESTAMP_MS - 1, NOW).ok,
    false,
  );
  assert.equal(parseOptionalTimestampMs(-1000, NOW).ok, false);
  // 小数 / 非数字
  assert.equal(parseOptionalTimestampMs(NOW + 0.5, NOW).ok, false);
  assert.equal(parseOptionalTimestampMs(Number.NaN, NOW).ok, false);
  assert.equal(parseOptionalTimestampMs("1700000000000", NOW).ok, false);
});

test("validateDrillRunMetrics: 拒绝负数/小数题数、correct>size 与非法时间戳", () => {
  const valid = validateDrillRunMetrics(
    { size: 10, correct: 8, durationMs: 12000, chapter: 2, at: NOW },
    NOW,
  );
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.deepEqual(valid.value, {
      size: 10,
      correct: 8,
      durationMs: 12000,
      chapter: 2,
      at: NOW,
    });
  }

  assert.equal(
    validateDrillRunMetrics({ size: -1, correct: 0, durationMs: 100 }, NOW).ok,
    false,
  );
  assert.equal(
    validateDrillRunMetrics({ size: 5.5, correct: 2, durationMs: 100 }, NOW).ok,
    false,
  );
  assert.equal(
    validateDrillRunMetrics({ size: 5, correct: 6, durationMs: 100 }, NOW).ok,
    false,
  );
  assert.equal(
    validateDrillRunMetrics({ size: 5, correct: 2.2, durationMs: 100 }, NOW).ok,
    false,
  );
  assert.equal(
    validateDrillRunMetrics({ size: 5, correct: 2, durationMs: -1 }, NOW).ok,
    false,
  );
  assert.equal(
    validateDrillRunMetrics(
      { size: 5, correct: 2, durationMs: 100, chapter: -1 },
      NOW,
    ).ok,
    false,
  );
  assert.equal(
    validateDrillRunMetrics(
      { size: 5, correct: 2, durationMs: 100, at: Date.UTC(2099, 0, 1) },
      NOW,
    ).ok,
    false,
  );
});

test("validateSuansuanRunMetrics: 拒绝负数/小数与层级越界计数", () => {
  const valid = validateSuansuanRunMetrics(
    {
      itemCount: 20,
      answeredCount: 18,
      correctCount: 15,
      activeMs: 45000,
      at: NOW,
    },
    NOW,
  );
  assert.equal(valid.ok, true);

  assert.equal(
    validateSuansuanRunMetrics(
      { itemCount: -5, answeredCount: 0, correctCount: 0, activeMs: 100 },
      NOW,
    ).ok,
    false,
  );
  assert.equal(
    validateSuansuanRunMetrics(
      { itemCount: 10.5, answeredCount: 10, correctCount: 8, activeMs: 100 },
      NOW,
    ).ok,
    false,
  );
  assert.equal(
    validateSuansuanRunMetrics(
      { itemCount: 10, answeredCount: 11, correctCount: 8, activeMs: 100 },
      NOW,
    ).ok,
    false,
  );
  assert.equal(
    validateSuansuanRunMetrics(
      { itemCount: 10, answeredCount: 8, correctCount: 9, activeMs: 100 },
      NOW,
    ).ok,
    false,
  );
  assert.equal(
    validateSuansuanRunMetrics(
      { itemCount: 10, answeredCount: 8, correctCount: 6, activeMs: -50 },
      NOW,
    ).ok,
    false,
  );
});

test("其他可选数值边界校验：durationMs / readPercent / aspect", () => {
  assert.equal(parseOptionalNonNegativeFinite(-1, "durationMs").ok, false);
  assert.equal(parseOptionalNonNegativeFinite(0, "durationMs").ok, true);
  assert.equal(parseOptionalBoundedFinite(-5, "readPercent", 0, 100).ok, false);
  assert.equal(parseOptionalBoundedFinite(101, "readPercent", 0, 100).ok, false);
  assert.equal(parseOptionalBoundedFinite(80, "readPercent", 0, 100).ok, true);
  assert.equal(parseOptionalPositiveFinite(0, "aspect").ok, false);
  assert.equal(parseOptionalPositiveFinite(-1.5, "aspect").ok, false);
  assert.equal(parseOptionalPositiveFinite(1.5, "aspect").ok, true);
});
