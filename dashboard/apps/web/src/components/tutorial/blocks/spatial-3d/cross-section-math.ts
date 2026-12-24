export type SolidKind = "cube" | "cylinder" | "cone" | "hollow";

export interface CutPlaneParams {
  offset: number;
  pitchDeg: number;
  yawDeg: number;
}

export type Vec2Tuple = [number, number];
export type Vec3Tuple = [number, number, number];

export interface PlaneFrame {
  n: Vec3Tuple;
  u: Vec3Tuple;
  v: Vec3Tuple;
  d: number;
  theta: number;
  phi: number;
}

export interface Section2DLoop {
  points: Vec2Tuple[];
  holes?: Vec2Tuple[][];
}

export interface CrossSectionResult {
  loops: Section2DLoop[];
  shapeLabel: string;
  detailNote: string;
  anglesDeg?: number[];
  isEmpty: boolean;
}

export type SectionSvgFallbackKind =
  | "square"
  | "triangle-eq"
  | "trapezoid"
  | "hexagon"
  | "triangle-right-bad"
  | "heptagon-bad"
  | "circle"
  | "ellipse"
  | "rect"
  | "arch"
  | "triangle-iso"
  | "ring"
  | "two-rects"
  | "bend-bad";

export interface SectionPreset {
  id: string;
  label: string;
  possible: boolean;
  shapeName: string;
  rule: string;
  params?: CutPlaneParams;
  sectionSvg: SectionSvgFallbackKind;
}

export interface SolidSpec {
  id: SolidKind;
  name: string;
  presets: SectionPreset[];
}

export const SOLID_DIMENSIONS = {
  cubeHalf: 0.78,
  cylRadius: 0.72,
  cylHalfH: 0.88,
  coneRadius: 0.8,
  coneHalfH: 0.92,
  hollowOuterR: 0.78,
  hollowInnerR: 0.36,
  hollowHalfH: 0.88,
} as const;

