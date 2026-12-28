"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  SUANSUAN_INFINITE_STORAGE_KEY,
  emptyInfiniteStorage,
  mergeInfiniteStorage,
  parseInfiniteStorage,
  recordInfiniteAttempt,
  recordInfiniteSession,
  setInfiniteLastConfig,
  type InfiniteDrillConfig,
  type InfiniteSessionRecord,
  type RecordInfiniteAttemptInput,
  type SuansuanInfiniteStorageV1,
} from "@kg/suansuan";
import type { SuansuanSaveState } from "@/components/suansuan/use-suansuan-storage";

export const SUANSUAN_INFINITE_STORAGE_EVENT = "kg:suansuan:infinite:storage";

function hasEntries(storage: SuansuanInfiniteStorageV1): boolean {
  return (
    storage.attempts.length > 0 ||
    storage.sessions.length > 0 ||
    Object.keys(storage.wrong).length > 0 ||
    storage.lastConfig !== null
  );
}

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
  value: SuansuanInfiniteStorageV1;
  saveState: SuansuanSaveState;
  savedAt: number | null;
  storageError: string | null;
}

export interface InfiniteStorageController extends Snapshot {
  recordAttempt: (input: RecordInfiniteAttemptInput) => void;
  recordSession: (session: InfiniteSessionRecord) => void;
  saveLastConfig: (config: InfiniteDrillConfig | null) => void;
  retrySave: () => void;
  dismissError: () => void;
  exportJson: () => string;
}

