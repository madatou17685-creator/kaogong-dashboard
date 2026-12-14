"use client";

import { useState } from "react";
import { Compass } from "lucide-react";
import { cn } from "@/lib/cn";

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
    nums: [2, 3, 5, 6, 8, 12, 11, 24, 14],
    answer: 48,
    bestOp: "parity",
    bestSummary: "项数 ≥7 优先拆奇偶：奇位 2, 5, 8, 11, 14（公差 +3）；偶位 3, 6, 12, 24, (48)（公比 ×2）。",
    powerNotes: ["2", "3", "5", "6", "8", "12", "11", "24", "14"],
  },
  {
    id: "power",
    label: "幂次修正",
    nums: [2, 9, 28, 65, 126],
    answer: 217,
    bestOp: "power",
    bestSummary: "拆高辨识锚点 28(3³+1)、65(4³+1)、126(5³+1) ⇒ 通项 n³ + 1 ⇒ 6³ + 1 = 217。",
    powerNotes: ["1³+1", "2³+1", "3³+1", "4³+1", "5³+1"],
  },
];

const OPS: ReadonlyArray<{ id: OpMode; label: string }> = [
  { id: "diff1", label: "① 一级作差" },
  { id: "diff2", label: "② 二级作差" },
  { id: "parity", label: "③ 奇偶拆分" },
  { id: "power", label: "④ 幂次锚点" },
];

export function ShutuiSequenceLab() {
  const [caseIdx, setCaseIdx] = useState(0);
  const [op, setOp] = useState<OpMode>("diff2");

  const active = SEQ_CASES[caseIdx] ?? SEQ_CASES[0];
  const diff1 = active.nums
    .slice(1)
    .map((v, i) => v - (active.nums[i] ?? 0));
  const diff2 = diff1.slice(1).map((v, i) => v - (diff1[i] ?? 0));
  const oddSeq = active.nums.filter((_, i) => i % 2 === 0);
  const evenSeq = active.nums.filter((_, i) => i % 2 === 1);

  return (
    <section className="riso-card p-5 space-y-4">
      <div className="border-b-2 border-line pb-3">
        <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line-strong bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
          <Compass className="size-3.5" aria-hidden />
          交互教具 · 数推十步破题交互推演板
        </span>
        <h3 className="mt-2 font-display text-lg font-bold text-ink">
          切换数列案例并尝试不同算子，一眼看穿最佳破题路径
        </h3>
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
            }}
            className={cn(
              "riso-pill tap-control px-3 py-1 text-xs font-bold",
              idx === caseIdx
                ? "bg-riso-butter text-riso-ink"
                : "bg-surface text-ink hover:bg-surface-2",
            )}
          >
            {idx + 1}. {c.label}
          </button>
        ))}
      </div>

      {/* 原数列条 */}
      <div className="riso-card-sm bg-surface-2 p-4">
        <p className="text-2xs text-subtle">原始数列（共 {active.nums.length} 项 + 问号）</p>
        <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-base font-bold num">
          {active.nums.map((n, i) => (
            <span
              key={i}
              className={cn(
                "rounded-control border-[1.5px] px-2.5 py-1",
                op === "parity"
                  ? i % 2 === 0
                    ? "border-line-strong bg-riso-butter text-riso-ink"
                    : "border-line-strong bg-riso-mint text-riso-ink"
                  : "border-line-strong bg-surface text-ink",
              )}
            >
              {n}
            </span>
          ))}
          <span className="rounded-control border-2 border-line-strong bg-riso-coral px-3 py-1 text-riso-ink">
            ? = {active.answer}
          </span>
        </div>
      </div>

      {/* 算子选择 */}
      <div className="flex flex-wrap gap-2">
        {OPS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setOp(item.id)}
            className={cn(
              "riso-pill tap-control px-3 py-1 text-xs font-bold",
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

      {/* 算子推演面板 */}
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