export const SOLID_SECTIONS: SolidSpec[] = [
  {
    id: "cube",
    name: "正方体（6 面）",
    presets: [
      {
        id: "cube-sq",
        label: "水平横切 → 正方形",
        possible: true,
        shapeName: "正方形 / 矩形",
        rule: "平行于底面或竖直切过 4 个侧面，交线两两平行且垂直，得正方形或矩形。",
        params: { offset: 0, pitchDeg: 0, yawDeg: 0 },
        sectionSvg: "square",
      },
      {
        id: "cube-tri",
        label: "斜切三棱 → 锐角/等边△",
        possible: true,
        shapeName: "锐角 / 等腰 / 等边三角形",
        rule: "刀面截过同一个顶点的三条棱，三条边长相等时为等边三角形；任意三棱切出的三角形必为锐角三角形。",
        params: { offset: 0.85, pitchDeg: 54.7, yawDeg: 45 },
        sectionSvg: "triangle-eq",
      },
      {
        id: "cube-trap",
        label: "斜切四面 → 梯形",
        possible: true,
        shapeName: "等腰梯形",
        rule: "刀面斜切穿过一对平行面（上底与下底）及两个侧面，因为平行面交线必平行，且上下宽不等，得梯形。",
        params: { offset: -0.52, pitchDeg: 72, yawDeg: 45 },
        sectionSvg: "trapezoid",
      },
      {
        id: "cube-hex",
        label: "过六棱中点 → 正六边形",
        possible: true,
        shapeName: "六边形（正六边形）",
        rule: "刀面斜穿全部 6 个面（过 6 条棱中点），三组对边两两平行且等长，得到正六边形。",
        params: { offset: 0, pitchDeg: 54.7, yawDeg: 45 },
        sectionSvg: "hexagon",
      },
      {
        id: "cube-bad-rt",
        label: "反例：直角 / 钝角△ ✗",
        possible: false,
        shapeName: "绝对切不出！",
        rule: "考场必背红线：正方体任意三个相邻面两两垂直，由余弦定理可证任何三棱截面三角形的三个角必严格小于 90°，绝无直角或钝角三角形！",
        sectionSvg: "triangle-right-bad",
      },
      {
        id: "cube-bad-7",
        label: "反例：七边形 ✗",
        possible: false,
        shapeName: "绝对切不出！",
        rule: "正方体只有 6 个平面，一刀最多同时与 6 个面相交，因此截面多边形最多 6 条边，出现七边形直接秒排。",
        sectionSvg: "heptagon-bad",
      },
    ],
  },
  {
    id: "cylinder",
    name: "圆柱",
    presets: [
      {
        id: "cyl-circle",
        label: "水平横切 → 正圆",
        possible: true,
        shapeName: "圆形",
        rule: "垂直于旋转轴水平横切，截面与底面全等，为正圆。",
        params: { offset: 0, pitchDeg: 0, yawDeg: 0 },
        sectionSvg: "circle",
      },
      {
        id: "cyl-ell",
        label: "不碰底面斜切 → 椭圆",
        possible: true,
        shapeName: "椭圆形",
        rule: "刀面倾斜切穿整个侧面且不接触上下底面，截面为完整椭圆。",
        params: { offset: 0, pitchDeg: 35, yawDeg: 20 },
        sectionSvg: "ellipse",
      },
      {
        id: "cyl-rect",
        label: "竖直纵切 → 矩形",
        possible: true,
        shapeName: "矩形（长方形）",
        rule: "平行于旋转轴竖直一刀到底，两侧交线平行且垂直底面，得矩形。",
        params: { offset: 0, pitchDeg: 90, yawDeg: 20 },
        sectionSvg: "rect",
      },
      {
        id: "cyl-arch",
        label: "斜切过底面 → 平底拱形",
        possible: true,
        shapeName: "带直底的拱形（曲+直）",
        rule: "斜切从侧面切入并从底面切出：底面交线为直线，侧面交线为平滑椭圆弧，合成平底拱形。",
        params: { offset: -0.35, pitchDeg: 52, yawDeg: 20 },
        sectionSvg: "arch",
      },
      {
        id: "cyl-bad-tri",
        label: "反例：三角形 / 梯形 ✗",
        possible: false,
        shapeName: "绝对切不出！",
        rule: "圆柱侧面母线处处平行，切穿侧面无法产生收尖交汇的两条斜直边，故切不出三角形和梯形！",
        sectionSvg: "triangle-right-bad",
      },
    ],
  },
  {
    id: "cone",
    name: "圆锥",
    presets: [
      {
        id: "cone-circle",
        label: "水平横切 → 正圆",
        possible: true,
        shapeName: "圆形",
        rule: "平行于底面横切，得缩小版正圆。",
        params: { offset: -0.1, pitchDeg: 0, yawDeg: 0 },
        sectionSvg: "circle",
      },
      {
        id: "cone-tri",
        label: "过顶点竖切 → 等腰△",
        possible: true,
        shapeName: "等腰三角形",
        rule: "必须严格经过圆锥顶点竖直切下，左右两条母线等长，得等腰三角形。",
        params: { offset: 0, pitchDeg: 90, yawDeg: 15 },
        sectionSvg: "triangle-iso",
      },
      {
        id: "cone-ell",
        label: "不碰底面斜切 → 椭圆",
        possible: true,
        shapeName: "椭圆形",
        rule: "刀面斜穿侧面且不碰底面，得光滑封闭椭圆。",
        params: { offset: -0.25, pitchDeg: 26, yawDeg: 15 },
        sectionSvg: "ellipse",
      },
      {
        id: "cone-arch",
        label: "斜切过底面 → 抛物线拱",
        possible: true,
        shapeName: "曲顶直底拱形",
        rule: "不过顶点竖切或斜切穿过底面，上方为平滑曲线（绝非尖顶！），下方为直底边。",
        params: { offset: 0, pitchDeg: 66.5, yawDeg: 15 },
        sectionSvg: "arch",
      },
      {
        id: "cone-bad-rect",
        label: "反例：矩形 / 梯形 ✗",
        possible: false,
        shapeName: "绝对切不出！",
        rule: "圆锥侧面无平行母线，且只有 1 个平面（底面），不可能切出矩形或梯形（梯形只能由圆台切出）。",
        sectionSvg: "heptagon-bad",
      },
    ],
  },
  {
    id: "hollow",
    name: "空心圆柱",
    presets: [
      {
        id: "hol-ring",
        label: "水平横切过空腔 → 同心圆环",
        possible: true,
        shapeName: "同心圆环",
        rule: "横切同时穿过外壁与中心圆形空腔，外边界为大圆、内边界为小圆，形成同心圆环。",
        params: { offset: 0, pitchDeg: 0, yawDeg: 0 },
        sectionSvg: "ring",
      },
      {
        id: "hol-two",
        label: "沿轴竖切过空腔 → 两分离矩形",
        possible: true,
        shapeName: "左右两个对称分离矩形",
        rule: "竖直切过中心通孔，中间空腔无实体，因此截面自然断开为左右两块等宽矩形。",
        params: { offset: 0, pitchDeg: 90, yawDeg: 20 },
        sectionSvg: "two-rects",
      },
      {
        id: "hol-solid",
        label: "切外侧壁不碰空腔 → 实心矩形",
        possible: true,
        shapeName: "单块实心矩形",
        rule: "只要刀面从外壁偏侧切下、未进入内部空腔，切面就是连续无洞的实心矩形！",
        params: { offset: 0.52, pitchDeg: 90, yawDeg: 20 },
        sectionSvg: "rect",
      },
      {
        id: "hol-bad-bend",
        label: "反例：半途拐弯切面 ✗",
        possible: false,
        shapeName: "绝对切不出！",
        rule: "截面图铁律：刀面必须无限大且绝对平直，绝不能切到一半拐弯避开空腔或灰块！",
        sectionSvg: "bend-bad",
      },
    ],
  },
];

