"use client";

import Link from "next/link";
import type { ShenlunBankManifestPaper } from "@kg/tutorial";
import type { ShenlunBankPaperStats } from "@/lib/shenlun-bank-stats";
import { cn } from "@/lib/cn";

const MISSING_LABELS: Record<string, string> = {
  q1: "第一题",
  q2: "第二题",
  q3: "第三题",
  q4: "第四题",
};

export function ShenlunPaperList({
  papers,
  byPaper,
}: {
  papers: readonly ShenlunBankManifestPaper[];
  byPaper: Record<string, ShenlunBankPaperStats>;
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
        return (
          <li key={paper.paperId}>
            <Link
              href={`/shenlun/papers/${paper.paperId}`}
              prefetch={false}
              className="flex flex-col gap-2 px-1 py-3 transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">
                  <span className="tabular-nums text-muted">{paper.year}</span>
                  <span className="mx-2 text-subtle">·</span>
                  {paper.title}
                </p>
                <p className="mt-0.5 text-[11px] text-subtle">
                  收录 {paper.questionKeys.length} 题
                  {paper.complete
                    ? ""
                    : `（缺 ${paper.missingQuestionIds
                        .map((id) => MISSING_LABELS[id] ?? id)
                        .join("、")}）`}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-3 text-[11px]">
                <span className="tabular-nums text-muted">
                  已做 {answered}/{total}
                </span>
                <span
                  className={cn(
                    "rounded-[4px] border px-1.5 py-0.5",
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
