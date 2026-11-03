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
  INK_ERASER_SIZE_PX,
  INK_PEN_SIZE_PX,
  INK_REFERENCE_WIDTH,
  INK_STROKE_OPTIONS_DEFAULT,
  INK_STROKE_OPTIONS_LEGACY,
  INK_TAPER_RATIO,
  buildInkPath,
  clampPressure,
  decimateStroke,
  eraserRadius,
  hitTestStroke,
  migrateStroke,
  prepareStrokes,
  sanitizeInkStrokeOptions,
  sanitizeStrokes,
  strokeWidthFromPx,
} from "../../apps/web/src/lib/annotation/ink.ts";
import type { TutorialStroke } from "../../apps/web/src/lib/annotation/ink.ts";
import {
  INK_SETTINGS_DEFAULT,
  inkOptionsFromSettings,
  inkStrokeWidth,
  sanitizeInkSettings,
} from "../../apps/web/src/lib/annotation/ink-settings.ts";

const COLOR = "#2DD4BF";
const WIDTH = 0.004;

function makeStroke(
  points: Array<[number, number]>,
  extra: Partial<TutorialStroke> = {},
): TutorialStroke {
  return { points, color: COLOR, width: WIDTH, ...extra };
}

test("压感钳制：-1 → 0，2 → 1，非有限值回退 0.5", () => {
  assert.equal(clampPressure(-1), 0);
  assert.equal(clampPressure(2), 1);
  assert.equal(clampPressure(0.42), 0.42);
  assert.equal(clampPressure(Number.NaN), 0.5);
  assert.equal(clampPressure(Number.POSITIVE_INFINITY), 0.5);
});

test("压感直通：sanitize 只钳制，不做 EMA/预热", () => {
  const [stroke] = sanitizeStrokes([
    {
      points: [
        [0.1, 0.1],
        [0.2, 0.2],
        [0.3, 0.3],
      ],
      pressures: [0.33, 0.71, 0.05],
      color: COLOR,
      width: WIDTH,
    },
  ]);
  // 起笔 0.33 不再被预热成 0.5，中间的 0.71 也不会被低通拉平
  assert.deepEqual(stroke?.pressures, [0.33, 0.71, 0.05]);
});

test("笔触默认口径对齐上岸啦：size 4px / thinning .58 / taper 1.25", () => {
  assert.equal(INK_PEN_SIZE_PX, 4);
  assert.equal(INK_TAPER_RATIO, 1.25);
  assert.deepEqual(INK_STROKE_OPTIONS_DEFAULT, {
    thinning: 0.58,
    smoothing: 0.5,
    streamline: 0.5,
    taperRatio: 1.25,
  });
  // 旧笔沿用 M20.7 之前的钝头口径
  assert.equal(INK_STROKE_OPTIONS_LEGACY.taperRatio, 0);
  assert.equal(INK_STROKE_OPTIONS_LEGACY.thinning, 0.45);
});

test("线宽换算：4px / 621px；非法入参回落默认宽度", () => {
  assert.ok(Math.abs(strokeWidthFromPx(4, 621) - 4 / 621) < 1e-12);
  assert.equal(strokeWidthFromPx(0, 621), INK_DEFAULT_WIDTH);
  assert.equal(strokeWidthFromPx(4, 0), INK_DEFAULT_WIDTH);
  assert.equal(strokeWidthFromPx(4, -10), INK_DEFAULT_WIDTH);
});

test("橡皮半径 = (橡皮 + 笔触) / 2 / 书写面宽度", () => {
  const expected = (INK_ERASER_SIZE_PX + 4) / 2 / 621;
  assert.ok(Math.abs(eraserRadius(621, 4) - expected) < 1e-12);
  // 宽度非法时不炸，按参考宽度兜底
  assert.ok(eraserRadius(0, 4) > 0);
});