export function useInfiniteStorage(): InfiniteStorageController {
  const [snapshot, setSnapshot] = useState<Snapshot>(() => ({
    ready: false,
    value: emptyInfiniteStorage(),
    saveState: "idle",
    savedAt: null,
    storageError: null,
  }));

  const valueRef = useRef<SuansuanInfiniteStorageV1>(snapshot.value);
  const dirtyRef = useRef(false);
  const mountedRef = useRef(true);

  const readStored = useCallback((): {
    value: SuansuanInfiniteStorageV1;
    error: string | null;
  } => {
    if (typeof window === "undefined") {
      return { value: emptyInfiniteStorage(), error: null };
    }
    try {
      return {
        value: parseInfiniteStorage(
          window.localStorage.getItem(SUANSUAN_INFINITE_STORAGE_KEY),
        ),
        error: null,
      };
    } catch (error) {
      return {
        value: emptyInfiniteStorage(),
        error: `无法读取高频速算本机存储（${describeError(error)}）。当前页面仍可操作，请用「复制备份」保留数据。`,
      };
    }
  }, []);

  const syncToServer = useCallback(
    async (
      state: SuansuanInfiniteStorageV1,
      options?: { keepalive?: boolean },
    ): Promise<boolean> => {
      try {
        const body = JSON.stringify({
          action: "suansuan-infinite-state",
          state,
        });
        const useKeepalive =
          options?.keepalive === true && body.length <= 60_000;
        const res = await fetch("/api/learning", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
          ...(useKeepalive ? { keepalive: true } : {}),
        });
        if (!res.ok) {
          const errJson = (await res.json().catch(() => null)) as {
            error?: string;
          } | null;
          throw new Error(errJson?.error ?? `HTTP ${res.status}`);
        }
        if (mountedRef.current) {
          setSnapshot((previous) => ({
            ...previous,
            saveState: "saved",
            savedAt: Date.now(),
            storageError: null,
          }));
        }
        return true;
      } catch (error) {
        if (mountedRef.current) {
          setSnapshot((previous) => ({
            ...previous,
            saveState: "error",
            storageError: `高频速算同步到 learning.db 失败（${describeError(error)}）。本机改动仍保留，请重试或复制备份。`,
          }));
        }
        return false;
      }
    },
    [],
  );

  const persist = useCallback(
    (options?: { keepalive?: boolean }): boolean => {
      if (typeof window === "undefined") return true;
      try {
        window.localStorage.setItem(
          SUANSUAN_INFINITE_STORAGE_KEY,
          JSON.stringify(valueRef.current),
        );
        dirtyRef.current = false;
        if (mountedRef.current) {
          setSnapshot((previous) => ({
            ...previous,
            saveState: "saving",
            storageError: null,
          }));
        }
        window.dispatchEvent(
          new CustomEvent(SUANSUAN_INFINITE_STORAGE_EVENT, {
            detail: { key: SUANSUAN_INFINITE_STORAGE_KEY },
          }),
        );
        void syncToServer(valueRef.current, options);
        return true;
      } catch (error) {
        dirtyRef.current = true;
        if (mountedRef.current) {
          setSnapshot((previous) => ({
            ...previous,
            saveState: "error",
            storageError: `保存高频速算记录失败（${describeError(error)}）。改动仍保留在页面上。`,
          }));
        }
        return false;
      }
    },
    [syncToServer],
  );

  const commit = useCallback(
    (updater: (prev: SuansuanInfiniteStorageV1) => SuansuanInfiniteStorageV1) => {
      const next = updater(valueRef.current);
      if (next === valueRef.current) return;
      valueRef.current = next;
      dirtyRef.current = true;
      setSnapshot((previous) => ({ ...previous, value: next }));
      persist();
    },
    [persist],
  );

  useEffect(() => {
    mountedRef.current = true;
    const stored = readStored();
    valueRef.current = stored.value;
    setSnapshot({
      ready: true,
      value: stored.value,
      saveState: "idle",
      savedAt: null,
      storageError: stored.error,
    });

    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/learning?mode=suansuan-infinite", {
          cache: "no-store",
        });
        if (!res.ok || cancelled) return;
        const json = (await res.json()) as { state?: unknown };
        if (cancelled) return;
        const serverValue =
          json.state !== null && json.state !== undefined
            ? parseInfiniteStorage(json.state)
            : null;
        const currentLocal = valueRef.current;

        if (serverValue === null) {
          if (hasEntries(currentLocal)) {
            await syncToServer(currentLocal);
          }
          return;
        }

        const merged = mergeInfiniteStorage(serverValue, currentLocal);
        const mergedJson = JSON.stringify(merged);
        const localChanged = mergedJson !== JSON.stringify(currentLocal);
        const serverChanged = mergedJson !== JSON.stringify(serverValue);

        if (localChanged && !cancelled) {
          valueRef.current = merged;
          try {
            window.localStorage.setItem(
              SUANSUAN_INFINITE_STORAGE_KEY,
              mergedJson,
            );
            window.dispatchEvent(
              new CustomEvent(SUANSUAN_INFINITE_STORAGE_EVENT, {
                detail: { key: SUANSUAN_INFINITE_STORAGE_KEY },
              }),
            );
          } catch {
            // 忽略本地镜像异常
          }
          setSnapshot((previous) => ({ ...previous, value: merged }));
        }
        if (serverChanged && !cancelled) {
          await syncToServer(merged);
        }
      } catch {
        // 离线保留 localStorage
      }
    })();

    return () => {
      cancelled = true;
      mountedRef.current = false;
      if (dirtyRef.current) {
        try {
          window.localStorage.setItem(
            SUANSUAN_INFINITE_STORAGE_KEY,
            JSON.stringify(valueRef.current),
          );
          dirtyRef.current = false;
          void syncToServer(valueRef.current, { keepalive: true });
        } catch {
          // 忽略卸载期错误
        }
      }
    };
  }, [readStored, syncToServer]);

  useEffect(() => {
    const onHide = (): void => {
      if (document.visibilityState === "hidden" && dirtyRef.current) {
        persist({ keepalive: true });
      }
    };
    const onPageHide = (): void => {
      if (dirtyRef.current) persist({ keepalive: true });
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
      if (event.key === SUANSUAN_INFINITE_STORAGE_KEY) sync();
    };
    const onLocal = (event: Event): void => {
      if (!(event instanceof CustomEvent)) return;
      const detail: unknown = event.detail;
      if (!isRecord(detail) || detail.key !== SUANSUAN_INFINITE_STORAGE_KEY) {
        return;
      }
      sync();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(SUANSUAN_INFINITE_STORAGE_EVENT, onLocal);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(SUANSUAN_INFINITE_STORAGE_EVENT, onLocal);
    };
  }, [readStored]);

  const recordAttempt = useCallback(
    (input: RecordInfiniteAttemptInput) => {
      commit((prev) => recordInfiniteAttempt(prev, input));
    },
    [commit],
  );

  const recordSession = useCallback(
    (session: InfiniteSessionRecord) => {
      commit((prev) => recordInfiniteSession(prev, session));
    },
    [commit],
  );

  const saveLastConfig = useCallback(
    (config: InfiniteDrillConfig | null) => {
      commit((prev) => setInfiniteLastConfig(prev, config));
    },
    [commit],
  );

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
    recordAttempt,
    recordSession,
    saveLastConfig,
    retrySave,
    dismissError,
    exportJson,
  };
}
