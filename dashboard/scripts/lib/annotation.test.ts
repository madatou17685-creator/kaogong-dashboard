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
  INK_MIN_POINT_DISTANCE,
  INK_PEN_SIZE_PX,
  INK_REFERENCE_WIDTH,
  clampPressure,
  eraserWidth,
  inkSignature,
  isEraseStroke,
  migrateStroke,
  prepareStrokes,
  resolveAspect,
  sanitizeStrokes,
  strokeDotDiameter,
  strokePixels,
  strokeWidthFromPx,
} from "../../apps/web/src/lib/annotation/ink.ts";
import {
  INK_DOT_DIAMETER_PX,
  INK_DOT_STEP_PX,
  INK_DOTS_PER_PX,
  INK_ERASER_RADIUS_PX,
  INK_ERASER_SAMPLE_PX,
  INK_HALO_ALPHA,
  INK_HALO_EXTRA_PX,
  INK_MAX_POINTS,
  cardinal,
  clientToPixel,
  eraseAlong,
  extraPoint,
  paintAll,
  paintIncremental,
  paintSegment,
  parseInkColor,
  trimToLimit,
  type InkContext,
} from "../../apps/web/src/lib/annotation/ink-canvas.ts";
import type { TutorialStroke } from "../../apps/web/src/lib/annotation/ink.ts";
import {
  INK_SETTINGS_DEFAULT,
  INK_SETTINGS_STORAGE_KEY,
  inkStrokeWidth,
  sanitizeInkSettings,
} from "../../apps/web/src/lib/annotation/ink-settings.ts";

/**
 * 笔迹内核回归（M21）
 *
 * 内核是粉笔 `draftDirective` 的移植，口径见 docs/adr/0002-ink-canvas.md。
 * 这里锁三件事：数据契约（sanitize/migrate）、引擎不变量（光晕先于实心、
 * 点距 ≥1px、增量只保留尾部 3 点）、以及“落笔即所见”的存储换算。
 */

const COLOR = "#2DD4BF";
const WIDTH = 0.004;

function makeStroke(
  points: Array<[number, number]>,
  extra: Partial<TutorialStroke> = {},
): TutorialStroke {
  return { points, color: COLOR, width: WIDTH, version: 2, ...extra };
}

interface RecordedOp {
  kind: "arc" | "fill" | "stroke" | "begin";
  x: number;
  y: number;
  radius: number;
  alpha: number;
}

function recorder(): { ctx: InkContext; ops: RecordedOp[] } {
  const ops: RecordedOp[] = [];
  const ctx: InkContext = {
    strokeStyle: "",
    fillStyle: "",
    lineWidth: 1,
    lineCap: "round",
    lineJoin: "round",
    beginPath() {
      ops.push({ kind: "begin", x: 0, y: 0, radius: 0, alpha: 0 });
    },
    arc(x, y, radius) {
      const match = /,([0-9.]+)\)$/.exec(String(ctx.strokeStyle));
      ops.push({
        kind: "arc",
        x,
        y,
        radius,
        alpha: match ? Number(match[1]) : Number.NaN,
      });
    },
    fill() {
      ops.push({ kind: "fill", x: 0, y: 0, radius: 0, alpha: 0 });
    },
    stroke() {
      ops.push({ kind: "stroke", x: 0, y: 0, radius: 0, alpha: 0 });
    },
    moveTo() {},
    lineTo() {},
    clearRect() {},
  };
  return { ctx, ops };
}

test("cardinal：t=0 落在 p1，t=1 落在 p2，共线不过冲", () => {
  const p0 = 0;
  const p1 = 10;
  const p2 = 20;
  const p3 = 30;
  assert.equal(cardinal(p0, p1, p2, p3, 0), p1);
  assert.equal(cardinal(p0, p1, p2, p3, 1), p2);
  assert.equal(cardinal(p0, p1, p2, p3, 0.5), 15);
  for (let t = 0; t <= 1; t += 0.05) {
    const value = cardinal(p0, p1, p2, p3, t);
    assert.ok(value >= p1 && value <= p2);
  }
});