export function computePlaneFrame(params: CutPlaneParams): PlaneFrame {
  const theta = (params.pitchDeg * Math.PI) / 180;
  const phi = (params.yawDeg * Math.PI) / 180;
  const st = Math.sin(theta);
  const ct = Math.cos(theta);
  const sp = Math.sin(phi);
  const cp = Math.cos(phi);

  const n: Vec3Tuple = [st * cp, ct, st * sp];
  const u: Vec3Tuple = [sp, 0, -cp];
  const v: Vec3Tuple = [-ct * cp, st, -ct * sp];

  return { n, u, v, d: params.offset, theta, phi };
}

export function planePointTo3D(frame: PlaneFrame, u: number, v: number): Vec3Tuple {
  return [
    frame.d * frame.n[0] + u * frame.u[0] + v * frame.v[0],
    frame.d * frame.n[1] + u * frame.u[1] + v * frame.v[1],
    frame.d * frame.n[2] + u * frame.u[2] + v * frame.v[2],
  ];
}

// ── 2D 多边形裁剪与分类（正方体） ──────────────────────────────────────────

function clipPolygonHalfPlane(
  poly: Vec2Tuple[],
  a: number,
  b: number,
  rhs: number,
): Vec2Tuple[] {
  if (poly.length === 0) return [];
  const out: Vec2Tuple[] = [];
  const evalFn = (p: Vec2Tuple) => a * p[0] + b * p[1] - rhs;
  for (let i = 0; i < poly.length; i += 1) {
    const curr = poly[i]!;
    const prev = poly[(i + poly.length - 1) % poly.length]!;
    const fc = evalFn(curr);
    const fp = evalFn(prev);
    const cIn = fc <= 1e-9;
    const pIn = fp <= 1e-9;
    if (cIn !== pIn) {
      const t = fp / (fp - fc);
      out.push([prev[0] + t * (curr[0] - prev[0]), prev[1] + t * (curr[1] - prev[1])]);
    }
    if (cIn) out.push(curr);
  }
  return out;
}

function cleanPolygon(poly: Vec2Tuple[]): Vec2Tuple[] {
  const deduped: Vec2Tuple[] = [];
  for (const p of poly) {
    const last = deduped[deduped.length - 1];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 1e-4) {
      deduped.push(p);
    }
  }
  if (
    deduped.length > 1 &&
    Math.hypot(
      deduped[0]![0] - deduped[deduped.length - 1]![0],
      deduped[0]![1] - deduped[deduped.length - 1]![1],
    ) <= 1e-4
  ) {
    deduped.pop();
  }
  if (deduped.length < 3) return [];

  // Remove collinear vertices
  const out: Vec2Tuple[] = [];
  for (let i = 0; i < deduped.length; i += 1) {
    const prev = deduped[(i + deduped.length - 1) % deduped.length]!;
    const curr = deduped[i]!;
    const next = deduped[(i + 1) % deduped.length]!;
    const vx1 = curr[0] - prev[0];
    const vy1 = curr[1] - prev[1];
    const vx2 = next[0] - curr[0];
    const vy2 = next[1] - curr[1];
    const l1 = Math.hypot(vx1, vy1);
    const l2 = Math.hypot(vx2, vy2);
    if (l1 < 1e-5 || l2 < 1e-5) continue;
    const cross = Math.abs(vx1 * vy2 - vy1 * vx2) / (l1 * l2);
    const dot = (vx1 * vx2 + vy1 * vy2) / (l1 * l2);
    if (cross < 1e-3 && dot > 0) continue;
    out.push(curr);
  }
  return out;
}

function polygonArea(pts: Vec2Tuple[]): number {
  let sum = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[i]!;
    const b = pts[(i + 1) % pts.length]!;
    sum += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(sum) * 0.5;
}

function edgeVec(pts: Vec2Tuple[], i: number): Vec2Tuple {
  const a = pts[i]!;
  const b = pts[(i + 1) % pts.length]!;
  return [b[0] - a[0], b[1] - a[1]];
}

function edgeLen(v: Vec2Tuple): number {
  return Math.hypot(v[0], v[1]);
}

function isParallel(a: Vec2Tuple, b: Vec2Tuple): boolean {
  const la = edgeLen(a);
  const lb = edgeLen(b);
  if (la < 1e-6 || lb < 1e-6) return false;
  return Math.abs(a[0] * b[1] - a[1] * b[0]) / (la * lb) < 0.03;
}

function isPerp(a: Vec2Tuple, b: Vec2Tuple): boolean {
  const la = edgeLen(a);
  const lb = edgeLen(b);
  if (la < 1e-6 || lb < 1e-6) return false;
  return Math.abs(a[0] * b[0] + a[1] * b[1]) / (la * lb) < 0.03;
}

