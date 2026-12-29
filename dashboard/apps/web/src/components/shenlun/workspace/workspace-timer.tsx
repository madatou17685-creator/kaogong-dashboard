"use client";

import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { Clock3, Pause, Play } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatClock } from "./workspace-helpers";

/** 暂停遮罩内的独立计时显示，避免每秒触发整页重渲染 */
export function ExamPauseOverlay({
  paperTitle,
  pauseCount,
  pausedTotalSec,
  pausedAt,
  onResume,
}: {
  paperTitle: string;
  pauseCount: number;
  pausedTotalSec: number;
  pausedAt: number;
  onResume: () => void;
}) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const currentPauseSec = Math.max(0, Math.floor((nowMs - pausedAt) / 1000));
  const cumulativeSec = pausedTotalSec + currentPauseSec;

  return (
    <div
      data-shenlun-exam-pause-overlay
      role="dialog"
      aria-modal="true"
      aria-label="整卷模考已暂停"
      className="fixed inset-0 z-50 flex items-center justify-center bg-canvas p-4"
    >
      <div className="riso-card w-full max-w-md space-y-4 bg-surface p-6 text-center">
        <div className="mx-auto inline-flex size-12 items-center justify-center rounded-full border-2 border-line-strong bg-riso-butter text-riso-ink">
          <Pause className="size-5" aria-hidden />
        </div>
        <div className="space-y-1.5">
          <p className="text-2xs font-bold text-mark">{paperTitle}</p>
          <h2 className="font-display text-lg font-bold text-ink">
            整卷模考已临时暂停
          </h2>
          <p className="text-xs leading-6 text-muted">
            题干、给定资料与编辑区已自动隐藏，防止占用免费审题时间；本次暂停次数与时长将如实记录在交卷成绩单中。
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 rounded-control border border-line bg-surface-2/80 p-3 text-xs">
          <div>
            <p className="text-2xs text-subtle">本次暂停</p>
            <p className="num font-mono text-base font-bold text-ink">
              {formatClock(currentPauseSec)}
            </p>
          </div>
          <div>
            <p className="text-2xs text-subtle">本场累计</p>
            <p className="num font-mono text-base font-bold text-ink">
              第 {pauseCount} 次 · {formatClock(cumulativeSec)}
            </p>
          </div>
        </div>
        <button
          type="button"
          autoFocus
          data-shenlun-exam-resume-btn
          onClick={onResume}
          className="riso-pill tap-control inline-flex min-h-11 w-full items-center justify-center gap-2 bg-riso-mint px-5 py-2 text-xs font-bold text-riso-ink hover:bg-riso-butter"
        >
          <Play className="size-4" aria-hidden />
          恢复模考计时并继续作答
        </button>
      </div>
    </div>
  );
}

/** 隔离 1 秒计时状态，避免每秒触发整棵材料与编辑器重渲染 */
export function WorkspaceTimer({
  initialElapsedSec,
  running,
  resetToken,
  inExamMode,
  activePaperSession,
  pausedTotalSec = 0,
  pausedAt = null,
  singleBudgetMin,
  defaultSingleCountdown = false,
  essaySwitchThresholdSec = 3900,
  elapsedSecRef,
  onWarnEssayPacing,
  onWarn15Min,
  onExpired,
}: {
  initialElapsedSec: number;
  running: boolean;
  resetToken: number;
  inExamMode: boolean;
  activePaperSession: { startedAt: number; durationLimitSec: number } | null;
  pausedTotalSec?: number;
  pausedAt?: number | null;
  singleBudgetMin: number;
  defaultSingleCountdown?: boolean;
  essaySwitchThresholdSec?: number;
  elapsedSecRef: MutableRefObject<number>;
  onWarnEssayPacing?: (shouldSwitchToEssay: boolean) => void;
  onWarn15Min?: (nearExpiry: boolean) => void;
  onExpired?: () => void;
}) {
  const [displaySec, setDisplaySec] = useState<number>(initialElapsedSec);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [singleCountdown, setSingleCountdown] = useState<boolean>(
    defaultSingleCountdown,
  );
  const prevResetRef = useRef(resetToken);
  const expiredNotifiedRef = useRef(false);

  useEffect(() => {
    if (prevResetRef.current !== resetToken) {
      prevResetRef.current = resetToken;
      elapsedSecRef.current = 0;
      setDisplaySec(0);
    }
  }, [elapsedSecRef, resetToken]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
      if (running) {
        elapsedSecRef.current += 1;
        setDisplaySec(elapsedSecRef.current);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [elapsedSecRef, running]);

  const activePauseSec =
    pausedAt !== null ? Math.max(0, Math.floor((nowMs - pausedAt) / 1000)) : 0;
  const effectiveWallElapsedSec = activePaperSession
    ? Math.max(
        0,
        Math.floor((nowMs - activePaperSession.startedAt) / 1000) -
          pausedTotalSec -
          activePauseSec,
      )
    : 0;

  const examRemainingSec = activePaperSession
    ? Math.max(0, activePaperSession.durationLimitSec - effectiveWallElapsedSec)
    : null;

  useEffect(() => {
    if (!inExamMode || examRemainingSec === null || pausedAt !== null) return;
    onWarnEssayPacing?.(
      examRemainingSec > 900 && examRemainingSec <= essaySwitchThresholdSec,
    );
    onWarn15Min?.(examRemainingSec > 0 && examRemainingSec <= 900);
    if (examRemainingSec === 0 && !expiredNotifiedRef.current) {
      expiredNotifiedRef.current = true;
      onExpired?.();
    }
  }, [
    essaySwitchThresholdSec,
    examRemainingSec,
    inExamMode,
    onExpired,
    onWarn15Min,
    onWarnEssayPacing,
    pausedAt,
  ]);

  if (inExamMode && examRemainingSec !== null) {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-control border px-2 py-1 num",
          examRemainingSec <= 900
            ? "border-line-strong bg-riso-coral font-bold text-riso-ink"
            : "border-line-strong bg-riso-butter font-bold text-riso-ink",
        )}
      >
        <Clock3 className="size-3" />
        考场剩余 {formatClock(examRemainingSec)}
      </span>
    );
  }

  const budgetSec = singleBudgetMin * 60;
  const singleRemaining = budgetSec - displaySec;
  const isOverBudget = singleRemaining < 0;

  return (
    <button
      type="button"
      onClick={() => setSingleCountdown((v) => !v)}
      title={
        singleCountdown
          ? `单题建议预算 ${singleBudgetMin} 分钟（点击切换为正计时）`
          : `单题建议预算 ${singleBudgetMin} 分钟（点击切换为目标倒计时）`
      }
      className={cn(
        "inline-flex items-center gap-1 rounded-control border px-2 py-1 num transition-colors",
        isOverBudget
          ? "border-negative/50 bg-negative/12 font-bold text-negative"
          : singleCountdown
            ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
            : "border-line bg-surface-2 text-muted hover:text-ink",
      )}
    >
      <Clock3 className="size-3" />
      {singleCountdown
        ? isOverBudget
          ? `超时 +${formatClock(-singleRemaining)}`
          : `限时余 ${formatClock(singleRemaining)}`
        : `${formatClock(displaySec)} / ${singleBudgetMin}分`}
    </button>
  );
}
