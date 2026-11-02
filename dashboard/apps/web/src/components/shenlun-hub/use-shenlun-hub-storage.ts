"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  SHENLUN_HUB_ERRORS_STORAGE_KEY,
  SHENLUN_HUB_PLAN_STORAGE_KEY,
  confirmShenlunHubErrorRecurrence,
  emptyShenlunHubErrors,
  emptyShenlunHubPlan,
  parseShenlunHubErrors,
  parseShenlunHubPlan,
  recordShenlunHubError,
  removeShenlunHubError,
  setShenlunHubPlanItem,
  shenlunHubErrorKey,
  updateShenlunHubErrorMetadata,
  type ShenlunHubErrorInput,
  type ShenlunHubErrorPatch,
  type ShenlunHubErrorsV1,
  type ShenlunHubPlanV1,
} from "@/lib/shenlun-hub-storage";

/**
 * 申论学习中心两个新存储的 React 读写层（M19.5）
 *
 * 与 useShenlunProgress 保持同一套行为：
 * - 500ms 防抖；pagehide / visibilitychange(hidden) / 卸载前 flush
 * - 三态保存：保存中 / 已保存 / 保存失败
 * - 写失败保留内存态、错误可见、可复制备份；绝不显示“已保存”
 * - 同页自定义事件 + 跨 Tab storage 事件同步，避免 slm-16/17 与 hub 各读各的
 */

export type ShenlunHubSaveState = "idle" | "saving" | "saved" | "error";

export const SHENLUN_HUB_AUTOSAVE_DELAY_MS = 500;
export const SHENLUN_HUB_STORAGE_EVENT = "kg:shenlun-hub:storage";

function describeError(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return String(error);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

interface LocalStoreSnapshot<T> {
  ready: boolean;
  value: T;
  saveState: ShenlunHubSaveState;
  savedAt: number | null;
  storageError: string | null;
}

interface LocalStoreController<T> extends LocalStoreSnapshot<T> {
  commit: (updater: (previous: T) => T, immediate?: boolean) => void;
  flush: () => void;
  retrySave: () => void;
  dismissError: () => void;
  exportJson: () => string;
}

function useShenlunHubStore<T>(
  storageKey: string,
  empty: () => T,
  parse: (raw: string | null) => T,
): LocalStoreController<T> {
  const [snapshot, setSnapshot] = useState<LocalStoreSnapshot<T>>(() => ({
    ready: false,
    value: empty(),
    saveState: "idle",
    savedAt: null,
    storageError: null,
  }));

  const valueRef = useRef<T>(snapshot.value);
  const dirtyRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const readStored = useCallback((): {
    value: T;
    error: string | null;
  } => {
    if (typeof window === "undefined") {
      return { value: empty(), error: null };
    }
    try {
      return {
        value: parse(window.localStorage.getItem(storageKey)),
        error: null,
      };
    } catch (error) {
      return {
        value: empty(),
        error: `无法读取本机存储（${describeError(error)}）。当前页面仍可操作，请用「复制备份」保留数据。`,
      };
    }
  }, [empty, parse, storageKey]);

  const persist = useCallback((): boolean => {
    clearTimer();
    if (typeof window === "undefined") return true;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(valueRef.current));
      dirtyRef.current = false;
      setSnapshot((previous) => ({
        ...previous,
        saveState: "saved",
        savedAt: Date.now(),
        storageError: null,
      }));
      window.dispatchEvent(
        new CustomEvent(SHENLUN_HUB_STORAGE_EVENT, {
          detail: { key: storageKey },
        }),
      );
      return true;
    } catch (error) {
      dirtyRef.current = true;
      setSnapshot((previous) => ({
        ...previous,
        saveState: "error",
        storageError: `保存失败（${describeError(error)}）。改动仍保留在页面上，请用「复制备份」备份后重试。`,
      }));
      return false;
    }
  }, [clearTimer, storageKey]);

  const schedulePersist = useCallback(() => {
    dirtyRef.current = true;
    setSnapshot((previous) => ({ ...previous, saveState: "saving" }));
    clearTimer();
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      persist();
    }, SHENLUN_HUB_AUTOSAVE_DELAY_MS);
  }, [clearTimer, persist]);

  const commit = useCallback(
    (updater: (previous: T) => T, immediate = false): void => {
      const next = updater(valueRef.current);
      if (next === valueRef.current) return;
      valueRef.current = next;
      setSnapshot((previous) => ({ ...previous, value: next }));
      if (immediate) persist();
      else schedulePersist();
    },
    [persist, schedulePersist],
  );

  useEffect(() => {
    setSnapshot((previous) => ({ ...previous, ready: false }));
    clearTimer();
    dirtyRef.current = false;
    const stored = readStored();
    valueRef.current = stored.value;
    setSnapshot({
      ready: true,
      value: stored.value,
      saveState: "idle",
      savedAt: null,
      storageError: stored.error,
    });
    return () => {
      clearTimer();
      if (dirtyRef.current) {
        const error = (() => {
          try {
            window.localStorage.setItem(
              storageKey,
              JSON.stringify(valueRef.current),
            );
            dirtyRef.current = false;
            return null;
          } catch (caught) {
            return `保存失败（${describeError(caught)}）。改动仍保留在页面上，请用「复制备份」备份后重试。`;
          }
        })();
        if (error) {
          setSnapshot((previous) => ({
            ...previous,
            saveState: "error",
            storageError: error,
          }));
        }
      }
    };
  }, [clearTimer, readStored, storageKey]);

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

  useEffect(() => {
    const sync = (): void => {
      if (dirtyRef.current) return;
      const stored = readStored();
      valueRef.current = stored.value;
      setSnapshot((previous) => ({
        ...previous,
        value: stored.value,
        storageError: stored.error ?? previous.storageError,
      }));
    };
    const onStorage = (event: StorageEvent): void => {
      if (event.key === storageKey) sync();
    };
    const onLocalUpdate = (event: Event): void => {
      if (!(event instanceof CustomEvent)) return;
      const detail: unknown = event.detail;
      if (!isRecord(detail) || detail.key !== storageKey) return;
      sync();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(SHENLUN_HUB_STORAGE_EVENT, onLocalUpdate);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(SHENLUN_HUB_STORAGE_EVENT, onLocalUpdate);
    };
  }, [readStored, storageKey]);

  const flush = useCallback(() => {
    if (dirtyRef.current) persist();
    else clearTimer();
  }, [clearTimer, persist]);

  const retrySave = useCallback(() => {
    setSnapshot((previous) => ({ ...previous, saveState: "saving" }));
    persist();
  }, [persist]);

  const dismissError = useCallback(() => {
    setSnapshot((previous) => ({
      ...previous,
      storageError: null,
      saveState: previous.saveState === "error" ? "idle" : previous.saveState,
    }));
  }, []);

  const exportJson = useCallback(
    () => JSON.stringify(valueRef.current, null, 2),
    [],
  );

  return {
    ...snapshot,
    commit,
    flush,
    retrySave,
    dismissError,
    exportJson,
  };
}

