"use client";

import Link from "next/link";
import type { MutableRefObject } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Eye,
  EyeOff,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Rows2,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import type { ShenlunPaperSessionRecord } from "@kg/db";
import type { ShenlunUnifiedQuestionProjection } from "@/lib/shenlun2-types";
import { cn } from "@/lib/cn";
import { WorkspaceTimer } from "./workspace-timer";
import type { ExamPauseState } from "./workspace-helpers";

export function WorkspaceHeader({
  question,
  backHref,
  backLabel,
  inExamMode,
  stage,
  attemptsCount,
  peekReference,
  tabletStacked,
  zenSidebarExpanded,
  activePaperSession,
  initialTimerElapsedSec,
  timerResetToken,
  isExamPaused,
  examPause,
  singleBudgetMin,
  initialTargetMin,
  essaySwitchRemainingSec,
  essayBudgetMin,
  examDurationMin,
  examEssayPacingWarn,
  examNearExpiry,
  finishingExam,
  confirmAbandonExam,
  livePaperStages,
  pacingByQuestionId,
  elapsedSecRef,
  buildQuestionHref,
  onOpenMobileNav,
  onToggleZenSidebar,
  onToggleTabletStacked,
  onTogglePeekReference,
  onChangeStage,
  onWarnEssayPacing,
  onWarn15Min,
  onExpired,
  onPauseExam,
  onSetConfirmAbandonExam,
  onAbandonExam,
  onOpenFinishConfirm,
}: {
  question: ShenlunUnifiedQuestionProjection;
  backHref: string;
  backLabel: string;
  inExamMode: boolean;
  stage: "write" | "review";
  attemptsCount: number;
  peekReference: boolean;
  tabletStacked: boolean;
  zenSidebarExpanded: boolean;
  activePaperSession: ShenlunPaperSessionRecord | null;
  initialTimerElapsedSec: number;
  timerResetToken: number;
  isExamPaused: boolean;
  examPause: ExamPauseState;
  singleBudgetMin: number;
  initialTargetMin: number | null;
  essaySwitchRemainingSec: number;
  essayBudgetMin: number;
  examDurationMin: number;
  examEssayPacingWarn: boolean;
  examNearExpiry: boolean;
  finishingExam: boolean;
  confirmAbandonExam: boolean;
  livePaperStages: Readonly<Record<string, "submitted" | "draft" | "none">>;
  pacingByQuestionId: ReadonlyMap<string, { budgetMin: number }>;
  elapsedSecRef: MutableRefObject<number>;
  buildQuestionHref: (targetQuestionId: string) => string;
  onOpenMobileNav: () => void;
  onToggleZenSidebar: () => void;
  onToggleTabletStacked: () => void;
  onTogglePeekReference: () => void;
  onChangeStage: (stage: "write" | "review") => void;
  onWarnEssayPacing: (warn: boolean) => void;
  onWarn15Min: (near: boolean) => void;
  onExpired: () => void;
  onPauseExam: () => void;
  onSetConfirmAbandonExam: (open: boolean) => void;
  onAbandonExam: () => void;
  onOpenFinishConfirm: () => void;
}) {
  const matchedLesson = question.matchedLesson ?? null;

  return (
    <>
      <header className="flex min-h-[54px] flex-col gap-1.5 border-b border-line-sheet bg-canvas px-3 py-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-2 lg:px-4">
        <div className="flex w-full min-w-0 items-center gap-1.5 sm:w-auto sm:min-w-[200px] sm:flex-1 sm:gap-2">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="打开主导航"
            title="主导航"
            className="riso-tool tap-expand inline-flex size-10 shrink-0 items-center justify-center text-ink hover:bg-riso-butter hover:text-riso-ink sm:size-8 lg:hidden"
          >
            <Menu className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            data-shenlun-zen-sidebar-toggle
            onClick={onToggleZenSidebar}
            aria-expanded={zenSidebarExpanded}
            aria-label={zenSidebarExpanded ? "收起全局导航侧栏" : "展开全局导航侧栏"}
            title={
              zenSidebarExpanded
                ? "收起全局导航侧栏（快捷键 [）"
                : "展开全局导航侧栏（快捷键 [）"
            }
            className="riso-tool tap-expand hidden size-8 shrink-0 items-center justify-center text-ink hover:bg-riso-butter hover:text-riso-ink lg:inline-flex"
          >
            {zenSidebarExpanded ? (
              <PanelLeftClose className="size-4" aria-hidden />
            ) : (
              <PanelLeftOpen className="size-4" aria-hidden />
            )}
          </button>
          <Link
            href={backHref}
            aria-label={backLabel}
            className="riso-tool tap-expand inline-flex h-10 min-w-10 shrink-0 items-center justify-center gap-1 px-2 text-xs font-medium text-ink hover:bg-riso-mint hover:text-riso-ink sm:h-8 sm:min-w-0"
          >
            <ArrowLeft className="size-3.5 shrink-0" aria-hidden />
            <span className="hidden sm:inline">{backLabel}</span>
          </Link>
          <div className="min-w-0 flex-1">
            <h1
              title={`${question.year} ${question.provinceLabel} · 第 ${question.ordinal} 题 · ${question.isShortReview ? "新闻短评" : question.questionType}`}
              className="truncate font-display text-sm font-bold text-ink"
            >
              {question.year} {question.provinceLabel} · Q{question.ordinal} ·{" "}
              {question.isShortReview ? "新闻短评" : question.questionType}
            </h1>
          </div>
        </div>

        <div className="flex w-full min-w-0 flex-wrap items-center justify-between gap-1.5 border-t border-line/60 pt-1.5 text-2xs sm:w-auto sm:max-w-full sm:justify-end sm:border-t-0 sm:pt-0">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            {!inExamMode && matchedLesson ? (
              <Link
                href={`/shenlun/learn/${matchedLesson.slug}`}
                title={`回看本题型方法课：${matchedLesson.title}`}
                className="riso-tool tap-compact hidden h-8 items-center gap-1 px-2.5 text-2xs font-medium text-ink hover:bg-riso-butter hover:text-riso-ink xl:inline-flex"
              >
                <BookOpen className="size-3.5" aria-hidden />
                本题型方法课
              </Link>
            ) : null}

            <button
              type="button"
              onClick={onToggleTabletStacked}
              aria-pressed={tabletStacked}
              title={
                tabletStacked
                  ? "切回单栏切换"
                  : "开启平板上下分屏（边看材料边作答）"
              }
              className={cn(
                "riso-tool tap-compact hidden h-8 items-center gap-1 px-2.5 text-2xs font-medium md:inline-flex lg:hidden",
                tabletStacked && "border-line-strong bg-riso-butter text-riso-ink",
              )}
            >
              <Rows2 className="size-3.5" aria-hidden />
              {tabletStacked ? "上下分屏" : "单栏"}
            </button>

            <WorkspaceTimer
              initialElapsedSec={initialTimerElapsedSec}
              running={stage === "write" && !isExamPaused}
              resetToken={timerResetToken}
              inExamMode={inExamMode}
              activePaperSession={activePaperSession}
              pausedTotalSec={examPause.pausedTotalSec}
              pausedAt={examPause.pausedAt}
              singleBudgetMin={singleBudgetMin}
              defaultSingleCountdown={initialTargetMin !== null}
              essaySwitchThresholdSec={essaySwitchRemainingSec}
              elapsedSecRef={elapsedSecRef}
              onWarnEssayPacing={onWarnEssayPacing}
              onWarn15Min={onWarn15Min}
              onExpired={onExpired}
            />

            {inExamMode && (
              <>
                <button
                  type="button"
                  data-shenlun-exam-pause-btn
                  onClick={onPauseExam}
                  className="tap-compact inline-flex min-h-10 items-center gap-1 rounded-control border border-line bg-surface px-2.5 py-1 text-muted hover:border-line-strong hover:text-ink sm:min-h-0"
                >
                  <Pause className="size-3" aria-hidden />
                  临时暂停
                </button>
                {confirmAbandonExam ? (
                  <div className="inline-flex items-center gap-1 rounded-control border border-negative/40 bg-negative/10 px-2 py-0.5">
                    <span className="text-negative">确认放弃整卷模考？</span>
                    <button
                      type="button"
                      onClick={onAbandonExam}
                      className="tap-compact rounded-control bg-negative px-1.5 py-0.5 text-accent-ink"
                    >
                      确认放弃
                    </button>
                    <button
                      type="button"
                      onClick={() => onSetConfirmAbandonExam(false)}
                      className="tap-compact px-1 text-muted hover:text-ink"
                    >
                      取消
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSetConfirmAbandonExam(true)}
                    className="tap-compact inline-flex min-h-10 items-center rounded-control border border-line bg-surface px-2.5 py-1 text-muted hover:border-negative/40 hover:text-negative sm:min-h-0"
                  >
                    放弃模考
                  </button>
                )}
                <button
                  type="button"
                  data-shenlun-exam-finish-btn
                  disabled={finishingExam}
                  onClick={onOpenFinishConfirm}
                  className="riso-pill tap-compact inline-flex h-10 items-center bg-riso-butter px-2.5 font-bold text-riso-ink hover:bg-riso-coral disabled:opacity-50 sm:h-8"
                >
                  {finishingExam ? "交卷保存中…" : "交卷并解锁全部复盘"}
                </button>
              </>
            )}

            {!inExamMode && attemptsCount === 0 && (
              <button
                type="button"
                data-shenlun-peek-reference
                onClick={onTogglePeekReference}
                className={cn(
                  "riso-tool tap-expand inline-flex h-10 items-center gap-1 px-2.5 font-medium sm:h-8",
                  peekReference
                    ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                    : "text-muted hover:text-ink",
                )}
              >
                {peekReference ? (
                  <>
                    <EyeOff className="size-3.5" aria-hidden />
                    返回作答
                  </>
                ) : (
                  <>
                    <Eye className="size-3.5" aria-hidden />
                    仅看解析
                  </>
                )}
              </button>
            )}
            {!inExamMode && attemptsCount > 0 && (
              <div className="inline-flex rounded-full border-[1.5px] border-line-sheet bg-surface-2 p-0.5">
                <button
                  type="button"
                  onClick={() => onChangeStage("write")}
                  className={cn(
                    "tap-expand inline-flex h-9 items-center rounded-full px-2.5 font-medium sm:h-7",
                    stage === "write"
                      ? "bg-riso-butter font-bold text-riso-ink"
                      : "text-muted hover:text-ink",
                  )}
                >
                  写作
                </button>
                <button
                  type="button"
                  onClick={() => onChangeStage("review")}
                  className={cn(
                    "tap-expand inline-flex h-9 items-center rounded-full px-2.5 font-medium sm:h-7",
                    stage === "review"
                      ? "bg-riso-butter font-bold text-riso-ink"
                      : "text-muted hover:text-ink",
                  )}
                >
                  对照复盘 ({attemptsCount})
                </button>
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <div className="inline-flex items-center gap-1">
              {question.neighbors.previousQuestionId ? (
                <Link
                  href={buildQuestionHref(question.neighbors.previousQuestionId)}
                  aria-label="上一题"
                  className="riso-tool tap-expand inline-flex size-9 items-center justify-center text-muted hover:text-ink sm:size-7"
                  title="上一题"
                >
                  <ChevronLeft className="size-3.5" aria-hidden />
                </Link>
              ) : null}
              <span className="px-1 text-subtle num">
                {question.neighbors.index}/{question.neighbors.total}
              </span>
              {question.neighbors.nextQuestionId ? (
                <Link
                  href={buildQuestionHref(question.neighbors.nextQuestionId)}
                  aria-label="下一题"
                  className="riso-tool tap-expand inline-flex size-9 items-center justify-center text-muted hover:text-ink sm:size-7"
                  title="下一题"
                >
                  <ChevronRight className="size-3.5" aria-hidden />
                </Link>
              ) : null}
            </div>

            <ThemeToggle />
          </div>
        </div>
      </header>

      {inExamMode && examEssayPacingWarn && !question.isEssay && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-2 px-4 py-1.5 text-2xs font-medium text-mark">
          <span className="inline-flex items-center gap-1.5">
            <Clock3 className="size-3.5" aria-hidden />
            考场配速节拍提醒：距交卷已不足{" "}
            {Math.round(essaySwitchRemainingSec / 60)} 分钟，请尽快收尾小题，务必为大作文稳留{" "}
            {essayBudgetMin} 分钟！
          </span>
          {question.paperQuestions?.find((pq) => pq.questionType === "综合写作") ? (
            <Link
              href={buildQuestionHref(
                question.paperQuestions.find((pq) => pq.questionType === "综合写作")!
                  .questionId,
              )}
              className="riso-tool tap-compact px-2.5 py-0.5 text-2xs font-bold text-ink hover:bg-riso-butter hover:text-riso-ink"
            >
              直达本卷大作文 →
            </Link>
          ) : null}
        </div>
      )}

      {inExamMode && examNearExpiry && (
        <div className="flex items-center justify-between gap-2 border-b border-line-strong bg-riso-butter px-4 py-1.5 text-xs font-semibold text-riso-ink">
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="size-3.5" />
            距 {examDurationMin} 分钟考场限时已不足 15 分钟，请注意统筹收尾！
          </span>
          <button
            type="button"
            disabled={finishingExam}
            onClick={onOpenFinishConfirm}
            className="riso-pill bg-surface px-2.5 py-0.5 text-2xs font-bold text-ink"
          >
            提前交卷
          </button>
        </div>
      )}

      {inExamMode &&
        question.paperQuestions &&
        question.paperQuestions.length > 0 && (
          <div
            data-shenlun-exam-card
            className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-2 px-4 py-1.5 text-2xs"
          >
            <span className="font-medium text-muted">
              整卷模考答题卡（交卷前锁定答案与透视）：
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {question.paperQuestions.map((pq) => {
                const isCurrent = pq.questionId === question.questionId;
                const status = livePaperStages[pq.questionKey] ?? "none";
                return (
                  <Link
                    key={pq.questionId}
                    href={buildQuestionHref(pq.questionId)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-control border px-2 py-0.5 font-mono transition-colors motion-reduce:transition-none",
                      isCurrent
                        ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                        : status === "submitted"
                          ? "border-positive/40 bg-positive/10 text-positive"
                          : status === "draft"
                            ? "border-warning/40 bg-warning/10 text-warning"
                            : "border-line bg-surface text-muted hover:text-ink",
                    )}
                  >
                    Q{pq.ordinal}
                    <span className="font-sans">
                      {pq.isShortReview ? "短评" : pq.questionType.slice(0, 2)}
                    </span>
                    {pacingByQuestionId.get(pq.questionId) ? (
                      <span className="opacity-75">
                        ·{pacingByQuestionId.get(pq.questionId)!.budgetMin}m
                      </span>
                    ) : null}
                    {status === "submitted"
                      ? " · 已存"
                      : status === "draft"
                        ? " · 草稿"
                        : ""}
                  </Link>
                );
              })}
            </div>
          </div>
        )}
    </>
  );
}
