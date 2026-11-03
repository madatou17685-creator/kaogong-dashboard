/**
 * 手写内核（M21）：粉笔题库 `draftDirective` 的 1:1 移植
 *
 * 依据：`spa.fenbi.com/ti` 的 `chunk-FWKDECJ2.js`（Angular，604,352 B）里
 * `draftDirective` / `app-draft` 的实现。取证过程见 `docs/adr/0002-ink-canvas.md`。
 *
 * 和 perfect-freehand 的根本差别：
 * - 它不生成「整条笔迹的轮廓多边形」，而是把笔迹当成一串圆点；
 * - 每个 pointermove **只补画新到达的那一段**（O(1)），已画部分永不重绘 → 不抖；
 * - 没有位置滤波（无 streamline / EMA）→ 笔尖不滞后；
 * - 没有抽稀，落笔即所见，抬笔不改形状；
 * - 光晕 pass 先铺、实心 pass 后铺，1x 画布由浏览器放大 → 柔边。
 *
 * 坐标口径：本模块只接受**画布像素**（backing store 坐标）。
 * 归一化坐标（x/卡宽）到像素的换算由组件负责。
 * 画布 backing store 与 CSS 尺寸 1:1（不乘 devicePixelRatio），与粉笔一致。
 */

/** 曲线控制点：画布像素 + 压感（粉笔存而不用，仅为向后兼容保留） */
export interface InkPixel {
  x: number;
  y: number;
  pressure: number;
}

export interface InkRgb {
  red: number;
  green: number;
  blue: number;
}

/**
 * 指针坐标 → 画布像素。
 *
 * 与粉笔一致：**不做边界裁剪**。手指划出书写面时点继续往外走，
 * 由 canvas 自己裁掉；把坐标 clamp 回书写面会在边缘拉出一条直线。
 * 也不乘 devicePixelRatio——画布 backing store 与 CSS 尺寸 1:1。
 */
export function clientToPixel(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  canvasWidth: number,
): InkPixel | null {
  if (!(rect.width > 0) || !(canvasWidth > 0)) return null;
  const scale = canvasWidth / rect.width;
  return {
    x: (clientX - rect.left) * scale,
    y: (clientY - rect.top) * scale,
    pressure: 0,
  };
}

/** `#rrggbb` → 渲染用 RGB。解析失败回落到强调色，不抛错 */
export function parseInkColor(hex: string): InkRgb {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match || !match[1]) return { red: 45, green: 212, blue: 191 };
  const value = Number.parseInt(match[1], 16);
  return {
    red: (value >> 16) & 0xff,
    green: (value >> 8) & 0xff,
    blue: value & 0xff,
  };
}

/** 默认墨色 #2DD4BF */
export const INK_DEFAULT_RGB: InkRgb = parseInkColor("#2DD4BF");

/**
 * 只声明用到的 Canvas2D 成员，方便单测注入录制用假 ctx。
 * 整数索引签名不缺，避免和 lib.dom 的 CanvasRenderingContext2D 结构冲突。
 */
export interface InkContext {
  beginPath(): void;
  arc(
    x: number,
    y: number,
    radius: number,
    startAngle: number,
    endAngle: number,
  ): void;
  fill(): void;
  stroke(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  clearRect(x: number, y: number, width: number, height: number): void;
  /**
   * 与 CanvasRenderingContext2D 同构；这里只写 `string | object`，
   * 不引入 DOM 的 CanvasGradient/CanvasPattern 类型，保持本模块可在 node 下跑。
   */
  strokeStyle: string | object;
  fillStyle: string | object;
  lineWidth: number;
  /** 与 CanvasLineCap / CanvasLineJoin 同构；不写 DOM 类型，保持本模块可在 node 下跑 */
  lineCap: "butt" | "round" | "square";
  lineJoin: "bevel" | "round" | "miter";
}

/** 实心点直径（CSS px）。粉笔公式 clamp(pressure*0.4, 2, 4) 在压感 0–1 时恒为 2 */
export const INK_DOT_DIAMETER_PX = 2;
/** 光晕比实心点多出的半径 */
export const INK_HALO_EXTRA_PX = 1;
/** 光晕透明度 */
export const INK_HALO_ALPHA = 0.1;
/** 每 1px 曼哈顿长度采多少个样（粉笔 20） */
export const INK_DOTS_PER_PX = 20;
/** 距上一个已落点曼哈顿位移 ≥ 此值才落点 */
export const INK_DOT_STEP_PX = 1;
/** 圆点链的 ctx.lineWidth。粉笔里由 drawLine 顺手写成 0.4 并一直沿用 */
export const INK_DOT_STROKE_WIDTH = 0.4;
/** 短段（<4 点）走折线的线宽，粉笔同样写 0.4 */
export const INK_POLYLINE_WIDTH = 0.4;
/** 橡皮半径（画布 px）：0.016 * 1024 / 2 */
export const INK_ERASER_RADIUS_PX = 8.192;
/** 橡皮沿折线每多少 px 采一个圆骨架 */
export const INK_ERASER_SAMPLE_PX = 10;
/** 单笔点数安全上限（粉笔无上限；@see trimToLimit 的说明） */
export const INK_MAX_POINTS = 6000;
/**
 * 端点外推距离的分母。粉笔是 `1/di/Ai`（di=1024、Ai=devicePixelRatio），
 * 结果小到亚像素，作用只是给样条补第 4 个控制点，不是真的延长笔迹。
 */
const INK_ENDPOINT_NUDGE_DIVISOR = 1024;

/** uniform Catmull-Rom（cardinal，tension 0）单轴插值 */
export function cardinal(
  p0: number,
  p1: number,
  p2: number,
  p3: number,
  t: number,
  tension = 0,
): number {
  const u = (1 - tension) / 2;
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    p0 * (-u * t3 + 2 * u * t2 - u * t) +
    p1 * ((2 - u) * t3 + (u - 3) * t2 + 1) +
    p2 * ((u - 2) * t3 + (3 - 2 * u) * t2 + u * t) +
    p3 * (u * t3 - u * t2)
  );
}

