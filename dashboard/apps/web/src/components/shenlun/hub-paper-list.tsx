"use client";

import Link from "next/link";
import type {
  ShenlunBankManifestPaper,
  ShenlunBankProvenance,
} from "@kg/tutorial";
import { ShenlunPaperProvenanceBadges } from "@/components/shenlun/shenlun-provenance";
import type {
  ShenlunBankPaperSessionStats,
  ShenlunBankPaperStats,
} from "@/lib/shenlun-bank-stats";
import type { ShenlunQuestionState } from "@/lib/shenlun-learning";
import { cn } from "@/lib/cn";

const MISSING_LABELS: Record<string, string> = {
  q1: "第一题",
  q2: "第二题",
  q3: "第三题",
  q4: "第四题",
};

const SESSION_LABELS = {
  "not-started": "会话未开始",
  active: "会话进行中",
  completed: "会话已完成",
} as const;

function titleWithoutYear(year: number, title: string): string {
  return title.replace(new RegExp(`^${year}\\s*年?\\s*`, "u"), "");
}

function dotClass(stage: ShenlunQuestionState["stage"] | undefined): string {
  if (!stage || stage === "not-started") return "border-line bg-surface-2";
  if (stage === "drafting") return "border-warning/50 bg-warning/20";
  if (stage === "reviewing") return "border-accent/50 bg-accent/20";
  if (stage === "ready-to-revise") return "border-negative/50 bg-negative/20";
  if (stage === "reviewed") return "border-positive/50 bg-positive/20";
  return "border-line bg-surface-2";
}

export function ShenlunPaperList({
  papers,
  byPaper,
  sessions,
  states,
  provenance = null,
  targetPaperId = null,
}: {
  papers: readonly ShenlunBankManifestPaper[];
  byPaper: Record<string, ShenlunBankPaperStats>;
  sessions?: ShenlunBankPaperSessionStats;
  states?: Record<string, ShenlunQuestionState>;
  provenance?: ShenlunBankProvenance | null;
  targetPaperId?: string | null;
}) {
  return (
    <ul className="divide-y divide-line">
      {papers.map((paper) => {
        const stats = byPaper[paper.paperId];
        const answered = stats?.answered ?? 0;
        const total = stats?.total ?? paper.questionKeys.length;
        const kind =
          paper.questionKeys.length === 1
            ? "单题"
            : paper.complete
              ? "完整卷"
              : "部分卷";
        const sessionState = sessions?.byPaper[paper.paperId] ?? "not-started";
        const sessionLabel = paper.complete
          ? SESSION_LABELS[sessionState]
          : "按题练习";
        const override = provenance?.paperOverrides?.[paper.paperId];
        const sourceKind = override?.sourceKind ?? provenance?.sourceKind ?? null;
        const answerSourceKind =
          override?.answerSourceKind ?? provenance?.sourceKind ?? null;
        return (
          <li key={paper.paperId}>
            <Link
              href={`/shenlun/papers/${paper.paperId}`}
              prefetch={false}
              className="flex flex-col gap-2 px-1 py-3 transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">
                  <span className="num text-muted">{paper.year}</span>
                  <span className="mx-2 text-subtle">·</span>
                  {titleWithoutYear(paper.year, paper.title)}
                </p>
                <p className="mt-0.5 text-[12px] text-subtle">
                  收录 {paper.questionKeys.length} 题
                  {paper.complete
                    ? ""
                    : `（缺 ${paper.missingQuestionIds
                        .map((id) => MISSING_LABELS[id] ?? id)
                        .join("、")}）`}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
                <span className="flex items-center gap-1" aria-hidden>
                  {paper.questionKeys.map((questionKey) => (
                    <span
                      key={questionKey}
                      className={cn(
                        "size-2 rounded-full border",
                        dotClass(states?.[questionKey]?.stage),
                      )}
                    />
                  ))}
                </span>
                <span className="num text-muted">
                  本卷覆盖 {answered}/{total}
                </span>
                <span className="text-xs text-subtle">{sessionLabel}</span>
                {targetPaperId === paper.paperId ? (
                  <span className="rounded-md border border-mark/40 bg-mark/10 px-1.5 py-0.5 text-mark">
                    目标卷
                  </span>
                ) : null}
                <ShenlunPaperProvenanceBadges
                  sourceKind={sourceKind}
                  answerSourceKind={answerSourceKind}
                />
                <span
                  className={cn(
                    "rounded-md border px-1.5 py-0.5",
                    paper.complete
                      ? "border-accent/30 text-accent"
                      : "border-line text-subtle",
                  )}
                >
                  {kind}
                </span>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
