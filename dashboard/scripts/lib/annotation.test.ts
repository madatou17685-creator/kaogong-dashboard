import assert from "node:assert/strict";
import test from "node:test";
import {
  INK_HISTORY_LIMIT,
  canRedo,
  canUndo,
  createHistory,
  push,
  redo,
  undo,
} from "../../apps/web/src/lib/annotation/history.ts";
import {
  INK_DEFAULT_WIDTH,
  INK_PROFILE_BRUSH,
  INK_PROFILE_WRITING,
  INK_REFERENCE_WIDTH,
  INK_WRITING_WIDTH,
  INK_WRITING_PRESSURE_EMA,
  buildInkPath,
  clampPressure,
  decimateStroke,
  migrateStroke,
  nextPenPressure,
  prepareStrokes,
  sanitizeStrokes,
  smoothPressure,
} from "../../apps/web/src/lib/annotation/ink.ts";
import type { TutorialStroke } from "../../apps/web/src/lib/annotation/ink.ts";

const COLOR = "#2DD4BF";
const WIDTH = 0.004;

function makeStroke(
  points: Array<[number, number]>,
  extra: Partial<TutorialStroke> = {},
): TutorialStroke {
  return { points, color: COLOR, width: WIDTH, ...extra };
}

test("压感钳制：-1 → 0.05，2 → 1，非有限值回退 0.5", () => {
  assert.equal(clampPressure(-1), 0.05);
  assert.equal(clampPressure(2), 1);
  assert.equal(clampPressure(0.42), 0.42);
  assert.equal(clampPressure(Number.NaN), 0.5);
  assert.equal(clampPressure(Number.POSITIVE_INFINITY), 0.5);
});

test("压感 EMA：prev + (raw - prev) * 0.6；无 prev 时直接用钳制值", () => {
  assert.equal(smoothPressure(undefined, 0.9), 0.9);
  assert.ok(Math.abs(smoothPressure(0.2, 0.9) - 0.62) < 1e-12);
  assert.ok(
    Math.abs(smoothPressure(0.5, 0) - (0.5 + (0.05 - 0.5) * 0.6)) < 1e-12,
  );
});

test("压感 EMA：可传自定义 alpha；非法 alpha 回退 0.6", () => {
  assert.ok(
    Math.abs(
      smoothPressure(0.2, 0.9, INK_WRITING_PRESSURE_EMA) -
        (0.2 + (0.9 - 0.2) * INK_WRITING_PRESSURE_EMA),
    ) < 1e-12,
  );
  assert.ok(Math.abs(smoothPressure(0.2, 0.9, Number.NaN) - 0.62) < 1e-12);
  assert.ok(Math.abs(smoothPressure(0.2, 0.9, 2) - 0.9) < 1e-12);
});

test("笔压力预热：前两个样本固定 0.5，之后才走 EMA", () => {
  // Apple Pencil 起笔常报 0.33 / 0，预热期不能被它带细
  assert.equal(nextPenPressure(0.5, 0.33, 0), 0.5);
  assert.equal(nextPenPressure(0.5, 0, 1), 0.5);
  const afterWarmup = nextPenPressure(0.5, 1, 2);
  assert.ok(
    Math.abs(afterWarmup - (0.5 + (1 - 0.5) * INK_WRITING_PRESSURE_EMA)) <
      1e-12,
  );
});

test("书写口径：线宽更粗，profile 默认仍是 brush", () => {
  assert.ok(INK_WRITING_WIDTH > INK_DEFAULT_WIDTH);
  assert.equal(INK_PROFILE_BRUSH.thinning, 0.45);
  assert.equal(INK_PROFILE_BRUSH.streamline, 0.25);
  assert.ok(INK_PROFILE_WRITING.thinning < INK_PROFILE_BRUSH.thinning);
  assert.ok(INK_PROFILE_WRITING.streamline > INK_PROFILE_BRUSH.streamline);
});

test("抽稀：100 个共线点显著减少，首尾与压感同步保留", () => {
  const points: Array<[number, number]> = Array.from(
    { length: 100 },
    (_, index) => [index / 100, 0],
  );
  const pressures = Array.from({ length: 100 }, (_, index) => index / 99);
  const stroke = makeStroke(points, {
    pressures,
    version: 2,
    simulated: false,
  });

  const decimated = decimateStroke(stroke);
  assert.equal(decimated.points.length, 2);
  assert.deepEqual(decimated.points[0], [0, 0]);
  assert.deepEqual(decimated.points[1], [0.99, 0]);
  assert.equal(decimated.pressures?.length, 2);
  assert.equal(decimated.pressures?.[0], 0);
  assert.equal(decimated.pressures?.[1], 1);
});

test("迁移：v1 的 y/height 乘 aspect；v2 幂等；旧数据 simulated=true", () => {
  const legacy = makeStroke([
    [0.5, 0.5],
    [0.6, 0.6],
  ]);
  const migrated = migrateStroke(legacy, 2);

  assert.deepEqual(migrated.points, [
    [0.5, 1],
    [0.6, 1.2],
  ]);
  assert.equal(migrated.version, 2);
  assert.equal(migrated.simulated, true);
  assert.equal(migrated.pressures, undefined);

  const again = migrateStroke(migrated, 3);
  assert.equal(again, migrated);
  assert.deepEqual(again.points, migrated.points);
});

