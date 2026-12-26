"use client";

import { useState } from "react";
import {
  ArrowRight,
  Box,
  CheckCircle2,
  Scissors,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/cn";

// ── 1. 六面体展开图交互教具 ──────────────────────────────────────────────────

interface NetFaceCell {
  id: number;
  row: number;
  col: number;
  opposite: number;
  oppRule: string;
  leftAdj: number;
  rightAdj: number;
}

interface NetPublicEdge {
  color: string;
  label: string;
  /** [row, col, side] */
  a: [number, number, "top" | "bottom" | "left" | "right"];
  b: [number, number, "top" | "bottom" | "left" | "right"];
}

interface CubeNetSpec {
  id: string;
  name: string;
  desc: string;
  rows: number;
  cols: number;
  faces: NetFaceCell[];
  publicEdges: NetPublicEdge[];
}

const CUBE_NETS: CubeNetSpec[] = [
  {
    id: "1-4-1",
    name: "1-4-1 标准型（最常见）",
    desc: "中间一排 4 个面围成一圈，上下各 1 个盖子；相对面全是「隔一个」。",
    rows: 3,
    cols: 4,
    faces: [
      { id: 1, row: 0, col: 1, opposite: 6, oppRule: "同列隔一个（1 隔 3 对 6）", leftAdj: 2, rightAdj: 4 },
      { id: 2, row: 1, col: 0, opposite: 4, oppRule: "同行隔一个（2 隔 3 对 4）", leftAdj: 1, rightAdj: 6 },
      { id: 3, row: 1, col: 1, opposite: 5, oppRule: "同行隔一个（3 隔 4 对 5）", leftAdj: 2, rightAdj: 4 },
      { id: 4, row: 1, col: 2, opposite: 2, oppRule: "同行隔一个（4 隔 3 对 2）", leftAdj: 3, rightAdj: 5 },
      { id: 5, row: 1, col: 3, opposite: 3, oppRule: "同行隔一个（5 隔 4 对 3）", leftAdj: 4, rightAdj: 2 },
      { id: 6, row: 2, col: 1, opposite: 1, oppRule: "同列隔一个（6 隔 3 对 1）", leftAdj: 2, rightAdj: 4 },
    ],
    publicEdges: [
      { color: "var(--accent)", label: "90°直角边（1右=4上）", a: [0, 1, "right"], b: [1, 2, "top"] },
      { color: "var(--mark)", label: "90°直角边（1左=2上）", a: [0, 1, "left"], b: [1, 0, "top"] },
      { color: "var(--positive)", label: "90°直角边（6左=2下）", a: [2, 1, "left"], b: [1, 0, "bottom"] },
      { color: "var(--warning)", label: "90°直角边（6右=4下）", a: [2, 1, "right"], b: [1, 2, "bottom"] },
      { color: "var(--ink)", label: "一行四面两端（2左=5右）", a: [1, 0, "left"], b: [1, 3, "right"] },
    ],
  },
  {
    id: "2-3-1",
    name: "2-3-1 阶梯型",
    desc: "含 1 组同行隔一 + 2 组 Z 字两端相对面，考场出现频率极高。",
    rows: 3,
    cols: 4,
    faces: [
      { id: 1, row: 0, col: 0, opposite: 4, oppRule: "Z 字形两端（1→2→3→4）", leftAdj: 5, rightAdj: 3 },
      { id: 2, row: 0, col: 1, opposite: 6, oppRule: "Z 字形两端（2→3→4→6）", leftAdj: 1, rightAdj: 4 },
      { id: 3, row: 1, col: 1, opposite: 5, oppRule: "同行隔一个（3 隔 4 对 5）", leftAdj: 1, rightAdj: 4 },
      { id: 4, row: 1, col: 2, opposite: 1, oppRule: "Z 字形两端（4→3→2→1）", leftAdj: 3, rightAdj: 5 },
      { id: 5, row: 1, col: 3, opposite: 3, oppRule: "同行隔一个（5 隔 4 对 3）", leftAdj: 4, rightAdj: 1 },
      { id: 6, row: 2, col: 2, opposite: 2, oppRule: "Z 字形两端（6→4→3→2）", leftAdj: 3, rightAdj: 5 },
    ],
    publicEdges: [
      { color: "var(--accent)", label: "90°直角边（2右=4上）", a: [0, 1, "right"], b: [1, 2, "top"] },
      { color: "var(--mark)", label: "90°直角边（1下=3左）", a: [0, 0, "bottom"], b: [1, 1, "left"] },
      { color: "var(--positive)", label: "90°直角边（6左=3下）", a: [2, 2, "left"], b: [1, 1, "bottom"] },
      { color: "var(--warning)", label: "90°直角边（6右=5下）", a: [2, 2, "right"], b: [1, 3, "bottom"] },
    ],
  },
  {
    id: "2-2-2",
    name: "2-2-2 阶梯型（全 Z 字）",
    desc: "三组相对面全部是 Z 字形两端，没有同行/同列隔一。",
    rows: 3,
    cols: 4,
    faces: [
      { id: 1, row: 0, col: 0, opposite: 4, oppRule: "Z 字形两端（1→2→3→4）", leftAdj: 5, rightAdj: 3 },
      { id: 2, row: 0, col: 1, opposite: 5, oppRule: "Z 字形两端（2→3→4→5）", leftAdj: 1, rightAdj: 4 },
      { id: 3, row: 1, col: 1, opposite: 6, oppRule: "Z 字形两端（3→4→5→6）", leftAdj: 1, rightAdj: 4 },
      { id: 4, row: 1, col: 2, opposite: 1, oppRule: "Z 字形两端（4→3→2→1）", leftAdj: 3, rightAdj: 6 },
      { id: 5, row: 2, col: 2, opposite: 2, oppRule: "Z 字形两端（5→4→3→2）", leftAdj: 3, rightAdj: 6 },
      { id: 6, row: 2, col: 3, opposite: 3, oppRule: "Z 字形两端（6→5→4→3）", leftAdj: 5, rightAdj: 2 },
    ],
    publicEdges: [
      { color: "var(--accent)", label: "90°直角边（2右=4上）", a: [0, 1, "right"], b: [1, 2, "top"] },
      { color: "var(--mark)", label: "90°直角边（1下=3左）", a: [0, 0, "bottom"], b: [1, 1, "left"] },
      { color: "var(--positive)", label: "90°直角边（4右=6上）", a: [1, 2, "right"], b: [2, 3, "top"] },
      { color: "var(--warning)", label: "90°直角边（3下=5左）", a: [1, 1, "bottom"], b: [2, 2, "left"] },
    ],
  },
  {
    id: "3-3",
    name: "3-3 型",
    desc: "两排各 3 个面错位相连，2 组同行隔一 + 1 组 Z 字两端。",
    rows: 2,
    cols: 5,
    faces: [
      { id: 1, row: 0, col: 0, opposite: 3, oppRule: "同行隔一个（1 隔 2 对 3）", leftAdj: 5, rightAdj: 4 },
      { id: 2, row: 0, col: 1, opposite: 5, oppRule: "Z 字形两端（2→3→4→5）", leftAdj: 1, rightAdj: 3 },
      { id: 3, row: 0, col: 2, opposite: 1, oppRule: "同行隔一个（3 隔 2 对 1）", leftAdj: 2, rightAdj: 5 },
      { id: 4, row: 1, col: 2, opposite: 6, oppRule: "同行隔一个（4 隔 5 对 6）", leftAdj: 2, rightAdj: 5 },
      { id: 5, row: 1, col: 3, opposite: 2, oppRule: "Z 字形两端（5→4→3→2）", leftAdj: 4, rightAdj: 6 },
      { id: 6, row: 1, col: 4, opposite: 4, oppRule: "同行隔一个（6 隔 5 对 4）", leftAdj: 5, rightAdj: 3 },
    ],
    publicEdges: [
      { color: "var(--accent)", label: "90°直角边（3右=5上）", a: [0, 2, "right"], b: [1, 3, "top"] },
      { color: "var(--mark)", label: "90°直角边（2下=4左）", a: [0, 1, "bottom"], b: [1, 2, "left"] },
    ],
  },
];

function edgeCoords(
  row: number,
  col: number,
  side: "top" | "bottom" | "left" | "right",
  cellSize: number,
  padX: number,
  padY: number,
): [number, number, number, number] {
  const x = padX + col * cellSize;
  const y = padY + row * cellSize;
  if (side === "top") return [x + 2, y, x + cellSize - 2, y];
  if (side === "bottom") return [x + 2, y + cellSize, x + cellSize - 2, y + cellSize];
  if (side === "left") return [x, y + 2, x, y + cellSize - 2];
  return [x + cellSize, y + 2, x + cellSize, y + cellSize - 2];
}

function CubeNetLab() {
  const [netIdx, setNetIdx] = useState(0);
  const [selectedFaceId, setSelectedFaceId] = useState(1);
  const [showPublicEdges, setShowPublicEdges] = useState(true);

  const net = CUBE_NETS[netIdx]!;
  const selectedFace =
    net.faces.find((f) => f.id === selectedFaceId) ?? net.faces[0]!;
  const cellSize = 56;
  const padX = 24;
  const padY = 20;
  const svgW = net.cols * cellSize + padX * 2;
  const svgH = net.rows * cellSize + padY * 2;

  return (
    <section className="rounded-card border border-accent/35 bg-surface p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[4px] bg-accent-soft px-2 py-0.5 font-mono text-2xs font-medium text-accent">
            <Box className="size-3 shrink-0" aria-hidden />
            交互教具
          </span>
          <h3 className="text-sm font-semibold text-ink">
            六面体展开图 · 相对面 / 公共边 / 3D 实时演示
          </h3>
        </div>
        <button
          type="button"
          onClick={() => setShowPublicEdges((v) => !v)}
          aria-pressed={showPublicEdges}
          className={cn(
            "rounded-control border px-2.5 py-1 text-xs font-medium transition-colors",
            showPublicEdges
              ? "border-mark/50 bg-mark-soft text-ink"
              : "border-line bg-surface-2 text-muted hover:text-ink",
          )}
        >
          {showPublicEdges ? "✓ 已高亮公共边" : "显示 90° / 同行公共边"}
        </button>
      </div>

      {/* 4 种经典展开图切换 */}
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="展开图类型">
        {CUBE_NETS.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={idx === netIdx}
            onClick={() => {
              setNetIdx(idx);
              setSelectedFaceId(1);
            }}
            className={cn(
              "rounded-control border px-2.5 py-1 text-xs transition-colors",
              idx === netIdx
                ? "border-accent bg-accent-soft font-medium text-accent"
                : "border-line bg-surface-2/60 text-muted hover:text-ink",
            )}
          >
            {item.name}
          </button>
        ))}
      </div>

      <p className="text-xs leading-5 text-muted">
        {net.desc} <strong>点击展开图任意面（1–6）</strong>，立即查看它的相对面、4 个相邻面及折起后可见关系：
      </p>

      <div className="grid gap-4 md:grid-cols-[1fr_220px]">
        {/* 左：交互展开图 SVG */}
        <div className="flex flex-col items-center justify-center rounded-card border border-line bg-canvas p-3">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="h-auto w-full max-w-[360px] select-none"
            role="img"
            aria-label={`${net.name}交互展开图`}
          >
            {net.faces.map((face) => {
              const x = padX + face.col * cellSize;
              const y = padY + face.row * cellSize;
              const isSelected = face.id === selectedFace.id;
              const isOpp = face.id === selectedFace.opposite;
              const fill = isSelected
                ? "var(--riso-butter)"
                : isOpp
                  ? "var(--riso-coral)"
                  : "var(--riso-mint)";
              const stroke = isSelected
                ? "var(--line-strong)"
                : isOpp
                  ? "var(--negative)"
                  : "var(--mark)";
              const textColor = "var(--riso-ink)";

              return (
                <g
                  key={face.id}
                  onClick={() => setSelectedFaceId(face.id)}
                  className="cursor-pointer"
                  role="button"
                  tabIndex={0}
                  aria-label={`选择面 ${face.id}`}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedFaceId(face.id);
                    }
                  }}
                >
                  <rect
                    x={x}
                    y={y}
                    width={cellSize}
                    height={cellSize}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={isSelected || isOpp ? 2.4 : 1.4}
                  />
                  <text
                    x={x + cellSize / 2}
                    y={y + cellSize / 2 - 2}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fontSize="16"
                    fontWeight="700"
                    fill={textColor}
                  >
                    {face.id}
                  </text>
                  <text
                    x={x + cellSize / 2}
                    y={y + cellSize - 10}
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight="600"
                    fill={textColor}
                  >
                    {isSelected ? "当前面" : isOpp ? "相对面" : "相邻"}
                  </text>
                </g>
              );
            })}

            {/* 同色公共边覆盖 */}
            {showPublicEdges
              ? net.publicEdges.map((edge, eIdx) => {
                  const [ax1, ay1, ax2, ay2] = edgeCoords(
                    edge.a[0],
                    edge.a[1],
                    edge.a[2],
                    cellSize,
                    padX,
                    padY,
                  );
                  const [bx1, by1, bx2, by2] = edgeCoords(
                    edge.b[0],
                    edge.b[1],
                    edge.b[2],
                    cellSize,
                    padX,
                    padY,
                  );
                  return (
                    <g key={eIdx} pointerEvents="none">
                      <line
                        x1={ax1}
                        y1={ay1}
                        x2={ax2}
                        y2={ay2}
                        stroke={edge.color}
                        strokeWidth={4.5}
                        strokeLinecap="round"
                      />
                      <line
                        x1={bx1}
                        y1={by1}
                        x2={bx2}
                        y2={by2}
                        stroke={edge.color}
                        strokeWidth={4.5}
                        strokeLinecap="round"
                      />
                    </g>
                  );
                })
              : null}
          </svg>

          {showPublicEdges ? (
            <div className="mt-2 flex flex-wrap justify-center gap-x-3 gap-y-1 text-2xs text-muted">
              {net.publicEdges.map((edge, idx) => (
                <span key={idx} className="inline-flex items-center gap-1">
                  <span
                    className="inline-block h-1.5 w-3.5 rounded-full"
                    style={{ backgroundColor: edge.color }}
                  />
                  {edge.label}
                </span>
              ))}
            </div>
          ) : null}
        </div>

        {/* 右：3D 折起预览 + 判定结论 */}
        <div className="flex flex-col justify-between gap-3 rounded-card border border-line bg-surface-2/40 p-3 text-xs">
          <div className="flex flex-col items-center rounded-control border border-line bg-canvas p-2.5">
            <svg viewBox="0 0 150 135" className="h-[110px] w-[130px]" aria-hidden>
              {/* Top face = selectedFace */}
              <polygon
                points="75,14 130,40 75,66 20,40"
                fill="var(--riso-butter)"
                stroke="var(--line-strong)"
                strokeWidth="2"
              />
              {/* Left face = leftAdj */}
              <polygon
                points="20,40 75,66 75,120 20,94"
                fill="var(--riso-mint)"
                stroke="var(--mark)"
                strokeWidth="1.8"
              />
              {/* Right face = rightAdj */}
              <polygon
                points="130,40 75,66 75,120 130,94"
                fill="var(--mark-soft)"
                stroke="var(--mark)"
                strokeWidth="1.8"
              />
              <text x="75" y="43" textAnchor="middle" fontSize="15" fontWeight="700" fill="var(--riso-ink)">
                {selectedFace.id}
              </text>
              <text x="48" y="84" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--riso-ink)">
                {selectedFace.leftAdj}
              </text>
              <text x="102" y="84" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--ink)">
                {selectedFace.rightAdj}
              </text>
            </svg>
            <span className="mt-1 text-2xs text-muted">
              折起示意：面 {selectedFace.id} 在顶，面 {selectedFace.opposite} 在底不可见
            </span>
          </div>

          <div className="space-y-1.5">
            <p className="font-medium text-ink">
              当前选中：<span className="text-accent">面 {selectedFace.id}</span>
            </p>
            <p className="text-negative">
              • 相对面：<strong>面 {selectedFace.opposite}</strong>（{selectedFace.oppRule}）
            </p>
            <p className="text-muted">
              • 若选项同时画出「面 {selectedFace.id}」与「面 {selectedFace.opposite}」，直接秒排！
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

