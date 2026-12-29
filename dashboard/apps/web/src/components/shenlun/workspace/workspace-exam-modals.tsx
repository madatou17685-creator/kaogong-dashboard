"use client";

import Link from "next/link";
import type { ShenlunPaperSessionReport } from "@kg/db";
import {
  formatShenlunDuration,
  type ShenlunUnifiedQuestionProjection,
} from "@/lib/shenlun2-types";
import { cn } from "@/lib/cn";
import type { ExamFinishChecklistItem } from "./use-exam-session";
import { formatPauseMinutes, type ExamPauseState } from "./workspace-helpers";

export function ExamFinishConfirmModal({
  checklist,
  examPause,
  finishingExam,
  onCancel,
  onConfirm,
}: {
  checklist: {
    items: ExamFinishChecklistItem[];
    submittedCount: number;
    draftCount: number;
    emptyCount: number;
  };
  examPause: ExamPauseState;
  finishingExam: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div aria-hidden className="absolute inset-0 bg-scrim" onClick={onCancel} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="确认交卷并解锁全部复盘"
        data-shenlun-exam-finish-confirm
        className="riso-card relative z-10 w-full max-w-lg space-y-4 bg-surface p-5"
      >
        <div className="space-y-1">
          <p className="text-2xs font-bold text-mark">交卷前二次核对</p>
          <h2 className="font-display text-lg font-bold text-ink">
            确认交卷并永久解锁全卷复盘？
          </h2>
          <p className="text-xs leading-5 text-muted">
            交卷后本次整卷模考将立即结束并揭晓全部参考答案与采分点（不可撤销）。当前进度：
            <strong className="num text-ink">
              {" "}
              已存 {checklist.submittedCount} 题 · 草稿将自动提交{" "}
              {checklist.draftCount} 题 · 未写 {checklist.emptyCount} 题
            </strong>
            。
          </p>
        </div>

        <div className="space-y-1.5">
          {checklist.items.map(({ pq, status, isCurrent }) => (
            <div
              key={pq.questionKey}
              className="flex items-center justify-between gap-2 rounded-control border border-line bg-surface-2/60 px-3 py-2 text-xs"
            >
              <span className="font-medium text-ink">
                Q{pq.ordinal} ·{" "}
                {pq.isShortReview ? "新闻短评" : pq.questionType}
                {isCurrent ? "（当前题）" : ""}
              </span>
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-2xs font-semibold",
                  status === "submitted"
                    ? "bg-positive/15 text-positive"
                    : status === "draft"
                      ? "bg-warning/15 text-warning"
                      : "bg-surface text-subtle",
                )}
              >
                {status === "submitted"
                  ? "已存答卷"
                  : status === "draft"
                    ? "草稿 · 交卷自动提交"
                    : "未写"}
              </span>
            </div>
          ))}
        </div>

        {examPause.pauseCount > 0 && (
          <p className="rounded-control border border-warning/40 bg-warning-soft px-3 py-1.5 text-2xs text-warning num">
            诚实记录提示：本场中途暂停 {examPause.pauseCount} 次 · 共{" "}
            {formatPauseMinutes(examPause.pausedTotalSec)}，将同步写入成绩单。
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <button
            type="button"
            autoFocus
            onClick={onCancel}
            className="riso-pill tap-control bg-surface px-4 py-1.5 text-xs font-medium text-ink hover:bg-surface-2"
          >
            返回继续作答
          </button>
          <button
            type="button"
            data-shenlun-exam-finish-confirm-btn
            disabled={finishingExam}
            onClick={onConfirm}
            className="riso-pill tap-control bg-riso-butter px-4 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-coral disabled:opacity-50"
          >
            {finishingExam ? "交卷保存中…" : "确认交卷并解锁复盘"}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ExamSummaryModal({
  question,
  backHref,
  examDurationMin,
  examReport,
  completedPauseStats,
  livePaperStages,
  onClose,
}: {
  question: ShenlunUnifiedQuestionProjection;
  backHref: string;
  examDurationMin: number;
  examReport: ShenlunPaperSessionReport | null;
  completedPauseStats: { pauseCount: number; pausedTotalSec: number } | null;
  livePaperStages: Readonly<Record<string, "submitted" | "draft" | "none">>;
  onClose: () => void;
}) {
  const paperQuestions = question.paperQuestions ?? [];
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div aria-hidden className="absolute inset-0 bg-scrim" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="整卷模考成绩单"
        data-shenlun-exam-summary
        className="riso-card relative z-10 w-full max-w-xl space-y-4 bg-surface p-5"
      >
        <div className="space-y-1">
          <p className="text-2xs font-bold text-mark">
            {examDurationMin} 分钟整卷模考成绩单
          </p>
          <h2 className="font-display text-lg font-bold text-ink">
            {question.paperTitle} · 全卷复盘已解锁
          </h2>
          <p className="text-xs text-muted">
            本场已作答题目已全部入库，所有参考答案、多源采分点、材料透视与红笔二稿 Diff 均已解锁。
          </p>
        </div>

        {examReport && (
          <div className="space-y-2">
            <div className="grid grid-cols-3 gap-2 rounded-control border border-line bg-surface-2/70 p-3 text-center">
              <div>
                <p className="text-[11px] text-subtle">已交题数</p>
                <p className="num font-display text-base font-bold text-ink">
                  {examReport.items.length} / {paperQuestions.length} 题
                </p>
              </div>
              <div>
                <p className="text-[11px] text-subtle">净作答耗时 / 限时</p>
                <p className="num font-display text-base font-bold text-ink">
                  {formatShenlunDuration(
                    Math.max(
                      0,
                      examReport.wallElapsedSec -
                        (completedPauseStats?.pausedTotalSec ?? 0),
                    ),
                  )}{" "}
                  / {examDurationMin}分
                </p>
              </div>
              <div>
                <p className="text-[11px] text-subtle">全卷总字数</p>
                <p className="num font-display text-base font-bold text-ink">
                  {examReport.totalChars} 字
                </p>
              </div>
            </div>
            <p
              data-shenlun-exam-pause-record
              className={cn(
                "num rounded-control border px-3 py-1.5 text-2xs font-medium",
                completedPauseStats && completedPauseStats.pauseCount > 0
                  ? "border-warning/40 bg-warning-soft text-warning"
                  : "border-positive/35 bg-positive-soft text-positive",
              )}
            >
              {completedPauseStats && completedPauseStats.pauseCount > 0
                ? `中途暂停 ${completedPauseStats.pauseCount} 次 · 共 ${formatPauseMinutes(completedPauseStats.pausedTotalSec)}`
                : "全程无暂停（标准闭卷模考）"}
            </p>
          </div>
        )}

        <div className="space-y-1.5">
          {paperQuestions.map((pq) => {
            const st = livePaperStages[pq.questionKey] ?? "none";
            const item = examReport?.items.find(
              (it) => it.questionKey === pq.questionKey,
            );
            return (
              <Link
                key={pq.questionKey}
                href={`/shenlun/q/${question.paperId}/${pq.questionId}?stage=review&returnTo=${encodeURIComponent(backHref)}`}
                onClick={onClose}
                className="flex items-center justify-between gap-2 rounded-control border border-line bg-surface-2/60 px-3 py-2 text-xs hover:border-line-strong hover:bg-surface-2"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-ink">
                    第 {pq.ordinal} 题 ·{" "}
                    {pq.isShortReview ? "新闻短评" : pq.questionType}
                  </span>
                  {item ? (
                    <span className="ml-2 text-2xs text-subtle num">
                      {item.charCount} 字
                      {item.elapsedSec > 0
                        ? ` · 用时 ${formatShenlunDuration(item.elapsedSec)}`
                        : ""}
                    </span>
                  ) : null}
                </div>
                <span className="shrink-0 text-2xs font-semibold text-accent">
                  {st === "submitted" || item
                    ? "已交卷 · 去 10 秒快评 →"
                    : "未作答 · 看解析 →"}
                </span>
              </Link>
            );
          })}
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="riso-pill tap-control bg-riso-butter px-4 py-1.5 text-xs font-bold text-riso-ink"
          >
            留在当前题复盘
          </button>
        </div>
      </div>
    </div>
  );
}

export function ExamExpiredModal({
  examDurationMin,
  finishingExam,
  onStay,
  onFinish,
}: {
  examDurationMin: number;
  finishingExam: boolean;
  onStay: () => void;
  onFinish: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div aria-hidden className="absolute inset-0 bg-scrim" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${examDurationMin} 分钟整卷模考已到时`}
        className="riso-card relative z-10 w-full max-w-md space-y-3 bg-surface p-5"
      >
        <h2 className="font-display text-base font-bold text-ink">
          {examDurationMin} 分钟整卷模考时间已到
        </h2>
        <p className="text-xs leading-6 text-muted">
          当前考场倒计时已归零。你可以立即交卷保存所有已作答题目并解锁全部复盘解析，或先暂留本页再补最后几句后手动点击交卷。
        </p>
        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onStay}
            className="riso-pill tap-control bg-surface px-3.5 py-1.5 text-xs text-ink"
          >
            先留在考场收尾
          </button>
          <button
            type="button"
            disabled={finishingExam}
            onClick={onFinish}
            className="riso-pill tap-control bg-riso-butter px-3.5 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-coral"
          >
            {finishingExam ? "交卷中…" : "立即统一交卷解锁复盘"}
          </button>
        </div>
      </div>
    </div>
  );
}
