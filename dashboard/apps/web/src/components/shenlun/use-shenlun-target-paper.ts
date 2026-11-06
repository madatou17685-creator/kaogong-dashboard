"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEFAULT_SHENLUN_TARGET_PAPER_ID,
  isShenlunCompletePaperId,
  parseShenlunTargetPaper,
  serializeShenlunTargetPaper,
  SHENLUN_TARGET_PAPER_KEY,
} from "@/lib/shenlun-target-paper";

export const SHENLUN_TARGET_PAPER_EVENT = "kg:shenlun-hub:target";

export interface ShenlunTargetPaperController {
  ready: boolean;
  targetPaperId: string | null;
  storageError: string | null;
  setTarget: (paperId: string) => void;
  reload: () => void;
}

function describeError(error: unknown): string {
  return error instanceof Error && error.message.trim().length > 0
    ? error.message
    : String(error);
}

/**
 * `kg:shenlun-hub:v1:target` 的 React 读写层（M24.9）
 *
 * 只接受完整卷；坏数据返回 null，由 currentPaper 链回退 2026。
 * 不写 `kg:shenlun-paper:v1`，也不改计划原文。
 */
export function useShenlunTargetPaper(): ShenlunTargetPaperController {
  const [targetPaperId, setTargetPaperId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const targetRef = useRef<string | null>(null);

  const readStored = useCallback((): void => {
    try {
      const parsed = parseShenlunTargetPaper(
        window.localStorage.getItem(SHENLUN_TARGET_PAPER_KEY),
      );
      targetRef.current = parsed;
      setTargetPaperId(parsed);
      setStorageError(null);
    } catch (error) {
      targetRef.current = null;
      setTargetPaperId(null);
      setStorageError(
        `无法读取目标卷（${describeError(error)}）；已回退 ${DEFAULT_SHENLUN_TARGET_PAPER_ID}。`,
      );
    }
  }, []);

  useEffect(() => {
    readStored();
    setReady(true);
    const sync = (): void => readStored();
    const onStorage = (event: StorageEvent): void => {
      if (event.key === null || event.key === SHENLUN_TARGET_PAPER_KEY) {
        sync();
      }
    };
    const onLocal = (): void => sync();
    window.addEventListener("storage", onStorage);
    window.addEventListener(SHENLUN_TARGET_PAPER_EVENT, onLocal);
    window.addEventListener("focus", sync);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(SHENLUN_TARGET_PAPER_EVENT, onLocal);
      window.removeEventListener("focus", sync);
    };
  }, [readStored]);

  const setTarget = useCallback((paperId: string): void => {
    if (!isShenlunCompletePaperId(paperId)) return;
    targetRef.current = paperId;
    setTargetPaperId(paperId);
    try {
      window.localStorage.setItem(
        SHENLUN_TARGET_PAPER_KEY,
        serializeShenlunTargetPaper(paperId),
      );
      setStorageError(null);
      window.dispatchEvent(new Event(SHENLUN_TARGET_PAPER_EVENT));
    } catch (error) {
      setStorageError(
        `保存目标卷失败（${describeError(error)}）；当前页面仍使用 ${paperId}。`,
      );
    }
  }, []);

  return {
    ready,
    targetPaperId,
    storageError,
    setTarget,
    reload: readStored,
  };
}
