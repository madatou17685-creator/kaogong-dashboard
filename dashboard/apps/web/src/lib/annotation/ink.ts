import type { InkPixel } from "./ink-canvas.ts";

/**
 * 笔迹数据契约（T9.11a / M21）
 *
 * 这里只管**存什么、怎么校验、怎么迁移**，不画一个像素。
 * 渲染在内核 `ink-canvas.ts`（粉笔 `draftDirective` 的移植）。
 *
 * 坐标口径（v2）：
 * - 存储：`x / 卡片宽`、`y / 卡片宽`（等比；y 可以 > 1）
 * - 渲染：乘画布宽度后交给 canvas 内核
 *
 * 为什么 x/y 都除宽度：卡宽变化时笔迹等比缩放，不会随高度变化被拉扁。
 * M21 之前 y 除的是高度（v1），`migrateStroke` 负责乘回 aspect。
 */

/** 参考宽度：压感点、线宽等“像素量”在归一化空间的换算基准 */
export const INK_REFERENCE_WIDTH = 1000;

export const INK_DEFAULT_COLOR = "#b54825";

export function normalizeInkColor(value: string): string | null {
  const trimmed = value.trim();
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed;
  const match = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(trimmed);
  if (!match) return null;
  const channel = (raw: string | undefined): string => {
    const value = Math.max(0, Math.min(255, Math.round(Number(raw))));
    return value.toString(16).padStart(2, "0");
  };
  return `#${channel(match[1])}${channel(match[2])}${channel(match[3])}`;
}

/** 旧数据缺 width 时的兜底 */
export const INK_DEFAULT_WIDTH = 0.004;

/**
 * 墨点直径（CSS px）。
 *
 * 粉笔内核的公式是 `clamp(pressure * 0.4, 2, 4)`，而压感取值恒在 0–1，
 * 结果**恒为 2**——压感不参与线宽。这里直接取那个结果值，不留假参数。
 */
export const INK_PEN_SIZE_PX = 2;

/** 橡皮直径（CSS px）：粉笔 0.016 × 1024 = 16.384，与笔触大小无关 */
export const INK_ERASER_SIZE_PX = 16.384;

/** 书写面淡横线间距（CSS px） */
export const INK_RULED_SPACING_PX = 28;

export const INK_MIN_PRESSURE = 0;
export const INK_MAX_PRESSURE = 1;

/** 相邻采样点的最小归一化距离；小于它不收点（去重复事件） */
export const INK_MIN_POINT_DISTANCE = 0.5 / INK_REFERENCE_WIDTH;

export type InkPoint = [number, number];

/**
 * `ink` = 墨迹；`erase` = 一笔像素擦除。
 *
 * 橡皮必须作为**笔画**进历史栈，否则 undo 无法还原被擦掉的像素，
 * redo 也无法重放擦除顺序。粉笔的做法相同（kEraser 入 strokeStack）。
 * 缺省（旧数据）按 `ink` 处理。
 */
export type InkStrokeKind = "ink" | "erase";

export interface TutorialStroke {
  /** x/卡片宽、y/卡片宽（等比；y 可 > 1） */
  points: InkPoint[];
  /** 0–1，与 points 等长；旧数据没有。粉笔存而不用，仅为兼容保留 */
  pressures?: number[];
  color: string;
  /** 基础线宽 / 卡片宽；橡皮笔是橡皮直径 / 卡片宽 */
  width: number;
  /** 1/缺省 = 旧数据（y/高度）；2 = 新数据（y/宽度） */
  version?: 1 | 2;
  /** true = 鼠标/手指；M21 起不参与渲染，仅为兼容保留 */
  simulated?: boolean;
  /** 缺省 = ink */
  kind?: InkStrokeKind;
}

