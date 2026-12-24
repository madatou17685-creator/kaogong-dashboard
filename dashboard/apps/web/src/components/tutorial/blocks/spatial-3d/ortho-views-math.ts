export type VoxelCoord = [number, number, number];

export type OrthoViewMode = "iso" | "front" | "top" | "left";
export type ProjectionView = "front" | "top" | "left";

export interface OrthoPreset {
  id: string;
  name: string;
  desc: string;
  tip: string;
  voxels: VoxelCoord[];
}

/**
 * 5 套原创公考高频 3×3×3 不规则小正方体组合（零剧透 tuxing-c6-p4 盲测题）。
 * 坐标系：x 左(0)→右(2)、y 下(0)→上(2)、z 后(0)→前(2)。
 */
export const ORTHO_PRESETS: OrthoPreset[] = [
  {
    id: "stair-occlude",
    name: "阶梯遮挡型",
    desc: "前排高柱遮住后排矮块，最直观演示「遮挡不画线」。",
    tip: "切到「主视图」并打开「透视被遮挡块」：后方 z=0 的红块被前排挡住，考场主视图绝不画它们的轮廓！",
    voxels: [
      [0, 0, 2], [0, 1, 2], [0, 2, 2],
      [1, 0, 2], [1, 1, 2],
      [2, 0, 2],
      [1, 0, 1], [1, 0, 0],
    ],
  },
  {
    id: "arch-bridge",
    name: "悬空拱桥型",
    desc: "左右立柱架起顶部横梁，后方错位矮台藏在桥洞背后。",
    tip: "主视图可见桥洞（中间留白）；左视图则完全看不出桥洞——这就是「不同视角内部线条不同」。",
    voxels: [
      [0, 0, 1], [0, 1, 1], [0, 2, 1],
      [1, 2, 1],
      [2, 0, 1], [2, 1, 1], [2, 2, 1],
      [1, 0, 0], [0, 0, 2],
    ],
  },
  {
    id: "l-step",
    name: "L 形错层台",
    desc: "三阶递减台阶，同平面无缝拼接不画多余分隔线。",
    tip: "观察主视图里两块同处于 z=2 平面的相邻方块：中间合并无竖线；一旦前后错开（深度差），立刻画实线！",
    voxels: [
      [0, 0, 0], [0, 1, 0], [0, 2, 0],
      [0, 0, 1], [0, 1, 1],
      [0, 0, 2],
      [1, 0, 2],
    ],
  },
  {
    id: "cross-tower",
    name: "十字暗臂塔",
    desc: "中心 3 层高塔 + 左/右/后侧矮臂，单视图容易漏看。",
    tip: "左视图看得到前/后两臂对称突出，俯视图能一眼数清每个柱位的分布面积。",
    voxels: [
      [1, 0, 1], [1, 1, 1], [1, 2, 1],
      [0, 0, 1], [2, 0, 1],
      [1, 0, 0], [1, 1, 0],
      [1, 0, 2],
      [2, 0, 0],
    ],
  },
  {
    id: "corner-hidden",
    name: "转角暗块型",
    desc: "前/左 L 型高墙把低矮转角块遮在背面。",
    tip: "主视图与左视图都被高墙挡得严严实实，只有俯视图才能揭露背后 z=0 的隐藏块！",
    voxels: [
      [0, 0, 2], [0, 1, 2], [0, 2, 2],
      [1, 0, 2], [1, 1, 2],
      [2, 0, 2], [2, 1, 2],
      [0, 0, 1], [0, 1, 1],
      [1, 0, 0],
    ],
  },
];

export function voxelKey([x, y, z]: VoxelCoord): string {
  return `${x},${y},${z}`;
}

export function getColumnHeight(
  voxels: readonly VoxelCoord[],
  x: number,
  z: number,
): number {
  let maxY = -1;
  for (const [vx, vy, vz] of voxels) {
    if (vx === x && vz === z && vy > maxY) maxY = vy;
  }
  return maxY + 1;
}

export function cycleColumnHeight(
  voxels: readonly VoxelCoord[],
  x: number,
  z: number,
): VoxelCoord[] {
  const nextHeight = (getColumnHeight(voxels, x, z) + 1) % 4;
  const kept = voxels.filter(([vx, , vz]) => !(vx === x && vz === z));
  for (let y = 0; y < nextHeight; y += 1) {
    kept.push([x, y, z]);
  }
  return kept;
}

export interface GridEdge {
  /** grid coordinates in [0..3] */
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: "outer" | "depth-step" | "hidden";
}

export interface OrthoCellInfo {
  u: number;
  v: number;
  occupied: boolean;
  /** smaller depth = closer to viewer */
  frontDepth: number;
  totalCount: number;
  hasOccludedBehind: boolean;
}