test("cardinal：tension 0 时系数与标准 Catmull-Rom 一致", () => {
  // 标准 CR 在 t=0.5 用 (-1/16, 9/16, 9/16, -1/16)
  assert.equal(cardinal(0, 16, 32, 48, 0.5), 24);
  // 0*0 + 8*9/16 + 16*9/16 + 64*(-1/16) = 4.5 + 9 - 4
  assert.equal(cardinal(0, 8, 16, 64, 0.5), 9.5);
});

test("光晕先于实心：同一次 paintSegment 里 0.1 的那一遍必须在前", () => {
  const { ctx, ops } = recorder();
  paintSegment(
    ctx,
    { x: 0, y: 0, pressure: 0.5 },
    { x: 10, y: 0, pressure: 0.5 },
    { x: 20, y: 0, pressure: 0.5 },
    { x: 30, y: 0, pressure: 0.5 },
    parseInkColor(COLOR),
  );

  const ghostIndex = ops.findIndex(
    (op) => op.kind === "arc" && Math.abs(op.alpha - INK_HALO_ALPHA) < 1e-9,
  );
  const solidIndex = ops.findIndex(
    (op) => op.kind === "arc" && Math.abs(op.alpha - 1) < 1e-9,
  );
  assert.ok(ghostIndex > 0, "缺少光晕 pass");
  assert.ok(solidIndex > ghostIndex, "实心 pass 必须画在光晕之后");
});

test("光晕半径比实心大 1px；落点曼哈顿间距恒 ≥1px", () => {
  const { ctx, ops } = recorder();
  paintSegment(
    ctx,
    { x: 0, y: 0, pressure: 0.5 },
    { x: 10, y: 3, pressure: 0.5 },
    { x: 20, y: 8, pressure: 0.5 },
    { x: 30, y: 15, pressure: 0.5 },
    parseInkColor(COLOR),
  );

  const arcs = ops.filter((op) => op.kind === "arc");
  const ghost = arcs.filter((op) => Math.abs(op.alpha - 0.1) < 1e-9);
  const solid = arcs.filter((op) => Math.abs(op.alpha - 1) < 1e-9);
  const solidRadius = INK_DOT_DIAMETER_PX / 2;

  assert.ok(ghost.length > 1 && solid.length > 1);
  for (const op of ghost) {
    assert.equal(op.radius, solidRadius + INK_HALO_EXTRA_PX);
  }
  for (const op of solid) assert.equal(op.radius, solidRadius);

  for (const pass of [ghost, solid]) {
    for (let index = 1; index < pass.length; index += 1) {
      const prev = pass[index - 1];
      const next = pass[index];
      assert.ok(prev && next);
      const manhattan = Math.abs(prev.x - next.x) + Math.abs(prev.y - next.y);
      assert.ok(
        manhattan >= INK_DOT_STEP_PX,
        `落点间距 ${manhattan} 小于阈值 ${INK_DOT_STEP_PX}`,
      );
    }
  }
});

test("采样密度 20 样本/px；短段 fill、长段 stroke", () => {
  assert.equal(INK_DOTS_PER_PX, 20);

  const short = recorder();
  paintSegment(
    short.ctx,
    { x: 0, y: 0, pressure: 0.5 },
    { x: 0, y: 0, pressure: 0.5 },
    { x: 1, y: 0, pressure: 0.5 },
    { x: 1, y: 0, pressure: 0.5 },
    parseInkColor(COLOR),
  );
  assert.ok(short.ops.some((op) => op.kind === "fill"));

  const long = recorder();
  paintSegment(
    long.ctx,
    { x: 0, y: 0, pressure: 0.5 },
    { x: 0, y: 0, pressure: 0.5 },
    { x: 40, y: 0, pressure: 0.5 },
    { x: 40, y: 0, pressure: 0.5 },
    parseInkColor(COLOR),
  );
  assert.ok(long.ops.some((op) => op.kind === "stroke"));
  assert.ok(!long.ops.some((op) => op.kind === "fill"));
});

