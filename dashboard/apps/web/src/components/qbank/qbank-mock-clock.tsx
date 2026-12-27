"use client";

import { useSyncExternalStore } from "react";
import { Clock } from "lucide-react";
import { formatClockSec } from "@/lib/qbank-adapter";
import { cn } from "@/lib/cn";

export interface MockClockSnapshot {
  elapsedSec: number;
  materialDurationsSec: Record<string, number>;
  questionDurationsMs: Record<string, number>;
}

export interface MockClockStore {
  getSnapshot: () => MockClockSnapshot;
  subscribe: (listener: () => void) => () => void;
  reset: (next: MockClockSnapshot) => void;
  tick: (materialNo: number, questionId: string) => void;
}

/**
 * 隔离的轻量秒级计时 store：
 * 仅驱动顶栏时钟胶囊与材料用时小徽章重渲染，彻底避免每秒触发整棵题库工作台与大表重渲染。
 */
export function createMockClockStore(
  initial: MockClockSnapshot,
): MockClockStore {
  let state: MockClockSnapshot = initial;
  const listeners = new Set<() => void>();

  const emit = () => {
    for (const listener of listeners) listener();
  };

  return {
    getSnapshot: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    reset: (next) => {
      state = next;
      emit();
    },
    tick: (materialNo, questionId) => {
      const matKey = String(materialNo);
      const nextMat = {
        ...state.materialDurationsSec,
        [matKey]: (state.materialDurationsSec[matKey] ?? 0) + 1,
      };
      const nextQ = questionId
        ? {
            ...state.questionDurationsMs,
            [questionId]: (state.questionDurationsMs[questionId] ?? 0) + 1000,
          }
        : state.questionDurationsMs;
      state = {
        elapsedSec: state.elapsedSec + 1,
        materialDurationsSec: nextMat,
        questionDurationsMs: nextQ,
      };
      emit();
    },
  };
}

export function useMockClockSnapshot(store: MockClockStore): MockClockSnapshot {
  return useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  );
}

export function MockHeaderClock({
  store,
  timeLimitSec,
}: {
  store: MockClockStore;
  timeLimitSec: number | null;
}) {
  const { elapsedSec } = useMockClockSnapshot(store);
  const isOverTime = timeLimitSec !== null && elapsedSec > timeLimitSec;
  const displayClock =
    timeLimitSec !== null
      ? formatClockSec(Math.max(0, timeLimitSec - elapsedSec))
      : formatClockSec(elapsedSec);

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border-2 border-line-strong px-2.5 py-1 font-mono text-xs font-bold num",
        isOverTime ? "bg-negative-soft text-negative" : "bg-surface text-ink",
      )}
    >
      <Clock className="size-3.5" aria-hidden />
      {timeLimitSec !== null && !isOverTime
        ? `剩 ${displayClock}`
        : isOverTime
          ? `超时 +${formatClockSec(elapsedSec - timeLimitSec)}`
          : displayClock}
    </span>
  );
}

export function MockDurationBadges({
  store,
  materialNo,
  questionId,
  showMaterialDuration = true,
}: {
  store: MockClockStore;
  materialNo: number;
  questionId: string;
  showMaterialDuration?: boolean;
}) {
  const { materialDurationsSec, questionDurationsMs } =
    useMockClockSnapshot(store);
  return (
    <>
      {showMaterialDuration ? (
        <span className="font-mono text-2xs num text-muted">
          本篇用时 {formatClockSec(materialDurationsSec[String(materialNo)] ?? 0)}
        </span>
      ) : null}
      <span className="font-mono text-2xs num text-subtle">
        本题 {Math.round((questionDurationsMs[questionId] ?? 0) / 1000)}s
      </span>
    </>
  );
}

export function MockElapsedReadout({ store }: { store: MockClockStore }) {
  const { elapsedSec } = useMockClockSnapshot(store);
  return (
    <span className="font-mono font-bold num text-ink">
      {formatClockSec(elapsedSec)}
    </span>
  );
}
