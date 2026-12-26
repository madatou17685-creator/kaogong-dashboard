"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import rough from "roughjs";
import { Compass, RotateCcw } from "lucide-react";
import { cn } from "@/lib/cn";
import { prefersReducedMotion } from "@/lib/motion";

export type ShutuiVisualLabKind = "st-sequence-lab";

type OpMode = "diff1" | "diff2" | "parity" | "power";

interface SeqCase {
  id: string;
  label: string;
  nums: number[];
  answer: number;
  bestOp: OpMode;
  bestSummary: string;
  powerNotes: string[];
}

const SEQ_CASES: readonly SeqCase[] = [
  {
    id: "diff2",
    label: "二级作差",
    nums: [3, 7, 15, 29, 51],
    answer: 83,
    bestOp: "diff2",
    bestSummary: "一级差 4, 8, 14, 22；二级差 4, 6, 8（公差 +2）⇒ 下一二级差 10 ⇒ 下一一级差 32 ⇒ 51 + 32 = 83。",
    powerNotes: ["2²−1", "2³−1", "4²−1", "5²+4", "7²+2"],
  },
  {
    id: "alt-diff",
    label: "正负交替差",
    nums: [64, 32, 48, 40, 44],
    answer: 42,
    bestOp: "diff1",
    bestSummary: "一级差 −32, +16, −8, +4（公比 q = −1/2 的等比数列）⇒ 下一差 −2 ⇒ 44 − 2 = 42。",
    powerNotes: ["2⁶", "2⁵", "48", "40", "44"],
  },
  {
    id: "parity",
    label: "奇偶分组",
    nums: [4, 2, 7, 6, 10, 18, 13, 54, 16],
    answer: 162,
    bestOp: "parity",
    bestSummary: "项数 ≥7 优先拆奇偶：奇位 4, 7, 10, 13, 16（公差 +3）；偶位 2, 6, 18, 54, (162)（公比 ×3）。",
    powerNotes: ["4", "2", "7", "6", "10", "18", "13", "54", "16"],
  },
  {
    id: "power",
    label: "幂次修正",
    nums: [7, 26, 63, 124, 215],
    answer: 342,
    bestOp: "power",
    bestSummary: "拆高辨识锚点 26(3³−1)、63(4³−1)、124(5³−1)、215(6³−1) ⇒ 通项 (n+1)³ − 1 ⇒ 7³ − 1 = 342。",
    powerNotes: ["2³−1", "3³−1", "4³−1", "5³−1", "6³−1"],
  },
];

const OPS: ReadonlyArray<{ id: OpMode; label: string }> = [
  { id: "diff1", label: "① 一级作差" },
  { id: "diff2", label: "② 二级作差" },
  { id: "parity", label: "③ 奇偶拆分" },
  { id: "power", label: "④ 幂次锚点" },
];

function fmtSigned(n: number): string {
  return n > 0 ? `+${n}` : String(n).replace("-", "−");
}