// ── 2. 常见立体截面图交互图鉴 ────────────────────────────────────────────────

interface SectionPreset {
  id: string;
  label: string;
  possible: boolean;
  shapeName: string;
  rule: string;
  planePath: string;
  sectionSvg: "square" | "triangle-eq" | "trapezoid" | "hexagon" | "triangle-right-bad" | "heptagon-bad" | "circle" | "ellipse" | "rect" | "arch" | "triangle-iso" | "ring" | "two-rects" | "bend-bad";
}

interface SolidSpec {
  id: string;
  name: string;
  presets: SectionPreset[];
}

const SOLID_SECTIONS: SolidSpec[] = [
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
        planePath: "M 36,68 L 106,68 L 128,50 L 58,50 Z",
        sectionSvg: "square",
      },
      {
        id: "cube-tri",
        label: "斜切三棱 → 锐角/等边△",
        possible: true,
        shapeName: "锐角 / 等腰 / 等边三角形",
        rule: "刀面截过同一个顶点的三条棱，三条边长相等时为等边三角形；任意三棱切出的三角形必为锐角三角形。",
        planePath: "M 36,46 L 86,28 L 70,96 Z",
        sectionSvg: "triangle-eq",
      },
      {
        id: "cube-trap",
        label: "斜切四面 → 梯形",
        possible: true,
        shapeName: "等腰梯形",
        rule: "刀面斜切穿过一对平行面（上底与下底）及两个侧面，因为平行面交线必平行，且上下宽不等，得梯形。",
        planePath: "M 54,28 L 108,28 L 116,102 L 36,102 Z",
        sectionSvg: "trapezoid",
      },
      {
        id: "cube-hex",
        label: "过六棱中点 → 正六边形",
        possible: true,
        shapeName: "六边形（正六边形）",
        rule: "刀面斜穿全部 6 个面（过 6 条棱中点），三组对边两两平行且等长，得到正六边形。",
        planePath: "M 68,28 L 116,42 L 126,74 L 96,102 L 48,92 L 36,58 Z",
        sectionSvg: "hexagon",
      },
      {
        id: "cube-bad-rt",
        label: "反例：直角 / 钝角△ ✗",
        possible: false,
        shapeName: "绝对切不出！",
        rule: "考场必背红线：正方体任意三个相邻面两两垂直，由余弦定理可证任何三棱截面三角形的三个角必严格小于 90°，绝无直角或钝角三角形！",
        planePath: "",
        sectionSvg: "triangle-right-bad",
      },
      {
        id: "cube-bad-7",
        label: "反例：七边形 ✗",
        possible: false,
        shapeName: "绝对切不出！",
        rule: "正方体只有 6 个平面，一刀最多同时与 6 个面相交，因此截面多边形最多 6 条边，出现七边形直接秒排。",
        planePath: "",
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
        planePath: "M 42,66 A 40,12 0 1,0 122,66 A 40,12 0 1,0 42,66 Z",
        sectionSvg: "circle",
      },
      {
        id: "cyl-ell",
        label: "不碰底面斜切 → 椭圆",
        possible: true,
        shapeName: "椭圆形",
        rule: "刀面倾斜切穿整个侧面且不接触上下底面，截面为完整椭圆。",
        planePath: "M 42,80 L 122,48 L 122,56 L 42,88 Z",
        sectionSvg: "ellipse",
      },
      {
        id: "cyl-rect",
        label: "竖直纵切 → 矩形",
        possible: true,
        shapeName: "矩形（长方形）",
        rule: "平行于旋转轴竖直一刀到底，两侧交线平行且垂直底面，得矩形。",
        planePath: "M 64,26 L 100,26 L 100,104 L 64,104 Z",
        sectionSvg: "rect",
      },
      {
        id: "cyl-arch",
        label: "斜切过底面 → 平底拱形",
        possible: true,
        shapeName: "带直底的拱形（曲+直）",
        rule: "斜切从侧面切入并从底面切出：底面交线为直线，侧面交线为平滑椭圆弧，合成平底拱形。",
        planePath: "M 54,48 L 116,102 L 48,102 Z",
        sectionSvg: "arch",
      },
      {
        id: "cyl-bad-tri",
        label: "反例：三角形 / 梯形 ✗",
        possible: false,
        shapeName: "绝对切不出！",
        rule: "圆柱侧面母线处处平行，切穿侧面无法产生收尖交汇的两条斜直边，故切不出三角形和梯形！",
        planePath: "",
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
        planePath: "M 58,68 A 24,8 0 1,0 106,68 A 24,8 0 1,0 58,68 Z",
        sectionSvg: "circle",
      },
      {
        id: "cone-tri",
        label: "过顶点竖切 → 等腰△",
        possible: true,
        shapeName: "等腰三角形",
        rule: "必须严格经过圆锥顶点竖直切下，左右两条母线等长，得等腰三角形。",
        planePath: "M 82,20 L 42,104 L 122,104 Z",
        sectionSvg: "triangle-iso",
      },
      {
        id: "cone-ell",
        label: "不碰底面斜切 → 椭圆",
        possible: true,
        shapeName: "椭圆形",
        rule: "刀面斜穿侧面且不碰底面，得光滑封闭椭圆。",
        planePath: "M 56,64 L 106,48 L 108,56 L 58,72 Z",
        sectionSvg: "ellipse",
      },
      {
        id: "cone-arch",
        label: "斜切过底面 → 抛物线拱",
        possible: true,
        shapeName: "曲顶直底拱形",
        rule: "不过顶点竖切或斜切穿过底面，上方为平滑曲线（绝非尖顶！），下方为直底边。",
        planePath: "M 66,52 L 108,104 L 56,104 Z",
        sectionSvg: "arch",
      },
      {
        id: "cone-bad-rect",
        label: "反例：矩形 / 梯形 ✗",
        possible: false,
        shapeName: "绝对切不出！",
        rule: "圆锥侧面无平行母线，且只有 1 个平面（底面），不可能切出矩形或梯形（梯形只能由圆台切出）。",
        planePath: "",
        sectionSvg: "heptagon-bad",
      },
    ],
  },
  {
    id: "hollow",
    name: "空心立体",
    presets: [
      {
        id: "hol-ring",
        label: "水平横切过空腔 → 同心圆环",
        possible: true,
        shapeName: "同心圆环",
        rule: "横切同时穿过外壁与中心圆形空腔，外边界为大圆、内边界为小圆，形成同心圆环。",
        planePath: "M 42,66 A 40,12 0 1,0 122,66 A 40,12 0 1,0 42,66 Z",
        sectionSvg: "ring",
      },
      {
        id: "hol-two",
        label: "沿轴竖切过空腔 → 两分离矩形",
        possible: true,
        shapeName: "左右两个对称分离矩形",
        rule: "竖直切过中心通孔，中间空腔无实体，因此截面自然断开为左右两块等宽矩形。",
        planePath: "M 46,26 L 64,26 L 64,104 L 46,104 Z M 100,26 L 118,26 L 118,104 L 100,104 Z",
        sectionSvg: "two-rects",
      },
      {
        id: "hol-solid",
        label: "切外侧壁不碰空腔 → 实心矩形",
        possible: true,
        shapeName: "单块实心矩形",
        rule: "只要刀面从外壁偏侧切下、未进入内部空腔，切面就是连续无洞的实心矩形！",
        planePath: "M 104,26 L 118,26 L 118,104 L 104,104 Z",
        sectionSvg: "rect",
      },
      {
        id: "hol-bad-bend",
        label: "反例：半途拐弯切面 ✗",
        possible: false,
        shapeName: "绝对切不出！",
        rule: "截面图铁律：刀面必须无限大且绝对平直，绝不能切到一半拐弯避开空腔或灰块！",
        planePath: "",
        sectionSvg: "bend-bad",
      },
    ],
  },
];