function rgba(color: InkRgb, alpha: number): string {
  return `rgba(${color.red},${color.green},${color.blue},${alpha})`;
}

/**
 * 单次点铺。
 * - `halo` = true 先铺 10% 透明、半径 +1 的光晕；
 * - `halo` = false 铺实心。整段只落了 ≤2 个点时用 fill()，
 *   否则 stroke()——这条分支让「慢写实心、快划变细」，是粉笔手感的一部分。
 */
function dotPass(
  ctx: InkContext,
  p0: InkPixel,
  p1: InkPixel,
  p2: InkPixel,
  p3: InkPixel,
  step: number,
  color: InkRgb,
  halo: boolean,
  dotDiameter: number,
): number {
  let lastX = -1;
  let lastY = -1;
  let emitted = 0;
  const dotRadius = dotDiameter / 2;

  ctx.beginPath();
  ctx.lineWidth = INK_DOT_STROKE_WIDTH;
  ctx.strokeStyle = rgba(color, halo ? INK_HALO_ALPHA : 1);

  for (let t = 0; t <= 1; t += step) {
    const x = cardinal(p0.x, p1.x, p2.x, p3.x, t, 0);
    const y = cardinal(p0.y, p1.y, p2.y, p3.y, t, 0);
    if (Math.abs(lastX - x) + Math.abs(lastY - y) >= INK_DOT_STEP_PX) {
      emitted += 1;
      ctx.arc(
        x - dotRadius,
        y - dotRadius,
        dotRadius + (halo ? INK_HALO_EXTRA_PX : 0),
        0,
        Math.PI * 2,
      );
      lastX = x;
      lastY = y;
    }
  }

  if (!halo && emitted <= 2) {
    ctx.fillStyle = rgba(color, 1);
    ctx.fill();
  } else {
    ctx.stroke();
  }
  return emitted;
}

/** 画一段（p1→p2），先光晕后实心 */
export function paintSegment(
  ctx: InkContext,
  p0: InkPixel,
  p1: InkPixel,
  p2: InkPixel,
  p3: InkPixel,
  color: InkRgb,
  dotDiameter: number = INK_DOT_DIAMETER_PX,
): void {
  const manhattan = Math.abs(p2.x - p1.x) + Math.abs(p2.y - p1.y);
  const samples = Math.ceil(manhattan) * INK_DOTS_PER_PX;
  const step = samples > 0 ? 1 / samples : 0.01;
  dotPass(ctx, p0, p1, p2, p3, step, color, true, dotDiameter);
  dotPass(ctx, p0, p1, p2, p3, step, color, false, dotDiameter);
}

/** 合成前 3 点不足 4 点时的折线兜底（粉笔 drawLine 同口径） */
export function drawPolyline(
  ctx: InkContext,
  points: readonly InkPixel[],
  color: InkRgb,
): void {
  const first = points[0];
  if (points.length < 2 || !first) return;
  ctx.beginPath();
  ctx.lineWidth = INK_POLYLINE_WIDTH;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = rgba(color, 1);
  ctx.moveTo(first.x, first.y);
  for (let index = 1; index < points.length; index += 1) {
    const point = points[index];
    if (!point) continue;
    ctx.lineTo(point.x, point.y);
  }
  ctx.stroke();
}

/**
 * 实时增量绘制：只画新到达的那一段，画完 `shift()` 掉最旧的一个点。
 * 调用后 `points` 至少保留最后 3 个点，供下一段做控制点。
 *
 * 与粉笔一致：这个方法会**就地修改**传入数组（省一次拷贝，且是它
 * 「已画部分永不重绘」的实现方式）。返回剩余点数。
 */
