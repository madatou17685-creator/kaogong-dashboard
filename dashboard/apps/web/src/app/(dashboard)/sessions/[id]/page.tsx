import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { LoadErrorState } from "@/components/load-error-state";
import { Panel } from "@/components/panel";
import { EmptyState } from "@/components/states";
import { cn } from "@/lib/cn";
import {
  EMPTY,
  formatDateTime,
  formatInt,
  formatPercent,
  formatScore,
} from "@/lib/format";
import { sheetTypeLabel } from "@/lib/sheet-type";
import type {
  SessionAnswerRow,
  SessionChapterRow,
  SessionDetailRow,
} from "@kg/db";
import { loadSessionDetail } from "@/lib/queries/session-detail-loader";

export const metadata: Metadata = {
  title: "套卷详情",
};

// 动态 id 无法在构建期得知；允许该段阻塞在服务端渲染。
export const instant = false;

function rankPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return `${Number(value.toFixed(1))}%`;
}

function isExamType(sheetType: number | null): boolean {
  return sheetType === 1 || sheetType === 2;
}

function StatusBadge({ session }: { session: SessionDetailRow }) {
  if (session.status !== 1) {
    return (
      <span className="inline-flex rounded-control border border-line bg-surface-2 px-1.5 py-0.5 text-xs text-subtle">
        未完成
      </span>
    );
  }

  if (isExamType(session.sheetType)) {
    return session.isValid ? (
      <span
        className="inline-flex rounded-control border border-positive/30 bg-positive/10 px-1.5 py-0.5 text-xs text-positive"
        title="完成度≥90%"
      >
        已完成 · 有效
      </span>
    ) : (
      <span
        className="inline-flex rounded-control border border-warning/30 bg-warning/10 px-1.5 py-0.5 text-xs text-warning"
        title="完成度<90%，只作参考"
      >
        已完成 · 部分
      </span>
    );
  }

  return (
    <span className="inline-flex rounded-control border border-positive/30 bg-positive/10 px-1.5 py-0.5 text-xs text-positive">
      已完成
    </span>
  );
}

function Metric({
  label,
  value,
  note,
}: {
  label: string;
  value: string;
  note?: string;
}) {
  return (
    <div className="rounded-card border border-line bg-surface px-4 py-4">
      <p className="text-xs text-subtle">{label}</p>
      <p className="mt-1.5 text-lg font-medium num text-ink">
        {value}
      </p>
      {note ? <p className="mt-0.5 text-2xs text-subtle">{note}</p> : null}
    </div>
  );
}

function BackLink() {
  return (
    <Link
      href="/sessions"
      className="inline-flex items-center gap-1 text-xs text-muted hover:text-ink"
    >
      <ArrowLeft className="size-3.5" aria-hidden />
      套卷列表
    </Link>
  );
}

function UnfinishedEmpty() {
  return (
    <EmptyState
      compact
      title="该场未完成，暂无报告与逐题明细"
      description="status=0：练习历史只记录了场次，没有报告、章节与作答明细。"
    />
  );
}

