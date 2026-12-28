"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Calculator,
  ListChecks,
  RotateCcw,
  Timer,
} from "lucide-react";
import {
  INFINITE_DRILL_KINDS,
  INFINITE_DRILL_LABELS,
  INFINITE_DRILL_METHOD_CARDS,
  SUANSUAN_METHOD_CARDS,
  SUANSUAN_RUBRIC,
  SUANSUAN_ASSIGNMENT_COUNT,
  SUANSUAN_GRADING_NOTE,
  SUANSUAN_TYPES,
  SUANSUAN_TYPE_LABELS,
  buildInfiniteStats,
  buildSuansuanStats,
  combineSuansuanHomeStats,
  infiniteDrillHref,
  localDateKey,
  parseSuansuanConfig,
  suansuanAssignmentLabel,
  suansuanDrillHref,
  typeFromQuestionId,
  type InfiniteDrillKind,
  type SuansuanBankIndex,
  type SuansuanCohort,
  type SuansuanConfig,
  type SuansuanPracticeMode,
  type SuansuanType,
} from "@kg/suansuan";
import { Panel } from "@/components/panel";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";
import { PageHeader } from "@/components/ui/page-header";
import { Stat, StatRibbon } from "@/components/ui/stat";
import { formatSuansuanDuration } from "@/components/suansuan/duration";
import { InfiniteDrillPanel } from "@/components/suansuan/infinite-drill-panel";
import { MethodSheet } from "@/components/suansuan/method-sheet";
import {
  SuansuanSaveBadge,
  SuansuanStorageErrorBanner,
} from "@/components/suansuan/storage-status";
import { useInfiniteStorage } from "@/components/suansuan/use-infinite-storage";
import { useSuansuanStorage } from "@/components/suansuan/use-suansuan-storage";
import { cn } from "@/lib/cn";
import { EMPTY, formatDateTime, formatInt } from "@/lib/format";

export interface SuansuanLearningSummaryProp {
  totalRuns: number;
  totalQuestions: number;
  totalCorrect: number;
  last7dRuns: number;
  last7dQuestions: number;
  last7dCorrect: number;
  lastRunAt: number | null;
}

const EMPTY_LEARNING_SUMMARY: SuansuanLearningSummaryProp = {
  totalRuns: 0,
  totalQuestions: 0,
  totalCorrect: 0,
  last7dRuns: 0,
  last7dQuestions: 0,
  last7dCorrect: 0,
  lastRunAt: null,
};

/**
 * 速算练习首页（M20 SS3）
 *
 * 只接收题库索引（questionIds + 计数），不接收完整题库。
 * 所有个人数字来自 `buildSuansuanStats`（纯函数，now 注入），页面不重算口径。
 * 下一步直接读 `stats.nextAction` 的 kind/reason/href，不另写分支。
 */

export interface SuansuanHomeProps {
  index: SuansuanBankIndex | null;
  sourceLabel: string;
  generatedAt: string | null;
  error: string | null;
  learningSummary?: SuansuanLearningSummaryProp;
}

const selectClass =
  "min-h-10 w-full rounded-control border-2 border-line-strong bg-surface px-3 text-sm font-medium text-ink shadow-control focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60";
const labelClass = "text-2xs font-bold text-muted";