export function paintIncremental(
  ctx: InkContext,
  points: InkPixel[],
  color: InkRgb,
  dotDiameter: number = INK_DOT_DIAMETER_PX,
): number {
  if (points.length < 2) return points.length;
  if (points.length < 4) {
    drawPolyline(ctx, points, color);
    return points.length;
  }
  while (points.length >= 4) {
    const p0 = points[0];
    const p1 = points[1];
    const p2 = points[2];
    const p3 = points[3];
    if (!p0 || !p1 || !p2 || !p3) break;
    paintSegment(ctx, p0, p1, p2, p3, color, dotDiameter);
    points.shift();
  }
  return points.length;
}

/** 重放整笔（undo / redo / 改尺寸后用），不修改入参 */
export function paintAll(
  ctx: InkContext,
  points: readonly InkPixel[],
  color: InkRgb,
  dotDiameter: number = INK_DOT_DIAMETER_PX,
): void {
  if (points.length < 2) return;
  if (points.length < 4) {
    drawPolyline(ctx, points, color);
    return;
  }
  for (let index = 0; index + 3 < points.length; index += 1) {
    const p0 = points[index];
    const p1 = points[index + 1];
    const p2 = points[index + 2];
    const p3 = points[index + 3];
    if (!p0 || !p1 || !p2 || !p3) continue;
    paintSegment(ctx, p0, p1, p2, p3, color, dotDiameter);
  }
}

/** 圆内用水平条带填满：粉笔 clearArcFun 的递归展开，迭代实现 */
function clearDisc(
  ctx: InkContext,
  centerX: number,
  centerY: number,
  radius: number,
): void {
  const r = Math.max(0, radius);
  if (r <= 0) return;
  const rowCount = Math.max(1, Math.ceil(r));
  for (let row = 1; row <= rowCount; row += 1) {
    const remaining = rowCount - row;
    const halfHeight = Math.sqrt(
      Math.max(0, rowCount * rowCount - remaining * remaining),
    );
    const halfWidth = remaining;
    if (halfWidth <= 0) continue;
    ctx.clearRect(
      centerX - halfWidth,
      centerY - halfHeight,
      halfWidth * 2,
      halfHeight * 2,
    );
  }
}

/**
 * 像素级擦除：沿 a→b 每 10px 采一个圆骨架，圆内用条带 clearRect 清掉。
 * 与粉笔一致——擦掉的是像素，不是整条笔迹。
 */
export function eraseAlong(
  ctx: InkContext,
  from: InkPixel,
  to: InkPixel | undefined,
  radius: number = INK_ERASER_RADIUS_PX,
): void {
  const centers: InkPixel[] = [from];
  if (to) {
    const span = Math.max(
      Math.abs(to.y - from.y),
      Math.abs(to.x - from.x),
    );
    const steps = Math.ceil(span / INK_ERASER_SAMPLE_PX);
    for (let index = 1; index < steps; index += 1) {
      centers.push({
        x: from.x + ((to.x - from.x) / steps) * index,
        y: from.y + ((to.y - from.y) / steps) * index,
        pressure: 0,
      });
    }
  }
  for (const center of centers) {
    clearDisc(ctx, center.x, center.y, radius);
  }
}

/**
 * 端点补点：沿 prev→next 方向外推一个极小的距离（1/(1024*dpr)），
 * 压感按斜率外推。作用是给 Catmull-Rom 补第 4 个控制点，
 * 让曲线**精确**从落笔点起步、在抬笔点收住，而不是被样条往里拉。
 */
export function extraPoint(prev: InkPixel, next: InkPixel): InkPixel {
  const slope = prev.x !== next.x ? (prev.y - next.y) / (prev.x - next.x) : 0;
  // 朝「远离 next」的方向外推：起笔补点落在落笔点之前，收笔补点落在抬笔点之后
  const nudge =
    prev.x > next.x
      ? prev.x + 1 / INK_ENDPOINT_NUDGE_DIVISOR
      : prev.x - 1 / INK_ENDPOINT_NUDGE_DIVISOR;
  const y = slope * nudge - slope * prev.x + prev.y;
  const pressure = prev.pressure + (prev.pressure - next.pressure);
  return { x: nudge, y, pressure: pressure < 0 ? prev.pressure : pressure };
}

/**
 * 单笔点数安全阀。
 *
 * 粉笔不做任何抽稀——「落笔即所见」是手感的一部分。但我们的批注会落到
 * localStorage（约 5MB），一串 6000 点以上的连续涂鸦会让写入静默失败。
 * 因此只在**超过上限**时按等距抽样压到上限：正常书写完全不触发，
 * 触发时也只是丢点、不改曲线形状口径。偏差记在 ADR 里。
 */
export function trimToLimit<T>(points: readonly T[]): T[] {
  if (points.length <= INK_MAX_POINTS) return points as T[];
  const result: T[] = [];
  const step = (points.length - 1) / (INK_MAX_POINTS - 1);
  for (let index = 0; index < INK_MAX_POINTS; index += 1) {
    const source = points[Math.round(index * step)];
    if (source !== undefined) result.push(source);
  }
  return result;
}