test("橡皮命中按线段：长直线中段能擦到，远端擦不到", () => {
  const line = makeStroke(
    [
      [0, 0],
      [1, 0],
    ],
    { version: 2 },
  );
  // 中段（线段距离 0.001）
  assert.equal(hitTestStroke([0.5, 0.001], line, 0.01), true);
  // 远离直线
  assert.equal(hitTestStroke([0.5, 0.5], line, 0.01), false);
  // 越过端点
  assert.equal(hitTestStroke([1.1, 0], line, 0.01), false);
  // 单点笔：按点距离
  const dot = makeStroke([[0.5, 0.5]], { version: 2 });
  assert.equal(hitTestStroke([0.505, 0.5], dot, 0.01), true);
  assert.equal(hitTestStroke([0.6, 0.5], dot, 0.01), false);
  // 空笔永远不命中
  assert.equal(hitTestStroke([0, 0], makeStroke([]), 1), false);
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

test("抽稀保留单笔参数：options 不丢", () => {
  const stroke = makeStroke(
    [
      [0, 0],
      [0.5, 0],
      [1, 0],
    ],
    { version: 2, options: INK_STROKE_OPTIONS_DEFAULT },
  );
  assert.deepEqual(decimateStroke(stroke).options, INK_STROKE_OPTIONS_DEFAULT);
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

test("迁移带上 options，旧数据迁移后仍按新口径渲染", () => {
  const migrated = migrateStroke(
    makeStroke(
      [
        [0.1, 0.1],
        [0.2, 0.2],
      ],
      { options: INK_STROKE_OPTIONS_DEFAULT },
    ),
    2,
  );
  assert.deepEqual(migrated.options, INK_STROKE_OPTIONS_DEFAULT);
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

test("path：新笔带收尖，与旧笔钝头不同；旧笔缺省走 LEGACY", () => {
  const base = makeStroke(
    [
      [0.1, 0.1],
      [0.2, 0.15],
      [0.3, 0.2],
      [0.4, 0.15],
      [0.5, 0.1],
    ],
    { version: 2, simulated: false, pressures: [0.5, 0.7, 0.9, 0.7, 0.5] },
  );

  const legacy = buildInkPath(base);
  assert.equal(
    buildInkPath({ ...base, options: INK_STROKE_OPTIONS_LEGACY }),
    legacy,
  );

  const modern = buildInkPath({
    ...base,
    options: INK_STROKE_OPTIONS_DEFAULT,
  });
  assert.ok(modern.startsWith("M"));
  assert.ok(modern.endsWith("Z"));
  assert.notEqual(modern, legacy);
});

test("path：last 参数可关闭，形状随之不同", () => {
  const stroke = makeStroke(
    [
      [0.1, 0.1],
      [0.2, 0.2],
      [0.3, 0.3],
    ],
    {
      version: 2,
      simulated: false,
      pressures: [0.4, 0.6, 0.8],
      options: INK_STROKE_OPTIONS_DEFAULT,
    },
  );
  assert.notEqual(buildInkPath(stroke, { last: false }), buildInkPath(stroke));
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
  assert.deepEqual(strokes[1]?.pressures, [0, 1]);
  assert.equal(strokes[2]?.pressures, undefined);
});

test("sanitize：单笔参数非法时整块丢弃，合法时按 0–1 钳制", () => {
  assert.equal(sanitizeInkStrokeOptions(null), undefined);
  assert.equal(sanitizeInkStrokeOptions({ thinning: 0.5 }), undefined);
  assert.deepEqual(
    sanitizeInkStrokeOptions({
      thinning: 2,
      smoothing: -1,
      streamline: 0.4,
      taperRatio: 99,
    }),
    { thinning: 1, smoothing: 0, streamline: 0.4, taperRatio: 4 },
  );

  const [kept] = sanitizeStrokes([
    {
      points: [[0.1, 0.1]],
      color: COLOR,
      width: WIDTH,
      options: { thinning: 0.6, smoothing: 0.5, streamline: 0.5, taperRatio: 1.25 },
    },
  ]);
  assert.deepEqual(kept?.options, {
    thinning: 0.6,
    smoothing: 0.5,
    streamline: 0.5,
    taperRatio: 1.25,
  });
});

test("设置：默认值与上岸啦一致；非法字段各自回落", () => {
  assert.deepEqual(INK_SETTINGS_DEFAULT, {
    sizePx: 4,
    thinning: 0.58,
    smoothing: 0.5,
    streamline: 0.5,
  });

  assert.deepEqual(sanitizeInkSettings(null), INK_SETTINGS_DEFAULT);
  assert.deepEqual(
    sanitizeInkSettings({ sizePx: 99, thinning: "x", streamline: -3 }),
    { sizePx: 20, thinning: 0.58, smoothing: 0.5, streamline: 0 },
  );
});

test("设置 → 单笔参数：taper 固定 1.25，size 按书写面宽换算", () => {
  const settings = { ...INK_SETTINGS_DEFAULT, sizePx: 6, thinning: 0.3 };
  assert.deepEqual(inkOptionsFromSettings(settings), {
    thinning: 0.3,
    smoothing: 0.5,
    streamline: 0.5,
    taperRatio: INK_TAPER_RATIO,
  });
  assert.ok(Math.abs(inkStrokeWidth(settings, 600) - 0.01) < 1e-12);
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
  assert.equal(prepared[0]?.simulated, true);
  assert.equal(prepared[0]?.options, undefined);
  assert.equal(prepared[1]?.simulated, false);
});
