"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  SHENLUN_STORAGE_KEY,
  emptyShenlunProgress,
  mergeShenlunProgress,
  readShenlunProgressResult,
  setShenlunDraft,
  setShenlunEssayReview,
  setShenlunPointReview,
  submitShenlunAttempt,
  type ShenlunAttempt,
  type ShenlunDraft,
  type ShenlunEssayReview,
  type ShenlunPointReview,
  type ShenlunProgressReadStatus,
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
/** 同页订阅用：storage 事件不会在写入页触发，统计组件靠它即时刷新 */
export const SHENLUN_PROGRESS_EVENT = "kg:shenlun:progress-updated";
export const SHENLUN_BLOCKED_MESSAGE =
  "本机申论数据无法解析或版本不匹配，已暂停自动保存以避免覆盖。请先复制原始 JSON 备份，再重置本机申论数据。";

export interface ShenlunStorageRead {
  progress: ShenlunProgressV1;
  error: string | null;
  status: ShenlunProgressReadStatus;
  /** 原始字符串；unreadable / version-mismatch 时供「复制原始 JSON」使用 */
  raw: string | null;
}

function describeError(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return String(error);
}

/** 只读一次本机进度；坏数据 / 版本不匹配不冒充空态 */
export function readStoredShenlunProgress(): ShenlunStorageRead {
  if (typeof window === "undefined") {
    return {
      progress: emptyShenlunProgress(),
      error: null,
      status: "empty",
      raw: null,
    };
  }
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(SHENLUN_STORAGE_KEY);
    const result = readShenlunProgressResult(raw);
    if (result.status === "unreadable") {
      return {
        progress: result.progress,
        error: SHENLUN_BLOCKED_MESSAGE,
        status: result.status,
        raw,
      };
    }
    if (result.status === "version-mismatch") {
      return {
        progress: result.progress,
        error: `本机申论数据版本为 ${String(result.rawSchemaVersion)}，当前只支持 v1。${SHENLUN_BLOCKED_MESSAGE}`,
        status: result.status,
        raw,
      };
    }
    return {
      progress: result.progress,
      error: null,
      status: result.status,
      raw,
    };
  } catch (error) {
    return {
      progress: emptyShenlunProgress(),
      error: `无法读取本机存储（${describeError(error)}）。当前编辑内容仍保留在页面上，请用「复制答案」备份。`,
      status: "unreadable",
      raw,
    };
  }
}

function writeProgress(progress: ShenlunProgressV1): string | null {
  try {
    window.localStorage.setItem(SHENLUN_STORAGE_KEY, JSON.stringify(progress));
    window.dispatchEvent(new CustomEvent(SHENLUN_PROGRESS_EVENT));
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
    const refresh = (): void => {
      const stored = readStoredShenlunProgress();
      setSnapshot({
        ready: true,
        progress: stored.progress,
        error: stored.error,
      });
    };
    refresh();
    const onStorage = (event: StorageEvent): void => {
      if (event.key === null || event.key === SHENLUN_STORAGE_KEY) refresh();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(SHENLUN_PROGRESS_EVENT, refresh);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(SHENLUN_PROGRESS_EVENT, refresh);
    };
  }, []);

  return snapshot;
}

export interface ShenlunProgressController {
  ready: boolean;
  progress: ShenlunProgressV1;
  saveState: ShenlunSaveState;
  savedAt: number | null;
  storageError: string | null;
  /** 读到的本机数据状态；unreadable / version-mismatch 时暂停写入 */
  storageStatus: ShenlunProgressReadStatus;
  /** true = 已暂停自动保存，避免覆盖坏数据 / 更高版本数据 */
  blocked: boolean;
  /** 坏数据 / 版本不匹配时的原始 JSON，供导出备份 */
  rawBackup: string | null;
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
  /** 二次确认后清空本机申论进度（仅当前 key） */
  resetStorage: () => void;
}