export interface OrthoProjectionResult {
  view: ProjectionView;
  cells: OrthoCellInfo[];
  outerEdges: GridEdge[];
  depthStepEdges: GridEdge[];
  hiddenEdges: GridEdge[];
  occludedKeys: Set<string>;
  visibleCount: number;
  occludedCount: number;
  boundingWidth: number;
  boundingHeight: number;
}

function projectCoord(
  [x, y, z]: VoxelCoord,
  view: ProjectionView,
): { u: number; v: number; depth: number } {
  if (view === "front") {
    return { u: x, v: 2 - y, depth: 2 - z };
  }
  if (view === "top") {
    return { u: x, v: z, depth: 2 - y };
  }
  // left view: standing at -X looking toward +X, up = +Y, right = +Z
  return { u: z, v: 2 - y, depth: x };
}

/**
 * 计算中国公考 / 国标第一角正交投影（长对正 / 高平齐 / 宽相等）。
 */
export function computeOrthoProjection(
  voxels: readonly VoxelCoord[],
  view: ProjectionView,
): OrthoProjectionResult {
  const buckets = new Map<
    string,
    Array<{ key: string; depth: number; u: number; v: number }>
  >();

  for (const coord of voxels) {
    const p = projectCoord(coord, view);
    const bKey = `${p.u},${p.v}`;
    const list = buckets.get(bKey) ?? [];
    list.push({ key: voxelKey(coord), depth: p.depth, u: p.u, v: p.v });
    buckets.set(bKey, list);
  }

  const grid: OrthoCellInfo[][] = Array.from({ length: 3 }, (_, v) =>
    Array.from({ length: 3 }, (_, u) => ({
      u,
      v,
      occupied: false,
      frontDepth: 99,
      totalCount: 0,
      hasOccludedBehind: false,
    })),
  );
  const occludedKeys = new Set<string>();
  const cells: OrthoCellInfo[] = [];

  let minU = 3;
  let maxU = -1;
  let minV = 3;
  let maxV = -1;
  let visibleCount = 0;

  for (let v = 0; v < 3; v += 1) {
    for (let u = 0; u < 3; u += 1) {
      const list = buckets.get(`${u},${v}`);
      const cell = grid[v]![u]!;
      if (list && list.length > 0) {
        list.sort((a, b) => a.depth - b.depth);
        cell.occupied = true;
        cell.frontDepth = list[0]!.depth;
        cell.totalCount = list.length;
        cell.hasOccludedBehind = list.length > 1;
        visibleCount += 1;
        for (let i = 1; i < list.length; i += 1) {
          occludedKeys.add(list[i]!.key);
        }
        if (u < minU) minU = u;
        if (u > maxU) maxU = u;
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
      }
      cells.push(cell);
    }
  }

  const outerEdges: GridEdge[] = [];
  const depthStepEdges: GridEdge[] = [];
  const hiddenEdges: GridEdge[] = [];

  const classifyEdge = (
    a: OrthoCellInfo | null,
    b: OrthoCellInfo | null,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
  ) => {
    const aOcc = a?.occupied ?? false;
    const bOcc = b?.occupied ?? false;
    if (!aOcc && !bOcc) return;
    if (aOcc !== bOcc) {
      outerEdges.push({ x1, y1, x2, y2, kind: "outer" });
      return;
    }
    if (a!.frontDepth !== b!.frontDepth) {
      depthStepEdges.push({ x1, y1, x2, y2, kind: "depth-step" });
      return;
    }
    // Same front depth (coplanar): check if hidden blocks behind create a phantom step
    if (a!.hasOccludedBehind !== b!.hasOccludedBehind) {
      hiddenEdges.push({ x1, y1, x2, y2, kind: "hidden" });
    }
  };

  // Horizontal edges (y = 0..3, x = 0..2)
  for (let y = 0; y <= 3; y += 1) {
    for (let x = 0; x < 3; x += 1) {
      const above = y > 0 ? grid[y - 1]![x]! : null;
      const below = y < 3 ? grid[y]![x]! : null;
      classifyEdge(above, below, x, y, x + 1, y);
    }
  }

  // Vertical edges (x = 0..3, y = 0..2)
  for (let x = 0; x <= 3; x += 1) {
    for (let y = 0; y < 3; y += 1) {
      const left = x > 0 ? grid[y]![x - 1]! : null;
      const right = x < 3 ? grid[y]![x]! : null;
      classifyEdge(left, right, x, y, x, y + 1);
    }
  }

  return {
    view,
    cells,
    outerEdges,
    depthStepEdges,
    hiddenEdges,
    occludedKeys,
    visibleCount,
    occludedCount: occludedKeys.size,
    boundingWidth: maxU >= minU ? maxU - minU + 1 : 0,
    boundingHeight: maxV >= minV ? maxV - minV + 1 : 0,
  };
}