function solveCubeSection(frame: PlaneFrame): CrossSectionResult {
  const S = SOLID_DIMENSIONS.cubeHalf;
  let poly: Vec2Tuple[] = [
    [-4, -4],
    [4, -4],
    [4, 4],
    [-4, 4],
  ];

  // For each axis k: -S <= d*n[k] + u*u[k] + v*v[k] <= S
  for (let k = 0; k < 3; k += 1) {
    const base = frame.d * frame.n[k]!;
    const uk = frame.u[k]!;
    const vk = frame.v[k]!;
    poly = clipPolygonHalfPlane(poly, uk, vk, S - base);
    poly = clipPolygonHalfPlane(poly, -uk, -vk, S + base);
    if (poly.length === 0) break;
  }

  const pts = cleanPolygon(poly);
  if (pts.length < 3 || polygonArea(pts) < 1e-3) {
    return {
      loops: [],
      shapeLabel: "无截面（刀面未切到立体）",
      detailNote: "当前偏移或角度已离开正方体实体范围，请回调滑杆。",
      isEmpty: true,
    };
  }

  const edges = pts.map((_, i) => edgeVec(pts, i));
  const lens = edges.map(edgeLen);
  const n = pts.length;

  if (n === 3) {
    const anglesDeg = pts.map((_, i) => {
      const prev = pts[(i + 2) % 3]!;
      const curr = pts[i]!;
      const next = pts[(i + 1) % 3]!;
      const v1x = prev[0] - curr[0];
      const v1y = prev[1] - curr[1];
      const v2x = next[0] - curr[0];
      const v2y = next[1] - curr[1];
      const dot = v1x * v2x + v1y * v2y;
      const denom = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
      const clamped = Math.max(-1, Math.min(1, dot / denom));
      return (Math.acos(clamped) * 180) / Math.PI;
    });
    const maxL = Math.max(...lens);
    const minL = Math.min(...lens);
    const eq = (maxL - minL) / maxL < 0.03;
    const iso =
      Math.abs(lens[0]! - lens[1]!) / maxL < 0.03 ||
      Math.abs(lens[1]! - lens[2]!) / maxL < 0.03 ||
      Math.abs(lens[0]! - lens[2]!) / maxL < 0.03;
    const label = eq
      ? "等边三角形（锐角△）"
      : iso
        ? "等腰锐角三角形"
        : "锐角三角形";
    const fmtAngles = anglesDeg.map((a) => `${a.toFixed(1)}°`).join(" / ");
    return {
      loops: [{ points: pts }],
      shapeLabel: label,
      detailNote: `三内角实时测量：${fmtAngles}（全部严格 < 90°，绝无直角/钝角）。`,
      anglesDeg,
      isEmpty: false,
    };
  }

  if (n === 4) {
    const p02 = isParallel(edges[0]!, edges[2]!);
    const p13 = isParallel(edges[1]!, edges[3]!);
    const right = isPerp(edges[0]!, edges[1]!);
    const maxL = Math.max(...lens);
    const minL = Math.min(...lens);
    const allEq = (maxL - minL) / maxL < 0.03;

    let label = "一般四边形";
    let note = "切过正方体 4 个面，对边无平行关系。";
    if (p02 && p13) {
      if (right && allEq) {
        label = "正方形";
        note = "两组对边平行且邻边垂直等长（四边相等）。";
      } else if (right) {
        label = "矩形（长方形）";
        note = "两组对边平行且邻边垂直（长宽不等）。";
      } else if (allEq) {
        label = "菱形";
        note = "两组对边平行且四条边长相等。";
      } else {
        label = "平行四边形";
        note = "刀面同时穿过两对平行面，两组对边各平行。";
      }
    } else if (p02 || p13) {
      const legsEq = p02
        ? Math.abs(lens[1]! - lens[3]!) / maxL < 0.03
        : Math.abs(lens[0]! - lens[2]!) / maxL < 0.03;
      label = legsEq ? "等腰梯形" : "梯形";
      note = "仅切穿一对平行面（上下交线平行），另一对交线不平行。";
    }
    return {
      loops: [{ points: pts }],
      shapeLabel: label,
      detailNote: note,
      isEmpty: false,
    };
  }

  if (n === 5) {
    return {
      loops: [{ points: pts }],
      shapeLabel: "五边形",
      detailNote: "刀面同时与正方体 5 个面相交（至少含 2 组平行边？至多 2 组对边平行）。",
      isEmpty: false,
    };
  }

  const maxL = Math.max(...lens);
  const minL = Math.min(...lens);
  const regular = (maxL - minL) / maxL < 0.04;
  return {
    loops: [{ points: pts }],
    shapeLabel: regular ? "正六边形" : "六边形",
    detailNote: regular
      ? "刀面斜穿全部 6 个面且过棱中点，三组对边两两平行且等长。"
      : "刀面同时斜穿全部 6 个面，三组对边两两平行（正方体截面最多 6 边）。",
    isEmpty: false,
  };
}