test("增量绘制：就地 shift，只留尾部 3 个控制点", () => {
  const { ctx } = recorder();
  const live = [
    { x: 0, y: 0, pressure: 0.5 },
    { x: 5, y: 1, pressure: 0.5 },
    { x: 10, y: 4, pressure: 0.5 },
    { x: 15, y: 9, pressure: 0.5 },
    { x: 20, y: 16, pressure: 0.5 },
  ];

  paintIncremental(ctx, live, parseInkColor(COLOR));
  assert.equal(live.length, 3);
  assert.deepEqual(live[0], { x: 10, y: 4, pressure: 0.5 });
  assert.deepEqual(live[2], { x: 20, y: 16, pressure: 0.5 });

  const tiny = [{ x: 0, y: 0, pressure: 0.5 }];
  assert.equal(paintIncremental(ctx, tiny, parseInkColor(COLOR)), 1);
  assert.equal(tiny.length, 1);
});

test("重放：paintAll 不修改入参", () => {
  const { ctx, ops } = recorder();
  const points = [
    { x: 0, y: 0, pressure: 0.5 },
    { x: 6, y: 2, pressure: 0.5 },
    { x: 12, y: 6, pressure: 0.5 },
    { x: 18, y: 12, pressure: 0.5 },
    { x: 24, y: 20, pressure: 0.5 },
  ];
  const snapshot = points.map((point) => ({ ...point }));
  paintAll(ctx, points, parseInkColor(COLOR));
  assert.deepEqual(points, snapshot);
  // 5 点 → 2 段曲线 → 每段两遍 → 至少 4 次 beginPath
  assert.ok(ops.filter((op) => op.kind === "begin").length >= 4);
});

test("端点补点：朝远离 next 的方向外推，压感按斜率外推", () => {
  const prev = { x: 10, y: 10, pressure: 0.4 };
  const next = { x: 20, y: 20, pressure: 0.2 };
  const extra = extraPoint(prev, next);
  assert.ok(extra.x < prev.x, "prev 在 next 左侧时必须继续往左");
  assert.ok(extra.y < prev.y);
  assert.ok(extra.pressure > prev.pressure);

  const right = extraPoint(
    { x: 20, y: 20, pressure: 0.4 },
    { x: 10, y: 10, pressure: 0.2 },
  );
  assert.ok(right.x > 20, "prev 在 next 右侧时必须继续往右");

  const clamped = extraPoint(
    { x: 0, y: 0, pressure: 0.1 },
    { x: 5, y: 5, pressure: 0.9 },
  );
  assert.equal(clamped.pressure, 0.1, "外推压感为负时回落前一点压感");
});

test("橡皮：沿折线每 10px 采一个圆骨架，半径 8.192px", () => {
  assert.equal(INK_ERASER_RADIUS_PX, 8.192);
  assert.equal(INK_ERASER_SAMPLE_PX, 10);

  const rects: Array<{ x: number; y: number; w: number; h: number }> = [];
  const ctx: InkContext = {
    strokeStyle: "",
    fillStyle: "",
    lineWidth: 1,
    lineCap: "round",
    lineJoin: "round",
    beginPath() {},
    arc() {},
    fill() {},
    stroke() {},
    moveTo() {},
    lineTo() {},
    clearRect(x, y, w, h) {
      rects.push({ x, y, w, h });
    },
  };

  eraseAlong(
    ctx,
    { x: 0, y: 0, pressure: 0 },
    { x: 30, y: 0, pressure: 0 },
    INK_ERASER_RADIUS_PX,
  );

  // 30px 跨 3 段 → 起点 + 2 个中间圆心；每个圆心按半径展开成水平条带
  assert.ok(rects.length >= 3 * 8);
  for (const rect of rects) {
    assert.ok(rect.w >= 0 && rect.h >= 0);
  }
});

test("坐标换算：按画布宽度缩放，越界点不裁剪", () => {
  const rect = { left: 100, top: 50, width: 600, height: 300 };
  assert.deepEqual(clientToPixel(100, 50, rect, 600), {
    x: 0,
    y: 0,
    pressure: 0,
  });
  const outside = clientToPixel(1000, 500, rect, 600);
  assert.ok(outside);
  assert.ok(outside.x > 600, "越界点必须保留，交给 canvas 裁剪");
  assert.ok(outside.y > 300);
  assert.equal(clientToPixel(0, 0, { ...rect, width: 0 }, 600), null);

  const scaled = clientToPixel(400, 50, rect, 1200);
  assert.ok(scaled);
  assert.equal(scaled.x, 600);
});

