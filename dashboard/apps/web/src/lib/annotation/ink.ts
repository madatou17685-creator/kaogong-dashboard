import { getStroke } from "perfect-freehand";

/**
 * 批注笔迹内核（T9.11a）
 *
 * 坐标口径：
 * - 存储：`x / 卡片宽`、`y / 卡片宽`（v2；y 可以 > 1）
 * - 渲染：乘 `INK_REFERENCE_WIDTH` 后再交给 perfect-freehand
 *
 * 为什么必须乘 1000：perfect-freehand 内部 `END_NOISE_THRESHOLD = 3`
 * 按“像素单位”裁剪笔尾噪声。直接把 0–1 坐标喂进去，一条总长 0.5 的
 * 笔画会被整条当成噪声丢掉。统一按 1000 参考宽度计算，再由 SVG
 * `viewBox="0 0 1000 ..."` 缩放到卡片宽度。
 *
 * 本文件是纯函数，不依赖 React / DOM；`scripts/checks/web.ts` 与
 * `node --test` 可直接 import。
 */

/** 路径计算使用的参考宽度；存储仍是 0–1 归一化 */
export const INK_REFERENCE_WIDTH = 1000;

export const INK_DEFAULT_COLOR = "#2DD4BF";
export const INK_DEFAULT_WIDTH = 0.004;

/**
 * 手写（速算草稿）基础线宽。
 * 0.005 × 1000 = 5 参考单位，直径区间 4.1–6.0；
 * 对比 0.004 + thinning 0.45 的 2.38–5.8：细端 +72%，粗细波动 2.4 倍 → 1.5 倍。
 * 同时 size=5 越过 perfect-freehand 内部硬编码的 END_NOISE_THRESHOLD=3。
 */
export const INK_WRITING_WIDTH = 0.005;

export const INK_MIN_PRESSURE = 0.05;
export const INK_MAX_PRESSURE = 1;
/** 压感低通：next = prev + (raw - prev) * EMA */
export const INK_PRESSURE_EMA = 0.6;
/** 手写模式压感低通：Pencil 压力噪声大，0.35 比 0.6 明显更稳 */
export const INK_WRITING_PRESSURE_EMA = 0.35;
/** Apple Pencil 前 1–2 个 pressure 样本常报 0.33/0，预热期固定 0.5 */
export const INK_PRESSURE_WARMUP = 2;

export interface InkProfile {
  /** 压感对线宽的影响；0 = 等宽中性笔 */
  thinning: number;
  /** 位置流线化；越大越平滑，也越滞手 */
  streamline: number;
}

/** 教程批注：保持 M20 之前的渲染口径 */
export const INK_PROFILE_BRUSH: InkProfile = {
  thinning: 0.45,
  streamline: 0.25,
};

/** 速算手写：中性笔观感，抖动更少、粗细更稳 */
export const INK_PROFILE_WRITING: InkProfile = {
  thinning: 0.2,
  streamline: 0.4,
};

/** 0.5 参考单位 = 0.0005 归一化 */
export const INK_MIN_POINT_DISTANCE = 0.5 / INK_REFERENCE_WIDTH;
/** RDP 抽稀容差：0.8 参考单位 */
export const INK_DECIMATE_TOLERANCE = 0.8 / INK_REFERENCE_WIDTH;
export const INK_MAX_POINTS = 2000;

export type InkPoint = [number, number];

