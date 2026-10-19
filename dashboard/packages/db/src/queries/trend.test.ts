/**
 * 趋势纯函数单测（node --test，不读库、不装 vitest）
 *
 * 固定 fixture，覆盖：
 *   - range 白名单与非法回退
 *   - 窗口逐日补齐（断档不被压缩）
 *   - answered=0 的 accuracy 必须是 null，不是 0
 *   - 月度补零、跨年
 *   - 累计只在有记录的日期推进
 *   - 热力图 6 档边界（0 / 仅记录 / 1-20 / 21-50 / 51-100 / 100+）
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addDays,
  aggregateMonths,
  buildCumulative,
  buildDailyWindow,
  buildHeatmapDays,
  dayDiff,
  heatmapLevel,
  parseTrendRange,
  resolveAnchor,
  resolveLastRecord,
  summarizeDaily,
  weekStart,
} from "./trend.ts";
import type { DailyInputRow } from "./trend.ts";

const ROWS: DailyInputRow[] = [
  { date: "2026-04-18", sessions: 1, completed: 1, answered: 20, correct: 15 },
  { date: "2026-04-20", sessions: 2, completed: 1, answered: 10, correct: 10 },
  { date: "2026-04-21", sessions: 1, completed: 0, answered: 0, correct: 0 },
  { date: "2026-05-02", sessions: 1, completed: 1, answered: 5, correct: 1 },
];

test("parseTrendRange: 白名单内原样返回", () => {
  for (const raw of ["7", "30", "90", "all"]) {
    const parsed = parseTrendRange(raw);
    assert.equal(String(parsed.range), raw);
    assert.equal(parsed.fallback, false);
  }
  assert.deepEqual(parseTrendRange("7"), { range: 7, fallback: false });
  assert.deepEqual(parseTrendRange("all"), { range: "all", fallback: false });
});

test("parseTrendRange: 缺省是 30 且不算回退", () => {
  assert.deepEqual(parseTrendRange(undefined), { range: 30, fallback: false });
});

test("parseTrendRange: 非法值回退 30 并标记 fallback", () => {
  for (const raw of ["365", "-1", "0", "abc", "", "7.5", "ALL"]) {
    assert.deepEqual(parseTrendRange(raw), { range: 30, fallback: true });
  }
});

test("parseTrendRange: 数组取第一个；首个非法照样回退", () => {
  assert.deepEqual(parseTrendRange(["90", "7"]), { range: 90, fallback: false });
  assert.deepEqual(parseTrendRange(["bad", "90"]), { range: 30, fallback: true });
});

test("addDays / dayDiff / weekStart 跨月与跨年", () => {
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(dayDiff("2026-04-18", "2026-04-20"), 2);
  assert.equal(weekStart("2026-04-20"), "2026-04-20"); // 周一
  assert.equal(weekStart("2026-04-19"), "2026-04-13"); // 周日 → 上一周一
});

test("resolveAnchor: 取最后一条有作答的日期，不是最后一条记录", () => {
  assert.equal(resolveAnchor(ROWS), "2026-05-02");
  assert.equal(resolveAnchor([{ ...ROWS[2]! }]), "2026-04-21");
  assert.equal(resolveAnchor([]), null);
});

test("resolveLastRecord: 取最后一条记录，不管有没有作答", () => {
  assert.equal(resolveLastRecord(ROWS), "2026-05-02");
  assert.equal(
    resolveLastRecord([
      ...ROWS,
      { date: "2026-06-10", sessions: 1, completed: 0, answered: 0, correct: 0 },
    ]),
    "2026-06-10",
  );
  assert.equal(resolveLastRecord([]), null);
});

test("全期窗口必须用最后记录日，否则尾部空记录会被切掉", () => {
  const rows: DailyInputRow[] = [
    ...ROWS,
    { date: "2026-06-10", sessions: 1, completed: 0, answered: 0, correct: 0 },
  ];
  const trimmed = buildDailyWindow(rows, "all", resolveAnchor(rows)!);
  const full = buildDailyWindow(rows, "all", resolveLastRecord(rows)!);
  assert.ok(trimmed && full);
  assert.equal(trimmed.end, "2026-05-02");
  assert.equal(trimmed.summary.recordDays, 4);
  assert.equal(full.end, "2026-06-10");
  assert.equal(full.summary.recordDays, 5);
  // 题量口径不受影响：多出来的是一天 0 作答的记录
  assert.equal(full.summary.answered, trimmed.summary.answered);
});

test("buildDailyWindow: 7 天窗口逐日补齐，缺日 answered=0 且 accuracy=null", () => {
  const window = buildDailyWindow(ROWS, 7);
  assert.ok(window);
  assert.equal(window.start, "2026-04-26");
  assert.equal(window.end, "2026-05-02");
  assert.equal(window.points.length, 7);
  const empty = window.points.find((p) => p.date === "2026-04-30");
  assert.ok(empty);
  assert.equal(empty.answered, 0);
  assert.equal(empty.accuracy, null);
  assert.equal(window.summary.answered, 5);
  assert.equal(window.summary.accuracy, 0.2);
  assert.equal(window.summary.activeDays, 1);
  assert.equal(window.summary.recordDays, 1);
});

test("buildDailyWindow: all 从最早一条记录到锚点", () => {
  const window = buildDailyWindow(ROWS, "all");
  assert.ok(window);
  assert.equal(window.start, "2026-04-18");
  assert.equal(window.end, "2026-05-02");
  assert.equal(window.points.length, 15);
  assert.equal(window.summary.answered, 35);
  assert.equal(window.summary.correct, 26);
  assert.equal(window.summary.activeDays, 3);
  assert.equal(window.summary.recordDays, 4);
  assert.equal(window.summary.accuracy, 26 / 35);
});

test("buildDailyWindow: anchor 可注入且窗口不越界", () => {
  const window = buildDailyWindow(ROWS, 7, "2026-04-20");
  assert.ok(window);
  assert.equal(window.end, "2026-04-20");
  assert.equal(window.start, "2026-04-14");
  assert.equal(window.points.length, 7);
  assert.equal(window.summary.answered, 30);
  assert.equal(window.summary.activeDays, 2);
});

test("buildDailyWindow: 空表返回 null（不造 0 窗口）", () => {
  assert.equal(buildDailyWindow([], 30), null);
});

test("summarizeDaily: 全部没作答时 accuracy=null", () => {
  const summary = summarizeDaily([
    { date: "2026-01-01", sessions: 1, completed: 0, answered: 0, correct: 0, accuracy: null },
  ]);
  assert.equal(summary.activeDays, 0);
  assert.equal(summary.recordDays, 1);
  assert.equal(summary.accuracy, null);
});

test("aggregateMonths: 补零月且跨年连续", () => {
  const points = [
    { date: "2025-11-30", sessions: 1, completed: 1, answered: 2, correct: 1, accuracy: 0.5 },
    { date: "2025-12-31", sessions: 1, completed: 1, answered: 3, correct: 3, accuracy: 1 },
    { date: "2026-02-01", sessions: 2, completed: 1, answered: 5, correct: 0, accuracy: 0 },
  ];
  const months = aggregateMonths(points);
  assert.deepEqual(
    months.map((m) => m.month),
    ["2025-11", "2025-12", "2026-01", "2026-02"],
  );
  assert.deepEqual(
    months.map((m) => m.answered),
    [2, 3, 0, 5],
  );
  assert.equal(months[2]!.accuracy, null);
  assert.equal(months[3]!.accuracy, 0);
  assert.equal(months[0]!.accuracy, 0.5);
});

test("aggregateMonths: 空数组返回空数组", () => {
  assert.deepEqual(aggregateMonths([]), []);
});

test("buildCumulative: 只在有记录的日期推进，并补终点", () => {
  const curve = buildCumulative(ROWS, "2026-05-10");
  assert.deepEqual(curve, [
    { date: "2026-04-18", cumulative: 20 },
    { date: "2026-04-20", cumulative: 30 },
    { date: "2026-04-21", cumulative: 30 },
    { date: "2026-05-02", cumulative: 35 },
    { date: "2026-05-10", cumulative: 35 },
  ]);
});

test("buildCumulative: 乱序输入先按日期排序", () => {
  const curve = buildCumulative([ROWS[1]!, ROWS[0]!]);
  assert.deepEqual(curve.map((p) => p.date), ["2026-04-18", "2026-04-20"]);
  assert.deepEqual(curve.map((p) => p.cumulative), [20, 30]);
});

test("heatmapLevel: 6 档边界", () => {
  assert.equal(heatmapLevel(0, false), 0);
  assert.equal(heatmapLevel(0, true), 1);
  assert.equal(heatmapLevel(1, true), 2);
  assert.equal(heatmapLevel(20, true), 2);
  assert.equal(heatmapLevel(21, true), 3);
  assert.equal(heatmapLevel(50, true), 3);
  assert.equal(heatmapLevel(51, true), 4);
  assert.equal(heatmapLevel(100, true), 4);
  assert.equal(heatmapLevel(101, true), 5);
  assert.equal(heatmapLevel(220, true), 5);
});

test("buildHeatmapDays: 98 个有记录日 → 98 个非零 level，其余为 0", () => {
  const days = buildHeatmapDays(ROWS, { from: "2026-04-12", to: "2026-05-09" });
  const recorded = days.filter((d) => !d.placeholder && d.level > 0);
  assert.equal(recorded.length, 4);
  assert.equal(days.filter((d) => d.placeholder).length, days.length - 28);
  assert.equal(days.length % 7, 0);
  const onlyRecord = days.find((d) => d.date === "2026-04-21");
  assert.ok(onlyRecord);
  assert.equal(onlyRecord.level, 1);
  assert.equal(onlyRecord.value, 0);
});

test("buildHeatmapDays: 空输入且未指定范围时返回空数组", () => {
  assert.deepEqual(buildHeatmapDays([]), []);
});