test("单笔点数安全阀：不超限原样返回，超限等距压到上限", () => {
  const small = Array.from({ length: 10 }, (_, index) => index);
  assert.equal(trimToLimit(small), small);

  const big = Array.from({ length: INK_MAX_POINTS + 500 }, (_, index) => index);
  const trimmed = trimToLimit(big);
  assert.equal(trimmed.length, INK_MAX_POINTS);
  assert.equal(trimmed[0], 0);
  assert.equal(trimmed[trimmed.length - 1], big[big.length - 1]);
});

test("笔迹指纹：同一份数据稳定，改一个坐标就变", () => {
  const a = makeStroke([
    [0.1, 0.2],
    [0.3, 0.4],
  ]);
  const b = makeStroke([
    [0.5, 0.6],
    [0.7, 0.8],
  ]);
  assert.equal(inkSignature([a, b]), inkSignature([a, b]));
  assert.notEqual(
    inkSignature([a, b]),
    inkSignature([a, makeStroke([[0.5, 0.6], [0.7, 0.81]])]),
  );
});

test("压感钳制：-1 → 0，2 → 1，非有限值回退 0.5", () => {
  assert.equal(clampPressure(-1), 0);
  assert.equal(clampPressure(2), 1);
  assert.equal(clampPressure(0.37), 0.37);
  assert.equal(clampPressure(Number.NaN), 0.5);
  assert.equal(clampPressure(Number.POSITIVE_INFINITY), 0.5);
});

test("sanitize：丢弃 NaN / 空点 / 非法 width；pressures 不匹配只丢压感", () => {
  const strokes = sanitizeStrokes([
    {
      points: [
        [0.1, 0.2],
        [Number.NaN, 0.3],
      ],
      color: COLOR,
      width: WIDTH,
    },
    { points: [], color: COLOR, width: WIDTH },
    { points: [[0.2, 0.2]], color: COLOR, width: 0 },
    {
      points: [
        [0.3, 0.4],
        [0.5, 0.6],
      ],
      pressures: [0.4],
      color: COLOR,
      width: WIDTH,
    },
  ]);

  assert.equal(strokes.length, 2);
  assert.equal(strokes[0]?.points.length, 1);
  assert.equal(strokes[1]?.pressures, undefined);
  assert.equal(strokes[1]?.color, COLOR);
});

test("sanitize：kind=erase 保留，未知 kind 不当成橡皮", () => {
  const [erase] = sanitizeStrokes([
    {
      points: [
        [0.1, 0.1],
        [0.2, 0.2],
      ],
      color: COLOR,
      width: 0.02,
      kind: "erase",
    },
  ]);
  assert.ok(erase);
  assert.equal(isEraseStroke(erase), true);

  const [plain] = sanitizeStrokes([
    {
      points: [
        [0.1, 0.1],
        [0.2, 0.2],
      ],
      color: COLOR,
      width: 0.02,
      kind: "blur",
    },
  ]);
  assert.ok(plain);
  assert.equal(isEraseStroke(plain), false);
});

test("线宽换算：2px / 621px；非法入参回落默认宽度", () => {
  assert.ok(Math.abs(strokeWidthFromPx(2, 621) - 2 / 621) < 1e-12);
  assert.equal(strokeWidthFromPx(0, 621), INK_DEFAULT_WIDTH);
  assert.equal(strokeWidthFromPx(4, 0), INK_DEFAULT_WIDTH);
  assert.ok(Math.abs(eraserWidth(621) - INK_ERASER_SIZE_PX / 621) < 1e-12);
});

