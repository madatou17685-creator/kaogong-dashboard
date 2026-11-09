"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, RotateCcw } from "lucide-react";
import type { ShenlunEssayTrainStats } from "@/lib/shenlun-essay-train";
import { cn } from "@/lib/cn";

export function EssayTrainStats({
  stats,
  onJump,
  onJumpWrite,
}: {
  stats: ShenlunEssayTrainStats;
  onJump: (questionKey: string) => void;
  onJumpWrite: (questionKey: string) => void;
}) {
  const [open, setOpen] = useState(true);
  return (
    <section className="rounded-card border border-line bg-surface">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        data-shenlun-essay-train-stats
        className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left"
      >
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
          <span>
            已完成 <b className="num text-ink">{stats.done}/{stats.total}</b>
          </span>
          <span aria-hidden>·</span>
          <span>
            错题{" "}
            <b className={cn("num", stats.wrongCount ? "text-negative" : "text-ink")}>
              {stats.wrongCount}
            </b>
          </span>
          <span aria-hidden>·</span>
          <span>
            已写 <b className="num text-ink">{stats.written}/{stats.total}</b>
          </span>
          <span aria-hidden>·</span>
          <span>
            待重写{" "}
            <b className={cn("num", stats.redoCount ? "text-warning" : "text-ink")}>
              {stats.redoCount}
            </b>
          </span>
        </span>
        <span className="inline-flex items-center gap-1 text-2xs text-subtle">
          {open ? "收起" : "展开"}
          {open ? (
            <ChevronUp className="size-3" aria-hidden />
          ) : (
            <ChevronDown className="size-3" aria-hidden />
          )}
        </span>
      </button>

      {open ? (
        <div className="border-t border-line px-4 py-3">
          <p className="text-2xs leading-5 text-subtle">
            {stats.attempts
              ? `累计训练提交 ${stats.attempts} 次；完成 = 三步都曾答对，错题 = 某步最近一次答错，已写 = 至少提交过一次训练写作，待重写 = 最近一次自评「需复习」。都不进题库 attempt / 正确率 / 预测分。`
              : "还没有训练记录；先做第 1 步判主题类型。"}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {stats.byTheme.map((entry) => (
              <span
                key={entry.themeType}
                className="rounded-md border border-line bg-surface-2/60 px-2 py-1 text-2xs text-muted"
              >
                {entry.themeType} <b className="num text-ink">{entry.done}/{entry.total}</b>
              </span>
            ))}
          </div>

          {stats.wrong.length > 0 ? (
            <div className="mt-3">
              <p className="text-2xs tracking-wide text-negative">错题 · 最近一次未通过</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {stats.wrong.map((item) => (
                  <button
                    key={item.questionKey}
                    type="button"
                    onClick={() => onJump(item.questionKey)}
                    className="rounded-md border border-negative/30 bg-negative/10 px-2 py-1 text-2xs text-negative hover:bg-negative/15"
                  >
                    {item.year} · {item.steps.join("、")} · 去重练
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {stats.redo.length > 0 ? (
            <div className="mt-3">
              <p className="text-2xs tracking-wide text-warning">待重写 · 最近一次自评「需复习」</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {stats.redo.map((item) => (
                  <button
                    key={item.questionKey}
                    type="button"
                    onClick={() => onJumpWrite(item.questionKey)}
                    className="inline-flex items-center gap-1 rounded-md border border-warning/30 bg-warning/10 px-2 py-1 text-2xs text-warning hover:bg-warning/15"
                  >
                    <RotateCcw className="size-3" aria-hidden />
                    {item.year} · 再写一次
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
