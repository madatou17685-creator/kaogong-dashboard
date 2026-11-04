"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ArrowRight } from "lucide-react";
import type { ShenlunBankManifest } from "@kg/tutorial";
import { KpiCard } from "@/components/kpi-card";
import { Panel } from "@/components/panel";
import { EmptyState } from "@/components/states";
import { ShenlunQuestionList } from "@/components/shenlun/hub-question-list";
import { useShenlunBankProgress } from "@/components/shenlun/use-shenlun-bank-progress";
import { buildShenlunBankStats } from "@/lib/shenlun-bank-stats";
import { cn } from "@/lib/cn";

const MISSING_LABELS: Record<string, string> = {
  q1: "第一题",
  q2: "第二题",
  q3: "第三题",
  q4: "第四题",
};

export function ShenlunPaperOverview({
  manifest,
  paperId,
}: {
  manifest: ShenlunBankManifest;
  paperId: string;
}) {
  const { progress } = useShenlunBankProgress();
  const stats = useMemo(
    () => buildShenlunBankStats(manifest, progress),
    [manifest, progress],
  );
  const paper = manifest.papers.find((item) => item.paperId === paperId);
  const questions = useMemo(
    () => manifest.questions.filter((question) => question.paperId === paperId),
    [manifest, paperId],
  );

  if (!paper) {
    return (
      <EmptyState
        title="没有这套卷"
        description="题库里没有这个 paperId。"
        action={
          <Link href="/shenlun/papers" className="text-sm text-accent hover:underline">
            返回整卷列表
          </Link>
        }
      />
    );
  }

  const paperStats = stats.byPaper[paper.paperId];
  const nextQuestion =
    questions.find((question) => {
      const state = stats.questionStates[question.questionKey];
      return !state || !state.isCurrentVersion || state.latest === null;
    }) ?? questions[0];
  const nextQuestionId = nextQuestion?.questionKey.split("/")[1] ?? "";
  const answered = paperStats?.answered ?? 0;
  const reviewed = paperStats?.reviewed ?? 0;
  const total = questions.length;

  return (
    <div className="space-y-5">
      <header className="space-y-2">
        <Link
          href="/shenlun/papers"
          prefetch={false}
          className="text-[11px] text-muted hover:text-ink"
        >
          ← 整卷列表
        </Link>
        <div className="flex flex-wrap items-baseline gap-2">
          <h1 className="text-xl font-semibold tracking-tight text-ink">
            {paper.title}
          </h1>
          <span
            className={cn(
              "rounded-[4px] border px-1.5 py-0.5 text-[10px]",
              paper.complete
                ? "border-accent/30 text-accent"
                : "border-line text-subtle",
            )}
          >
            {paper.complete ? "完整卷" : "部分卷"}
          </span>
        </div>
        <p className="text-xs text-muted">
          收录 {total} 题
          {paper.complete
            ? " · 4 题齐全"
            : ` · 缺 ${paper.missingQuestionIds
                .map((id) => MISSING_LABELS[id] ?? id)
                .join("、")}`}
          {" · "}材料 {paper.materialCount} 份
        </p>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        <KpiCard
          title="已做"
          value={`${answered}`}
          unit={`/ ${total} 题`}
          caption="整卷口径 · 当前版本有 attempt"
        />
        <KpiCard
          title="已复盘"
          value={`${reviewed}`}
          unit={`/ ${total} 题`}
          caption="整卷口径 · 逐点评完"
        />
        <KpiCard
          title="待改进"
          value={`${questions.reduce(
            (sum, question) =>
              sum +
              (stats.questionStates[question.questionKey]?.weakPointIds.length ??
                0),
            0,
          )}`}
          unit="条"
          caption="本题卷最新一稿的 partial + missed"
        />
      </div>

      {nextQuestion ? (
        <Link
          href={`/shenlun/q/${paper.paperId}/${nextQuestionId}`}
          prefetch={false}
          className="flex items-center justify-between rounded-card border border-accent/30 bg-accent/5 px-4 py-3 transition-colors hover:bg-accent/10"
        >
          <div>
            <p className="text-[11px] text-accent">下一步</p>
            <p className="mt-0.5 text-sm font-medium text-ink">
              {answered === total
                ? "闭卷重做"
                : answered === 0
                  ? "开始这套卷"
                  : "继续这套卷"}{" "}
              · {nextQuestion.title}
            </p>
          </div>
          <ArrowRight className="size-4 text-accent" aria-hidden />
        </Link>
      ) : null}

      <Panel
        title="题目顺序"
        description="按卷内题序；部分卷不会补造缺失题"
        bodyClassName="px-4 py-1"
      >
        <ShenlunQuestionList
          questions={questions}
          states={stats.questionStates}
        />
      </Panel>
    </div>
  );
}