export interface TutorialStroke {
  /** x/卡片宽、y/卡片宽（等比；y 可 > 1） */
  points: InkPoint[];
  /** 0–1，与 points 等长；旧数据没有 */
  pressures?: number[];
  color: string;
  /** 基础线宽 / 卡片宽 */
  width: number;
  /** 1/缺省 = 旧数据（y/高度）；2 = 新数据（y/宽度） */
  version?: 1 | 2;
  /** true = 鼠标/手指，速度模拟压感 */
  simulated?: boolean;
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

/** 压感钳制：-1 → 0.05，2 → 1；非有限值回退 0.5 */
export function clampPressure(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return Math.min(INK_MAX_PRESSURE, Math.max(INK_MIN_PRESSURE, value));
}

/** 压感 EMA；previous 缺失时直接返回钳制后的原始值 */
export function smoothPressure(
  previous: number | undefined,
  raw: number,
  alpha: number = INK_PRESSURE_EMA,
): number {
  const clamped = clampPressure(raw);
  if (previous === undefined || !Number.isFinite(previous)) return clamped;
  return previous + (clamped - previous) * clampAlpha(alpha);
}

/**
 * 笔输入的压力样本：前 INK_PRESSURE_WARMUP 个样本固定 0.5，
 * 避免 Apple Pencil 起笔的 0.33/0 直接把笔画画细，之后再走 EMA。
 * sampleIndex 是“已存样本数”，首个样本传 0。
 */
export function nextPenPressure(
  previous: number,
  raw: number,
  sampleIndex: number,
): number {
  if (!Number.isFinite(sampleIndex) || sampleIndex < INK_PRESSURE_WARMUP) {
    return 0.5;
  }
  return smoothPressure(previous, raw, INK_WRITING_PRESSURE_EMA);
}

function clampAlpha(alpha: number): number {
  if (!Number.isFinite(alpha)) return INK_PRESSURE_EMA;
  return Math.min(1, Math.max(0, alpha));
}

/**
 * 过滤非法笔迹：非有限坐标、空 points、width ≤ 0、pressures 长度不匹配。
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

    const stroke: TutorialStroke = { points, color, width };
    if (pressures) stroke.pressures = pressures;
    if (version !== undefined) stroke.version = version;
    if (simulated !== undefined) stroke.simulated = simulated;
    strokes.push(stroke);
  }

  return strokes;
}

/**
 * 旧数据迁移：v1 的 y 是 y/height，乘 aspect（height/width）得到 y/width。
 * version=2 幂等，直接返回原对象（保持引用，避免 memo path 重算）。
 */
export function migrateStroke(
  stroke: TutorialStroke,
  aspect: number,
): TutorialStroke {
  if (stroke.version === 2) return stroke;

  const safeAspect =
    Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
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
  if (stroke.pressures && stroke.pressures.length === points.length) {
    migrated.pressures = stroke.pressures.map((value) => roundTo(value, 3));
  }
  return migrated;
}

/** sanitize + 迁移；渲染前调用一次，不要放在每次 render 的 JSON.stringify 里 */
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

function segmentDistanceSq(
  point: InkPoint,
  start: InkPoint,
  end: InkPoint,
): number {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  if (dx === 0 && dy === 0) {
    const px = point[0] - start[0];
    const py = point[1] - start[1];
    return px * px + py * py;
  }
  const lengthSq = dx * dx + dy * dy;
  let t = ((point[0] - start[0]) * dx + (point[1] - start[1]) * dy) / lengthSq;
  t = Math.max(0, Math.min(1, t));
  const x = start[0] + t * dx;
  const y = start[1] + t * dy;
  const ex = point[0] - x;
  const ey = point[1] - y;
  return ex * ex + ey * ey;
}

/** Ramer–Douglas–Peucker，返回保留点的下标 */
function simplifyIndices(
  points: readonly InkPoint[],
  tolerance: number,
): number[] {
  if (points.length <= 2) return points.map((_, index) => index);

  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const toleranceSq = tolerance * tolerance;
  const stack: Array<[number, number]> = [[0, points.length - 1]];

  while (stack.length > 0) {
    const range = stack.pop();
    if (!range) continue;
    const [first, last] = range;
    let maxDistanceSq = 0;
    let maxIndex = -1;
    const start = points[first];
    const end = points[last];
    if (!start || !end) continue;

    for (let index = first + 1; index < last; index += 1) {
      const point = points[index];
      if (!point) continue;
      const distanceSq = segmentDistanceSq(point, start, end);
      if (distanceSq > maxDistanceSq) {
        maxDistanceSq = distanceSq;
        maxIndex = index;
      }
    }

    if (maxIndex !== -1 && maxDistanceSq > toleranceSq) {
      keep[maxIndex] = 1;
      stack.push([first, maxIndex], [maxIndex, last]);
    }
  }

  const indices: number[] = [];
  for (let index = 0; index < points.length; index += 1) {
    if (keep[index] === 1) indices.push(index);
  }
  return indices;
}

function sampleIndices(indices: readonly number[], limit: number): number[] {
  if (indices.length <= limit) return [...indices];
  const result: number[] = [];
  const step = (indices.length - 1) / (limit - 1);
  let previous = -1;
  for (let index = 0; index < limit; index += 1) {
    const source = indices[Math.round(index * step)];
    if (source === undefined || source === previous) continue;
    result.push(source);
    previous = source;
  }
  const last = indices[indices.length - 1];
  if (last !== undefined && result[result.length - 1] !== last) {
    result.push(last);
  }
  return result;
}

/**
 * 提交前抽稀：RDP + 单笔上限 2000 点；
 * 坐标保留 4 位、压感保留 3 位，pressures 与 points 同步抽稀。
 */
export function decimateStroke(stroke: TutorialStroke): TutorialStroke {
  const indices = sampleIndices(
    simplifyIndices(stroke.points, INK_DECIMATE_TOLERANCE),
    INK_MAX_POINTS,
  );
  const points = indices.map((index) => {
    const point = stroke.points[index];
    const x = point?.[0] ?? 0;
    const y = point?.[1] ?? 0;
    return [roundTo(x, 4), roundTo(y, 4)] as InkPoint;
  });

  const next: TutorialStroke = {
    points,
    color: stroke.color,
    width: stroke.width,
  };
  if (stroke.version !== undefined) next.version = stroke.version;
  if (stroke.simulated !== undefined) next.simulated = stroke.simulated;
  if (stroke.pressures && stroke.pressures.length === stroke.points.length) {
    next.pressures = indices.map((index) =>
      roundTo(stroke.pressures?.[index] ?? 0.5, 3),
    );
  }
  return next;
}

function formatPathNumber(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return String(roundTo(value, 2));
}

/** perfect-freehand 的轮廓点 → SVG path；首字符 M，末字符 Z */
function outlineToSvgPath(outline: readonly (readonly number[])[]): string {
  if (outline.length < 2) return "";
  const first = outline[0];
  if (!first) return "";

  let d = `M${formatPathNumber(first[0] ?? 0)},${formatPathNumber(first[1] ?? 0)}`;
  for (let index = 1; index < outline.length; index += 1) {
    const current = outline[index];
    const next = outline[(index + 1) % outline.length];
    if (!current || !next) continue;
    const cx = current[0] ?? 0;
    const cy = current[1] ?? 0;
    const mx = (cx + (next[0] ?? 0)) / 2;
    const my = (cy + (next[1] ?? 0)) / 2;
    d += `Q${formatPathNumber(cx)},${formatPathNumber(cy)} ${formatPathNumber(mx)},${formatPathNumber(my)}`;
  }
  return `${d}Z`;
}

export interface BuildInkPathOptions {
  /** 绘制中 false；提交/已保存 true */
  last?: boolean;
  /** 笔迹参数；缺省沿用教程批注的 brush 口径 */
  profile?: InkProfile;
}

/**
 * 生成 SVG path。内部把 0–1 坐标乘 1000，size 也乘 1000；
 * 调用方传入的 stroke 必须已经 migrate 到 v2（y/宽度）。
 */
export function buildInkPath(
  stroke: TutorialStroke,
  options: BuildInkPathOptions = {},
): string {
  if (stroke.points.length === 0) return "";

  const points: number[][] = stroke.points.map(([x, y], index) => {
    const pressure = stroke.pressures?.[index];
    const px = x * INK_REFERENCE_WIDTH;
    const py = y * INK_REFERENCE_WIDTH;
    return pressure === undefined ? [px, py] : [px, py, pressure];
  });

  const simulated =
    stroke.simulated ?? stroke.pressures === undefined;
  const profile = options.profile ?? INK_PROFILE_BRUSH;

  const outline = getStroke(points, {
    size: Math.max(1, stroke.width * INK_REFERENCE_WIDTH),
    thinning: profile.thinning,
    smoothing: 0.5,
    streamline: profile.streamline,
    simulatePressure: simulated,
    start: { cap: true, taper: 0 },
    end: { cap: true, taper: 0 },
    last: options.last ?? true,
  });

  return outlineToSvgPath(outline);
}
