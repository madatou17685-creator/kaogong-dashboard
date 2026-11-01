"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  SHENLUN_STORAGE_KEY,
  emptyShenlunProgress,
  parseShenlunProgress,
  setShenlunDraft,
  setShenlunEssayReview,
  setShenlunPointReview,
  submitShenlunAttempt,
  type ShenlunAttempt,
  type ShenlunDraft,
  type ShenlunEssayReview,
  type ShenlunPointReview,
  type ShenlunProgressV1,
} from "@/lib/shenlun-learning";

/**
 * 申论本机进度（M18.2）
 *
 * localStorage key：kg:shenlun:v1（与旧教程 kg:tutorial:v1:* 完全隔离）。
 *
 * - 草稿 500ms 防抖写入；页面隐藏 / pagehide / 组件卸载前 flush
 * - 保存状态只有三态：保存中 / 已保存 / 保存失败
 * - 写入失败时保留内存中的编辑器文本，错误可见，并提供复制答案兜底
 * - 不写数据库、不发请求
 */

export type ShenlunSaveState = "idle" | "saving" | "saved" | "error";

export const SHENLUN_AUTOSAVE_DELAY_MS = 500;

export interface ShenlunStorageRead {
  progress: ShenlunProgressV1;
  error: string | null;
}

function describeError(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return String(error);
}

/** 只读一次本机进度；读取失败返回空态 + 可显示的错误 */
export function readStoredShenlunProgress(): ShenlunStorageRead {
  if (typeof window === "undefined") {
    return { progress: emptyShenlunProgress(), error: null };
  }
  try {
    return {
      progress: parseShenlunProgress(window.localStorage.getItem(SHENLUN_STORAGE_KEY)),
      error: null,
    };
  } catch (error) {
    return {
      progress: emptyShenlunProgress(),
      error: `无法读取本机存储（${describeError(error)}）。当前编辑内容仍保留在页面上，请用「复制答案」备份。`,
    };
  }
}

function writeProgress(progress: ShenlunProgressV1): string | null {
  try {
    window.localStorage.setItem(SHENLUN_STORAGE_KEY, JSON.stringify(progress));
    return null;
  } catch (error) {
    return `保存失败（${describeError(error)}）。答案仍在编辑器中，请用「复制答案」备份后重试。`;
  }
}

export interface ShenlunProgressSnapshot {
  ready: boolean;
  progress: ShenlunProgressV1;
  error: string | null;
}

/**
 * 只读快照：首页卡与全卷复盘页使用。
 * 作答/复盘写入仍走 useShenlunProgress，避免两处各自定义统计口径。
 */
export function useShenlunProgressSnapshot(): ShenlunProgressSnapshot {
  const [snapshot, setSnapshot] = useState<ShenlunProgressSnapshot>({
    ready: false,
    progress: emptyShenlunProgress(),
    error: null,
  });

  useEffect(() => {
    const stored = readStoredShenlunProgress();
    setSnapshot({ ready: true, progress: stored.progress, error: stored.error });
  }, []);

  return snapshot;
}

export interface ShenlunProgressController {  ready: boolean;
  progress: ShenlunProgressV1;
  saveState: ShenlunSaveState;
  savedAt: number | null;
  storageError: string | null;
  setDraft: (
    text: string,
    options?: Partial<
      Pick<
        ShenlunDraft,
        "startedAt" | "mode" | "targetPointIds" | "basedOnAttemptId"
      >
    >,
  ) => void;
  submit: (attempt: ShenlunAttempt) => void;
  reviewPoint: (
    attemptId: string,
    pointId: string,
    review: ShenlunPointReview,
    pointIds: readonly string[],
    criterionIds?: readonly string[],
  ) => void;
  reviewEssay: (
    attemptId: string,
    criterionId: string,
    review: ShenlunEssayReview,
    pointIds: readonly string[],
    criterionIds: readonly string[],
  ) => void;
  flush: () => void;
  retrySave: () => void;
  dismissError: () => void;
}