export interface TutorialAnnotation {
  strokes: TutorialStroke[];
  /** 保存时 卡片高/宽 */
  aspect?: number;
  updatedAt: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/** 压感钳制：0 → 0，2 → 1；非有限值回退 0.5。压感直通，不做低通滤波。 */
export function clampPressure(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return Math.min(INK_MAX_PRESSURE, Math.max(INK_MIN_PRESSURE, value));
}

/** 是否橡皮笔 */
export function isEraseStroke(stroke: TutorialStroke): boolean {
  return stroke.kind === "erase";
}

/** 把 px 笔触换算成归一化线宽 */
export function strokeWidthFromPx(
  penSizePx: number,
  surfaceWidthPx: number,
): number {
  if (!(surfaceWidthPx > 0) || !(penSizePx > 0)) return INK_DEFAULT_WIDTH;
  return penSizePx / surfaceWidthPx;
}

/** 橡皮直径的归一化值（按当前书写面宽度换算） */
export function eraserWidth(surfaceWidthPx: number): number {
  return strokeWidthFromPx(INK_ERASER_SIZE_PX, surfaceWidthPx);
}

/**
 * 归一化笔迹 → 画布像素。`surfaceWidthPx` 是画布 backing store 宽度。
 * x、y 都乘宽度：y 本来就是 y/宽度。
 */
export function strokePixels(
  stroke: TutorialStroke,
  surfaceWidthPx: number,
): InkPixel[] {
  const pressures = stroke.pressures;
  return stroke.points.map((point, index) => ({
    x: point[0] * surfaceWidthPx,
    y: point[1] * surfaceWidthPx,
    pressure: pressures?.[index] ?? 0.5,
  }));
}

/** 这一笔在给定书写面上的墨点直径（px） */
export function strokeDotDiameter(
  stroke: TutorialStroke,
  surfaceWidthPx: number,
): number {
  return Math.max(1, stroke.width * surfaceWidthPx);
}

/**
 * 笔迹数据指纹：只依赖存盘数据，不依赖渲染器。
 *
 * canvas 版没有 `<path d>` 可以给 e2e 比对「重排/旋转后笔迹有没有被改动」，
 * 于是把「笔数 + 点数 + 坐标和」压成一个短串挂在 canvas 上。
 * 同一份数据在任何重排后都必须给出同一个串。
 */
export function inkSignature(strokes: readonly TutorialStroke[]): string {
  let points = 0;
  let sum = 0;
  for (const stroke of strokes) {
    points += stroke.points.length;
    for (const [x, y] of stroke.points) sum += x * 1000 + y;
  }
  return `${strokes.length}-${points}-${Math.round(sum * 1000)}`;
}

/**
 * 过滤非法笔迹：非有限坐标、空 points、width ≤ 0。
 * pressures 长度不匹配时只丢 pressures，不丢整笔。
 */
export function sanitizeStrokes(input: unknown): TutorialStroke[] {
  if (!Array.isArray(input)) return [];
  const strokes: TutorialStroke[] = [];

  for (const raw of input) {
    if (!isRecord(raw)) continue;

    const rawPoints = Array.isArray(raw.points) ? raw.points : [];
    const points: InkPoint[] = [];
    for (const rawPoint of rawPoints) {
      if (!Array.isArray(rawPoint) || rawPoint.length < 2) continue;
      const x = rawPoint[0];
      const y = rawPoint[1];
      if (!isFiniteNumber(x) || !isFiniteNumber(y)) continue;
      points.push([x, y]);
    }
    if (points.length === 0) continue;

    let width = INK_DEFAULT_WIDTH;
    if (raw.width !== undefined) {
      if (!isFiniteNumber(raw.width) || raw.width <= 0) continue;
      width = raw.width;
    }

    const color =
      typeof raw.color === "string" && raw.color.trim().length > 0
        ? raw.color
        : INK_DEFAULT_COLOR;

    let pressures: number[] | undefined;
    if (Array.isArray(raw.pressures) && raw.pressures.length === points.length) {
      pressures = raw.pressures.map((value) =>
        isFiniteNumber(value) ? clampPressure(value) : 0.5,
      );
    }

    const version = raw.version === 2 ? 2 : raw.version === 1 ? 1 : undefined;
    const simulated =
      typeof raw.simulated === "boolean" ? raw.simulated : undefined;
    const kind: InkStrokeKind | undefined =
      raw.kind === "erase" ? "erase" : raw.kind === "ink" ? "ink" : undefined;

    const stroke: TutorialStroke = { points, color, width };
    if (pressures) stroke.pressures = pressures;
    if (version !== undefined) stroke.version = version;
    if (simulated !== undefined) stroke.simulated = simulated;
    if (kind !== undefined) stroke.kind = kind;
    strokes.push(stroke);
  }

  return strokes;
}

/**
 * 旧数据迁移：v1 的 y 是 y/height，乘 aspect（height/width）得到 y/width。
 * version=2 幂等，直接返回原对象（保持引用，避免重放时重算）。
 */
export function migrateStroke(
  stroke: TutorialStroke,
  aspect: number,
): TutorialStroke {
  if (stroke.version === 2) return stroke;

  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const points = stroke.points.map(
    ([x, y]) => [roundTo(x, 4), roundTo(y * safeAspect, 4)] as InkPoint,
  );

  const migrated: TutorialStroke = {
    points,
    color: stroke.color,
    width: stroke.width,
    version: 2,
    simulated: stroke.simulated ?? true,
  };
  if (stroke.kind) migrated.kind = stroke.kind;
  if (stroke.pressures && stroke.pressures.length === points.length) {
    migrated.pressures = stroke.pressures.map((value) => roundTo(value, 3));
  }
  return migrated;
}

/** sanitize + 迁移；渲染前调用一次 */
export function prepareStrokes(
  input: unknown,
  aspect: number,
): TutorialStroke[] {
  return sanitizeStrokes(input).map((stroke) => migrateStroke(stroke, aspect));
}

/** 取当前 aspect（高/宽）；宽度为 0/非有限时回退 1 */
export function resolveAspect(
  savedAspect: number | undefined,
  width: number,
  height: number,
): number {
  if (
    savedAspect !== undefined &&
    Number.isFinite(savedAspect) &&
    savedAspect > 0
  ) {
    return savedAspect;
  }
  if (width > 0 && Number.isFinite(width) && Number.isFinite(height)) {
    const aspect = height / width;
    if (aspect > 0) return aspect;
  }
  return 1;
}
