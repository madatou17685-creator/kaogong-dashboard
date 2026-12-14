"use client";

import { useState } from "react";
import { Grid3X3, PenTool, RotateCcw } from "lucide-react";
import { cn } from "@/lib/cn";

export type TuxingExtraVisualLabKind = "tx-stroke-grid-lab";

interface NodeSpec {
  id: string;
  x: number;
  y: number;
  degree: number;
}

interface StrokeShape {
  id: string;
  name: string;
  desc: string;
  paths: string[];
  nodes: NodeSpec[];
}

const STROKE_SHAPES: readonly StrokeShape[] = [
  {
    id: "ri",
    name: "日字形（1 笔）",
    desc: "只有中间横线两端各引出 3 条线（2 个奇点）→ 2 ÷ 2 = 1 笔画！",
    paths: [
      "M 90 30 L 210 30 L 210 150 L 90 150 Z",
      "M 90 90 L 210 90",
    ],
    nodes: [
      { id: "n1", x: 90, y: 30, degree: 2 },
      { id: "n2", x: 210, y: 30, degree: 2 },
      { id: "n3", x: 90, y: 90, degree: 3 },
      { id: "n4", x: 210, y: 90, degree: 3 },
      { id: "n5", x: 90, y: 150, degree: 2 },
      { id: "n6", x: 210, y: 150, degree: 2 },
    ],
  },
  {
    id: "tian",
    name: "田字形（2 笔）",
    desc: "四边中点各引出 3 条线（4 个奇点），中心十字点引出 4 条线（偶点！）→ 4 ÷ 2 = 2 笔画。",
    paths: [
      "M 90 30 L 210 30 L 210 150 L 90 150 Z",
      "M 90 90 L 210 90",
      "M 150 30 L 150 150",
    ],
    nodes: [
      { id: "n1", x: 90, y: 30, degree: 2 },
      { id: "n2", x: 150, y: 30, degree: 3 },
      { id: "n3", x: 210, y: 30, degree: 2 },
      { id: "n4", x: 90, y: 90, degree: 3 },
      { id: "n5", x: 150, y: 90, degree: 4 },
      { id: "n6", x: 210, y: 90, degree: 3 },
      { id: "n7", x: 90, y: 150, degree: 2 },
      { id: "n8", x: 150, y: 150, degree: 3 },
      { id: "n9", x: 210, y: 150, degree: 2 },
    ],
  },
  {
    id: "ant",
    name: "出头十字（2 笔）",
    desc: "4 个自由端点各引出 1 条线（1 是奇数，端点必算奇点！），中心引 4 线为偶点 → 4 奇点 = 2 笔画。",
    paths: ["M 70 90 L 230 90", "M 150 20 L 150 160"],
    nodes: [
      { id: "n1", x: 70, y: 90, degree: 1 },
      { id: "n2", x: 230, y: 90, degree: 1 },
      { id: "n3", x: 150, y: 20, degree: 1 },
      { id: "n4", x: 150, y: 160, degree: 1 },
      { id: "n5", x: 150, y: 90, degree: 4 },
    ],
  },
];

// 16 宫格外圈 12 格顺时针索引 + 内圈 4 格顺时针索引（0..15）
const OUTER_RING = [0, 1, 2, 3, 7, 11, 15, 14, 13, 12, 8, 4] as const;
const INNER_RING = [5, 6, 10, 9] as const;