export function useShenlunProgress(questionKey: string): ShenlunProgressController {
  const [progress, setProgress] = useState<ShenlunProgressV1>(emptyShenlunProgress);
  const [ready, setReady] = useState(false);
  const [saveState, setSaveState] = useState<ShenlunSaveState>("idle");
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [storageStatus, setStorageStatus] =
    useState<ShenlunProgressReadStatus>("empty");
  const [blocked, setBlocked] = useState(false);
  const [rawBackup, setRawBackup] = useState<string | null>(null);

  const progressRef = useRef<ShenlunProgressV1>(progress);
  const dirtyRef = useRef(false);
  const blockedRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  /** 应用一次本机读取结果；坏数据 / 版本不匹配时只更新状态，不覆盖内存 */
  const applyStoredResult = useCallback(
    (stored: ShenlunStorageRead, merge: boolean): void => {
      const isBlocked =
        stored.status === "unreadable" ||
        stored.status === "version-mismatch";
      setStorageStatus(stored.status);
      blockedRef.current = isBlocked;
      setBlocked(isBlocked);
      setRawBackup(isBlocked ? stored.raw : null);
      setStorageError(stored.error);
      if (isBlocked) {
        setSaveState("error");
        return;
      }
      const next = merge
        ? mergeShenlunProgress(progressRef.current, stored.progress)
        : stored.progress;
      progressRef.current = next;
      setProgress(next);
    },
    [],
  );

  const persist = useCallback(() => {
    clearTimer();
    if (blockedRef.current) {
      dirtyRef.current = false;
      setSaveState("error");
      setStorageError(SHENLUN_BLOCKED_MESSAGE);
      return false;
    }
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
    if (blockedRef.current) {
      setSaveState("error");
      setStorageError(SHENLUN_BLOCKED_MESSAGE);
      return;
    }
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
    applyStoredResult(stored, false);
    setSaveState(
      stored.status === "unreadable" || stored.status === "version-mismatch"
        ? "error"
        : "idle",
    );
    setSavedAt(null);
    setReady(true);
    return () => {
      // 卸载前把未落盘的改动写一次；坏数据时绝不写，避免覆盖原始串。
      clearTimer();
      if (dirtyRef.current && !blockedRef.current) {
        const error = writeProgress(progressRef.current);
        dirtyRef.current = false;
        if (error) setStorageError(error);
      }
    };
  }, [questionKey, clearTimer, applyStoredResult]);

  useEffect(() => {
    const onStorage = (event: StorageEvent): void => {
      if (event.key !== null && event.key !== SHENLUN_STORAGE_KEY) return;
      const stored = readStoredShenlunProgress();
      applyStoredResult(stored, true);
      if (
        dirtyRef.current &&
        stored.status !== "unreadable" &&
        stored.status !== "version-mismatch"
      ) {
        schedulePersist();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [applyStoredResult, schedulePersist]);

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
      if (blockedRef.current) {
        setSaveState("error");
        setStorageError(SHENLUN_BLOCKED_MESSAGE);
        return;
      }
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
    const stored = readStoredShenlunProgress();
    applyStoredResult(stored, true);
    if (
      stored.status === "unreadable" ||
      stored.status === "version-mismatch"
    ) {
      return;
    }
    setSaveState("saving");
    persist();
  }, [applyStoredResult, persist]);

  const resetStorage = useCallback(() => {
    try {
      window.localStorage.removeItem(SHENLUN_STORAGE_KEY);
      const empty = emptyShenlunProgress();
      progressRef.current = empty;
      setProgress(empty);
      blockedRef.current = false;
      setBlocked(false);
      setStorageStatus("empty");
      setRawBackup(null);
      setStorageError(null);
      setSaveState("idle");
      setSavedAt(null);
      window.dispatchEvent(new CustomEvent(SHENLUN_PROGRESS_EVENT));
    } catch (error) {
      setStorageError(
        `重置失败（${describeError(error)}）。请手动清理本机存储后重试。`,
      );
    }
  }, []);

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
    storageStatus,
    blocked,
    rawBackup,
    setDraft,
    submit,
    reviewPoint,
    reviewEssay,
    flush,
    retrySave,
    dismissError,
    resetStorage,
  };
}
