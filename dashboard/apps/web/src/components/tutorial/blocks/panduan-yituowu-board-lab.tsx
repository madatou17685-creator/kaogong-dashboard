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

  const allPlaced = slots.every((s) => s !== null);
  const allSolved = allPlaced && rule1Ok && rule2Ok && rule3Ok;

  return (
    <section className="riso-card p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-line pb-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line-strong bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            <LayoutGrid className="size-3.5" aria-hidden />
            交互教具 · 一拖五队列大跨度约束沙盘
          </span>
          <h3 className="mt-2 font-display text-lg font-bold text-ink">
            体会「先放最大跨度块（丁 _ _ 戊）」如何瞬间锁死唯一排座
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSlots(["丁", "甲", "乙", "戊", "丙"])}
            className="riso-pill tap-control bg-riso-mint px-3 py-1 text-xs font-bold text-riso-ink hover:bg-riso-butter"
          >
            一键填出唯一解
          </button>
          <button
            type="button"
            onClick={() => setSlots([null, null, null, null, null])}
            className="riso-pill tap-control inline-flex items-center gap-1 bg-surface px-3 py-1 text-xs font-semibold text-ink hover:bg-surface-2"
          >
            <RotateCcw className="size-3.5" aria-hidden />
            清空沙盘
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
              onClick={() => setActivePerson(person)}
              className={cn(
                "riso-pill tap-control px-3 py-1 text-xs font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                selected
                  ? "bg-riso-butter text-riso-ink"
                  : placedIdx >= 0
                    ? "bg-riso-mint/60 text-riso-ink"
                    : "bg-surface text-ink hover:bg-surface-2",
              )}
            >
              {person}
              {placedIdx >= 0 ? ` (#${placedIdx + 1})` : ""}
            </button>
          );
        })}
      </div>

      {/* 5 格槽位 */}
      <div className="grid grid-cols-5 gap-2">
        {slots.map((occupant, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => placeAt(idx)}
            className={cn(
              "riso-card-sm flex flex-col items-center justify-center gap-1 py-4 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              occupant
                ? "bg-riso-butter/40 text-ink"
                : "bg-surface text-muted hover:bg-surface-2",
            )}
          >
            <span className="font-mono text-2xs font-bold num text-subtle">
              {idx + 1} 号位
            </span>
            <span className="font-display text-lg font-bold text-ink">
              {occupant ?? "空"}
            </span>
          </button>
        ))}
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
                  : "border-line-strong bg-riso-coral/30 text-ink",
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

      {allSolved ? (
        <div className="riso-card-active p-3.5 text-xs leading-6 text-today-ink">
          <strong>✓ 唯一解锁定：1丁 · 2甲 · 3乙 · 4戊 · 5丙！</strong>
          大跨度块（丁 _ _ 戊）在 5 格中仅剩 (1,4) 与 (2,5) 两种落位；若选 (2,5)，捆绑块（甲乙）只能塞进 3、4 号，逼得丙落入 1 号位违背条件③，因此 (1,4) 为唯一可行骨架。
        </div>
      ) : (
        <div className="rounded-control border border-line bg-surface-2 px-3.5 py-2.5 text-2xs text-muted">
          提示：先放最大跨度块（丁 _ _ 戊）仅 (1,4) 或 (2,5) 两种落位，再塞进相邻块（甲乙）并用「丙不在 1 号」淘汰冲突分支。
        </div>
      )}
    </section>
  );
}