function ChapterTable({
  chapters,
  isExam,
  hasReportScore,
}: {
  chapters: readonly SessionChapterRow[];
  isExam: boolean;
  hasReportScore: boolean;
}) {
  const hasTimedChapters = chapters.some(
    (chapter) => (chapter.elapsedTime ?? 0) > 0,
  );

  return (
    <div className="w-full overflow-x-auto">
      <table className="w-full min-w-[320px] border-collapse text-sm sm:min-w-[520px]">
        <caption className="sr-only">章节题量、正确数、得分与耗时</caption>
        <thead className="bg-surface-2/60">
          <tr>
            {[
              { label: "章节", align: "text-left", visibility: "" },
              { label: "题量", align: "text-right", visibility: "" },
              {
                label: "正确",
                align: "text-right",
                visibility: "hidden sm:table-cell",
              },
              { label: "得分", align: "text-right", visibility: "" },
              {
                label: "耗时",
                align: "text-right",
                visibility: "hidden md:table-cell",
              },
            ].map((header) => (
              <th
                key={header.label}
                scope="col"
                className={cn(
                  "whitespace-nowrap px-2 py-2 text-xs font-medium text-muted sm:px-3",
                  header.align,
                  header.visibility,
                )}
              >
                {header.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {chapters.map((chapter) => (
            <tr
              key={chapter.ordinal}
              className="border-b border-line last:border-0"
            >
              <td className="px-2 py-2 text-ink sm:px-3">
                <span
                  className="block max-w-[180px] truncate sm:max-w-[420px]"
                  title={
                    chapter.nameSource === "keypoint"
                      ? "章节名由考点名回填"
                      : undefined
                  }
                >
                  {chapter.name ?? `第 ${chapter.ordinal + 1} 节`}
                </span>
              </td>
              <td className="px-2 py-2 text-right num text-muted sm:px-3">
                {formatInt(chapter.questionCount)}
              </td>
              <td className="hidden px-2 py-2 text-right num text-ink sm:table-cell sm:px-3">
                {formatInt(chapter.correctCount)}
              </td>
              <td className="px-2 py-2 text-right num text-ink sm:px-3">
                {!hasReportScore || chapter.accurateScore === null
                  ? EMPTY
                  : formatScore(chapter.accurateScore, 1)}
              </td>
              <td className="hidden px-2 py-2 text-right num text-muted md:table-cell sm:px-3">
                {hasTimedChapters && (chapter.elapsedTime ?? 0) > 0
                  ? `${formatInt(chapter.elapsedTime)}s`
                  : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!hasTimedChapters ? (
        <p className="border-t border-line px-2 py-2 text-xs text-subtle sm:px-3">
          {isExam
            ? "真题无耗时记录：章节耗时全为 0，显示为「—」。"
            : "该场章节耗时全为 0，显示为「—」。"}
        </p>
      ) : null}
    </div>
  );
}

function answerLabel(answer: SessionAnswerRow): "对" | "错" | "未作答" {
  if (answer.answerStatus === 10) return "未作答";
  return answer.correct === 1 ? "对" : "错";
}

function AnswerCell({ answer }: { answer: SessionAnswerRow }) {
  const label = answerLabel(answer);
  const title = `题号 #${answer.questionId} · ${label}`;

  return (
    <span
      role="img"
      aria-label={title}
      title={title}
      className={cn(
        "inline-block size-2.5 rounded-[2px]",
        label === "对"
          ? "bg-positive"
          : label === "错"
            ? "bg-negative"
            : "border border-line bg-surface-2",
      )}
    />
  );
}

function AnswerGrid({
  answers,
  isExam,
}: {
  answers: readonly SessionAnswerRow[];
  isExam: boolean;
}) {
  const ordered = [...answers].sort((a, b) => {
    if (!isExam) {
      const ai = a.questionIndex ?? Number.MAX_SAFE_INTEGER;
      const bi = b.questionIndex ?? Number.MAX_SAFE_INTEGER;
      if (ai !== bi) return ai - bi;
    }
    return a.questionId - b.questionId;
  });

  const counts = { correct: 0, wrong: 0, unanswered: 0 };
  for (const answer of ordered) {
    const label = answerLabel(answer);
    if (label === "对") counts.correct += 1;
    else if (label === "错") counts.wrong += 1;
    else counts.unanswered += 1;
  }

  return (
    <div className="space-y-3">
      {isExam ? (
        <p className="rounded-control border border-line bg-surface-2/50 px-3 py-2 text-xs leading-5 text-muted">
          真题未记录逐题序号，按题目 ID 排列。
        </p>
      ) : (
        <p className="text-xs text-subtle">按 question_index 升序排列。</p>
      )}

      <div
        className="flex flex-wrap gap-1.5"
        aria-label={`逐题作答网格，共 ${ordered.length} 题`}
      >
        {ordered.map((answer) => (
          <AnswerCell key={answer.questionId} answer={answer} />
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-3 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-[2px] bg-positive" aria-hidden />
          正确 {counts.correct}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-[2px] bg-negative" aria-hidden />
          错误 {counts.wrong}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-[2px] border border-line bg-surface-2" aria-hidden />
          未作答 {counts.unanswered}
        </span>
        <span className="num text-subtle">
          共 {ordered.length} 题
        </span>
      </div>
    </div>
  );
}

function TimeHistogram({ answers }: { answers: readonly SessionAnswerRow[] }) {
  const times = answers
    .map((answer) => answer.timeSec)
    .filter((time): time is number => time !== null && time > 0);

  const buckets = [
    { label: "≤30s", count: times.filter((time) => time <= 30).length },
    {
      label: "31–60s",
      count: times.filter((time) => time > 30 && time <= 60).length,
    },
    {
      label: "61–120s",
      count: times.filter((time) => time > 60 && time <= 120).length,
    },
    { label: ">120s", count: times.filter((time) => time > 120).length },
  ];
  const max = Math.max(1, ...buckets.map((bucket) => bucket.count));

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        {buckets.map((bucket) => (
          <div
            key={bucket.label}
            className="grid grid-cols-[58px_minmax(0,1fr)_42px] items-center gap-2"
          >
            <span className="text-xs num text-muted">
              {bucket.label}
            </span>
            <div className="h-2 overflow-hidden rounded-full bg-surface-2">
              <div
                className="h-full rounded-full bg-accent"
                style={{ width: `${(bucket.count / max) * 100}%` }}
              />
            </div>
            <span className="text-right text-xs num text-ink">
              {bucket.count}
            </span>
          </div>
        ))}
      </div>
      <p className="text-xs leading-4 text-subtle">
        仅统计 time_sec &gt; 0 的 {times.length} 题；0 与 NULL 不计入。
      </p>
    </div>
  );
}

async function SessionDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await io();

  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const exerciseId = Number(id);
  if (!Number.isSafeInteger(exerciseId)) notFound();

  const result = loadSessionDetail(exerciseId);

  if (!result.ok) {
    return (
      <div className="space-y-4">
        <BackLink />
        <LoadErrorState failure={result} />
      </div>
    );
  }

  if (!result.data) notFound();

  const { session, chapters, answers } = result.data;
  const isExam = isExamType(session.sheetType);
  const completed = session.status === 1;
  const scoreValue = !completed
    ? "未完成"
    : session.fullMark > 0
      ? `${formatScore(session.score, 1)} / ${formatScore(session.fullMark, 0)}`
      : `${formatInt(session.correctCount)}/${formatInt(session.questionCount)}`;

  return (
    <div className="space-y-6">
      <BackLink />

      <header className="space-y-2 border-b border-line pb-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="break-words font-display text-2xl font-normal tracking-tight text-ink sm:text-[1.75rem]">
              {session.name}
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
              <span>{sheetTypeLabel(session.sheetType)}</span>
              <span aria-hidden className="text-subtle">
                ·
              </span>
              <span className="num">
                {formatDateTime(session.updatedTime)}
              </span>
            </p>
          </div>
          <StatusBadge session={session} />
        </div>
      </header>

      <section
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
        aria-label="套卷指标"
      >
        <Metric
          label="分数 / 满分"
          value={scoreValue}
          note={
            !completed
              ? "未完成场次无报告分"
              : session.fullMark > 0
                ? "report score / full_mark"
                : "无满分，显示正确/卷面"
          }
        />
        <Metric
          label="全站百分位"
          value={rankPercent(session.paperRankPct)}
          note="paper_rank_pct"
        />
        <Metric
          label="试卷平均分"
          value={
            session.paperAvgScore === null
              ? "—"
              : formatScore(session.paperAvgScore, 1)
          }
          note="同卷全站平均"
        />
        <Metric
          label="难度"
          value={
            session.difficulty === null
              ? "—"
              : formatScore(session.difficulty, 1)
          }
          note="report difficulty"
        />
        <Metric
          label="完成度"
          value={formatPercent(session.completionRate, 1)}
          note={`${formatInt(session.answerCount)} / ${formatInt(session.questionCount)}`}
        />
        <Metric
          label="题量 / 正确"
          value={`${formatInt(session.questionCount)} 题`}
          note={`${formatInt(session.correctCount)} 对`}
        />
      </section>

      <Panel
        title="章节"
        description={
          completed
            ? session.fullMark > 0
              ? `${chapters.length} 章 · 得分用 accurate_score（章节和为报告总分）`
              : `${chapters.length} 章 · full_mark=0，报告未给章节分；顶部显示正确/卷面`
            : "未完成场次没有章节数据"
        }
        className="min-w-0"
        bodyClassName="p-0"
      >
        {!completed ? (
          <div className="p-4">
            <UnfinishedEmpty />
          </div>
        ) : chapters.length === 0 ? (
          <div className="p-4">
            <EmptyState compact title="暂无章节数据" />
          </div>
        ) : (
          <ChapterTable
            chapters={chapters}
            isExam={isExam}
            hasReportScore={session.fullMark > 0}
          />
        )}
      </Panel>

      <Panel
        title="逐题网格"
        description={
          completed
            ? `${answers.length} 格 · ${isExam ? "按题目 ID" : "按 question_index"}`
            : "未完成场次没有逐题明细"
        }
        className="min-w-0"
      >
        {!completed ? (
          <UnfinishedEmpty />
        ) : answers.length === 0 ? (
          <EmptyState
            compact
            title="暂无逐题明细"
            description="该场没有 answers 行；可能是报告缺失或未拉取明细。"
          />
        ) : (
          <AnswerGrid answers={answers} isExam={isExam} />
        )}
      </Panel>

      <Panel
        title="耗时分布"
        description="按单题耗时四档统计；仅智能练习有逐题耗时"
        className="min-w-0"
      >
        {!completed ? (
          <UnfinishedEmpty />
        ) : answers.every((answer) => !answer.timeSec || answer.timeSec <= 0) ? (
          <EmptyState
            compact
            title="该场无逐题耗时数据"
            description="真题/模考的逐题 time 恒为 0，已排除。"
          />
        ) : (
          <TimeHistogram answers={answers} />
        )}
      </Panel>
    </div>
  );
}

export default function SessionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <SessionDetailContent params={params} />;
}