// ── 圆柱解析截面 ───────────────────────────────────────────────────────────

function clampVIntervalForHeight(
  frame: PlaneFrame,
  halfH: number,
): [number, number] | null {
  const st = Math.sin(frame.theta);
  const ct = Math.cos(frame.theta);
  if (Math.abs(st) < 1e-6) {
    return Math.abs(frame.d * ct) <= halfH + 1e-6 ? [-Infinity, Infinity] : null;
  }
  const v1 = (-halfH - frame.d * ct) / st;
  const v2 = (halfH - frame.d * ct) / st;
  return [Math.min(v1, v2), Math.max(v1, v2)];
}

function clampVIntervalForRadius(
  frame: PlaneFrame,
  radius: number,
): [number, number] | null {
  const st = Math.sin(frame.theta);
  const ct = Math.cos(frame.theta);
  if (Math.abs(ct) < 1e-6) {
    return Math.abs(frame.d * st) <= radius - 1e-5 ? [-Infinity, Infinity] : null;
  }
  const v1 = (frame.d * st - radius) / ct;
  const v2 = (frame.d * st + radius) / ct;
  return [Math.min(v1, v2), Math.max(v1, v2)];
}

function intersectIntervals(
  a: [number, number] | null,
  b: [number, number] | null,
): [number, number] | null {
  if (!a || !b) return null;
  const lo = Math.max(a[0], b[0]);
  const hi = Math.min(a[1], b[1]);
  if (hi - lo < 1e-4) return null;
  return [lo, hi];
}

function sampleCircleHalfWidth(
  frame: PlaneFrame,
  radius: number,
  v: number,
): number {
  const w = frame.d * Math.sin(frame.theta) - v * Math.cos(frame.theta);
  return Math.sqrt(Math.max(0, radius * radius - w * w));
}

function buildSymmetricBandLoop(
  vLo: number,
  vHi: number,
  halfWidthFn: (v: number) => number,
  samples = 48,
): Vec2Tuple[] {
  const vs: number[] = [];
  for (let i = 0; i <= samples; i += 1) {
    const t = i / samples;
    const s = 0.5 * (1 - Math.cos(Math.PI * t));
    vs.push(vLo + (vHi - vLo) * s);
  }
  const pts: Vec2Tuple[] = [];
  for (let i = 0; i < vs.length; i += 1) {
    const v = vs[i]!;
    pts.push([halfWidthFn(v), v]);
  }
  for (let i = vs.length - 1; i >= 0; i -= 1) {
    const v = vs[i]!;
    const u = -halfWidthFn(v);
    const last = pts[pts.length - 1];
    if (!last || Math.hypot(u - last[0], v - last[1]) > 1e-4) {
      pts.push([u, v]);
    }
  }
  if (
    pts.length > 2 &&
    Math.hypot(
      pts[0]![0] - pts[pts.length - 1]![0],
      pts[0]![1] - pts[pts.length - 1]![1],
    ) <= 1e-4
  ) {
    pts.pop();
  }
  return pts;
}

function solveCylinderSection(frame: PlaneFrame): CrossSectionResult {
  const R = SOLID_DIMENSIONS.cylRadius;
  const H = SOLID_DIMENSIONS.cylHalfH;
  const yIv = clampVIntervalForHeight(frame, H);
  const rIv = clampVIntervalForRadius(frame, R);
  const iv = intersectIntervals(yIv, rIv);

  if (!iv) {
    return {
      loops: [],
      shapeLabel: "无截面（刀面未切到圆柱）",
      detailNote: "当前偏移或角度已离开圆柱实体范围，请回调滑杆。",
      isEmpty: true,
    };
  }

  const ct = Math.cos(frame.theta);
  const st = Math.sin(frame.theta);
  if (Math.abs(ct) < 1e-5) {
    const hw = Math.sqrt(Math.max(0, R * R - (frame.d * st) * (frame.d * st)));
    const pts: Vec2Tuple[] = [
      [-hw, iv[0]],
      [hw, iv[0]],
      [hw, iv[1]],
      [-hw, iv[1]],
    ];
    return {
      loops: [{ points: pts }],
      shapeLabel: Math.abs(hw * 2 - (iv[1] - iv[0])) < 0.03 ? "正方形（特例矩形）" : "矩形（长方形）",
      detailNote: "刀面平行旋转轴竖直切入，两侧交线平行且垂直上下底面，绝不会得到三角形或梯形。",
      isEmpty: false,
    };
  }

  const pts = buildSymmetricBandLoop(
    iv[0],
    iv[1],
    (v) => sampleCircleHalfWidth(frame, R, v),
    56,
  );
  const cutLo = rIv !== null && iv[0] > rIv[0] + 1e-3;
  const cutHi = rIv !== null && iv[1] < rIv[1] - 1e-3;

  if (!cutLo && !cutHi) {
    if (Math.abs(st) < 0.02) {
      return {
        loops: [{ points: pts }],
        shapeLabel: "正圆",
        detailNote: "刀面垂直于旋转轴水平横切，与上下底面全等。",
        isEmpty: false,
      };
    }
    return {
      loops: [{ points: pts }],
      shapeLabel: "椭圆形",
      detailNote: "刀面斜穿侧面且未触及上下底面，边界为完整封闭椭圆。",
      isEmpty: false,
    };
  }

  if (cutLo && cutHi) {
    return {
      loops: [{ points: pts }],
      shapeLabel: "双平底腰鼓形",
      detailNote: "刀面陡斜同时切过上下两个底面：上下两条直边平行，左右为对称椭圆弧。",
      isEmpty: false,
    };
  }

  return {
    loops: [{ points: pts }],
    shapeLabel: "平底拱形（曲+直）",
    detailNote: "斜切从侧面切入并从底面切出：底面交线为直线，侧面交线为平滑椭圆弧。",
    isEmpty: false,
  };
}