test("path：3 点生成非空 SVG path，以 M 开头、以 Z 结尾", () => {
  const stroke = makeStroke(
    [
      [0.1, 0.1],
      [0.2, 0.2],
      [0.3, 0.1],
    ],
    { version: 2, simulated: true },
  );
  const d = buildInkPath(stroke);
  assert.ok(d.length > 0);
  assert.ok(d.startsWith("M"));
  assert.ok(d.endsWith("Z"));
});

test("path：单点生成 dot path，不抛错", () => {
  const stroke = makeStroke([[0.5, 0.5]], {
    version: 2,
    simulated: true,
  });
  const d = buildInkPath(stroke);
  assert.ok(d.length > 0);
  assert.ok(d.startsWith("M"));
  assert.ok(d.endsWith("Z"));
});

test("path：writing profile 与 brush 不同，缺省 profile 仍等于 brush", () => {
  const stroke = makeStroke(
    [
      [0.1, 0.1],
      [0.2, 0.15],
      [0.3, 0.2],
      [0.4, 0.15],
      [0.5, 0.1],
    ],
    { version: 2, simulated: false, pressures: [0.5, 0.7, 0.9, 0.7, 0.5] },
  );
  const brush = buildInkPath(stroke);
  assert.equal(buildInkPath(stroke, { profile: INK_PROFILE_BRUSH }), brush);

  const writing = buildInkPath(stroke, { profile: INK_PROFILE_WRITING });
  assert.ok(writing.length > 0);
  assert.ok(writing.startsWith("M"));
  assert.ok(writing.endsWith("Z"));
  assert.notEqual(writing, brush);
});

test("sanitize：丢弃 NaN / 空点 / 非法 width；pressures 长度不匹配时只丢压感", () => {
  const strokes = sanitizeStrokes([
    {
      points: [
        [0.1, 0.2],
        [Number.NaN, 0.3],
      ],
      color: "#fff",
      width: WIDTH,
    },
    { points: [], color: "#fff", width: WIDTH },
    { points: [[0.2, 0.2]], color: "#fff", width: 0 },
    {
      points: [
        [0.3, 0.4],
        [0.5, 0.6],
      ],
      pressures: [-1, 2],
      color: "#fff",
      width: WIDTH,
    },
    {
      points: [[0.7, 0.8]],
      pressures: [0.4, 0.6],
      color: "#fff",
      width: WIDTH,
    },
  ]);

  assert.equal(strokes.length, 3);
  assert.deepEqual(strokes[0]?.points, [[0.1, 0.2]]);
  assert.deepEqual(strokes[1]?.pressures, [0.05, 1]);
  assert.equal(strokes[2]?.pressures, undefined);
});

test("历史：push/undo/redo；新操作清空 redo；最多 50 步", () => {
  const empty: TutorialStroke[] = [];
  const one = [makeStroke([[0.1, 0.1]])];
  const two = [makeStroke([[0.1, 0.1]]), makeStroke([[0.2, 0.2]])];

  let history = createHistory(empty);
  assert.equal(canUndo(history), false);
  assert.equal(canRedo(history), false);

  history = push(history, one);
  history = push(history, two);
  assert.equal(history.present, two);
  assert.equal(canUndo(history), true);

  history = undo(history);
  assert.equal(history.present, one);
  history = undo(history);
  assert.equal(history.present, empty);
  assert.equal(canUndo(history), false);

  history = redo(history);
  assert.equal(history.present, one);
  history = redo(history);
  assert.equal(history.present, two);
  assert.equal(canRedo(history), false);

  history = undo(history);
  history = push(history, [makeStroke([[0.3, 0.3]])]);
  assert.equal(canRedo(history), false);

  let capped = createHistory(empty);
  for (let index = 0; index < 60; index += 1) {
    capped = push(capped, [makeStroke([[index / 100, index / 100]])]);
  }
  assert.equal(capped.past.length, INK_HISTORY_LIMIT);
});

test("prepareStrokes：v1 用 aspect 迁移，v2 保持原值；参考宽度为 1000", () => {
  assert.equal(INK_REFERENCE_WIDTH, 1000);

  const prepared = prepareStrokes(
    [
      { points: [[0.1, 0.1]], color: COLOR, width: WIDTH },
      {
        points: [[0.2, 0.2]],
        color: COLOR,
        width: WIDTH,
        version: 2,
        simulated: false,
      },
    ],
    2,
  );

  assert.equal(prepared.length, 2);
  assert.equal(prepared[0]?.version, 2);
  assert.deepEqual(prepared[0]?.points, [[0.1, 0.2]]);
  assert.equal(prepared[0]?.simulated, true);
  assert.deepEqual(prepared[1]?.points, [[0.2, 0.2]]);
  assert.equal(prepared[1]?.simulated, false);
});
