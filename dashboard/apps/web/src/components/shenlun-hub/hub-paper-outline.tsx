import Link from "next/link";
import { ClipboardList } from "lucide-react";
import { EmptyState } from "@/components/states";
import type { ShenlunTrainingStage } from "@/lib/shenlun-learning";
import type { ShenlunHubSummary } from "@/lib/shenlun-hub-next-action";
import {
  buildHubPaperView,
  type HubPaperPageView,
  type HubPaperQuestionView,
} from "@/lib/shenlun-hub-view";
import type {
  TutorialLearningTutorial,
  TutorialProgress,
} from "@/lib/tutorial-learning";

const STAGE_LABELS: Record<ShenlunTrainingStage, string> = {
  "not-started": "未作答",
  drafting: "草稿",
  reviewing: "待自评",
  "ready-to-revise": "待改进",
  reviewed: "已复盘",
  stale: "需重做",
};

const STAGE_TONES: Record<ShenlunTrainingStage, string> = {
  "not-started": "border-line bg-surface-2 text-subtle",
  drafting: "border-warning/40 bg-warning/10 text-warning",
  reviewing: "border-warning/40 bg-warning/10 text-warning",
  "ready-to-revise": "border-negative/40 bg-negative/10 text-negative",
  reviewed: "border-positive/30 bg-positive/10 text-positive",
  stale: "border-warning/40 bg-warning/10 text-warning",
};

function stageLabel(page: HubPaperPageView): string {
  if (!page.stage) return STAGE_LABELS["not-started"];
  if (page.stage === "reviewing" && page.unreviewedCount > 0) {
    return `待自评 ${page.unreviewedCount}`;
  }
  if (page.stage === "ready-to-revise" && page.weakCount > 0) {
    return `待改进 ${page.weakCount}`;
  }
  return STAGE_LABELS[page.stage];
}

function PageLink({
  page,
  basePath,
  label,
}: {
  page: HubPaperPageView;
  basePath: string;
  label: string;
}) {
  return (
    <Link
      href={`${basePath}/${page.pageId}`}
      prefetch={false}
      className="flex min-w-0 items-start gap-1.5 rounded-[4px] border border-line bg-surface-2 px-2 py-1.5 hover:bg-surface"
    >
      <span className="mt-0.5 w-5 shrink-0 text-right text-[9px] tabular-nums text-subtle">
        {String(page.pageNumber).padStart(2, "0")}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[9px] tracking-wide text-subtle">
          {label}
        </span>
        <span className="block break-words text-[10px] leading-4 text-ink">
          {page.title}
        </span>
      </span>
      <span
        className={`mt-0.5 size-1.5 shrink-0 rounded-full ${
          page.read ? "bg-positive" : "bg-line"
        }`}
        title={page.read ? "已读" : "未读"}
        aria-label={page.read ? "已读" : "未读"}
      />
    </Link>
  );
}

function QuestionCard({
  question,
  basePath,
}: {
  question: HubPaperQuestionView;
  basePath: string;
}) {
  const practice = question.practice;
  const stage = practice?.stage ?? "not-started";
  return (
    <li
      data-hub-paper-question={question.ordinal}
      data-stage={stage}
      className="rounded-[5px] border border-line bg-surface-2/50 p-2"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-medium text-ink">
            第 {question.ordinal} 题
            {question.questionId ? (
              <span className="ml-1 text-[9px] text-subtle">
                {question.questionId}
              </span>
            ) : null}
          </p>
          <p className="mt-0.5 break-words text-[10px] leading-4 text-muted">
            {question.title}
          </p>
        </div>
        <span
          className={`shrink-0 rounded-[3px] border px-1 py-0.5 text-[9px] tabular-nums ${STAGE_TONES[stage]}`}
        >
          {practice ? stageLabel(practice) : STAGE_LABELS["not-started"]}
        </span>
      </div>
      <div className="mt-1.5 grid gap-1 sm:grid-cols-3">
        {question.method ? (
          <PageLink page={question.method} basePath={basePath} label="方法导入" />
        ) : (
          <p className="rounded-[4px] border border-dashed border-line px-2 py-1.5 text-[9px] text-subtle">
            方法导入未导入
          </p>
        )}
        {practice ? (
          <PageLink page={practice} basePath={basePath} label="作答" />
        ) : (
          <p className="rounded-[4px] border border-dashed border-line px-2 py-1.5 text-[9px] text-subtle">
            作答页未导入
          </p>
        )}
        {question.reviewGuide ? (
          <PageLink
            page={question.reviewGuide}
            basePath={basePath}
            label="复盘指引"
          />
        ) : (
          <p className="rounded-[4px] border border-dashed border-line px-2 py-1.5 text-[9px] text-subtle">
            复盘指引未导入
          </p>
        )}
      </div>
    </li>
  );
}