function createSeed(): string {
  return `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

function RubricTable() {
  return (
    <details className="mt-4 border-t border-line pt-4">
      <summary className="cursor-pointer select-none text-xs text-muted transition-colors hover:text-ink">
        查看评分标准（网页 vs 材料）
      </summary>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full border-collapse text-xs">
        <caption className="text-left text-2xs leading-5 text-muted">
          网页作答 = 材料建议时间（作业 PDF 第 2 页）+ 每题输入补偿（基础/除法
          5s、比较 1s、假设分配 10s）；小字为材料原值与补偿。只有分节题量一致时汇总才评级。
        </caption>
        <thead>
          <tr className="border-b border-line text-left text-2xs text-muted">
            <th scope="col" className="py-2 pr-2 font-medium">
              分节
            </th>
            <th scope="col" className="py-2 pr-2 text-right font-medium">
              题量
            </th>
            <th scope="col" className="py-2 pr-2 text-right font-medium">
              优秀（网页）
            </th>
            <th scope="col" className="py-2 text-right font-medium">
              及格（网页）
            </th>
          </tr>
        </thead>
        <tbody>
          {SUANSUAN_RUBRIC.map((row) => (
            <tr key={row.section} className="border-b border-line/60">
              <th scope="row" className="py-2 pr-2 text-left font-normal text-ink">
                {row.label}
              </th>
              <td className="py-2 pr-2 text-right num text-muted">
                {row.questionCount}
              </td>
              <td className="py-2 pr-2 text-right num text-muted">
                {formatSuansuanDuration(row.web.excellent.seconds * 1000)}
                <span className="block text-2xs">
                  材料 {formatSuansuanDuration(row.material.excellent.seconds * 1000)} +
                  {formatSuansuanDuration((row.web.excellent.seconds - row.material.excellent.seconds) * 1000)}
                </span>
                <span className="block text-2xs">错≤{row.web.excellent.maxWrong}</span>
              </td>
              <td className="py-2 text-right num text-muted">
                {formatSuansuanDuration(row.web.pass.seconds * 1000)}
                <span className="block text-2xs">
                  材料 {formatSuansuanDuration(row.material.pass.seconds * 1000)} +
                  {formatSuansuanDuration((row.web.pass.seconds - row.material.pass.seconds) * 1000)}
                </span>
                <span className="block text-2xs">错≤{row.web.pass.maxWrong}</span>
              </td>
            </tr>
          ))}
        </tbody>
        </table>
      </div>
    </details>
  );
}

export function SuansuanHome({
  index,
  sourceLabel,
  generatedAt,
  error,
  learningSummary = EMPTY_LEARNING_SUMMARY,
}: SuansuanHomeProps) {
  const router = useRouter();
  const storage = useSuansuanStorage();
  const infiniteStorage = useInfiniteStorage();
  const [now] = useState(() => Date.now());
  const [statsTab, setStatsTab] = useState<"bank" | "infinite">("bank");

  const [cohort, setCohort] = useState<SuansuanCohort>(61);
  const [assignment, setAssignment] = useState(1);
  const [assignmentPractice, setAssignmentPractice] =
    useState<SuansuanPracticeMode>("timed");

  const [type, setType] = useState<SuansuanType>("sum");
  const [typeCohort, setTypeCohort] = useState<SuansuanCohort | "mixed">(
    "mixed",
  );
  const [typeAssignment, setTypeAssignment] = useState<number | null>(null);
  const [typeCount, setTypeCount] = useState<10 | 20 | 50>(10);
  const [typePractice, setTypePractice] =
    useState<SuansuanPracticeMode>("practice");

  const go = useCallback(
    (config: SuansuanConfig) => {
      router.push(suansuanDrillHref(config));
    },
    [router],
  );

  if (index === null) {
    const missing = error?.includes("尚未生成") === true;
    return (
      <div className="space-y-5" data-suansuan-home data-suansuan-ready="false">
        <header className="space-y-2">
          <p className="text-2xs tracking-wide text-accent">速算练习</p>
          <h1 className="text-xl font-semibold tracking-tight">速算练习</h1>
          <p className="text-xs leading-5 text-muted">
            61/62期 · 本机记录 · 个人学习 · 非官方
          </p>
        </header>
        <ErrorState
          title={missing ? "题库尚未生成" : "题库读取失败"}
          message={
            missing
              ? "页面没有题库可读，因此不显示任何 KPI 或练习入口。先构建题库，再刷新本页。"
              : "题库文件存在但读取/校验失败，页面不显示任何 KPI。"
          }
          detail={error ?? undefined}
          retry={
            <div className="space-y-2">
              <p className="text-2xs text-muted">构建命令</p>
              <code className="block break-all rounded-control bg-surface-2 px-2.5 py-2 font-mono text-2xs leading-5 text-muted">
                npm run suansuan:build -- --source &quot;&lt;你的速算资料目录&gt;&quot;
              </code>
            </div>
          }
        />
      </div>
    );
  }

  const stats = storage.ready
    ? buildSuansuanStats(storage.value, index, now)
    : null;
  const infStats = infiniteStorage.ready
    ? buildInfiniteStats(infiniteStorage.value, now)
    : null;

  if (stats === null || infStats === null) {
    return (
      <div className="space-y-4" aria-busy="true" data-suansuan-home data-suansuan-ready="false">
        <Skeleton className="h-24 w-full" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, offset) => (
            <Skeleton key={offset} className="h-24 w-full" />
          ))}
        </div>
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  const matchedCount = index.keyedCount - index.excluded.length;
  const reviewIds = stats.nextAction.kind === "review" ? stats.nextAction.ids : [];
  const reviewTypeCounts = SUANSUAN_TYPES.map((item) => ({
    type: item,
    count: reviewIds.filter((id) => typeFromQuestionId(id) === item).length,
  })).filter((item) => item.count > 0);

  const typeAvailable = (() => {
    if (typeAssignment !== null && typeCohort !== "mixed") {
      const entry = index.byAssignment.find(
        (row) => row.cohort === typeCohort && row.assignment === typeAssignment,
      );
      return entry?.byType[type].questions ?? 0;
    }
    if (typeCohort === "mixed") return index.byType[type].questions;
    return index.byAssignment
      .filter((row) => row.cohort === typeCohort)
      .reduce((sum, row) => sum + row.byType[type].questions, 0);
  })();

  const staticAttemptDates = Object.values(storage.value.attempts).flatMap(
    (list) => list.map((item) => localDateKey(item.at)),
  );
  const combined = combineSuansuanHomeStats(
    stats,
    infStats,
    storage.value.sessions,
    infiniteStorage.value.sessions,
    now,
    staticAttemptDates,
  );
  const infWrongByKind: Partial<Record<InfiniteDrillKind, number>> = {};
  for (const kind of INFINITE_DRILL_KINDS) {
    infWrongByKind[kind] = infStats.byKind[kind].wrongCount;
  }
  const infWrongKindCounts = INFINITE_DRILL_KINDS.map((kind) => ({
    kind,
    count: infStats.byKind[kind].wrongCount,
  })).filter((item) => item.count > 0);

  const days = combined.last14Days;
  const maxDay = Math.max(1, ...days.map((day) => day.count));
  const total14 = days.reduce((sum, day) => sum + day.count, 0);
  const activeDays = days.filter((day) => day.count > 0).length;
  const recentSessions = combined.recentSessions;
  const selectedAssignment = index.byAssignment.find(
    (row) => row.cohort === cohort && row.assignment === assignment,
  );

  const shouldPromoteInfiniteReview =
    stats.nextAction.kind !== "review" && infStats.wrongCount > 0;

  const startNextAction = (): void => {
    if (shouldPromoteInfiniteReview) {
      router.push(infiniteDrillHref({ mode: "review", practiceMode: "practice" }));
      return;
    }
    const action = stats.nextAction;
    if (action.kind === "review") {
      router.push(action.href);
      return;
    }
    const parsed = parseSuansuanConfig(
      new URL(action.href, "http://127.0.0.1").searchParams,
    );
    if (!parsed.ok) {
      router.push(action.href);
      return;
    }
    go({ ...parsed.config, seed: createSeed() });
  };

  const nextActionLabel = shouldPromoteInfiniteReview
    ? "重练高频错题"
    : stats.nextAction.kind === "review"
      ? "开始错题重练"
      : stats.nextAction.kind === "continue"
        ? "继续上次练习"
        : "开始一组";

  return (
    <div className="space-y-8" data-suansuan-home data-suansuan-ready="true">
      <PageHeader
        eyebrow="学习 / 速算练习"
        title="速算练习"
        description={`61/62期 · ${formatInt(index.questionCount)} 题 · 本机记录 · 个人学习 · 非官方`}
        actions={
          <SuansuanSaveBadge
            state={storage.saveState}
            savedAt={storage.savedAt}
          />
        }
      />

      {storage.storageError !== null ? (
        <SuansuanStorageErrorBanner
          message={storage.storageError}
          exportJson={storage.exportJson}
          onRetry={storage.retrySave}
          onDismiss={storage.dismissError}
        />
      ) : null}

      <details className="riso-sheet px-5 py-3.5">
        <summary className="cursor-pointer select-none font-display text-sm font-bold text-ink">
          题库口径
          <span className="ml-2 font-sans text-2xs font-normal text-subtle">
            来源与统计范围
          </span>
        </summary>
        <div className="mt-4 border-t border-line pt-4">
          <p className="text-xs leading-5 text-muted">
            来源固定为四海速算提升训练营 61/62 期；练习记录在本机浏览器（localStorage）与本机 learning.db 双向同步，不上传云端。
          </p>
          <dl className="mt-3 grid gap-x-6 gap-y-2 text-xs sm:grid-cols-2">
          <div className="flex gap-2">
            <dt className="w-20 shrink-0 text-muted">题库来源</dt>
            <dd className="text-ink">{sourceLabel}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="w-20 shrink-0 text-muted">构建时间</dt>
            <dd className="num text-ink">
              {generatedAt === null
                ? EMPTY
                : formatDateTime(Date.parse(generatedAt))}
            </dd>
          </div>
          <div className="flex gap-2">
            <dt className="w-20 shrink-0 text-muted">题 / 作答</dt>
            <dd className="num text-ink">
              {formatInt(index.questionCount)} 题 /{" "}
              {formatInt(index.responseCount)} 作答
              <span className="ml-1 text-subtle">
                （假设分配每题 A、X 两个作答）
              </span>
            </dd>
          </div>
          <div className="flex gap-2">
            <dt className="w-20 shrink-0 text-muted">答案对照</dt>
            <dd className="num text-ink">
              {formatInt(index.keyedCount)} 题有答案 PDF
              <span className="ml-1 text-subtle">
                （matched {formatInt(matchedCount)} + excluded{" "}
                {formatInt(index.excluded.length)}）
              </span>
            </dd>
          </div>
          <div className="flex gap-2">
            <dt className="w-20 shrink-0 text-muted">公式计算</dt>
            <dd className="num text-ink">
              {formatInt(index.computedOnly.length)} 题
              <span className="ml-1 text-subtle">
                （62期作业十三缺答案 PDF，改用公式值）
              </span>
            </dd>
          </div>
          <div className="flex gap-2">
            <dt className="w-20 shrink-0 text-muted">按期</dt>
            <dd className="num text-ink">
              61期 {formatInt(index.byCohort["61"].questions)} 题 /{" "}
              {formatInt(index.byCohort["61"].responses)} 作答 · 62期{" "}
              {formatInt(index.byCohort["62"].questions)} 题 /{" "}
              {formatInt(index.byCohort["62"].responses)} 作答
            </dd>
          </div>
          </dl>
          <p className="mt-3 text-2xs leading-5 text-subtle">
            数字来自 bank index；excluded {index.excluded.length} 条已改用公式值判分，
            仍保留答案 PDF 页便于追溯。统计口径与粉笔错题不混算。
          </p>
        </div>
      </details>

      <Panel
        title="下一步"
        description="由本机记录与待重练状态推导，不预测分数。"
        actions={
          <button
            type="button"
            onClick={startNextAction}
            className="riso-pill inline-flex min-h-10 items-center gap-1.5 bg-riso-butter px-4 text-sm font-bold text-riso-ink hover:bg-riso-coral focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {nextActionLabel}
            <ArrowRight className="size-4" aria-hidden />
          </button>
        }
      >
        <p
          className="text-sm leading-6 text-ink"
          data-next-action-kind={
            shouldPromoteInfiniteReview ? "review" : stats.nextAction.kind
          }
          data-next-action-href={
            shouldPromoteInfiniteReview
              ? infiniteDrillHref({ mode: "review", practiceMode: "practice" })
              : stats.nextAction.href
          }
        >
          {shouldPromoteInfiniteReview
            ? `高频无限练待重练 ${formatInt(infStats.wrongCount)} 题（答对后自动移出）`
            : stats.nextAction.reason}
        </p>
        <p className="mt-1 text-2xs leading-5 text-subtle">
          {shouldPromoteInfiniteReview
            ? "点击立即进入高频速算错题重练，保留原题参数与步骤解析。"
            : stats.nextAction.kind === "review"
              ? "错题重练最多 50 题，最近错题优先；重练保持同一批题。"
              : stats.nextAction.kind === "continue"
                ? "继续上次配置时会换一个新种子，避免题目顺序完全相同。"
                : "从求和开始建立基线，或直接点下方「高频速算无限练」攻克化除为乘与 415。"}
        </p>
        {combined.totalAttempts === 0 ? (
          <EmptyState
            compact
            icon={<Calculator className="size-4" aria-hidden />}
            title="还没有练习记录"
            description="从一套或一个题型开始；记录只保存在本机。"
          />
        ) : null}
      </Panel>

      <StatRibbon label="速算关键指标" columns={4}>
        <div data-suansuan-kpi="today">
          <Stat
            label="今日已练"
            value={formatInt(combined.todayCount)}
            unit="次"
            note={
              infStats.todayCount > 0
                ? `静库 ${formatInt(stats.todayCount)} + 无限练 ${formatInt(infStats.todayCount)}`
                : "按作答次数 · 本地日切"
            }
          />
        </div>
        <div data-suansuan-kpi="accuracy">
          <Stat
            label="累计正确率"
            value={
              combined.accuracy === null
                ? EMPTY
                : (combined.accuracy * 100).toFixed(1)
            }
            unit={combined.accuracy === null ? undefined : "%"}
            note={
              infStats.totalAttempts > 0
                ? `静库 n=${formatInt(stats.totalAttempts)} + 无限练 n=${formatInt(infStats.totalAttempts)}`
                : `全部已作答 · n=${formatInt(combined.totalAttempts)}`
            }
          />
        </div>
        <div data-suansuan-kpi="wrong">
          <Stat
            label="待重练"
            value={formatInt(combined.wrongCount)}
            unit="题"
            note={
              infStats.wrongCount > 0
                ? `静库 ${formatInt(stats.wrongCount)} + 无限练 ${formatInt(infStats.wrongCount)}`
                : stats.unknownWrongCount > 0
                  ? `按最近一次作答 · 另有 ${formatInt(stats.unknownWrongCount)} 题不在当前题库`
                  : "按最近一次作答 · 当前题库内"
            }
          />
        </div>
        <div data-suansuan-kpi="streak">
          <Stat
            label="连续天数"
            value={formatInt(combined.streakDays)}
            unit="天"
            note="合并静库与无限练 · 从今天/昨天回溯"
          />
        </div>
      </StatRibbon>

      <p
        data-suansuan-grading-note="true"
        className="text-2xs leading-5 text-subtle"
      >
        {SUANSUAN_GRADING_NOTE}
      </p>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel
          title="整套计时"
          description="一整套 47 题 / 62 作答，按分节对照网页标准（材料 + 输入补偿）。"
          actions={
            <span className="text-2xs text-subtle">
              题量 {formatInt(selectedAssignment?.questions ?? 0)} · 作答{" "}
              {formatInt(selectedAssignment?.responses ?? 0)}
            </span>
          }
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="ss-assignment-cohort" className={labelClass}>
                期数
              </label>
              <select
                id="ss-assignment-cohort"
                value={String(cohort)}
                onChange={(event) =>
                  setCohort(event.target.value === "62" ? 62 : 61)
                }
                className={`mt-1 ${selectClass}`}
              >
                <option value="61">61期</option>
                <option value="62">62期</option>
              </select>
            </div>
            <div>
              <label htmlFor="ss-assignment-no" className={labelClass}>
                作业
              </label>
              <select
                id="ss-assignment-no"
                value={assignment}
                onChange={(event) => setAssignment(Number(event.target.value))}
                className={`mt-1 ${selectClass}`}
              >
                {Array.from({ length: 14 }, (_, offset) => offset + 1).map(
                  (value) => (
                    <option key={value} value={value}>
                      {suansuanAssignmentLabel(value)}
                    </option>
                  ),
                )}
              </select>
            </div>
            <div>
              <label htmlFor="ss-assignment-mode" className={labelClass}>
                模式
              </label>
              <select
                id="ss-assignment-mode"
                value={assignmentPractice}
                onChange={(event) =>
                  setAssignmentPractice(
                    event.target.value === "practice" ? "practice" : "timed",
                  )
                }
                className={`mt-1 ${selectClass}`}
              >
                <option value="timed">计时</option>
                <option value="practice">练习</option>
              </select>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              go({
                mode: "assignment",
                practiceMode: assignmentPractice,
                cohort,
                assignment,
                type: null,
                count: SUANSUAN_ASSIGNMENT_COUNT,
                seed: createSeed(),
                ids: [],
              })
            }
            className="riso-pill mt-3 inline-flex min-h-10 items-center gap-1.5 bg-riso-butter px-4 text-sm font-bold text-riso-ink hover:bg-riso-coral focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <Timer className="size-4" aria-hidden />
            开始整套
          </button>
          {selectedAssignment !== undefined &&
          selectedAssignment.computedOnly > 0 ? (
            <p className="mt-2 rounded-control border border-line bg-surface-2 px-2.5 py-2 text-2xs leading-5 text-muted">
              该套答案 PDF 缺失，{selectedAssignment.computedOnly}{" "}
              题答案由公式计算；判分用公式精确值。
            </p>
          ) : null}
          <RubricTable />
        </Panel>

        <Panel
          title="单题型专项"
          description="只练一类题；题量不等于分节题量时，汇总不评级。"
          actions={
            <span className="text-2xs text-subtle">
              可选题量 {formatInt(typeAvailable)} 题
            </span>
          }
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="ss-type-type" className={labelClass}>
                题型
              </label>
              <select
                id="ss-type-type"
                value={type}
                onChange={(event) => {
                  const next = SUANSUAN_TYPES.find(
                    (item) => item === event.target.value,
                  );
                  if (next !== undefined) setType(next);
                }}
                className={`mt-1 ${selectClass}`}
              >
                {SUANSUAN_TYPES.map((item) => (
                  <option key={item} value={item}>
                    {SUANSUAN_TYPE_LABELS[item]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ss-type-cohort" className={labelClass}>
                期数
              </label>
              <select
                id="ss-type-cohort"
                value={String(typeCohort)}
                onChange={(event) => {
                  const value: SuansuanCohort | "mixed" =
                    event.target.value === "61"
                      ? 61
                      : event.target.value === "62"
                        ? 62
                        : "mixed";
                  setTypeCohort(value);
                  if (value === "mixed") setTypeAssignment(null);
                }}
                className={`mt-1 ${selectClass}`}
              >
                <option value="mixed">混合</option>
                <option value="61">61期</option>
                <option value="62">62期</option>
              </select>
            </div>
            <div>
              <label htmlFor="ss-type-assignment" className={labelClass}>
                作业范围
              </label>
              <select
                id="ss-type-assignment"
                value={typeAssignment === null ? "any" : String(typeAssignment)}
                disabled={typeCohort === "mixed"}
                onChange={(event) =>
                  setTypeAssignment(
                    event.target.value === "any"
                      ? null
                      : Number(event.target.value),
                  )
                }
                className={`mt-1 ${selectClass}`}
              >
                <option value="any">不限</option>
                {Array.from({ length: 14 }, (_, offset) => offset + 1).map(
                  (value) => (
                    <option key={value} value={value}>
                      {suansuanAssignmentLabel(value)}
                    </option>
                  ),
                )}
              </select>
              {typeCohort === "mixed" ? (
                <p className="mt-1 text-2xs leading-4 text-subtle">
                  混合期数时无法指定作业：同一作业号在 61/62 期是不同题目。
                </p>
              ) : null}
            </div>
            <div>
              <label htmlFor="ss-type-count" className={labelClass}>
                题量
              </label>
              <select
                id="ss-type-count"
                value={String(typeCount)}
                onChange={(event) =>
                  setTypeCount(
                    event.target.value === "20"
                      ? 20
                      : event.target.value === "50"
                        ? 50
                        : 10,
                  )
                }
                className={`mt-1 ${selectClass}`}
              >
                <option value="10">10 题</option>
                <option value="20">20 题</option>
                <option value="50">全部（上限 50 题）</option>
              </select>
            </div>
            <div>
              <label htmlFor="ss-type-mode" className={labelClass}>
                模式
              </label>
              <select
                id="ss-type-mode"
                value={typePractice}
                onChange={(event) =>
                  setTypePractice(
                    event.target.value === "timed" ? "timed" : "practice",
                  )
                }
                className={`mt-1 ${selectClass}`}
              >
                <option value="practice">练习</option>
                <option value="timed">计时</option>
              </select>
            </div>
            <div className="flex items-end">
              <button
                type="button"
                disabled={typeAvailable === 0}
                onClick={() =>
                  go({
                    mode: "type",
                    practiceMode: typePractice,
                    cohort: typeCohort,
                    assignment: typeCohort === "mixed" ? null : typeAssignment,
                    type,
                    count: typeCount,
                    seed: createSeed(),
                    ids: [],
                  })
                }
                className="riso-pill inline-flex min-h-10 w-full items-center justify-center gap-1.5 bg-riso-butter px-4 text-sm font-bold text-riso-ink hover:bg-riso-coral focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-subtle disabled:opacity-55"
              >
                <ListChecks className="size-4" aria-hidden />
                开始专项
              </button>
            </div>
          </div>
          <p className="mt-2 text-2xs leading-5 text-subtle">
            可选题量 {formatInt(typeAvailable)} 题；本次最多取{" "}
            {formatInt(Math.min(typeCount, typeAvailable))} 题（「全部」映射
            count=50）。
          </p>
        </Panel>
      </div>

      <Panel
        title="错题重练"
        description="分别重练四海静库错题与高频无限练错题；答对后自动移出待重练。"
        actions={
          <span className="text-2xs num text-subtle">
            共 {formatInt(reviewIds.length + infStats.wrongCount)} 题可重练
          </span>
        }
      >
        <div className="space-y-3">
          {reviewIds.length === 0 && infStats.wrongCount === 0 ? (
            <EmptyState
              compact
              title="暂无待重练"
              description="先完成一组练习；答错的四海题或高频无限练题会出现在这里。"
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-surface-2 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-ink">
                    四海题库（<span className="num">{formatInt(reviewIds.length)}</span>）
                  </p>
                  <p className="mt-0.5 text-2xs text-muted">
                    {reviewIds.length > 0
                      ? reviewTypeCounts
                          .map(
                            (item) =>
                              `${SUANSUAN_TYPE_LABELS[item.type]} ${item.count}`,
                          )
                          .join(" · ")
                      : "暂无待重练"}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={reviewIds.length === 0}
                  onClick={() =>
                    go({
                      mode: "review",
                      practiceMode: storage.value.settings.practiceMode,
                      cohort: "mixed",
                      assignment: null,
                      type: null,
                      count: reviewIds.length,
                      seed: createSeed(),
                      ids: reviewIds,
                    })
                  }
                  className="riso-pill inline-flex min-h-9 items-center gap-1 bg-riso-butter px-3 text-xs font-bold text-riso-ink hover:bg-riso-coral focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:bg-surface disabled:text-subtle disabled:opacity-55"
                >
                  <RotateCcw className="size-3.5" aria-hidden />
                  重练
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-surface-2 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-ink">
                    高频无限练（<span className="num">{formatInt(infStats.wrongCount)}</span>）
                  </p>
                  <p className="mt-0.5 text-2xs text-muted">
                    {infStats.wrongCount > 0
                      ? infWrongKindCounts
                          .map(
                            (item) =>
                              `${INFINITE_DRILL_LABELS[item.kind]} ${item.count}`,
                          )
                          .join(" · ")
                      : "暂无待重练"}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={infStats.wrongCount === 0}
                  onClick={() =>
                    router.push(
                      infiniteDrillHref({
                        mode: "review",
                        practiceMode: "practice",
                      }),
                    )
                  }
                  className="riso-pill inline-flex min-h-9 items-center gap-1 bg-riso-butter px-3 text-xs font-bold text-riso-ink hover:bg-riso-coral focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:bg-surface disabled:text-subtle disabled:opacity-55"
                >
                  <RotateCcw className="size-3.5" aria-hidden />
                  重练
                </button>
              </div>
            </div>
          )}
          {stats.unknownWrongCount > 0 ? (
            <p className="text-2xs leading-5 text-negative">
              题库已更新，{formatInt(stats.unknownWrongCount)} 道四海题不可用。
            </p>
          ) : null}
        </div>
      </Panel>

      <Panel
        title="资料分析高频速算无限练"
        description="覆盖化除为乘、415 份数法、选招+计算、百化分、截位直除、间隔/混合增长率、两期比重差、平均数增长率；进入沉浸专练页，支持暂停、草稿与错题重练。"
        actions={
          <span
            data-suansuan-learning-summary="true"
            className="text-2xs num text-subtle"
          >
            {learningSummary.totalRuns > 0
              ? `learning.db 累计 ${formatInt(learningSummary.totalRuns)} 组 · ${formatInt(learningSummary.totalQuestions)} 题`
              : "learning.db 尚无记录"}
          </span>
        }
      >
        {learningSummary.totalRuns > 0 ? (
          <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-control border border-line bg-surface-2 px-3 py-2 text-2xs text-muted">
            <span className="num">
              累计入库{" "}
              <strong className="font-semibold text-ink">
                {formatInt(learningSummary.totalRuns)}
              </strong>{" "}
              组 ·{" "}
              <strong className="font-semibold text-ink">
                {formatInt(learningSummary.totalQuestions)}
              </strong>{" "}
              题（正确率{" "}
              <strong className="font-semibold text-ink">
                {learningSummary.totalQuestions > 0
                  ? `${((learningSummary.totalCorrect / learningSummary.totalQuestions) * 100).toFixed(1)}%`
                  : EMPTY}
              </strong>
              ）
            </span>
            <span className="num">
              近 7 天 {formatInt(learningSummary.last7dRuns)} 组 /{" "}
              {formatInt(learningSummary.last7dQuestions)} 题
            </span>
            {learningSummary.lastRunAt !== null ? (
              <span className="num text-subtle">
                最近同步 {formatDateTime(learningSummary.lastRunAt)}
              </span>
            ) : null}
          </div>
        ) : null}
        <InfiniteDrillPanel wrongByKind={infWrongByKind} />
      </Panel>

      <Panel
        title="分题型统计"
        description="按作答次数统计；中位用时只取有效作答（elapsedMs>0）。"
        actions={
          <div className="flex items-center gap-1 rounded-control border border-line bg-surface-2 p-0.5 text-2xs">
            <button
              type="button"
              onClick={() => setStatsTab("bank")}
              aria-pressed={statsTab === "bank"}
              className={cn(
                "rounded-control px-2.5 py-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                statsTab === "bank"
                  ? "bg-surface font-semibold text-ink"
                  : "text-muted hover:text-ink",
              )}
            >
              四海 6 类
            </button>
            <button
              type="button"
              onClick={() => setStatsTab("infinite")}
              aria-pressed={statsTab === "infinite"}
              className={cn(
                "rounded-control px-2.5 py-1 num transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                statsTab === "infinite"
                  ? "bg-surface font-semibold text-ink"
                  : "text-muted hover:text-ink",
              )}
            >
              高频 9 类（{formatInt(infStats.totalAttempts)}）
            </button>
          </div>
        }
        bodyClassName="p-0"
      >
        <div className="overflow-x-auto">
          {statsTab === "bank" ? (
            <table className="w-full min-w-[560px] border-collapse text-xs">
              <caption className="border-b border-line px-4 py-2 text-left text-2xs leading-5 text-muted">
                四海静库 n={formatInt(stats.totalAttempts)}（全部已作答）；待重练按最近一次作答判定。
              </caption>
              <thead>
                <tr className="border-b border-line text-left text-2xs text-muted">
                  <th scope="col" className="px-4 py-2 font-medium">
                    题型
                  </th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">
                    作答 n
                  </th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">
                    正确率
                  </th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">
                    中位用时
                  </th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">
                    待重练
                  </th>
                </tr>
              </thead>
              <tbody>
                {SUANSUAN_TYPES.map((item) => {
                  const row = stats.byType[item];
                  return (
                    <tr key={item} className="border-b border-line/60">
                      <th
                        scope="row"
                        className="px-4 py-2 text-left font-normal text-ink"
                      >
                        {SUANSUAN_TYPE_LABELS[item]}
                      </th>
                      <td className="px-4 py-2 text-right num text-muted">
                        {formatInt(row.attempts)}
                      </td>
                      <td className="px-4 py-2 text-right num text-ink">
                        {row.accuracy === null
                          ? EMPTY
                          : `${(row.accuracy * 100).toFixed(1)}%`}
                        <span className="ml-1 text-2xs text-subtle">
                          n={formatInt(row.attempts)}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-right num text-muted">
                        {row.medianElapsedMs === null
                          ? EMPTY
                          : formatSuansuanDuration(row.medianElapsedMs)}
                      </td>
                      <td className="px-4 py-2 text-right num text-muted">
                        {formatInt(row.wrongCount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <table className="w-full min-w-[600px] border-collapse text-xs">
              <caption className="border-b border-line px-4 py-2 text-left text-2xs leading-5 text-muted">
                高频速算无限练 n={formatInt(infStats.totalAttempts)}；答对错题后自动移出待重练。
              </caption>
              <thead>
                <tr className="border-b border-line text-left text-2xs text-muted">
                  <th scope="col" className="px-4 py-2 font-medium">
                    题型
                  </th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">
                    作答 n
                  </th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">
                    正确率
                  </th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">
                    中位用时
                  </th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">
                    待重练
                  </th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody>
                {INFINITE_DRILL_KINDS.map((kind) => {
                  const row = infStats.byKind[kind];
                  return (
                    <tr key={kind} className="border-b border-line/60">
                      <th
                        scope="row"
                        className="px-4 py-2 text-left font-normal text-ink"
                      >
                        {INFINITE_DRILL_LABELS[kind]}
                      </th>
                      <td className="px-4 py-2 text-right num text-muted">
                        {formatInt(row.attempts)}
                      </td>
                      <td className="px-4 py-2 text-right num text-ink">
                        {row.accuracy === null
                          ? EMPTY
                          : `${(row.accuracy * 100).toFixed(1)}%`}
                        <span className="ml-1 text-2xs text-subtle">
                          n={formatInt(row.attempts)}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-right num text-muted">
                        {row.medianElapsedMs === null
                          ? EMPTY
                          : formatSuansuanDuration(row.medianElapsedMs)}
                      </td>
                      <td className="px-4 py-2 text-right num text-muted">
                        {formatInt(row.wrongCount)}
                      </td>
                      <td className="px-4 py-2 text-right">
                        <Link
                          href={infiniteDrillHref({
                            mode: "practice",
                            kind,
                            count: 10,
                            practiceMode: "practice",
                            seed: "random",
                          })}
                          className="text-2xs font-medium text-accent hover:underline"
                        >
                          去练 →
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </Panel>

      <Panel
        title="近 14 天活跃"
        description={`共 ${formatInt(total14)} 次作答，${activeDays} 天有练习；本地日切。`}
      >
        {total14 === 0 ? (
          <EmptyState
            compact
            title="近 14 天还没有作答"
            description="完成任意一组练习后，这里会按本地日显示作答次数。"
          />
        ) : (
          <>
            <div
              role="group"
              aria-label={`近 14 天活跃：共 ${total14} 次作答，${activeDays} 天有练习`}
              className="rounded-card border-2 border-line-strong bg-surface-2 px-3 pb-2 pt-3"
            >
              <ul className="flex h-20 items-end gap-1.5">
                {days.map((day) => {
                  const height =
                    day.count === 0
                      ? 2
                      : Math.max(6, Math.round((day.count / maxDay) * 72));
                  return (
                    <li
                      key={day.date}
                      className="flex min-w-0 flex-1 flex-col items-center justify-end"
                      aria-label={`${day.date}：${day.count} 次作答`}
                      title={`${day.date}：${day.count} 次`}
                    >
                      <span
                        aria-hidden
                        className={`block w-full rounded-t ${day.count === 0 ? "bg-line" : "border border-line-strong bg-riso-coral"}`}
                        style={{ height }}
                      />
                    </li>
                  );
                })}
              </ul>
              <div className="mt-1 flex justify-between text-2xs num text-subtle">
                <span>{days[0]?.date ?? EMPTY}</span>
                <span>{days[days.length - 1]?.date ?? EMPTY}</span>
              </div>
            </div>
            <p className="mt-2 text-2xs leading-5 text-subtle">
              今日 {formatInt(combined.todayCount)} 次；条高按 14 天内最大值归一（含静库与无限练）。
            </p>
          </>
        )}
      </Panel>

      <Panel
        title="最近 5 组"
        description="只记录已完成的整组；中途退出不写 session。"
        bodyClassName="p-0"
      >
        {recentSessions.length === 0 ? (
          <div className="px-4 py-6">
            <EmptyState
              compact
              title="还没有整组记录"
              description="完成一套或一个专项后，这里会显示时间、模式、题量与正确数。"
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-xs">
              <caption className="sr-only">
                最近 5 次整组练习：时间、模式、题量、正确数与有效用时
              </caption>
              <thead>
                <tr className="border-b border-line text-left text-2xs text-muted">
                  <th scope="col" className="px-4 py-2 font-medium">
                    时间
                  </th>
                  <th scope="col" className="px-4 py-2 font-medium">
                    模式
                  </th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">
                    题量
                  </th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">
                    正确
                  </th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">
                    用时
                  </th>
                </tr>
              </thead>
              <tbody>
                {recentSessions.map((item) => (
                  <tr key={item.id} className="border-b border-line/60">
                    <td className="px-4 py-2 num text-muted">
                      {formatDateTime(item.at)}
                    </td>
                    <td className="px-4 py-2 text-ink">
                      {item.modeLabel}
                    </td>
                    <td className="px-4 py-2 text-right num text-muted">
                      {formatInt(item.itemCount)}
                    </td>
                    <td className="px-4 py-2 text-right num text-ink">
                      {formatInt(item.correctCount)}/
                      {formatInt(item.answeredCount)}
                      <span className="ml-1 text-2xs text-subtle">
                        n={formatInt(item.answeredCount)}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-right num text-muted">
                      {formatSuansuanDuration(item.activeMs)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel
        title="方法速查"
        description="四海 6 类题型 + 资料分析高频 8 类速算要点与示例；展开查看。"
        bodyClassName="p-3"
      >
        <p className="mb-2 text-2xs font-medium text-muted">
          四海题库基础 6 类
        </p>
        <MethodSheet cards={SUANSUAN_METHOD_CARDS} />
        <p className="mb-2 mt-4 border-t border-line pt-4 text-2xs font-medium text-muted">
          资料分析高频速算 8 类（含直达专练与教程回链）
        </p>
        <div className="grid gap-2 md:grid-cols-2">
          {INFINITE_DRILL_METHOD_CARDS.map((card) => (
            <details
              key={card.kind}
              className="group rounded-control border border-line bg-surface-2 px-3 py-2 open:border-accent/40"
            >
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium text-ink">
                <span>{card.title}</span>
                <span className="text-xs text-subtle">
                  {card.steps.length} 条要点
                </span>
              </summary>
              <p className="mt-1 text-xs leading-5 text-muted">
                何时用：{card.whenToUse}
              </p>
              <ol className="mt-2 space-y-1 pl-4 text-xs leading-5 text-ink">
                {card.steps.map((step) => (
                  <li key={step} className="list-decimal">
                    {step}
                  </li>
                ))}
              </ol>
              <div className="mt-2 rounded-control border border-line bg-surface px-2.5 py-2 text-xs leading-5">
                <p className="text-2xs tracking-wide text-accent">示例</p>
                <p className="mt-0.5 font-mono num text-ink">
                  {card.example.prompt} → {card.example.answer}
                </p>
                <p className="mt-1 text-muted">{card.example.note}</p>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-2xs">
                <span className="text-subtle">来源：{card.source}</span>
                <div className="flex items-center gap-3">
                  <Link
                    href={card.drillHref}
                    className="font-medium text-accent hover:underline"
                  >
                    直接开练 →
                  </Link>
                  <Link
                    href={card.tutorialHref}
                    className="text-muted hover:text-ink"
                  >
                    回教程 →
                  </Link>
                </div>
              </div>
            </details>
          ))}
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-2xs leading-5 text-subtle">
          <BookOpen className="size-3.5" aria-hidden />
          内容按讲义与笔记改写，未核实的规则不写具体步骤。
        </p>
      </Panel>

      <p className="text-2xs leading-5 text-subtle">
        练习记录保存在本机浏览器（kg:suansuan:v1）并同步至本机 learning.db（suansuan_state / suansuan_runs）；建议单标签练习，避免多标签互相覆盖。
        本题库来自第三方训练营材料，仅作个人学习，不对外分发。
      </p>

      <div className="flex flex-wrap items-center gap-3 text-2xs text-subtle">
        <Link href="/tutorials/ziliaofenxi" className="tap-control inline-flex items-center hover:text-ink">
          资料分析教程
        </Link>
        <Link href="/tutorials/shuliang" className="tap-control inline-flex items-center hover:text-ink">
          数量关系教程
        </Link>
        <Link
          href="/tutorials/ziliaofenxi/zlx-c2-p4"
          className="tap-control inline-flex items-center hover:text-ink"
        >
          2.4 化除为乘·假设分配·415
        </Link>
        <Link
          href="/tutorials/ziliaofenxi/zlx-c2-p2"
          className="tap-control inline-flex items-center hover:text-ink"
        >
          2.2 小分互换·乘法拆分
        </Link>
        <Link
          href="/tutorials/ziliaofenxi/zlx-c2-p3"
          className="tap-control inline-flex items-center hover:text-ink"
        >
          2.3 除法拆分·放缩与误差
        </Link>
        <Link href="/tutorials" className="tap-control inline-flex items-center hover:text-ink">
          返回教程列表
        </Link>
      </div>
    </div>
  );
}
