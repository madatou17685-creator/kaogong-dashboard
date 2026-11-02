"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  SUANSUAN_STORAGE_KEY,
  emptySuansuanStorage,
  parseSuansuanStorage,
  recordSuansuanAttempt,
  recordSuansuanSession,
  setSuansuanLastConfig,
  setSuansuanSettings,
  type SuansuanConfig,
  type SuansuanRecordAttemptInput,
  type SuansuanSession,
  type SuansuanSettings,
  type SuansuanStorageV1,
} from "@kg/suansuan";

/**
 * 速算练习本机存储的 React 读写层（M20 SS3）
 *
 * key：`kg:suansuan:v1`（schema 与容错解析在 `@kg/suansuan`）。
 * - attempt 与 session 立即写；settings / lastConfig 走 500ms 防抖
 * - pagehide / visibilitychange(hidden) / 卸载前 flush
 * - 三态保存：saving / saved / error；写失败保留内存态、错误可见，
 *   页面提供「复制备份」，**绝不显示「已保存」**
 * - 同页 CustomEvent + 跨 Tab storage 事件同步；本页有未落盘改动时不覆盖
 * - 只存 attempts / sessions / wrong / lastConfig / settings，不存题库
 */

export type SuansuanSaveState = "idle" | "saving" | "saved" | "error";

export const SUANSUAN_AUTOSAVE_DELAY_MS = 500;
export const SUANSUAN_STORAGE_EVENT = "kg:suansuan:storage";

function describeError(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return String(error);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

interface Snapshot {
  ready: boolean;
  value: SuansuanStorageV1;
  saveState: SuansuanSaveState;
  savedAt: number | null;
  storageError: string | null;
}

export interface SuansuanStorageController extends Snapshot {
  /** 记一次作答；立即落盘 */
  recordAttempt: (input: SuansuanRecordAttemptInput) => void;
  /** 完成一组；立即落盘（同 id 由纯函数忽略） */
  recordSession: (session: SuansuanSession) => void;
  /** 只给整套/单题型开始时写；review 不调用 */
  saveConfig: (config: SuansuanConfig | null) => void;
  saveSettings: (settings: SuansuanSettings) => void;
  flush: () => void;
  retrySave: () => void;
  dismissError: () => void;
  exportJson: () => string;
}

export function useSuansuanStorage(): SuansuanStorageController {
  const [snapshot, setSnapshot] = useState<Snapshot>(() => ({
    ready: false,
    value: emptySuansuanStorage(),
    saveState: "idle",
    savedAt: null,
    storageError: null,
  }));

  const valueRef = useRef<SuansuanStorageV1>(snapshot.value);
  const dirtyRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const readStored = useCallback((): {
    value: SuansuanStorageV1;
    error: string | null;
  } => {
    if (typeof window === "undefined") {
      return { value: emptySuansuanStorage(), error: null };
    }
    try {
      return {
        value: parseSuansuanStorage(window.localStorage.getItem(SUANSUAN_STORAGE_KEY)),
        error: null,
      };
    } catch (error) {
      return {
        value: emptySuansuanStorage(),
        error: `无法读取本机存储（${describeError(error)}）。当前页面仍可操作，请用「复制备份」保留数据。`,
      };
    }
  }, []);

  const persist = useCallback((): boolean => {
    clearTimer();
    if (typeof window === "undefined") return true;
    try {
      window.localStorage.setItem(
        SUANSUAN_STORAGE_KEY,
        JSON.stringify(valueRef.current),
      );
      dirtyRef.current = false;
      setSnapshot((previous) => ({
        ...previous,
        saveState: "saved",
        savedAt: Date.now(),
        storageError: null,
      }));
      window.dispatchEvent(
        new CustomEvent(SUANSUAN_STORAGE_EVENT, {
          detail: { key: SUANSUAN_STORAGE_KEY },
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
  }, [clearTimer]);

  const schedulePersist = useCallback(() => {
    dirtyRef.current = true;
    setSnapshot((previous) => ({ ...previous, saveState: "saving" }));
    clearTimer();
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      persist();
    }, SUANSUAN_AUTOSAVE_DELAY_MS);
  }, [clearTimer, persist]);

  const commit = useCallback(
    (updater: (previous: SuansuanStorageV1) => SuansuanStorageV1, immediate = false): void => {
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
      if (!dirtyRef.current) return;
      try {
        window.localStorage.setItem(
          SUANSUAN_STORAGE_KEY,
          JSON.stringify(valueRef.current),
        );
        dirtyRef.current = false;
      } catch (caught) {
        setSnapshot((previous) => ({
          ...previous,
          saveState: "error",
          storageError: `保存失败（${describeError(caught)}）。改动仍保留在页面上，请用「复制备份」备份后重试。`,
        }));
      }
    };
  }, [clearTimer, readStored]);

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
      if (event.key === SUANSUAN_STORAGE_KEY) sync();
    };
    const onLocalUpdate = (event: Event): void => {
      if (!(event instanceof CustomEvent)) return;
      const detail: unknown = event.detail;
      if (!isRecord(detail) || detail.key !== SUANSUAN_STORAGE_KEY) return;
      sync();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(SUANSUAN_STORAGE_EVENT, onLocalUpdate);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(SUANSUAN_STORAGE_EVENT, onLocalUpdate);
    };
  }, [readStored]);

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

  const recordAttempt = useCallback(
    (input: SuansuanRecordAttemptInput) => {
      commit((previous) => recordSuansuanAttempt(previous, input), true);
    },
    [commit],
  );

  const recordSession = useCallback(
    (session: SuansuanSession) => {
      commit((previous) => recordSuansuanSession(previous, session), true);
    },
    [commit],
  );

  const saveConfig = useCallback(
    (config: SuansuanConfig | null) => {
      commit((previous) => setSuansuanLastConfig(previous, config));
    },
    [commit],
  );

  const saveSettings = useCallback(
    (settings: SuansuanSettings) => {
      commit((previous) => setSuansuanSettings(previous, settings));
    },
    [commit],
  );

  const exportJson = useCallback(() => JSON.stringify(valueRef.current, null, 2), []);

  return {
    ...snapshot,
    recordAttempt,
    recordSession,
    saveConfig,
    saveSettings,
    flush,
    retrySave,
    dismissError,
    exportJson,
  };
}
