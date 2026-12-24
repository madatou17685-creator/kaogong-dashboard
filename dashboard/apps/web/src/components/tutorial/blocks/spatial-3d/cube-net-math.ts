export type CubeFaceSide = "top" | "bottom" | "left" | "right";

export type CubeArrowDir =
  | "up"
  | "right"
  | "down"
  | "left"
  | "up-right"
  | "down-left";

export type CubeCornerMark =
  | "dot"
  | "tri"
  | "bar"
  | "ring"
  | "cross"
  | "square";

export interface NetFaceCell {
  id: number;
  row: number;
  col: number;
  opposite: number;
  oppRule: string;
  leftAdj: number;
  rightAdj: number;
  arrowDir: CubeArrowDir;
  cornerMark: CubeCornerMark;
}

export interface NetPublicEdge {
  color: string;
  label: string;
  /** [row, col, side] */
  a: [number, number, CubeFaceSide];
  b: [number, number, CubeFaceSide];
}

export interface CubeNetSpec {
  id: "1-4-1" | "2-3-1" | "2-2-2" | "3-3";
  name: string;
  desc: string;
  rows: number;
  cols: number;
  rootFaceId: number;
  faces: NetFaceCell[];
  publicEdges: NetPublicEdge[];
}

export const CUBE_NETS: CubeNetSpec[] = [
  {
    id: "1-4-1",
    name: "1-4-1 标准型（最常见）",
    desc: "中间一排 4 个面围成一圈，上下各 1 个盖子；相对面全是「隔一个」。",
    rows: 3,
    cols: 4,
    rootFaceId: 3,
    faces: [
      { id: 1, row: 0, col: 1, opposite: 6, oppRule: "同列隔一个（1 隔 3 对 6）", leftAdj: 2, rightAdj: 4, arrowDir: "up", cornerMark: "dot" },
      { id: 2, row: 1, col: 0, opposite: 4, oppRule: "同行隔一个（2 隔 3 对 4）", leftAdj: 1, rightAdj: 6, arrowDir: "right", cornerMark: "tri" },
      { id: 3, row: 1, col: 1, opposite: 5, oppRule: "同行隔一个（3 隔 4 对 5）", leftAdj: 2, rightAdj: 4, arrowDir: "up-right", cornerMark: "bar" },
      { id: 4, row: 1, col: 2, opposite: 2, oppRule: "同行隔一个（4 隔 3 对 2）", leftAdj: 3, rightAdj: 5, arrowDir: "down", cornerMark: "ring" },
      { id: 5, row: 1, col: 3, opposite: 3, oppRule: "同行隔一个（5 隔 4 对 3）", leftAdj: 4, rightAdj: 2, arrowDir: "left", cornerMark: "cross" },
      { id: 6, row: 2, col: 1, opposite: 1, oppRule: "同列隔一个（6 隔 3 对 1）", leftAdj: 2, rightAdj: 4, arrowDir: "down-left", cornerMark: "square" },
    ],
    publicEdges: [
      { color: "#E04F33", label: "90°直角边（1右=4上）", a: [0, 1, "right"], b: [1, 2, "top"] },
      { color: "#1D4ED8", label: "90°直角边（1左=2上）", a: [0, 1, "left"], b: [1, 0, "top"] },
      { color: "#15803D", label: "90°直角边（6左=2下）", a: [2, 1, "left"], b: [1, 0, "bottom"] },
      { color: "#D97706", label: "90°直角边（6右=4下）", a: [2, 1, "right"], b: [1, 2, "bottom"] },
      { color: "#7C3AED", label: "一行四面两端（2左=5右）", a: [1, 0, "left"], b: [1, 3, "right"] },
    ],
  },
  {
    id: "2-3-1",
    name: "2-3-1 阶梯型",
    desc: "含 1 组同行隔一 + 2 组 Z 字两端相对面，考场出现频率极高。",
    rows: 3,
    cols: 4,
    rootFaceId: 3,
    faces: [
      { id: 1, row: 0, col: 0, opposite: 4, oppRule: "Z 字形两端（1→2→3→4）", leftAdj: 5, rightAdj: 3, arrowDir: "up", cornerMark: "dot" },
      { id: 2, row: 0, col: 1, opposite: 6, oppRule: "Z 字形两端（2→3→4→6）", leftAdj: 1, rightAdj: 4, arrowDir: "right", cornerMark: "tri" },
      { id: 3, row: 1, col: 1, opposite: 5, oppRule: "同行隔一个（3 隔 4 对 5）", leftAdj: 1, rightAdj: 4, arrowDir: "up-right", cornerMark: "bar" },
      { id: 4, row: 1, col: 2, opposite: 1, oppRule: "Z 字形两端（4→3→2→1）", leftAdj: 3, rightAdj: 5, arrowDir: "down", cornerMark: "ring" },
      { id: 5, row: 1, col: 3, opposite: 3, oppRule: "同行隔一个（5 隔 4 对 3）", leftAdj: 4, rightAdj: 1, arrowDir: "left", cornerMark: "cross" },
      { id: 6, row: 2, col: 2, opposite: 2, oppRule: "Z 字形两端（6→4→3→2）", leftAdj: 3, rightAdj: 5, arrowDir: "down-left", cornerMark: "square" },
    ],
    publicEdges: [
      { color: "#E04F33", label: "90°直角边（2右=4上）", a: [0, 1, "right"], b: [1, 2, "top"] },
      { color: "#1D4ED8", label: "90°直角边（1下=3左）", a: [0, 0, "bottom"], b: [1, 1, "left"] },
      { color: "#15803D", label: "90°直角边（6左=3下）", a: [2, 2, "left"], b: [1, 1, "bottom"] },
      { color: "#D97706", label: "90°直角边（6右=5下）", a: [2, 2, "right"], b: [1, 3, "bottom"] },
    ],
  },
  {
    id: "2-2-2",
    name: "2-2-2 阶梯型（全 Z 字）",
    desc: "三组相对面全部是 Z 字形两端，没有同行/同列隔一。",
    rows: 3,
    cols: 4,
    rootFaceId: 3,
    faces: [
      { id: 1, row: 0, col: 0, opposite: 4, oppRule: "Z 字形两端（1→2→3→4）", leftAdj: 5, rightAdj: 3, arrowDir: "up", cornerMark: "dot" },
      { id: 2, row: 0, col: 1, opposite: 5, oppRule: "Z 字形两端（2→3→4→5）", leftAdj: 1, rightAdj: 4, arrowDir: "right", cornerMark: "tri" },
      { id: 3, row: 1, col: 1, opposite: 6, oppRule: "Z 字形两端（3→4→5→6）", leftAdj: 1, rightAdj: 4, arrowDir: "up-right", cornerMark: "bar" },
      { id: 4, row: 1, col: 2, opposite: 1, oppRule: "Z 字形两端（4→3→2→1）", leftAdj: 3, rightAdj: 6, arrowDir: "down", cornerMark: "ring" },
      { id: 5, row: 2, col: 2, opposite: 2, oppRule: "Z 字形两端（5→4→3→2）", leftAdj: 3, rightAdj: 6, arrowDir: "left", cornerMark: "cross" },
      { id: 6, row: 2, col: 3, opposite: 3, oppRule: "Z 字形两端（6→5→4→3）", leftAdj: 5, rightAdj: 2, arrowDir: "down-left", cornerMark: "square" },
    ],
    publicEdges: [
      { color: "#E04F33", label: "90°直角边（2右=4上）", a: [0, 1, "right"], b: [1, 2, "top"] },
      { color: "#1D4ED8", label: "90°直角边（1下=3左）", a: [0, 0, "bottom"], b: [1, 1, "left"] },
      { color: "#15803D", label: "90°直角边（4右=6上）", a: [1, 2, "right"], b: [2, 3, "top"] },
      { color: "#D97706", label: "90°直角边（3下=5左）", a: [1, 1, "bottom"], b: [2, 2, "left"] },
    ],
  },
  {
    id: "3-3",
    name: "3-3 型",
    desc: "两排各 3 个面错位相连，2 组同行隔一 + 1 组 Z 字两端。",
    rows: 2,
    cols: 5,
    rootFaceId: 3,
    faces: [
      { id: 1, row: 0, col: 0, opposite: 3, oppRule: "同行隔一个（1 隔 2 对 3）", leftAdj: 5, rightAdj: 4, arrowDir: "up", cornerMark: "dot" },
      { id: 2, row: 0, col: 1, opposite: 5, oppRule: "Z 字形两端（2→3→4→5）", leftAdj: 1, rightAdj: 3, arrowDir: "right", cornerMark: "tri" },
      { id: 3, row: 0, col: 2, opposite: 1, oppRule: "同行隔一个（3 隔 2 对 1）", leftAdj: 2, rightAdj: 5, arrowDir: "up-right", cornerMark: "bar" },
      { id: 4, row: 1, col: 2, opposite: 6, oppRule: "同行隔一个（4 隔 5 对 6）", leftAdj: 2, rightAdj: 5, arrowDir: "down", cornerMark: "ring" },
      { id: 5, row: 1, col: 3, opposite: 2, oppRule: "Z 字形两端（5→4→3→2）", leftAdj: 4, rightAdj: 6, arrowDir: "left", cornerMark: "cross" },
      { id: 6, row: 1, col: 4, opposite: 4, oppRule: "同行隔一个（6 隔 5 对 4）", leftAdj: 5, rightAdj: 3, arrowDir: "down-left", cornerMark: "square" },
    ],
    publicEdges: [
      { color: "#E04F33", label: "90°直角边（3右=5上）", a: [0, 2, "right"], b: [1, 3, "top"] },
      { color: "#1D4ED8", label: "90°直角边（2下=4左）", a: [0, 1, "bottom"], b: [1, 2, "left"] },
    ],
  },
];