function Render2DSectionShape({ kind }: { kind: SectionPreset["sectionSvg"] }) {
  switch (kind) {
    case "square":
      return <rect x="34" y="24" width="62" height="62" fill="var(--positive-soft)" stroke="var(--positive)" strokeWidth="2.4" />;
    case "rect":
      return <rect x="40" y="18" width="50" height="74" fill="var(--positive-soft)" stroke="var(--positive)" strokeWidth="2.4" />;
    case "triangle-eq":
      return <polygon points="65,18 104,88 26,88" fill="var(--positive-soft)" stroke="var(--positive)" strokeWidth="2.4" />;
    case "triangle-iso":
      return <polygon points="65,16 98,90 32,90" fill="var(--positive-soft)" stroke="var(--positive)" strokeWidth="2.4" />;
    case "trapezoid":
      return <polygon points="44,24 86,24 104,86 26,86" fill="var(--positive-soft)" stroke="var(--positive)" strokeWidth="2.4" />;
    case "hexagon":
      return <polygon points="65,16 98,35 98,73 65,92 32,73 32,35" fill="var(--positive-soft)" stroke="var(--positive)" strokeWidth="2.4" />;
    case "circle":
      return <circle cx="65" cy="55" r="34" fill="var(--warning-soft)" stroke="var(--warning)" strokeWidth="2.4" />;
    case "ellipse":
      return <ellipse cx="65" cy="55" rx="42" ry="26" fill="var(--warning-soft)" stroke="var(--warning)" strokeWidth="2.4" />;
    case "arch":
      return <path d="M 28,84 L 28,58 A 37,37 0 0,1 102,58 L 102,84 Z" fill="var(--warning-soft)" stroke="var(--warning)" strokeWidth="2.4" />;
    case "ring":
      return (
        <>
          <circle cx="65" cy="55" r="35" fill="var(--mark-soft)" stroke="var(--mark)" strokeWidth="2.4" />
          <circle cx="65" cy="55" r="16" fill="var(--canvas)" stroke="var(--mark)" strokeWidth="2.2" />
        </>
      );
    case "two-rects":
      return (
        <>
          <rect x="26" y="20" width="26" height="70" fill="var(--mark-soft)" stroke="var(--mark)" strokeWidth="2.4" />
          <rect x="78" y="20" width="26" height="70" fill="var(--mark-soft)" stroke="var(--mark)" strokeWidth="2.4" />
        </>
      );
    case "triangle-right-bad":
      return (
        <>
          <polygon points="32,20 32,88 100,88" fill="var(--negative-soft)" stroke="var(--negative)" strokeWidth="2.4" strokeDasharray="5,3" />
          <rect x="32" y="76" width="12" height="12" fill="none" stroke="var(--negative)" strokeWidth="1.8" />
          <line x1="22" y1="22" x2="108" y2="92" stroke="var(--negative)" strokeWidth="3" />
        </>
      );
    case "heptagon-bad":
      return (
        <>
          <polygon points="65,16 95,28 104,58 88,88 42,88 26,58 35,28" fill="var(--negative-soft)" stroke="var(--negative)" strokeWidth="2.4" strokeDasharray="5,3" />
          <line x1="22" y1="22" x2="108" y2="92" stroke="var(--negative)" strokeWidth="3" />
        </>
      );
    case "bend-bad":
      return (
        <>
          <polyline points="26,86 58,52 104,68" fill="none" stroke="var(--negative)" strokeWidth="3.5" strokeDasharray="5,3" />
          <circle cx="58" cy="52" r="6" fill="var(--negative)" />
          <text x="65" y="34" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--negative)">刀面拐弯 ✗</text>
        </>
      );
  }
}