// ── 圆锥解析截面 ───────────────────────────────────────────────────────────

function solveConeSection(frame: PlaneFrame): CrossSectionResult {
  const R = SOLID_DIMENSIONS.coneRadius;
  const H = SOLID_DIMENSIONS.coneHalfH;
  const k = R / (2 * H);
  const yIv = clampVIntervalForHeight(frame, H);
  if (!yIv) {
    return {
      loops: [],
      shapeLabel: "无截面（刀面未切到圆锥）",
      detailNote: "当前偏移或角度已离开圆锥实体范围，请回调滑杆。",
      isEmpty: true,
    };
  }

  const st = Math.sin(frame.theta);
  const ct = Math.cos(frame.theta);
  const d = frame.d;

  // Vertical cut: ct ≈ 0 -> y = v*st, w = d*st
  if (Math.abs(ct) < 1e-5) {
    const wAbs = Math.abs(d * st);
    if (wAbs >= R - 1e-4) {
      return {
        loops: [],
        shapeLabel: "无截面（刀面在圆锥外侧）",
        detailNote: "偏移量已超出圆锥底面半径，请回调偏移滑杆。",
        isEmpty: true,
      };
    }
    const maxY = H - wAbs / k;
    const vLo = -H;
    const vHi = maxY;
    const hwFn = (v: number) => {
      const r = k * (H - v);
      return Math.sqrt(Math.max(0, r * r - wAbs * wAbs));
    };
    const pts = buildSymmetricBandLoop(vLo, vHi, hwFn, 48);
    if (wAbs < 0.025) {
      const triPts: Vec2Tuple[] = [
        [-R, -H],
        [R, -H],
        [0, H],
      ];
      return {
        loops: [{ points: triPts }],
        shapeLabel: "等腰三角形",
        detailNote: "刀面严格经过圆锥顶点竖直切下，左右两条母线等长。",
        isEmpty: false,
      };
    }
    return {
      loops: [{ points: pts }],
      shapeLabel: "双曲线拱形（曲顶直底）",
      detailNote: "不过顶点竖直切下，上方为平滑曲线（绝非尖顶！），下方为直底边。",
      isEmpty: false,
    };
  }

  // General case: Q(v) = [k(H - d*ct - v*st)]^2 - (d*st - v*ct)^2 = A*v^2 + B*v + C
  const p0 = k * (H - d * ct);
  const p1 = -k * st;
  const q0 = d * st;
  const q1 = -ct;
  const A = p1 * p1 - q1 * q1;
  const B = 2 * (p0 * p1 - q0 * q1);
  const C = p0 * p0 - q0 * q0;
  const evalQ = (v: number) => A * v * v + B * v + C;

  // For a single nappe y in [-H, H], find finite bounding interval for Q(v) >= 0 inside yIv
  const candidates: number[] = [];
  if (Number.isFinite(yIv[0])) candidates.push(yIv[0]);
  if (Number.isFinite(yIv[1])) candidates.push(yIv[1]);

  let roots: number[] = [];
  if (Math.abs(A) < 1e-8) {
    if (Math.abs(B) > 1e-8) roots = [-C / B];
  } else {
    const disc = B * B - 4 * A * C;
    if (disc >= 0) {
      const sd = Math.sqrt(disc);
      const r1 = (-B - sd) / (2 * A);
      const r2 = (-B + sd) / (2 * A);
      roots = r1 <= r2 ? [r1, r2] : [r2, r1];
    }
  }
  for (const r of roots) {
    if (r >= yIv[0] - 1e-5 && r <= yIv[1] + 1e-5) {
      candidates.push(Math.max(yIv[0], Math.min(yIv[1], r)));
    }
  }
  candidates.sort((a, b) => a - b);

  // Deduplicate and pick sub-interval where Q(mid) > 0
  let bestIv: [number, number] | null = null;
  for (let i = 0; i < candidates.length - 1; i += 1) {
    const lo = candidates[i]!;
    const hi = candidates[i + 1]!;
    if (hi - lo < 1e-4) continue;
    if (evalQ(0.5 * (lo + hi)) > 1e-5) {
      bestIv = [lo, hi];
      break;
    }
  }

  if (!bestIv) {
    return {
      loops: [],
      shapeLabel: "无截面（刀面未切到圆锥）",
      detailNote: "当前偏移或角度已离开圆锥实体范围，请回调滑杆。",
      isEmpty: true,
    };
  }

  const pts = buildSymmetricBandLoop(
    bestIv[0],
    bestIv[1],
    (v) => Math.sqrt(Math.max(0, evalQ(v))),
    56,
  );
  const touchesBase =
    Number.isFinite(yIv[0]) && bestIv[0] <= yIv[0] + 1e-3;
  const coneHalfAngleDeg = (Math.atan(k) * 180) / Math.PI;
  const slopeTiltDeg = 90 - frame.theta * (180 / Math.PI);

  if (Math.abs(st) < 0.02) {
    return {
      loops: [{ points: pts }],
      shapeLabel: "正圆",
      detailNote: "平行于底面水平横切圆锥，得缩小版正圆。",
      isEmpty: false,
    };
  }
  if (!touchesBase) {
    return {
      loops: [{ points: pts }],
      shapeLabel: "椭圆形",
      detailNote: "刀面斜穿侧面且不碰底面（倾角小于母线斜率），得封闭椭圆。",
      isEmpty: false,
    };
  }
  const nearParabola = Math.abs(slopeTiltDeg - coneHalfAngleDeg) < 2.5;
  return {
    loops: [{ points: pts }],
    shapeLabel: nearParabola ? "抛物线拱形（曲顶直底）" : "曲顶直底拱形",
    detailNote: nearParabola
      ? "刀面平行于圆锥母线并切出底面，顶部为平滑抛物线弧，底部为直线。"
      : "刀面斜切穿过圆锥底面，上方为平滑曲线（绝非三角形尖顶），下方为直底边。",
    isEmpty: false,
  };
}

