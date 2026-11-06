"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  clearShenlunEssayOutline,
  createEmptyShenlunEssayOutlineStore,
  parseShenlunEssayOutlineStore,
  readShenlunEssayOutline,
  serializeShenlunEssayOutlineStore,
  SHENLUN_ESSAY_OUTLINE_STORAGE_KEY,
  updateShenlunEssayOutline,
  type ShenlunEssayOutline,
  type ShenlunEssayOutlineStore,
} from "@/lib/shenlun-essay-outline";

export const SHENLUN_ESSAY_OUTLINE_EVENT =
  "kg:shenlun-essay-outline:storage";

export interface ShenlunEssayOutlineController {
  ready: boolean;
  store: ShenlunEssayOutlineStore;
  storageError: string | null;
  get: (questionKey: string) => ShenlunEssayOutline | null;
  update: (
    questionKey: string,
    patch: Partial<Omit<ShenlunEssayOutline, "updatedAt">>,
  ) => void;
  clear: (questionKey: string) => void;
  reload: () => void;
}

function describeError(error: unknown): string {
  return error instanceof Error && error.message.trim().length > 0
    ? error.message
    : String(error);
}

/**
 * `kg:shenlun-essay-outline:v1` 的 React 读写层（M26）
 *
 * 与正式作答完全分开：不写 kg:shenlun:v1，不生成 attempt。
 * 同页用 CustomEvent 同步，跨 Tab 用 storage 事件；坏数据回退空态。
 */
export function useShenlunEssayOutline(): ShenlunEssayOutlineController {
  const [store, setStore] = useState<ShenlunEssayOutlineStore>(
    createEmptyShenlunEssayOutlineStore,
  );
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const storeRef = useRef<ShenlunEssayOutlineStore>(store);

  const readStored = useCallback((): void => {
    try {
      const raw = window.localStorage.getItem(
        SHENLUN_ESSAY_OUTLINE_STORAGE_KEY,
      );
      const parsed = parseShenlunEssayOutlineStore(raw);
      storeRef.current = parsed;
      setStore(parsed);
      setStorageError(null);
    } catch (error) {
      const empty = createEmptyShenlunEssayOutlineStore();
      storeRef.current = empty;
      setStore(empty);
      setStorageError(
        `无法读取提纲（${describeError(error)}）；本次不阻塞作答。`,
      );
    }
  }, []);

  useEffect(() => {
    readStored();
    setReady(true);
    const sync = (): void => readStored();
    const onStorage = (event: StorageEvent): void => {
      if (event.key === null || event.key === SHENLUN_ESSAY_OUTLINE_STORAGE_KEY) {
        sync();
      }
    };
    const onLocal = (): void => sync();
    window.addEventListener("storage", onStorage);
    window.addEventListener(SHENLUN_ESSAY_OUTLINE_EVENT, onLocal);
    window.addEventListener("focus", sync);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(SHENLUN_ESSAY_OUTLINE_EVENT, onLocal);
      window.removeEventListener("focus", sync);
    };
  }, [readStored]);

  const persist = useCallback((next: ShenlunEssayOutlineStore): void => {
    storeRef.current = next;
    setStore(next);
    try {
      window.localStorage.setItem(
        SHENLUN_ESSAY_OUTLINE_STORAGE_KEY,
        serializeShenlunEssayOutlineStore(next),
      );
      setStorageError(null);
      window.dispatchEvent(new Event(SHENLUN_ESSAY_OUTLINE_EVENT));
    } catch (error) {
      setStorageError(
        `保存提纲失败（${describeError(error)}）；页面仍可继续，但刷新后可能丢失。`,
      );
    }
  }, []);

  const update = useCallback(
    (
      questionKey: string,
      patch: Partial<Omit<ShenlunEssayOutline, "updatedAt">>,
    ): void => {
      persist(
        updateShenlunEssayOutline(storeRef.current, questionKey, patch),
      );
    },
    [persist],
  );

  const clear = useCallback(
    (questionKey: string): void => {
      persist(clearShenlunEssayOutline(storeRef.current, questionKey));
    },
    [persist],
  );

  const get = useCallback(
    (questionKey: string): ShenlunEssayOutline | null =>
      readShenlunEssayOutline(storeRef.current, questionKey),
    [],
  );

  return {
    ready,
    store,
    storageError,
    get,
    update,
    clear,
    reload: readStored,
  };
}