function RenderSolidWireframe({ solidId }: { solidId: string }) {
  if (solidId === "cube") {
    return (
      <>
        <rect x="36" y="42" width="70" height="62" fill="none" stroke="var(--ink)" strokeWidth="1.8" />
        <polyline points="36,42 58,24 128,24 128,86 106,104" fill="none" stroke="var(--ink)" strokeWidth="1.8" />
        <line x1="106" y1="42" x2="128" y2="24" stroke="var(--ink)" strokeWidth="1.8" />
        <polyline points="58,24 58,86 36,104" fill="none" stroke="var(--subtle)" strokeWidth="1.2" strokeDasharray="3,3" />
        <line x1="58" y1="86" x2="128" y2="86" stroke="var(--subtle)" strokeWidth="1.2" strokeDasharray="3,3" />
      </>
    );
  }
  if (solidId === "cone") {
    return (
      <>
        <line x1="82" y1="20" x2="42" y2="104" stroke="var(--ink)" strokeWidth="1.8" />
        <line x1="82" y1="20" x2="122" y2="104" stroke="var(--ink)" strokeWidth="1.8" />
        <ellipse cx="82" cy="104" rx="40" ry="11" fill="none" stroke="var(--ink)" strokeWidth="1.8" />
      </>
    );
  }
  // cylinder or hollow
  return (
    <>
      <ellipse cx="82" cy="28" rx="40" ry="11" fill="none" stroke="var(--ink)" strokeWidth="1.8" />
      <line x1="42" y1="28" x2="42" y2="102" stroke="var(--ink)" strokeWidth="1.8" />
      <line x1="122" y1="28" x2="122" y2="102" stroke="var(--ink)" strokeWidth="1.8" />
      <path d="M 42,102 A 40,11 0 0,0 122,102" fill="none" stroke="var(--ink)" strokeWidth="1.8" />
      <path d="M 42,102 A 40,11 0 0,1 122,102" fill="none" stroke="var(--subtle)" strokeWidth="1.2" strokeDasharray="3,3" />
      {solidId === "hollow" ? (
        <>
          <ellipse cx="82" cy="28" rx="18" ry="5" fill="var(--surface-2)" stroke="var(--muted)" strokeWidth="1.4" />
          <line x1="64" y1="28" x2="64" y2="102" stroke="var(--muted)" strokeWidth="1.2" strokeDasharray="3,3" />
          <line x1="100" y1="28" x2="100" y2="102" stroke="var(--muted)" strokeWidth="1.2" strokeDasharray="3,3" />
        </>
      ) : null}
    </>
  );
}