/** hub 真题卷 21 页大纲（M19.6）：只有 c2-p1..4 参与作答/复盘统计。 */
export function HubPaperOutline({
  tutorial,
  summary,
  progress,
}: {
  tutorial: TutorialLearningTutorial | null;
  summary: ShenlunHubSummary;
  progress: TutorialProgress | null;
}) {
  if (!tutorial?.available) {
    return (
      <section className="rounded-card border border-line bg-surface p-5">
        <EmptyState
          icon={<ClipboardList className="size-5" aria-hidden />}
          title="真题卷还没有导入"
          description={
            <span>
              先运行{" "}
              <code className="text-muted">npm run tutorial:build:shenlun</code>
              ；本页不显示假题目或假作答。
            </span>
          }
        />
      </section>
    );
  }

  const view = buildHubPaperView(tutorial, summary, progress);
  const answered = summary.shenlunStats?.answeredQuestions ?? 0;
  const reviewed = summary.shenlunStats?.reviewedQuestions ?? 0;
  const totalQuestions = summary.totalQuestions;

  return (
    <section
      data-hub-paper-outline
      className="rounded-card border border-line bg-surface p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-3">
        <div>
          <p className="text-[11px] tracking-wide text-accent">真题卷</p>
          <h2 className="mt-1 text-base font-semibold tracking-tight text-ink">
            {view.totalPages} 页 · {view.questionCount} 道真题
          </h2>
        </div>
        <span className="text-[11px] tabular-nums text-muted">
          作答 {answered}/{totalQuestions} · 复盘 {reviewed}/{totalQuestions}
        </span>
      </div>

      <div className="mt-3 space-y-4">
        {view.sections.map((section) => (
          <div key={section.title}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-[11px] font-medium text-muted">
                {section.title}
              </h3>
              <span className="text-[10px] tabular-nums text-subtle">
                {section.pages.length} 页
              </span>
            </div>
            {section.questions.length > 0 ? (
              <ol className="mt-1.5 space-y-1.5">
                {section.questions.map((question) => (
                  <QuestionCard
                    key={question.ordinal}
                    question={question}
                    basePath={tutorial.basePath}
                  />
                ))}
              </ol>
            ) : (
              <ol className="mt-1.5 grid gap-1.5 sm:grid-cols-2 xl:grid-cols-3">
                {section.pages.map((page) => (
                  <li key={page.pageId}>
                    <PageLink
                      page={page}
                      basePath={tutorial.basePath}
                      label={
                        page.kind === "material"
                          ? "材料"
                          : page.kind === "overview"
                            ? "导览"
                            : page.kind === "review"
                              ? "全卷复盘"
                              : "页面"
                      }
                    />
                  </li>
                ))}
              </ol>
            )}
          </div>
        ))}
      </div>

      <p className="mt-3 border-t border-line pt-2 text-[10px] leading-5 text-subtle">
        {view.totalPages} 页 = 1 导览 + 7 材料 + 4 题 ×（方法导入 + 作答 +
        复盘指引）+ 1 全卷复盘。作答/复盘分母固定为 {view.questionCount}；
        方法导入与复盘指引是支持页，不计题、不改变分母。
      </p>
    </section>
  );
}
