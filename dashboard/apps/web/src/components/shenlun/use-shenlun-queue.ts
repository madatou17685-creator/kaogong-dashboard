"use client";

import { useCallback, useEffect, useState } from "react";
import {
  createShenlunQueue,
  parseShenlunQueue,
  SHENLUN_QUEUE_KEY,
  type ShenlunQueueV1,
} from "@/lib/shenlun-queue";
import type { ShenlunBankProvince } from "@kg/tutorial";

export const SHENLUN_QUEUE_EVENT = "kg:shenlun-queue:storage";

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function useShenlunQueue() {
  const [queue, setQueue] = useState<ShenlunQueueV1 | null>(null);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);

  const readStored = useCallback((): void => {
    try {
      const next = parseShenlunQueue(
        window.localStorage.getItem(SHENLUN_QUEUE_KEY),
      );
      setQueue(next);
      setStorageError(null);
    } catch (error) {
      setQueue(null);
      setStorageError(`读取连续训练队列失败（${describeError(error)}）。`);
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    readStored();
    const onStorage = (event: StorageEvent): void => {
      if (event.key === null || event.key === SHENLUN_QUEUE_KEY) readStored();
    };
    const onLocal = (): void => readStored();
    window.addEventListener("storage", onStorage);
    window.addEventListener(SHENLUN_QUEUE_EVENT, onLocal);
    window.addEventListener("focus", readStored);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(SHENLUN_QUEUE_EVENT, onLocal);
      window.removeEventListener("focus", readStored);
    };
  }, [readStored]);

  const persist = useCallback((next: ShenlunQueueV1 | null): void => {
    setQueue(next);
    try {
      if (next) {
        window.localStorage.setItem(SHENLUN_QUEUE_KEY, JSON.stringify(next));
      } else {
        window.localStorage.removeItem(SHENLUN_QUEUE_KEY);
      }
      setStorageError(null);
      window.dispatchEvent(new Event(SHENLUN_QUEUE_EVENT));
    } catch (error) {
      setStorageError(
        `保存连续训练队列失败（${describeError(error)}）；刷新后可能丢失。`,
      );
    }
  }, []);

  const start = useCallback(
    (
      items: readonly string[],
      province: ShenlunBankProvince,
      label: string | null = null,
      now: number = Date.now(),
    ): ShenlunQueueV1 | null => {
      const next = createShenlunQueue({ items, province, label, now });
      persist(next);
      return next;
    },
    [persist],
  );

  const clear = useCallback((): void => {
    persist(null);
  }, [persist]);

  return {
    ready,
    queue,
    storageError,
    start,
    clear,
    reload: readStored,
  };
}