function CrossSectionLab() {
  const [solidIdx, setSolidIdx] = useState(0);
  const [presetIdx, setPresetIdx] = useState(0);

  const solid = SOLID_SECTIONS[solidIdx]!;
  const preset = solid.presets[presetIdx] ?? solid.presets[0]!;

  return (
    <section className="rounded-card border border-accent/35 bg-surface p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[4px] bg-accent-soft px-2 py-0.5 font-mono text-2xs font-medium text-accent">
            <Scissors className="size-3 shrink-0" aria-hidden />
            交互图鉴
          </span>
          <h3 className="text-sm font-semibold text-ink">
            立体截面交互图鉴 · 合法切面 vs 考场非法红线
          </h3>
        </div>
      </div>

      {/* 立体切换 */}
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="选择立体">
        {SOLID_SECTIONS.map((s, idx) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={idx === solidIdx}
            onClick={() => {
              setSolidIdx(idx);
              setPresetIdx(0);
            }}
            className={cn(
              "rounded-control border px-3 py-1 text-xs transition-colors",
              idx === solidIdx
                ? "border-accent bg-accent-soft font-medium text-accent"
                : "border-line bg-surface-2/60 text-muted hover:text-ink",
            )}
          >
            {s.name}
          </button>
        ))}
      </div>

      {/* 切法切换 */}
      <div className="flex flex-wrap gap-1.5">
        {solid.presets.map((p, idx) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setPresetIdx(idx)}
            className={cn(
              "rounded-control border px-2.5 py-1 text-xs transition-colors",
              idx === presetIdx
                ? p.possible
                  ? "border-positive bg-positive-soft font-medium text-positive"
                  : "border-negative bg-negative-soft font-medium text-negative"
                : "border-line bg-surface text-muted hover:text-ink",
            )}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* 动态双图展示 + 判定卡片 */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex items-center justify-around gap-3 rounded-card border border-line bg-canvas p-3">
          <div className="flex flex-col items-center">
            <svg viewBox="0 0 164 128" className="h-[116px] w-[148px]" aria-hidden>
              <RenderSolidWireframe solidId={solid.id} />
              {preset.planePath ? (
                <path
                  d={preset.planePath}
                  fill={preset.possible ? "var(--mark-soft)" : "var(--negative-soft)"}
                  stroke={preset.possible ? "var(--mark)" : "var(--negative)"}
                  strokeWidth="2"
                />
              ) : null}
            </svg>
            <span className="text-2xs text-muted">3D 切割示意</span>
          </div>

          <ArrowRight className="size-4 shrink-0 text-subtle" aria-hidden />

          <div className="flex flex-col items-center">
            <svg viewBox="0 0 130 110" className="h-[106px] w-[124px]" aria-hidden>
              <Render2DSectionShape kind={preset.sectionSvg} />
            </svg>
            <span className="text-2xs font-medium text-ink">
              {preset.shapeName}
            </span>
          </div>
        </div>

        <div
          className={cn(
            "flex flex-col justify-center gap-2 rounded-card border p-3.5 text-xs leading-6",
            preset.possible
              ? "border-positive/35 bg-positive-soft/35"
              : "border-negative/40 bg-negative-soft/40",
          )}
        >
          <p
            className={cn(
              "inline-flex items-center gap-1.5 text-sm font-semibold",
              preset.possible ? "text-positive" : "text-negative",
            )}
          >
            {preset.possible ? (
              <>
                <CheckCircle2 className="size-4" aria-hidden />
                合法截面：{preset.shapeName}
              </>
            ) : (
              <>
                <XCircle className="size-4" aria-hidden />
                非法截面（考场秒排红线）
              </>
            )}
          </p>
          <p className="text-ink">{preset.rule}</p>
        </div>
      </div>
    </section>
  );
}

export {
  CubeNetLab as CubeNetFallback2D,
  CrossSectionLab as CrossSectionFallback2D,
};