export type Vec3Tuple = [number, number, number];

export interface HingeFaceNode {
  face: NetFaceCell;
  depth: number;
  pivot: Vec3Tuple;
  offset: Vec3Tuple;
  axis: "x" | "z";
  sign: 1 | -1;
  children: HingeFaceNode[];
}

export interface HingeTreeResult {
  root: HingeFaceNode;
  maxDepth: number;
}

export function buildHingeTree(net: CubeNetSpec): HingeTreeResult {
  const byPos = new Map<string, NetFaceCell>();
  for (const face of net.faces) {
    byPos.set(`${face.row},${face.col}`, face);
  }
  const rootFace =
    net.faces.find((f) => f.id === net.rootFaceId) ?? net.faces[0]!;

  const visited = new Set<number>([rootFace.id]);
  const root: HingeFaceNode = {
    face: rootFace,
    depth: 0,
    pivot: [0, 0, 0],
    offset: [0, 0, 0],
    axis: "x",
    sign: 1,
    children: [],
  };

  let maxDepth = 0;
  const queue: HingeFaceNode[] = [root];
  const dirs: Array<{
    dr: number;
    dc: number;
    pivot: Vec3Tuple;
    offset: Vec3Tuple;
    axis: "x" | "z";
    sign: 1 | -1;
  }> = [
    { dr: 0, dc: 1, pivot: [0.5, 0, 0], offset: [0.5, 0, 0], axis: "z", sign: -1 },
    { dr: 0, dc: -1, pivot: [-0.5, 0, 0], offset: [-0.5, 0, 0], axis: "z", sign: 1 },
    { dr: 1, dc: 0, pivot: [0, 0, 0.5], offset: [0, 0, 0.5], axis: "x", sign: 1 },
    { dr: -1, dc: 0, pivot: [0, 0, -0.5], offset: [0, 0, -0.5], axis: "x", sign: -1 },
  ];

  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const d of dirs) {
      const neighbor = byPos.get(
        `${current.face.row + d.dr},${current.face.col + d.dc}`,
      );
      if (!neighbor || visited.has(neighbor.id)) continue;
      visited.add(neighbor.id);
      const childDepth = current.depth + 1;
      if (childDepth > maxDepth) maxDepth = childDepth;
      const child: HingeFaceNode = {
        face: neighbor,
        depth: childDepth,
        pivot: d.pivot,
        offset: d.offset,
        axis: d.axis,
        sign: d.sign,
        children: [],
      };
      current.children.push(child);
      queue.push(child);
    }
  }

  return { root, maxDepth };
}