export function useShenlunProgress(questionKey: string): ShenlunProgressController {
  const [progress, setProgress] = useState<ShenlunProgressV1>(emptyShenlunProgress);
  const [ready, setReady] = useState(false);
  const [saveState, setSaveState] = useState<ShenlunSaveState>("idle");
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);

  const progressRef = useRef<ShenlunProgressV1>(progress);
  const dirtyRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const persist = useCallback(() => {
    clearTimer();
    const error = writeProgress(progressRef.current);
    dirtyRef.current = false;
    if (error) {
      setSaveState("error");
      setStorageError(error);
      return false;
    }
    setSaveState("saved");
    setSavedAt(Date.now());
    setStorageError(null);
    return true;
  }, [clearTimer]);

  const schedulePersist = useCallback(() => {
    dirtyRef.current = true;
    setSaveState("saving");
    clearTimer();
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      persist();
    }, SHENLUN_AUTOSAVE_DELAY_MS);
  }, [clearTimer, persist]);

  useEffect(() => {
    setReady(false);
    clearTimer();
    dirtyRef.current = false;
    const stored = readStoredShenlunProgress();
    progressRef.current = stored.progress;
    setProgress(stored.progress);
    setSaveState("idle");
    setSavedAt(null);
    setStorageError(stored.error);
    setReady(true);
    return () => {
      // 卸载前把未落盘的改动写一次；失败也只更新内存态，不抛错。
      clearTimer();
      if (dirtyRef.current) {
        const error = writeProgress(progressRef.current);
        dirtyRef.current = false;
        if (error) setStorageError(error);
      }
    };
  }, [questionKey, clearTimer]);

  useEffect(() => {
    const onHide = (): void => {
      if (document.visibilityState === "hidden" && dirtyRef.current) persist();
    };
    const onPageHide = (): void => {
      if (dirtyRef.current) persist();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [persist]);

  const commit = useCallback(
    (next: ShenlunProgressV1, immediate: boolean) => {
      progressRef.current = next;
      setProgress(next);
      if (immediate) persist();
      else schedulePersist();
    },
    [persist, schedulePersist],
  );

  const setDraft = useCallback(
    (
      text: string,
      options?: Partial<
        Pick<
          ShenlunDraft,
          "startedAt" | "mode" | "targetPointIds" | "basedOnAttemptId"
        >
      >,
    ) => {
      commit(
        setShenlunDraft(
          progressRef.current,
          questionKey,
          text,
          Date.now(),
          options,
        ),
        false,
      );
    },
    [commit, questionKey],
  );

  const submit = useCallback(
    (attempt: ShenlunAttempt) => {
      commit(submitShenlunAttempt(progressRef.current, attempt), true);
    },
    [commit],
  );

  const reviewPoint = useCallback(
    (
      attemptId: string,
      pointId: string,
      review: ShenlunPointReview,
      pointIds: readonly string[],
      criterionIds: readonly string[] = [],
    ) => {
      commit(
        setShenlunPointReview(
          progressRef.current,
          questionKey,
          attemptId,
          pointId,
          review,
          pointIds,
          criterionIds,
        ),
        false,
      );
    },
    [commit, questionKey],
  );

  const reviewEssay = useCallback(
    (
      attemptId: string,
      criterionId: string,
      review: ShenlunEssayReview,
      pointIds: readonly string[],
      criterionIds: readonly string[],
    ) => {
      commit(
        setShenlunEssayReview(
          progressRef.current,
          questionKey,
          attemptId,
          criterionId,
          review,
          pointIds,
          criterionIds,
        ),
        false,
      );
    },
    [commit, questionKey],
  );

  const flush = useCallback(() => {
    if (dirtyRef.current) persist();
    else clearTimer();
  }, [clearTimer, persist]);

  const retrySave = useCallback(() => {
    setSaveState("saving");
    persist();
  }, [persist]);

  const dismissError = useCallback(() => {
    setStorageError(null);
    if (saveState === "error") setSaveState("idle");
  }, [saveState]);

  return {
    ready,
    progress,
    saveState,
    savedAt,
    storageError,
    setDraft,
    submit,
    reviewPoint,
    reviewEssay,
    flush,
    retrySave,
    dismissError,
  };
}