// ── 空心圆柱解析截面（支持实心 / 双矩形 / 椭圆环 / U 型拱 / 双弧带） ───────

function sampleRange(lo: number, hi: number, count: number): number[] {
  const out: number[] = [];
  for (let i = 0; i <= count; i += 1) {
    const t = i / count;
    const s = 0.5 * (1 - Math.cos(Math.PI * t));
    out.push(lo + (hi - lo) * s);
  }
  return out;
}

function solveHollowSection(frame: PlaneFrame): CrossSectionResult {
  const R = SOLID_DIMENSIONS.hollowOuterR;
  const rIn = SOLID_DIMENSIONS.hollowInnerR;
  const H = SOLID_DIMENSIONS.hollowHalfH;

  const yIv = clampVIntervalForHeight(frame, H);
  const outRIv = clampVIntervalForRadius(frame, R);
  const outIv = intersectIntervals(yIv, outRIv);
  if (!outIv) {
    return {
      loops: [],
      shapeLabel: "无截面（刀面未切到空心圆柱）",
      detailNote: "当前偏移或角度已离开空心圆柱范围，请回调滑杆。",
      isEmpty: true,
    };
  }

  const inRIv = clampVIntervalForRadius(frame, rIn);
  const inIv = intersectIntervals(yIv, inRIv);
  const ct = Math.cos(frame.theta);
  const st = Math.sin(frame.theta);
  const outerU = (v: number) => sampleCircleHalfWidth(frame, R, v);
  const innerU = (v: number) => sampleCircleHalfWidth(frame, rIn, v);

  // Vertical cut
  if (Math.abs(ct) < 1e-5) {
    const wAbs = Math.abs(frame.d * st);
    if (wAbs >= rIn - 1e-4) {
      const hw = Math.sqrt(Math.max(0, R * R - wAbs * wAbs));
      return {
        loops: [
          {
            points: [
              [-hw, outIv[0]],
              [hw, outIv[0]],
              [hw, outIv[1]],
              [-hw, outIv[1]],
            ],
          },
        ],
        shapeLabel: "单块实心矩形",
        detailNote: "刀面只切过外侧实心壁，未碰到中心空腔，截面连续无孔！",
        isEmpty: false,
      };
    }
    const o = Math.sqrt(Math.max(0, R * R - wAbs * wAbs));
    const inn = Math.sqrt(Math.max(0, rIn * rIn - wAbs * wAbs));
    return {
      loops: [
        {
          points: [
            [-o, outIv[0]],
            [-inn, outIv[0]],
            [-inn, outIv[1]],
            [-o, outIv[1]],
          ],
        },
        {
          points: [
            [inn, outIv[0]],
            [o, outIv[0]],
            [o, outIv[1]],
            [inn, outIv[1]],
          ],
        },
      ],
      shapeLabel: "左右两块分离矩形",
      detailNote: "竖直切过中心通孔，中间空腔无实体，截面自然断开为两块对称矩形。",
      isEmpty: false,
    };
  }

  // Case 1: misses inner hole completely -> solid cylinder section
  if (!inIv) {
    const pts = buildSymmetricBandLoop(outIv[0], outIv[1], outerU, 56);
    const cutLo = outRIv !== null && outIv[0] > outRIv[0] + 1e-3;
    const cutHi = outRIv !== null && outIv[1] < outRIv[1] - 1e-3;
    return {
      loops: [{ points: pts }],
      shapeLabel: cutLo || cutHi ? "单块实心拱形" : "单块实心椭圆",
      detailNote: "刀面未切到内部圆孔，因此得到无空洞的连续实心截面！",
      isEmpty: false,
    };
  }

  const inTouchesLo = inIv[0] <= outIv[0] + 1e-3;
  const inTouchesHi = inIv[1] >= outIv[1] - 1e-3;

  // Case 2: inner hole strictly inside outer loop -> closed ring / elliptic ring
  if (!inTouchesLo && !inTouchesHi) {
    const outerPts = buildSymmetricBandLoop(outIv[0], outIv[1], outerU, 56);
    const holePts = buildSymmetricBandLoop(inIv[0], inIv[1], innerU, 44).reverse();
    const isCircle = Math.abs(st) < 0.02;
    return {
      loops: [{ points: outerPts, holes: [holePts] }],
      shapeLabel: isCircle ? "同心圆环" : "椭圆环（中空）",
      detailNote: isCircle
        ? "水平横切同时穿过外壁与中心空腔，形成内外同心圆环。"
        : "斜切同时穿过完整外壁与完整空腔，形成带孔椭圆环。",
      isEmpty: false,
    };
  }

  // Case 3: inner hole exits BOTH top and bottom -> 2 separated curved strips
  if (inTouchesLo && inTouchesHi) {
    const vs = sampleRange(outIv[0], outIv[1], 36);
    const rightLoop: Vec2Tuple[] = [];
    for (let i = 0; i < vs.length; i += 1) {
      rightLoop.push([outerU(vs[i]!), vs[i]!]);
    }
    for (let i = vs.length - 1; i >= 0; i -= 1) {
      rightLoop.push([innerU(vs[i]!), vs[i]!]);
    }
    const leftLoop: Vec2Tuple[] = rightLoop
      .map(([u, v]): Vec2Tuple => [-u, v])
      .reverse();
    return {
      loops: [{ points: leftLoop }, { points: rightLoop }],
      shapeLabel: "两块对称分离弧带",
      detailNote: "刀面陡斜贯穿上下底面与中心通孔，截面断开为左右两块对称曲边片。",
      isEmpty: false,
    };
  }

  // Case 4: inner hole exits ONLY one end -> single U-shaped / C-shaped arch
  const outLo = outIv[0];
  const outHi = outIv[1];
  const loop: Vec2Tuple[] = [];
  if (inTouchesLo) {
    // Straight bottom opening from [-out(lo), lo] -> [-in(lo), lo] and [+in(lo), lo] -> [+out(lo), lo]
    const vsRight = sampleRange(outLo, outHi, 36);
    const vsInner = sampleRange(outLo, inIv[1], 24);
    for (const v of vsRight) loop.push([outerU(v), v]);
    for (let i = vsRight.length - 1; i >= 0; i -= 1) {
      loop.push([-outerU(vsRight[i]!), vsRight[i]!]);
    }
    for (const v of vsInner) loop.push([-innerU(v), v]);
    for (let i = vsInner.length - 1; i >= 0; i -= 1) {
      loop.push([innerU(vsInner[i]!), vsInner[i]!]);
    }
  } else {
    // Inner exits top (outHi)
    const vsRight = sampleRange(outLo, outHi, 36);
    const vsInner = sampleRange(inIv[0], outHi, 24);
    for (const v of vsRight) loop.push([outerU(v), v]);
    for (let i = vsInner.length - 1; i >= 0; i -= 1) {
      loop.push([innerU(vsInner[i]!), vsInner[i]!]);
    }
    for (const v of vsInner) loop.push([-innerU(v), v]);
    for (let i = vsRight.length - 1; i >= 0; i -= 1) {
      loop.push([-outerU(vsRight[i]!), vsRight[i]!]);
    }
  }

  return {
    loops: [{ points: loop }],
    shapeLabel: "开口 U 型拱环",
    detailNote: "刀面斜穿空腔并从一端底面切出，内孔与底边连通形成开口拱形。",
    isEmpty: false,
  };
}

export function computeCrossSection(
  solid: SolidKind,
  params: CutPlaneParams,
): CrossSectionResult {
  const frame = computePlaneFrame(params);
  switch (solid) {
    case "cube":
      return solveCubeSection(frame);
    case "cylinder":
      return solveCylinderSection(frame);
    case "cone":
      return solveConeSection(frame);
    case "hollow":
      return solveHollowSection(frame);
  }
}