export function clamp01(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

/**
 * 阶梯式折叠进度：外层子节点稍后启动，progress=0 全平、progress=1 全闭合。
 */
export function staggeredFoldRatio(
  progress: number,
  depth: number,
  maxDepth: number,
): number {
  if (depth <= 0) return 0;
  const p = clamp01(progress);
  if (p === 0) return 0;
  if (p === 1) return 1;
  const step = 0.12;
  const span = 1 - Math.max(0, maxDepth - 1) * step;
  if (span <= 0.1) return p;
  return clamp01((p - (depth - 1) * step) / span);
}

/**
 * 计算展开时相对根面的质心偏移，配合折叠进度插值至 [0, 0.5, 0]，让模型始终居中。
 */
export function computeNetCentroidOffset(net: CubeNetSpec): Vec3Tuple {
  const root =
    net.faces.find((f) => f.id === net.rootFaceId) ?? net.faces[0]!;
  let sumX = 0;
  let sumZ = 0;
  for (const f of net.faces) {
    sumX += f.col - root.col;
    sumZ += f.row - root.row;
  }
  const count = Math.max(1, net.faces.length);
  return [-sumX / count, 0, -sumZ / count];
}

export function computeGroupShift(
  net: CubeNetSpec,
  progress: number,
): Vec3Tuple {
  const p = clamp01(progress);
  const unfolded = computeNetCentroidOffset(net);
  return [
    unfolded[0] * (1 - p),
    0.5 * p,
    unfolded[2] * (1 - p),
  ];
}

export function getArrowAngleDeg(dir: CubeArrowDir): number {
  switch (dir) {
    case "up":
      return -90;
    case "up-right":
      return -45;
    case "right":
      return 0;
    case "down-left":
      return 135;
    case "down":
      return 90;
    case "left":
      return 180;
  }
}

export interface LocalEdgeHighlight {
  side: CubeFaceSide;
  color: string;
  label: string;
}

export function mapPublicEdgesByFace(
  net: CubeNetSpec,
): Map<number, LocalEdgeHighlight[]> {
  const byPos = new Map<string, number>();
  for (const f of net.faces) {
    byPos.set(`${f.row},${f.col}`, f.id);
  }
  const map = new Map<number, LocalEdgeHighlight[]>();
  const push = (row: number, col: number, side: CubeFaceSide, color: string, label: string) => {
    const id = byPos.get(`${row},${col}`);
    if (id === undefined) return;
    const list = map.get(id) ?? [];
    list.push({ side, color, label });
    map.set(id, list);
  };
  for (const edge of net.publicEdges) {
    push(edge.a[0], edge.a[1], edge.a[2], edge.color, edge.label);
    push(edge.b[0], edge.b[1], edge.b[2], edge.color, edge.label);
  }
  return map;
}

// ── 纯数学前向运动学（供单测验证折叠闭合与公共边重合） ─────────────────────

interface Mat4 {
  /** row-major 4x4 */
  m: number[];
}

function matIdentity(): Mat4 {
  return {
    m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
  };
}

function matMul(a: Mat4, b: Mat4): Mat4 {
  const out = new Array<number>(16).fill(0);
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 4; c += 1) {
      let s = 0;
      for (let k = 0; k < 4; k += 1) {
        s += a.m[r * 4 + k]! * b.m[k * 4 + c]!;
      }
      out[r * 4 + c] = s;
    }
  }
  return { m: out };
}

