"use client";

import { ArrowRight, CheckCircle2, TrendingUp } from "lucide-react";
import type { RevisionEvolutionSummary } from "@/lib/shenlun2-diff";
import { cn } from "@/lib/cn";

export function RevisionEvolutionCard({
  evolution,
}: {
  evolution: RevisionEvolutionSummary;
}) {
  const redLineBadge =
    evolution.redLineStatus === "recovered"
      ? { label: "已从超格压回红线内", cls: "bg-riso-mint text-riso-ink font-bold" }
      : evolution.redLineStatus === "stayed-ok"
        ? { label: "稳守红线内", cls: "bg-positive/15 text-positive font-semibold" }
        : evolution.redLineStatus === "still-over"
          ? { label: "仍超格，需再压字", cls: "bg-negative/15 text-negative font-semibold" }
          : evolution.redLineStatus === "newly-over"
            ? { label: "补点后略超格，留意删水", cls: "bg-warning/15 text-warning font-semibold" }
            : null;

  return (
    <section
      data-shenlun-revision-evolution
      className="riso-card-sm border-2 border-line-strong bg-today-surface p-3.5 text-xs"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <TrendingUp className="size-4 text-mark" aria-hidden />
          <h3 className="font-display text-sm font-bold text-ink">
            一稿 → 二稿双维进化卡
          </h3>
        </div>
        {redLineBadge ? (
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-2xs",
              redLineBadge.cls,
            )}
          >
            {evolution.redLineStatus === "recovered" ? (
              <CheckCircle2 className="size-3" aria-hidden />
            ) : null}
            {redLineBadge.label}
          </span>
        ) : null}
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {/* 维度 1：命中率 */}
        <div className="rounded-control border border-line bg-surface p-2.5">
          <p className="text-2xs text-subtle">
            采分点命中率
            {evolution.coverageSource === "clue-preview" ? "（词根预估）" : ""}
          </p>
          {evolution.beforeCoveragePct !== null &&
          evolution.afterCoveragePct !== null ? (
            <div className="mt-1 flex flex-wrap items-baseline gap-1.5">
              <span className="num font-mono text-sm font-bold text-muted">
                {evolution.beforeCoveragePct}%
              </span>
              <ArrowRight className="size-3 text-subtle" aria-hidden />
              <span className="num font-mono text-base font-bold text-ink">
                {evolution.afterCoveragePct}%
              </span>
              {evolution.coverageDeltaPct !== null ? (
                <span
                  className={cn(
                    "num rounded px-1.5 py-0.5 font-mono text-2xs font-bold",
                    evolution.coverageDeltaPct > 0
                      ? "bg-positive/15 text-positive"
                      : evolution.coverageDeltaPct < 0
                        ? "bg-negative/12 text-negative"
                        : "bg-surface-2 text-muted",
                  )}
                >
                  {evolution.coverageDeltaPct > 0
                    ? `+${evolution.coverageDeltaPct}%`
                    : `${evolution.coverageDeltaPct}%`}
                </span>
              ) : null}
            </div>
          ) : (
            <p className="mt-1 text-2xs text-muted">完成二稿自评后自动显示对比</p>
          )}
          {evolution.totalItems > 0 && evolution.coverageSource !== "none" ? (
            <p className="num mt-0.5 text-[11px] text-subtle">
              命中 {evolution.beforeHitCount}/{evolution.totalItems} →{" "}
              {evolution.afterHitCount}/{evolution.totalItems} 项
            </p>
          ) : null}
        </div>

        {/* 维度 2：压字与物理控格 */}
        <div className="rounded-control border border-line bg-surface p-2.5">
          <p className="text-2xs text-subtle">压字与 25 格物理占格</p>
          <div className="mt-1 flex flex-wrap items-baseline gap-1.5">
            <span className="num font-mono text-sm font-bold text-muted">
              {evolution.beforeCells}格
            </span>
            <ArrowRight className="size-3 text-subtle" aria-hidden />
            <span className="num font-mono text-base font-bold text-ink">
              {evolution.afterCells}格
            </span>
            <span
              className={cn(
                "num rounded px-1.5 py-0.5 font-mono text-2xs font-bold",
                evolution.cellsDelta < 0
                  ? "bg-positive/15 text-positive"
                  : evolution.cellsDelta > 0
                    ? "bg-warning/15 text-warning"
                    : "bg-surface-2 text-muted",
              )}
            >
              {evolution.cellsDelta > 0
                ? `+${evolution.cellsDelta}格`
                : `${evolution.cellsDelta}格`}
            </span>
          </div>
          <p className="num mt-0.5 text-[11px] text-subtle">
            净字数 {evolution.beforeChars} → {evolution.afterChars} 字（
            {evolution.charDelta > 0
              ? `+${evolution.charDelta}`
              : evolution.charDelta}
            ）
            {evolution.wordLimitMax ? ` · 红线 ${evolution.wordLimitMax} 格` : ""}
          </p>
        </div>

        {/* 维度 3（可选）：AI 估分进化 */}
        {evolution.beforeAiScore !== null || evolution.afterAiScore !== null ? (
          <div className="rounded-control border border-line bg-surface p-2.5">
            <p className="text-2xs text-subtle">外部 AI 估分变化</p>
            <div className="mt-1 flex flex-wrap items-baseline gap-1.5">
              <span className="num font-mono text-sm font-bold text-muted">
                {evolution.beforeAiScore ?? "—"}
              </span>
              <ArrowRight className="size-3 text-subtle" aria-hidden />
              <span className="num font-mono text-base font-bold text-ink">
                {evolution.afterAiScore ?? "—"}
              </span>
              {evolution.aiScoreDelta !== null ? (
                <span
                  className={cn(
                    "num rounded px-1.5 py-0.5 font-mono text-2xs font-bold",
                    evolution.aiScoreDelta > 0
                      ? "bg-positive/15 text-positive"
                      : evolution.aiScoreDelta < 0
                        ? "bg-negative/12 text-negative"
                        : "bg-surface-2 text-muted",
                  )}
                >
                  {evolution.aiScoreDelta > 0
                    ? `+${evolution.aiScoreDelta}`
                    : `${evolution.aiScoreDelta}`}{" "}
                  分
                </span>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
