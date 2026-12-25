"use client";

import { useState } from "react";
import { LayoutGrid, RotateCcw } from "lucide-react";
import { cn } from "@/lib/cn";

// ════════════════════════════════════════════════════════════════════════════
// 4. 一拖五队列约束排座沙盘（pd-yituowu-board）
// ════════════════════════════════════════════════════════════════════════════

const PEOPLE = ["甲", "乙", "丙", "丁", "戊"] as const;

export function PanduanYituowuBoardLab() {
  const [slots, setSlots] = useState<Array<string | null>>([
    null,
    null,
    null,
    null,
    null,
  ]);
  const [activePerson, setActivePerson] = useState<string>("丁");

  const placeAt = (idx: number) => {
    setSlots((prev) => {
      const next = prev.map((p) => (p === activePerson ? null : p));
      next[idx] = prev[idx] === activePerson ? null : activePerson;
      return next;
    });
  };

  const resetBoard = () => {
    setSlots([null, null, null, null, null]);
    setActivePerson("丁");
  };

  const posOf = (name: string) => slots.indexOf(name);
  const pJia = posOf("甲");
  const pYi = posOf("乙");
  const pBing = posOf("丙");
  const pDing = posOf("丁");
  const pWu = posOf("戊");

  // 约束检验（唯一解：[丁, 甲, 乙, 戊, 丙]）：
  // 1. 丁在戊左侧且中间恰好隔 2 人（大跨度块：丁 _ _ 戊 ⇒ 下标差 3）
  const rule1Done = pDing >= 0 && pWu >= 0;
  const rule1Ok = rule1Done && pWu - pDing === 3;
  // 2. 甲紧挨乙且甲在乙左
  const rule2Done = pJia >= 0 && pYi >= 0;
  const rule2Ok = rule2Done && pYi - pJia === 1;
  // 3. 丙不在 1 号位
  const rule3Done = pBing >= 0;
  const rule3Ok = rule3Done && pBing !== 0;

  // 冲突格集合与原因提示（仅 React 纯派生状态）
  const conflictIndices = new Set<number>();
  const conflictReasons: string[] = [];
  if (rule1Done && !rule1Ok) {
    conflictIndices.add(pDing);
    conflictIndices.add(pWu);
    conflictReasons.push("丁与戊未满足「丁在戊左且中间恰好隔 2 人」");
  }
  if (rule2Done && !rule2Ok) {
    conflictIndices.add(pJia);
    conflictIndices.add(pYi);
    conflictReasons.push("甲与乙未满足「甲在乙左且紧邻」");
  }
  if (rule3Done && !rule3Ok) {
    conflictIndices.add(pBing);
    conflictReasons.push("丙不能坐在 1 号位");
  }

  const allPlaced = slots.every((s) => s !== null);
  const allSolved = allPlaced && rule1Ok && rule2Ok && rule3Ok;

  return (
    <section
      data-visual-lab="pd-yituowu-board"
      className="riso-card p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-line pb-3">
        <div className="min-w-0 flex-1">
          <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line-strong bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            <LayoutGrid className="size-3.5" aria-hidden="true" />
            交互教具 · 一拖五队列大跨度约束沙盘
          </span>
          <h3 className="mt-2 font-display text-lg font-bold text-ink">
            体会「先放最大跨度块（丁 _ _ 戊）」如何瞬间锁死唯一排座
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSlots(["丁", "甲", "乙", "戊", "丙"])}
            className="riso-pill tap-control min-h-[44px] bg-riso-mint px-3.5 py-2 text-xs font-bold text-riso-ink hover:bg-riso-butter motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            一键填出唯一解
          </button>
          <button
            type="button"
            onClick={resetBoard}
            className="riso-pill tap-control inline-flex min-h-[44px] items-center gap-1.5 bg-surface px-3.5 py-2 text-xs font-semibold text-ink hover:bg-surface-2 motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            清空重置
          </button>
        </div>
      </div>

      {/* 选人条 */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-subtle">1. 选择人物：</span>
        {PEOPLE.map((person) => {
          const placedIdx = posOf(person);
          const selected = activePerson === person;
          return (
            <button
              key={person}
              type="button"
              aria-pressed={selected}
              onClick={() => setActivePerson(person)}
              className={cn(
                "riso-pill tap-control min-h-[44px] min-w-[44px] px-3.5 py-2 text-xs font-bold motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                selected
                  ? "bg-riso-butter text-riso-ink"
                  : placedIdx >= 0
                    ? "bg-riso-mint text-riso-ink"
                    : "bg-surface text-ink hover:bg-surface-2",
              )}
            >
              {person}
              {placedIdx >= 0 ? (
                <span className="ml-0.5 font-mono num">(#{placedIdx + 1})</span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* 5 格槽位（适配 390px 五列等宽，每格 ≥ 44×44px） */}
      <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
        {slots.map((occupant, idx) => {
          const hasConflict = conflictIndices.has(idx);
          return (
            <button
              key={idx}
              type="button"
              aria-label={`${idx + 1} 号位，${occupant ? `当前人物${occupant}` : "空位"}${hasConflict ? "，存在约束冲突" : ""}`}
              onClick={() => placeAt(idx)}
              className={cn(
                "relative flex min-h-[76px] min-w-0 flex-col items-center justify-center gap-1 rounded-card border-2 px-1 py-3 shadow-card-sm transition-colors motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                hasConflict
                  ? "border-negative bg-riso-coral/30 text-ink"
                  : occupant
                    ? "border-line-strong bg-riso-butter/40 text-ink"
                    : "border-line-strong bg-surface text-muted hover:bg-surface-2",
              )}
            >
              <span className="whitespace-nowrap font-mono text-2xs font-bold num text-subtle">
                {idx + 1}号
              </span>
              <span className="font-display text-lg font-bold text-ink">
                {occupant ?? "空"}
              </span>
              {hasConflict ? (
                <span className="rounded-full border border-line-strong bg-riso-coral px-1.5 py-0.5 text-2xs font-bold leading-none text-riso-ink">
                  冲突
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* 实时约束校验条 */}
      <div className="grid gap-2 sm:grid-cols-3 text-xs">
        {[
          {
            label: "条件①（大跨度）",
            desc: "丁在戊左且中间隔 2 人（丁 _ _ 戊）",
            done: rule1Done,
            ok: rule1Ok,
          },
          {
            label: "条件②（捆绑块）",
            desc: "甲紧挨乙且甲在乙左（甲乙）",
            done: rule2Done,
            ok: rule2Ok,
          },
          {
            label: "条件③（否定排位）",
            desc: "丙不在 1 号位",
            done: rule3Done,
            ok: rule3Ok,
          },
        ].map((r) => (
          <div
            key={r.label}
            className={cn(
              "rounded-control border-[1.5px] p-3",
              !r.done
                ? "border-line bg-surface-2 text-muted"
                : r.ok
                  ? "border-line-strong bg-riso-mint/35 text-ink"
                  : "border-negative bg-riso-coral/30 text-ink",
            )}
          >
            <p className="font-bold">
              {r.done ? (r.ok ? "✓ " : "✗ ") : "○ "}
              {r.label}
            </p>
            <p className="mt-0.5 text-2xs">{r.desc}</p>
          </div>
        ))}
      </div>

      <div aria-live="polite">
        {allSolved ? (
          <div className="riso-card-active p-3.5 text-xs leading-6 text-today-ink">
            <strong>
              ✓ 唯一解锁定：<span className="num">1</span>丁 · <span className="num">2</span>甲 ·{" "}
              <span className="num">3</span>乙 · <span className="num">4</span>戊 ·{" "}
              <span className="num">5</span>丙！
            </strong>
            大跨度块（丁 _ _ 戊）在 5 格中仅剩 (1,4) 与 (2,5) 两种落位；若选 (2,5)，捆绑块（甲乙）只能塞进 3、4 号，逼得丙落入 1 号位违背条件③，因此 (1,4) 为唯一可行骨架。
          </div>
        ) : conflictReasons.length > 0 ? (
          <div className="rounded-control border-2 border-negative bg-riso-coral/25 px-3.5 py-2.5 text-xs leading-5 text-ink">
            <strong className="mr-1.5 text-negative">检测到排位冲突：</strong>
            {conflictReasons.join("；")}。请点击冲突槽位调整人物，或点右上角「清空重置」。
          </div>
        ) : (
          <div className="rounded-control border border-line bg-surface-2 px-3.5 py-2.5 text-2xs leading-5 text-muted">
            提示：先放最大跨度块（丁 _ _ 戊）仅 (1,4) 或 (2,5) 两种落位，再塞进相邻块（甲乙）并用「丙不在 1 号」淘汰冲突分支。
          </div>
        )}
      </div>
    </section>
  );
}