export function TuxingStrokeGridLab() {
  const [tab, setTab] = useState<"stroke" | "grid16">("stroke");
  const [shapeIdx, setShapeIdx] = useState(0);
  const [markedIds, setMarkedIds] = useState<string[]>([]);
  const [step, setStep] = useState(0);

  const shape = STROKE_SHAPES[shapeIdx] ?? STROKE_SHAPES[0];
  const trueOddIds = shape.nodes
    .filter((n) => n.degree % 2 === 1)
    .map((n) => n.id);
  const allFound =
    trueOddIds.length === markedIds.length &&
    trueOddIds.every((id) => markedIds.includes(id));

  const toggleNode = (id: string) => {
    setMarkedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  // 16 宫格演示：外圈 2 黑块每次顺时针走 2 格；内圈 1 黑块每次逆时针走 1 格
  const outerPos1 = OUTER_RING[(0 + step * 2) % OUTER_RING.length];
  const outerPos2 = OUTER_RING[(4 + step * 2) % OUTER_RING.length];
  const innerPos = INNER_RING[(0 - step + INNER_RING.length * 4) % INNER_RING.length];

  return (
    <section className="riso-card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line-strong bg-riso-mint px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            {tab === "stroke" ? (
              <PenTool className="size-3.5" aria-hidden />
            ) : (
              <Grid3X3 className="size-3.5" aria-hidden />
            )}
            交互教具 · 奇点一笔画 & 16 宫格内外分层实验室
          </span>
          <h3 className="mt-2 font-display text-lg font-bold text-ink">
            {tab === "stroke"
              ? "点击图形节点标出所有「奇点」（引出奇数条线，含端点）"
              : "16 宫格内外分开：内 4 格个数恒定 → 内外各绕各的圈"}
          </h3>
        </div>
        <div className="inline-flex rounded-full border-2 border-line-strong bg-surface-2 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setTab("stroke")}
            className={cn(
              "rounded-full px-3 py-1 font-bold",
              tab === "stroke"
                ? "bg-riso-butter text-riso-ink"
                : "text-muted hover:text-ink",
            )}
          >
            一笔画奇点标点器
          </button>
          <button
            type="button"
            onClick={() => setTab("grid16")}
            className={cn(
              "rounded-full px-3 py-1 font-bold",
              tab === "grid16"
                ? "bg-riso-mint text-riso-ink"
                : "text-muted hover:text-ink",
            )}
          >
            16 宫格内外圈平移
          </button>
        </div>
      </div>

      {tab === "stroke" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {STROKE_SHAPES.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setShapeIdx(idx);
                    setMarkedIds([]);
                  }}
                  className={cn(
                    "riso-pill tap-control px-3 py-1 text-xs font-bold",
                    idx === shapeIdx
                      ? "bg-riso-butter text-riso-ink"
                      : "bg-surface text-ink hover:bg-surface-2",
                  )}
                >
                  {s.name}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setMarkedIds(trueOddIds)}
                className="riso-pill px-3 py-1 text-2xs font-bold bg-riso-mint text-riso-ink"
              >
                显示全部奇点
              </button>
              <button
                type="button"
                onClick={() => setMarkedIds([])}
                className="riso-pill inline-flex items-center gap-1 bg-surface px-2.5 py-1 text-2xs font-semibold text-ink"
              >
                <RotateCcw className="size-3" aria-hidden />
                重置
              </button>
            </div>
          </div>

          <div className="riso-card-sm bg-surface-2 p-4">
            <svg
              viewBox="0 0 300 180"
              className="mx-auto w-full max-w-[320px]"
              role="img"
              aria-label={`${shape.name} 奇点标点图`}
            >
              {shape.paths.map((d, i) => (
                <path
                  key={i}
                  d={d}
                  fill="none"
                  stroke="var(--line-strong)"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}
              {shape.nodes.map((n) => {
                const marked = markedIds.includes(n.id);
                const isOdd = n.degree % 2 === 1;
                return (
                  <g
                    key={n.id}
                    onClick={() => toggleNode(n.id)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={n.x}
                      cy={n.y}
                      r={marked ? 12 : 9}
                      fill={
                        marked
                          ? isOdd
                            ? "var(--riso-coral)"
                            : "var(--riso-butter)"
                          : "var(--surface)"
                      }
                      stroke="var(--line-strong)"
                      strokeWidth="2"
                    />
                    <text
                      x={n.x}
                      y={n.y + 4}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill="var(--riso-ink)"
                    >
                      {marked ? `${n.degree}线` : "?"}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div
            className={cn(
              "rounded-card border-2 border-line-strong p-3.5 text-xs",
              allFound ? "bg-riso-mint/35 text-ink" : "bg-surface text-muted",
            )}
          >
            <p className="font-bold text-ink">
              已标记 {markedIds.length} 个点（真实奇点数：{trueOddIds.length} → 最少{" "}
              {Math.max(1, trueOddIds.length / 2)} 笔画）
              {allFound ? " · ✓ 全部奇点精准命中！" : ""}
            </p>
            <p className="mt-1">{shape.desc}</p>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {[0, 1, 2, 3, 4].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStep(s)}
                  className={cn(
                    "riso-pill tap-control px-3 py-1 font-mono text-xs font-bold num",
                    step === s
                      ? "bg-riso-butter text-riso-ink"
                      : "bg-surface text-ink hover:bg-surface-2",
                  )}
                >
                  {s === 4 ? "问号 ?" : `图 ${s + 1}`}
                </button>
              ))}
            </div>
            <span className="font-mono text-2xs num text-muted">
              外圈(2黑块)：顺时针 +2 格 · 内圈(1黑块)：逆时针 −1 格
            </span>
          </div>

          <div className="mx-auto grid max-w-[220px] grid-cols-4 gap-1.5 rounded-card border-2 border-line-strong bg-surface-2 p-3">
            {Array.from({ length: 16 }, (_, idx) => {
              const isInner = (INNER_RING as readonly number[]).includes(idx);
              const isOuterBlack = idx === outerPos1 || idx === outerPos2;
              const isInnerBlack = idx === innerPos;
              return (
                <div
                  key={idx}
                  className={cn(
                    "grid aspect-square place-items-center rounded-control border-[1.5px] font-mono text-2xs font-bold transition-colors",
                    isOuterBlack
                      ? "border-line-strong bg-riso-coral text-riso-ink"
                      : isInnerBlack
                        ? "border-line-strong bg-riso-butter text-riso-ink"
                        : isInner
                          ? "border-line-strong bg-riso-mint/25 text-subtle"
                          : "border-line bg-surface text-subtle",
                  )}
                >
                  {isOuterBlack ? "外" : isInnerBlack ? "内" : ""}
                </div>
              );
            })}
          </div>
          <p className="text-center text-xs text-muted">
            点击「图 1 → 问号 ?」观察：内 4 格（浅绿区）始终保持 1 个黑块逆时针轮转，外 12 格始终保持 2 个黑块顺时针每次走 2 格。
          </p>
        </div>
      )}
    </section>
  );
}
