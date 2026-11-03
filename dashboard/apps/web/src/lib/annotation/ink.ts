import { getStroke } from "perfect-freehand";

/**
 * 批注笔迹内核（T9.11a，M20.8 对齐上岸啦书写口径）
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
 * M20.8 起，新笔在落笔时快照 `InkStrokeOptions`（thinning / smoothing /
 * streamline / taperRatio），与上岸啦 `hc-canvas` 的默认值一致：
 * size 4px、thinning .58、smoothing .5、streamline .5、两端 taper 5px。
 * 压感直通（不做 EMA / 预热），抬笔不做形状抽稀以外的二次平滑。
 * 没有 options 的旧笔走 LEGACY 口径，渲染结果与 M20.7 之前一致。
 *
 * 本文件是纯函数，不依赖 React / DOM；`scripts/checks/web.ts` 与
 * `node --test` 可直接 import。
 */

/** 路径计算使用的参考宽度；存储仍是 0–1 归一化 */
export const INK_REFERENCE_WIDTH = 1000;

export const INK_DEFAULT_COLOR = "#2DD4BF";
/** 旧数据缺 width 时的兜底 */
export const INK_DEFAULT_WIDTH = 0.004;

/**
 * 笔触直径（CSS px），M20.8 起对齐上岸啦默认值 size=4。
 * 落笔时换算成 `width = INK_PEN_SIZE_PX / 书写面宽度` 存盘，
 * 渲染再乘回参考宽度，所以卡宽变化时笔迹等比缩放。
 */
export const INK_PEN_SIZE_PX = 4;

/** 起笔/收笔收尖长度 = size × ratio；上岸啦 5px / 4px */
export const INK_TAPER_RATIO = 1.25;

/** 橡皮直径（CSS px）；命中半径 = (橡皮 + 笔触) / 2 */
export const INK_ERASER_SIZE_PX = 12;

/** 书写面淡横线间距（CSS px） */
export const INK_RULED_SPACING_PX = 28;

export const INK_MIN_PRESSURE = 0;
export const INK_MAX_PRESSURE = 1;

/** 单笔渲染参数；落笔时快照，改参数只影响之后写的笔 */
export interface InkStrokeOptions {
  /** 压感对线宽的影响；0 = 等宽 */
  thinning: number;
  /** 位置平滑权重 */
  smoothing: number;
  /** 位置流线化；越大越平滑，也越滞手 */
  streamline: number;
  /** 收尖长度 = size × ratio；0 = 钝头 */
  taperRatio: number;
}

/** 新笔默认口径：上岸啦 `size 4 / thinning .58 / taper 5px` */
export const INK_STROKE_OPTIONS_DEFAULT: InkStrokeOptions = {
  thinning: 0.58,
  smoothing: 0.5,
  streamline: 0.5,
  taperRatio: INK_TAPER_RATIO,
};

/** 旧笔（无 options）口径：与 M20.7 之前的批注渲染完全一致 */
export const INK_STROKE_OPTIONS_LEGACY: InkStrokeOptions = {
  thinning: 0.45,
  smoothing: 0.5,
  streamline: 0.25,
  taperRatio: 0,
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
  /** M20.8 起新笔落盘时快照；缺省走 INK_STROKE_OPTIONS_LEGACY */
  options?: InkStrokeOptions;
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

function clampUnit(value: unknown, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(1, Math.max(0, value));
}

/** 校验单笔参数；任一项非法就整块丢弃，回落到旧口径 */
export function sanitizeInkStrokeOptions(
  input: unknown,
): InkStrokeOptions | undefined {
  if (!isRecord(input)) return undefined;
  const thinning = input.thinning;
  const smoothing = input.smoothing;
  const streamline = input.streamline;
  const taperRatio = input.taperRatio;
  if (
    typeof thinning !== "number" ||
    typeof smoothing !== "number" ||
    typeof streamline !== "number"
  ) {
    return undefined;
  }
  return {
    thinning: clampUnit(thinning, INK_STROKE_OPTIONS_DEFAULT.thinning),
    smoothing: clampUnit(smoothing, INK_STROKE_OPTIONS_DEFAULT.smoothing),
    streamline: clampUnit(streamline, INK_STROKE_OPTIONS_DEFAULT.streamline),
    taperRatio:
      typeof taperRatio === "number" && Number.isFinite(taperRatio)
        ? Math.min(4, Math.max(0, taperRatio))
        : INK_STROKE_OPTIONS_DEFAULT.taperRatio,
  };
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
    const options = sanitizeInkStrokeOptions(raw.options);

    const stroke: TutorialStroke = { points, color, width };
    if (pressures) stroke.pressures = pressures;
    if (version !== undefined) stroke.version = version;
    if (simulated !== undefined) stroke.simulated = simulated;
    if (options) stroke.options = options;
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
  if (stroke.options) migrated.options = stroke.options;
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
  if (stroke.options) next.options = stroke.options;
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
  /** 绘制中 false；提交/已保存 true。默认 true：笔尖不滞后 */
  last?: boolean;
}

/** 把 px 笔触换算成归一化线宽 */
export function strokeWidthFromPx(
  penSizePx: number,
  surfaceWidthPx: number,
): number {
  if (!(surfaceWidthPx > 0) || !(penSizePx > 0)) return INK_DEFAULT_WIDTH;
  return penSizePx / surfaceWidthPx;
}

/** 橡皮命中半径（归一化）：(橡皮直径 + 笔触直径) / 2 */
export function eraserRadius(
  surfaceWidthPx: number,
  penSizePx: number = INK_PEN_SIZE_PX,
): number {
  const diameter = INK_ERASER_SIZE_PX + Math.max(0, penSizePx);
  if (!(surfaceWidthPx > 0)) return diameter / 2 / INK_REFERENCE_WIDTH;
  return diameter / 2 / surfaceWidthPx;
}

/**
 * 整笔命中：点到整条折线的距离（线段距离，不是顶点距离）。
 * 旧实现只看顶点，快速画出的长直线中段擦不到。
 */
export function hitTestStroke(
  point: InkPoint,
  stroke: TutorialStroke,
  radius: number,
): boolean {
  const points = stroke.points;
  if (points.length === 0) return false;
  const radiusSq = radius * radius;
  const first = points[0];
  if (!first) return false;
  if (points.length === 1) {
    return segmentDistanceSq(point, first, first) <= radiusSq;
  }
  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index];
    const end = points[index + 1];
    if (!start || !end) continue;
    if (segmentDistanceSq(point, start, end) <= radiusSq) return true;
  }
  return false;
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
  const ink = stroke.options ?? INK_STROKE_OPTIONS_LEGACY;
  const size = Math.max(1, stroke.width * INK_REFERENCE_WIDTH);
  const taper = size * ink.taperRatio;

  const outline = getStroke(points, {
    size,
    thinning: ink.thinning,
    smoothing: ink.smoothing,
    streamline: ink.streamline,
    simulatePressure: simulated,
    start: { cap: true, taper },
    end: { cap: true, taper },
    last: options.last ?? true,
  });

  return outlineToSvgPath(outline);
}
