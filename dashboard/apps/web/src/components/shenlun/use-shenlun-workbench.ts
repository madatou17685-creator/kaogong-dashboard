"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  emptyShenlunWorkbenchState,
  emptyShenlunWorkbenchStore,
  getShenlunWorkbenchFromStore,
  parseShenlunWorkbenchStore,
  SHENLUN_WORKBENCH_KEY,
  type ShenlunWorkbenchState,
  type ShenlunWorkbenchStoreV1,
} from "@/lib/shenlun-method-workbench-learning";

const SAVE_DEBOUNCE_MS = 400;

export type ShenlunWorkbenchSaveState = "idle" | "saving" | "saved" | "error";

export interface ShenlunWorkbenchProgress {
  ready: boolean;
  state: ShenlunWorkbenchState;
  hasStoredState: boolean;
  staleVersion: boolean;
  storageAvailable: boolean;
  saveState: ShenlunWorkbenchSaveState;
  storageError: string | null;
  update: (
    mutator: (current: ShenlunWorkbenchState) => ShenlunWorkbenchState,
  ) => void;
  setStage: (stage: ShenlunWorkbenchState["stage"]) => void;
  reset: () => void;
}

function describeError(error: unknown): string {
  return error instanceof Error && error.message.trim().length > 0
    ? error.message
    : String(error);
}

/**
 * 方法工作台本机状态（M63）
 *
 * - 只读写 `kg:shenlun-method-workbench:v1`；
 * - 首次操作后才落盘，避免打开页面就覆盖旧数据；
 * - 写入失败保留内存态，不阻断练习；
 * - 重置只清当前 questionKey。
 */
export function useShenlunWorkbench(
  questionKey: string,
  methodVersion: string,
): ShenlunWorkbenchProgress {
  const [store, setStore] = useState<ShenlunWorkbenchStoreV1>(
    emptyShenlunWorkbenchStore,
  );
  const [ready, setReady] = useState(false);
  const [storageAvailable, setStorageAvailable] = useState(true);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<ShenlunWorkbenchSaveState>("idle");
  const bootAtRef = useRef<number>(Date.now());
  const dirtyRef = useRef(false);
  const storeRef = useRef(store);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  storeRef.current = store;

  useEffect(() => {
    let available = true;
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(SHENLUN_WORKBENCH_KEY);
    } catch (error) {
      available = false;
      setStorageError(`本机存储不可用：${describeError(error)}`);
    }
    const parsed = parseShenlunWorkbenchStore(raw);
    setStore(parsed.store);
    setStorageAvailable(available);
    if (parsed.error) setStorageError(parsed.error);
    setReady(true);
  }, []);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== SHENLUN_WORKBENCH_KEY) return;
      // 本页有未落盘改动时，不用其他标签页的旧快照覆盖。
      if (dirtyRef.current) return;
      const parsed = parseShenlunWorkbenchStore(event.newValue);
      setStore(parsed.store);
      setStorageAvailable(true);
      if (parsed.error) setStorageError(parsed.error);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const derived = useMemo(
    () => getShenlunWorkbenchFromStore(store, questionKey, methodVersion),
    [store, questionKey, methodVersion],
  );  const state =
    derived.state ??
    emptyShenlunWorkbenchState(questionKey, methodVersion, bootAtRef.current);

  const persistNow = useCallback(() => {
    if (!dirtyRef.current) return;
    if (!storageAvailable) {
      setSaveState("error");
      return;
    }
    try {
      window.localStorage.setItem(
        SHENLUN_WORKBENCH_KEY,
        JSON.stringify(storeRef.current),
      );
      dirtyRef.current = false;
      setSaveState("saved");
      setStorageError(null);
    } catch (error) {
      setSaveState("error");
      setStorageError(
        `本机工作台写入失败（${describeError(error)}）；当前进度只保留在本页。`,
      );
    }
  }, [storageAvailable]);

  useEffect(() => {
    if (!ready || !dirtyRef.current) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      persistNow();
    }, SAVE_DEBOUNCE_MS);
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [store, ready, persistNow]);

  useEffect(() => {
    if (!ready) return;
    const flush = () => persistNow();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibility);
      flush();
    };
  }, [ready, persistNow]);

  const update = useCallback(
    (mutator: (current: ShenlunWorkbenchState) => ShenlunWorkbenchState) => {
      const now = Date.now();
      setStore((previous) => {
        const current =
          getShenlunWorkbenchFromStore(previous, questionKey, methodVersion)
            .state ?? emptyShenlunWorkbenchState(questionKey, methodVersion, now);
        const next = mutator(current);
        if (next === current) return previous;
        const completedAt =
          next.review.submitted && next.completedAt === null
            ? now
            : next.completedAt;
        const stamped: ShenlunWorkbenchState = {
          ...next,
          schemaVersion: 1,
          questionKey,
          methodVersion,
          updatedAt: now,
          completedAt,
        };
        return {
          ...previous,
          schemaVersion: 1,
          workbenches: {
            ...previous.workbenches,
            [questionKey]: stamped,
          },
        };
      });
      dirtyRef.current = true;
      setSaveState("saving");
    },
    [questionKey, methodVersion],
  );

  const setStage = useCallback(
    (stage: ShenlunWorkbenchState["stage"]) => {
      update((current) => ({ ...current, stage }));
    },
    [update],
  );

  const reset = useCallback(() => {
    const now = Date.now();
    setStore((previous) => {
      const nextWorkbenches = { ...previous.workbenches };
      delete nextWorkbenches[questionKey];
      return {
        ...previous,
        schemaVersion: 1,
        workbenches: nextWorkbenches,
      };
    });
    dirtyRef.current = true;
    setSaveState("saving");
    setStorageError(null);
    bootAtRef.current = now;
  }, [questionKey]);

  return {
    ready,
    state,
    hasStoredState: derived.status === "ok",
    staleVersion: derived.status === "version-mismatch",
    storageAvailable,
    saveState,
    storageError,
    update,
    setStage,
    reset,
  };
}