function SequenceArcCanvas({
  active,
  op,
  replayKey,
}: {
  active: SeqCase;
  op: OpMode;
  replayKey: number;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const roughRef = useRef<SVGSVGElement | null>(null);
  const animRef = useRef<SVGSVGElement | null>(null);

  const items = useMemo(
    () => [...active.nums, active.answer],
    [active.nums, active.answer],
  );
  const count = items.length;
  const vbW = count > 7 ? 720 : 620;
  const vbH = op === "diff2" ? 215 : op === "parity" ? 205 : 175;
  const padX = count > 7 ? 32 : 46;
  const stepX = (vbW - padX * 2) / Math.max(1, count - 1);
  const boxW = count > 7 ? 52 : 66;
  const boxH = 40;
  const boxY = op === "parity" ? 80 : 34;

  const xs = useMemo(
    () => Array.from({ length: count }, (_, i) => padX + i * stepX),
    [count, padX, stepX],
  );
  const diff1 = active.nums
    .slice(1)
    .map((v, i) => v - (active.nums[i] ?? 0));
  const predDiff1 = active.answer - (active.nums[active.nums.length - 1] ?? 0);
  const allDiff1 = [...diff1, predDiff1];

  const diff2 = diff1.slice(1).map((v, i) => v - (diff1[i] ?? 0));
  const predDiff2 = predDiff1 - (diff1[diff1.length - 1] ?? 0);
  const allDiff2 = [...diff2, predDiff2];

  const d1Centers = allDiff1.map((_, i) => ((xs[i] ?? 0) + (xs[i + 1] ?? 0)) / 2);

  useEffect(() => {
    const host = hostRef.current;
    const roughSvg = roughRef.current;
    const animSvg = animRef.current;
    if (!host || !roughSvg || !animSvg) return;

    gsap.registerPlugin(DrawSVGPlugin);
    roughSvg.replaceChildren();
    const rc = rough.svg(roughSvg);

    items.forEach((_, i) => {
      const cx = xs[i] ?? 0;
      const isAnswer = i === count - 1;
      const fill = isAnswer
        ? "var(--riso-coral)"
        : op === "parity"
          ? i % 2 === 0
            ? "var(--riso-butter)"
            : "var(--riso-mint)"
          : "var(--surface)";
      roughSvg.appendChild(
        rc.rectangle(cx - boxW / 2, boxY, boxW, boxH, {
          seed: 800 + i * 11,
          roughness: 1.0,
          bowing: 0.85,
          stroke: "var(--line-strong)",
          strokeWidth: isAnswer ? 2.1 : 1.7,
          fill,
          fillStyle: "solid",
        }),
      );
    });

    if (op === "power") {
      active.powerNotes.forEach((_, i) => {
        const cx = xs[i] ?? 0;
        roughSvg.appendChild(
          rc.line(cx, boxY + boxH + 4, cx, boxY + boxH + 34, {
            seed: 900 + i * 7,
            roughness: 0.9,
            stroke: "var(--accent)",
            strokeWidth: 1.5,
            strokeLineDash: [4, 3],
          }),
        );
        roughSvg.appendChild(
          rc.rectangle(cx - boxW / 2, boxY + boxH + 38, boxW, 30, {
            seed: 950 + i * 9,
            roughness: 0.95,
            stroke: i >= 2 && active.id === "power" ? "var(--accent)" : "var(--line-strong)",
            strokeWidth: i >= 2 && active.id === "power" ? 1.9 : 1.3,
            fill:
              i >= 2 && active.id === "power"
                ? "var(--riso-butter)"
                : "var(--surface-2)",
            fillStyle: "solid",
          }),
        );
      });
    }

    const ctx = gsap.context(() => {
      const reduced = prefersReducedMotion();
      const layer1 = animSvg.querySelectorAll<SVGPathElement>("[data-arc-layer='1']");
      const layer2 = animSvg.querySelectorAll<SVGPathElement>("[data-arc-layer='2']");
      const oddArcs = animSvg.querySelectorAll<SVGPathElement>("[data-arc-layer='odd']");
      const evenArcs = animSvg.querySelectorAll<SVGPathElement>("[data-arc-layer='even']");

      if (reduced) {
        gsap.set([layer1, layer2, oddArcs, evenArcs], { drawSVG: "100%" });
        return;
      }
      if (layer1.length > 0) {
        gsap.fromTo(
          layer1,
          { drawSVG: "0%" },
          { drawSVG: "100%", duration: 0.34, stagger: 0.08, ease: "power2.out" },
        );
      }
      if (layer2.length > 0) {
        gsap.fromTo(
          layer2,
          { drawSVG: "0%" },
          {
            drawSVG: "100%",
            duration: 0.34,
            stagger: 0.09,
            delay: 0.36,
            ease: "power2.out",
          },
        );
      }
      if (oddArcs.length > 0) {
        gsap.fromTo(
          oddArcs,
          { drawSVG: "0%" },
          { drawSVG: "100%", duration: 0.32, stagger: 0.09, ease: "power2.out" },
        );
      }
      if (evenArcs.length > 0) {
        gsap.set(evenArcs, { drawSVG: "0%" });
        gsap.fromTo(
          evenArcs,
          { drawSVG: "0%" },
          {
            drawSVG: "100%",
            duration: 0.24,
            stagger: 0.06,
            delay: 0.18,
            ease: "power2.out",
          },
        );
      }
    }, host);

    return () => {
      ctx.revert();
    };
  }, [active, op, replayKey, boxH, boxW, boxY, count, items, xs]);

  // 奇位索引（0, 2, 4, ...）与偶位索引（1, 3, 5, ...）
  const oddIndices = items.map((_, i) => i).filter((i) => i % 2 === 0);
  const evenIndices = items.map((_, i) => i).filter((i) => i % 2 === 1);

  return (
    <div
      ref={hostRef}
      style={{ aspectRatio: `${vbW} / ${vbH}` }}
      className="relative w-full rounded-control border border-line bg-surface touch-pan-y select-none"
    >
      <svg
        ref={roughRef}
        viewBox={`0 0 ${vbW} ${vbH}`}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      />
      <svg
        ref={animRef}
        viewBox={`0 0 ${vbW} ${vbH}`}
        role="img"
        aria-label={`数列规律拱弧推演图：${active.label}`}
        className="relative h-full w-full"
      >
        {/* 数列节点文字 */}
        {items.map((n, i) => {
          const isAnswer = i === count - 1;
          const cx = xs[i] ?? 0;
          const fill =
            isAnswer || op === "parity" ? "var(--riso-ink)" : "var(--ink)";
          return (
            <text
              key={i}
              x={cx}
              y={boxY + boxH / 2 + 5}
              textAnchor="middle"
              fontSize={count > 7 ? "13" : "15"}
              fontWeight="700"
              fill={fill}
            >
              {isAnswer ? `?=${n}` : n}
            </text>
          );
        })}

        {/* 一级差 / 二级差拱弧 */}
        {op === "diff1" || op === "diff2" ? (
          <g>
            {allDiff1.map((d, i) => {
              const x1 = xs[i] ?? 0;
              const x2 = xs[i + 1] ?? 0;
              const mx = (x1 + x2) / 2;
              const startY = boxY + boxH + 3;
              const peakY = boxY + boxH + 46;
              const isPred = i === allDiff1.length - 1;
              return (
                <g key={`d1-${i}`}>
                  <path
                    data-arc-layer="1"
                    d={`M ${x1} ${startY} Q ${mx} ${peakY + 18} ${x2} ${startY}`}
                    fill="none"
                    stroke={isPred ? "var(--accent)" : "var(--mark)"}
                    strokeWidth="2.4"
                    strokeDasharray={isPred ? "5 4" : undefined}
                    strokeLinecap="round"
                  />
                  <rect
                    x={mx - 20}
                    y={peakY - 8}
                    width="40"
                    height="20"
                    rx="5"
                    fill={isPred ? "var(--riso-coral)" : "var(--riso-mint)"}
                    stroke="var(--line-strong)"
                    strokeWidth="1.2"
                  />
                  <text
                    x={mx}
                    y={peakY + 6}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill="var(--riso-ink)"
                  >
                    {fmtSigned(d)}
                  </text>
                </g>
              );
            })}
            <text
              x={14}
              y={boxY + boxH + 54}
              fontSize="10"
              fontWeight="700"
              fill="var(--subtle)"
            >
              L1
            </text>
          </g>
        ) : null}

        {/* 二级差阶梯拱弧 */}
        {op === "diff2" ? (
          <g>
            {allDiff2.map((d, i) => {
              const x1 = d1Centers[i] ?? 0;
              const x2 = d1Centers[i + 1] ?? 0;
              const mx = (x1 + x2) / 2;
              const startY = boxY + boxH + 60;
              const peakY = boxY + boxH + 102;
              const isPred = i === allDiff2.length - 1;
              return (
                <g key={`d2-${i}`}>
                  <path
                    data-arc-layer="2"
                    d={`M ${x1} ${startY} Q ${mx} ${peakY + 16} ${x2} ${startY}`}
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth="2.4"
                    strokeDasharray={isPred ? "5 4" : undefined}
                    strokeLinecap="round"
                  />
                  <rect
                    x={mx - 19}
                    y={peakY - 8}
                    width="38"
                    height="20"
                    rx="5"
                    fill={isPred ? "var(--riso-coral)" : "var(--riso-butter)"}
                    stroke="var(--line-strong)"
                    strokeWidth="1.2"
                  />
                  <text
                    x={mx}
                    y={peakY + 6}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill="var(--riso-ink)"
                  >
                    {fmtSigned(d)}
                  </text>
                </g>
              );
            })}
            <text
              x={14}
              y={boxY + boxH + 108}
              fontSize="10"
              fontWeight="700"
              fill="var(--accent)"
            >
              L2
            </text>
          </g>
        ) : null}

        {/* 奇偶双色跳弧线 */}
        {op === "parity" ? (
          <g>
            {/* 奇位（上方奶油/琥珀线） */}
            {oddIndices.slice(0, -1).map((idx, k) => {
              const nextIdx = oddIndices[k + 1]!;
              const x1 = xs[idx] ?? 0;
              const x2 = xs[nextIdx] ?? 0;
              const mx = (x1 + x2) / 2;
              const startY = boxY - 3;
              const peakY = boxY - 46;
              const delta = (items[nextIdx] ?? 0) - (items[idx] ?? 0);
              return (
                <g key={`odd-${k}`}>
                  <path
                    data-arc-layer="odd"
                    d={`M ${x1} ${startY} Q ${mx} ${peakY - 12} ${x2} ${startY}`}
                    fill="none"
                    stroke="var(--warning)"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                  <rect
                    x={mx - 18}
                    y={peakY + 2}
                    width="36"
                    height="18"
                    rx="5"
                    fill="var(--riso-butter)"
                    stroke="var(--line-strong)"
                    strokeWidth="1.1"
                  />
                  <text
                    x={mx}
                    y={peakY + 15}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    fill="var(--riso-ink)"
                  >
                    {fmtSigned(delta)}
                  </text>
                </g>
              );
            })}
            <text x={14} y={22} fontSize="10.5" fontWeight="700" fill="var(--warning)">
              奇位支线
            </text>

            {/* 偶位（下方薄荷/松烟线） */}
            {evenIndices.slice(0, -1).map((idx, k) => {
              const nextIdx = evenIndices[k + 1]!;
              const x1 = xs[idx] ?? 0;
              const x2 = xs[nextIdx] ?? 0;
              const mx = (x1 + x2) / 2;
              const startY = boxY + boxH + 3;
              const peakY = boxY + boxH + 46;
              const cur = items[idx] ?? 0;
              const nxt = items[nextIdx] ?? 0;
              const isMul = cur !== 0 && nxt % cur === 0 && nxt / cur > 1 && nxt / cur <= 5;
              const label = isMul ? `×${nxt / cur}` : fmtSigned(nxt - cur);
              return (
                <g key={`even-${k}`}>
                  <path
                    data-arc-layer="even"
                    d={`M ${x1} ${startY} Q ${mx} ${peakY + 14} ${x2} ${startY}`}
                    fill="none"
                    stroke="var(--mark)"
                    strokeWidth="2.4"
                    strokeDasharray={nextIdx === count - 1 ? "5 4" : undefined}
                    strokeLinecap="round"
                  />
                  <rect
                    x={mx - 18}
                    y={peakY - 8}
                    width="36"
                    height="18"
                    rx="5"
                    fill={nextIdx === count - 1 ? "var(--riso-coral)" : "var(--riso-mint)"}
                    stroke="var(--line-strong)"
                    strokeWidth="1.1"
                  />
                  <text
                    x={mx}
                    y={peakY + 5}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    fill="var(--riso-ink)"
                  >
                    {label}
                  </text>
                </g>
              );
            })}
            <text x={14} y={vbH - 12} fontSize="10.5" fontWeight="700" fill="var(--mark)">
              偶位支线
            </text>
          </g>
        ) : null}

        {/* 幂次锚点对照标签 */}
        {op === "power" ? (
          <g>
            {active.powerNotes.map((note, i) => {
              const cx = xs[i] ?? 0;
              const isAnchor = i >= 2 && active.id === "power";
              return (
                <text
                  key={i}
                  x={cx}
                  y={boxY + boxH + 58}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill={isAnchor ? "var(--riso-ink)" : "var(--ink)"}
                >
                  {note}
                </text>
              );
            })}
            <text
              x={xs[count - 1] ?? 0}
              y={boxY + boxH + 58}
              textAnchor="middle"
              fontSize="11"
              fontWeight="700"
              fill="var(--accent)"
            >
              {active.id === "power" ? "7³−1" : "待求"}
            </text>
          </g>
        ) : null}
      </svg>
    </div>
  );
}

export function ShutuiSequenceLab() {
  const [caseIdx, setCaseIdx] = useState(0);
  const [op, setOp] = useState<OpMode>("diff2");
  const [replayKey, setReplayKey] = useState(0);

  const active = SEQ_CASES[caseIdx] ?? SEQ_CASES[0];
  const diff1 = active.nums
    .slice(1)
    .map((v, i) => v - (active.nums[i] ?? 0));
  const diff2 = diff1.slice(1).map((v, i) => v - (diff1[i] ?? 0));
  const oddSeq = active.nums.filter((_, i) => i % 2 === 0);
  const evenSeq = active.nums.filter((_, i) => i % 2 === 1);

  return (
    <section
      data-visual-lab="st-sequence-lab"
      className="riso-card p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-line pb-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line-strong bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            <Compass className="size-3.5" aria-hidden />
            交互教具 · 数推十步破题交互推演板
          </span>
          <h3 className="mt-2 font-display text-lg font-bold text-ink">
            切换数列案例并尝试不同算子，一眼看穿多级差值拱弧与奇偶跳线
          </h3>
        </div>
        <button
          type="button"
          onClick={() => setReplayKey((v) => v + 1)}
          className="riso-tool tap-control min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <RotateCcw className="size-3.5" aria-hidden />
          重播拱弧
        </button>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="数列案例">
        {SEQ_CASES.map((c, idx) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={idx === caseIdx}
            onClick={() => {
              setCaseIdx(idx);
              setOp(c.bestOp);
              setReplayKey((v) => v + 1);
            }}
            className={cn(
              "riso-pill tap-control min-h-[44px] px-3.5 py-2 text-xs font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              idx === caseIdx
                ? "bg-riso-butter text-riso-ink"
                : "bg-surface text-ink hover:bg-surface-2",
            )}
          >
            {idx + 1}. {c.label}
          </button>
        ))}
      </div>

      {/* 算子选择 */}
      <div className="flex flex-wrap gap-2">
        {OPS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setOp(item.id);
              setReplayKey((v) => v + 1);
            }}
            className={cn(
              "riso-pill tap-control min-h-[44px] px-3.5 py-2 text-xs font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              op === item.id
                ? "bg-riso-mint text-riso-ink"
                : "bg-surface text-ink hover:bg-surface-2",
            )}
          >
            {item.label}
            {item.id === active.bestOp ? " ★" : ""}
          </button>
        ))}
      </div>

      {/* Rough.js + GSAP DrawSVG 差值拱弧 & 奇偶跳线画布 */}
      <div className="riso-card-sm bg-surface-2 p-3 space-y-2">
        <p className="text-2xs text-subtle">
          原始数列（共 {active.nums.length} 项 + 问号）·{" "}
          {op === "diff1"
            ? "下方拱弧线展示一级差（后 − 前）"
            : op === "diff2"
              ? "阶梯拱弧：先描 L1 一级差，再描 L2 二级差"
              : op === "parity"
                ? "双色跳弧：上黄串奇位，下绿串偶位"
                : "垂直虚线对照高辨识幂次锚点"}
        </p>
        <SequenceArcCanvas active={active} op={op} replayKey={replayKey} />
      </div>

      {/* 算子推演文字汇总 */}
      <div className="riso-card-sm bg-surface p-4 text-xs space-y-2">
        {op === "diff1" ? (
          <div className="font-mono num">
            <span className="text-subtle">一级差（后 − 前）：</span>
            <span className="font-bold text-accent">
              {diff1.map((d) => (d > 0 ? `+${d}` : String(d))).join(" , ")}
            </span>
          </div>
        ) : null}
        {op === "diff2" ? (
          <div className="space-y-1 font-mono num">
            <div>
              <span className="text-subtle">一级差：</span>
              <span className="font-semibold text-ink">{diff1.join(" , ")}</span>
            </div>
            <div>
              <span className="text-subtle">二级差：</span>
              <span className="font-bold text-accent">{diff2.join(" , ")}</span>
            </div>
          </div>
        ) : null}
        {op === "parity" ? (
          <div className="space-y-1 font-mono num">
            <div>
              <span className="rounded bg-riso-butter px-1.5 py-0.5 font-bold text-riso-ink">
                奇数位
              </span>{" "}
              <span className="font-bold text-ink">{oddSeq.join(" , ")}</span>
            </div>
            <div>
              <span className="rounded bg-riso-mint px-1.5 py-0.5 font-bold text-riso-ink">
                偶数位
              </span>{" "}
              <span className="font-bold text-ink">{evenSeq.join(" , ")}</span>
            </div>
          </div>
        ) : null}
        {op === "power" ? (
          <div className="font-mono num">
            <span className="text-subtle">幂次锚点对照：</span>
            <span className="font-bold text-accent">
              {active.powerNotes.join("  |  ")}
            </span>
          </div>
        ) : null}

        <p className="border-t border-line pt-2 leading-6 text-muted">
          <strong className="mr-1 text-ink">
            {op === active.bestOp ? "✓ 命中最佳算子：" : "💡 提示（试点带 ★ 的算子）："}
          </strong>
          {active.bestSummary}
        </p>
      </div>
    </section>
  );
}