test("归一化 → 像素：x、y 都乘书写面宽度；线宽换算成墨点直径", () => {
  const stroke = makeStroke(
    [
      [0.1, 0.2],
      [0.3, 0.4],
    ],
    { pressures: [0.2, 0.8] },
  );
  const pixels = strokePixels(stroke, 1000);
  assert.deepEqual(pixels[0], { x: 100, y: 200, pressure: 0.2 });
  assert.deepEqual(pixels[1], { x: 300, y: 400, pressure: 0.8 });
  assert.equal(
    strokeDotDiameter(makeStroke([[0, 0]], { width: 0.002 }), 1000),
    2,
  );
  // 极端小的 width 保底 1px，避免 0 直径画不出东西
  assert.equal(strokeDotDiameter(makeStroke([[0, 0]], { width: 1e-9 }), 10), 1);
});

test("迁移：v1 的 y/height 乘 aspect；v2 幂等；kind 不丢", () => {
  const legacy = migrateStroke(
    { points: [[0.5, 0.5]], color: COLOR, width: WIDTH },
    2,
  );
  assert.equal(legacy.version, 2);
  assert.deepEqual(legacy.points[0], [0.5, 1]);
  assert.equal(legacy.simulated, true);

  const v2 = makeStroke([[0.1, 0.2]], { simulated: false });
  assert.equal(migrateStroke(v2, 3), v2);

  const erase = migrateStroke(
    {
      points: [[0.1, 0.2]],
      color: COLOR,
      width: WIDTH,
      kind: "erase",
    },
    1,
  );
  assert.equal(erase.kind, "erase");
});

test("prepareStrokes：v1 用 aspect 迁移，v2 保持原值；参考宽度 1000", () => {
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
  assert.equal(prepared[1]?.simulated, false);
});

test("resolveAspect：优先保存值，其次当前比例，非法回退 1", () => {
  assert.equal(resolveAspect(0.5, 100, 300), 0.5);
  assert.equal(resolveAspect(undefined, 100, 300), 3);
  assert.equal(resolveAspect(Number.NaN, 0, 300), 1);
});

test("设置：只有笔触大小；v1 的旧字段被忽略", () => {
  assert.equal(INK_SETTINGS_STORAGE_KEY, "kg:ink:settings:v2");
  assert.deepEqual(INK_SETTINGS_DEFAULT, { sizePx: INK_PEN_SIZE_PX });
  assert.deepEqual(
    sanitizeInkSettings({
      sizePx: 6,
      thinning: 0.58,
      smoothing: 0.5,
      streamline: 0.5,
    }),
    { sizePx: 6 },
  );
  assert.deepEqual(sanitizeInkSettings({ sizePx: -3 }), { sizePx: 1 });
  assert.deepEqual(sanitizeInkSettings({ sizePx: 99 }), { sizePx: 20 });
  assert.deepEqual(sanitizeInkSettings(null), { sizePx: INK_PEN_SIZE_PX });
});

test("设置 → 线宽：按书写面宽度换算归一化值", () => {
  assert.ok(Math.abs(inkStrokeWidth({ sizePx: 2 }, 500) - 2 / 500) < 1e-12);
});

test("内核常量与粉笔一致", () => {
  assert.equal(INK_DOT_DIAMETER_PX, 2);
  assert.equal(INK_HALO_EXTRA_PX, 1);
  assert.equal(INK_HALO_ALPHA, 0.1);
  assert.equal(INK_DOTS_PER_PX, 20);
  assert.equal(INK_DOT_STEP_PX, 1);
  assert.equal(INK_PEN_SIZE_PX, 2);
  assert.equal(INK_ERASER_SIZE_PX, 16.384);
  assert.ok(INK_MIN_POINT_DISTANCE > 0);
});

test("历史：push/undo/redo；新操作清空 redo；最多 50 步", () => {
  const empty: TutorialStroke[] = [];
  const one = [makeStroke([[0.1, 0.1]])];
  const two = [...one, makeStroke([[0.2, 0.2]])];

  let history = createHistory(empty);
  assert.equal(canUndo(history), false);
  assert.equal(canRedo(history), false);

  history = push(history, one);
  history = push(history, two);
  assert.equal(history.present, two);
  assert.equal(canUndo(history), true);

  history = undo(history);
  assert.equal(history.present, one);
  assert.equal(canRedo(history), true);

  history = redo(history);
  assert.equal(history.present, two);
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