export interface ShenlunHubErrorsController
  extends Omit<LocalStoreController<ShenlunHubErrorsV1>, "value"> {
  value: ShenlunHubErrorsV1;
  record: (
    questionId: string,
    errorCode: string,
    input?: Omit<ShenlunHubErrorInput, "errorCode">,
  ) => void;
  update: (
    questionId: string,
    errorCode: string,
    patch: ShenlunHubErrorPatch,
  ) => void;
  confirm: (questionId: string, errorCode: string) => void;
  remove: (questionId: string, errorCode: string) => void;
}

export function useShenlunHubErrors(
  paperId: string,
): ShenlunHubErrorsController {
  const store = useShenlunHubStore(
    SHENLUN_HUB_ERRORS_STORAGE_KEY,
    emptyShenlunHubErrors,
    parseShenlunHubErrors,
  );
  const { commit } = store;

  const record = useCallback(
    (
      questionId: string,
      errorCode: string,
      input?: Omit<ShenlunHubErrorInput, "errorCode">,
    ) => {
      const key = shenlunHubErrorKey(paperId, questionId, errorCode);
      commit(
        (previous) =>
          recordShenlunHubError(previous, key, {
            errorCode,
            ...input,
          }),
        false,
      );
    },
    [commit, paperId],
  );

  const update = useCallback(
    (
      questionId: string,
      errorCode: string,
      patch: ShenlunHubErrorPatch,
    ) => {
      const key = shenlunHubErrorKey(paperId, questionId, errorCode);
      commit((previous) => updateShenlunHubErrorMetadata(previous, key, patch));
    },
    [commit, paperId],
  );

  const confirm = useCallback(
    (questionId: string, errorCode: string) => {
      const key = shenlunHubErrorKey(paperId, questionId, errorCode);
      commit((previous) => confirmShenlunHubErrorRecurrence(previous, key));
    },
    [commit, paperId],
  );

  const remove = useCallback(
    (questionId: string, errorCode: string) => {
      const key = shenlunHubErrorKey(paperId, questionId, errorCode);
      commit((previous) => removeShenlunHubError(previous, key));
    },
    [commit, paperId],
  );

  return { ...store, record, update, confirm, remove };
}

export interface ShenlunHubPlanController
  extends LocalStoreController<ShenlunHubPlanV1> {
  toggle: (week: number, itemId: string, completed: boolean) => void;
}

export function useShenlunHubPlan(): ShenlunHubPlanController {
  const store = useShenlunHubStore(
    SHENLUN_HUB_PLAN_STORAGE_KEY,
    emptyShenlunHubPlan,
    parseShenlunHubPlan,
  );
  const { commit } = store;

  const toggle = useCallback(
    (week: number, itemId: string, completed: boolean) => {
      commit((previous) =>
        setShenlunHubPlanItem(previous, week, itemId, completed),
      );
    },
    [commit],
  );

  return { ...store, toggle };
}