function matTranslate(x: number, y: number, z: number): Mat4 {
  return {
    m: [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z, 0, 0, 0, 1],
  };
}

function matRotateX(rad: number): Mat4 {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return {
    m: [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0, 0, 0, 0, 1],
  };
}

function matRotateZ(rad: number): Mat4 {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return {
    m: [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
  };
}

function applyPoint(mat: Mat4, p: Vec3Tuple): Vec3Tuple {
  const { m } = mat;
  return [
    m[0]! * p[0] + m[1]! * p[1] + m[2]! * p[2] + m[3]!,
    m[4]! * p[0] + m[5]! * p[1] + m[6]! * p[2] + m[7]!,
    m[8]! * p[0] + m[9]! * p[1] + m[10]! * p[2] + m[11]!,
  ];
}

function applyDir(mat: Mat4, d: Vec3Tuple): Vec3Tuple {
  const { m } = mat;
  return [
    m[0]! * d[0] + m[1]! * d[1] + m[2]! * d[2],
    m[4]! * d[0] + m[5]! * d[1] + m[6]! * d[2],
    m[8]! * d[0] + m[9]! * d[1] + m[10]! * d[2],
  ];
}

export interface EvaluatedFaceTransform {
  id: number;
  center: Vec3Tuple;
  normal: Vec3Tuple;
  edges: Record<CubeFaceSide, [Vec3Tuple, Vec3Tuple]>;
}

const LOCAL_EDGES: Record<CubeFaceSide, [Vec3Tuple, Vec3Tuple]> = {
  top: [
    [-0.5, 0, -0.5],
    [0.5, 0, -0.5],
  ],
  bottom: [
    [-0.5, 0, 0.5],
    [0.5, 0, 0.5],
  ],
  left: [
    [-0.5, 0, -0.5],
    [-0.5, 0, 0.5],
  ],
  right: [
    [0.5, 0, -0.5],
    [0.5, 0, 0.5],
  ],
};

export function evaluateFoldedTransforms(
  net: CubeNetSpec,
  progress: number,
): Map<number, EvaluatedFaceTransform> {
  const { root, maxDepth } = buildHingeTree(net);
  const shift = computeGroupShift(net, progress);
  const rootMat = matTranslate(shift[0], shift[1], shift[2]);
  const out = new Map<number, EvaluatedFaceTransform>();

  const visit = (node: HingeFaceNode, parentMat: Mat4) => {
    const localT = staggeredFoldRatio(progress, node.depth, maxDepth);
    const angle = node.depth === 0 ? 0 : node.sign * localT * (Math.PI / 2);
    const rot = node.axis === "x" ? matRotateX(angle) : matRotateZ(angle);
    const faceMat = matMul(
      matMul(
        matMul(parentMat, matTranslate(node.pivot[0], node.pivot[1], node.pivot[2])),
        rot,
      ),
      matTranslate(node.offset[0], node.offset[1], node.offset[2]),
    );
    out.set(node.face.id, {
      id: node.face.id,
      center: applyPoint(faceMat, [0, 0, 0]),
      normal: applyDir(faceMat, [0, 1, 0]),
      edges: {
        top: [applyPoint(faceMat, LOCAL_EDGES.top[0]), applyPoint(faceMat, LOCAL_EDGES.top[1])],
        bottom: [applyPoint(faceMat, LOCAL_EDGES.bottom[0]), applyPoint(faceMat, LOCAL_EDGES.bottom[1])],
        left: [applyPoint(faceMat, LOCAL_EDGES.left[0]), applyPoint(faceMat, LOCAL_EDGES.left[1])],
        right: [applyPoint(faceMat, LOCAL_EDGES.right[0]), applyPoint(faceMat, LOCAL_EDGES.right[1])],
      },
    });
    for (const child of node.children) {
      visit(child, faceMat);
    }
  };

  visit(root, matMul(matIdentity(), rootMat));
  return out;
}
