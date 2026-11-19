"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  abandonPaperSession,
  completePaperSession,
  emptyShenlunPaperSessions,
  mergeShenlunPaperSessions,
  parseShenlunPaperSessions,
  SHENLUN_PAPER_SESSION_KEY,
  startPaperSession,
  touchPaperSession,
  type ShenlunPaperSessionV1,
} from "@/lib/shenlun-paper-session";

export const SHENLUN_PAPER_SESSION_EVENT = "kg:shenlun-paper:storage";

export interface ShenlunPaperSessionController {
  ready: boolean;
  sessions: ShenlunPaperSessionV1;
  storageError: string | null;
  start: (paperId: string, now?: number) => void;
  touch: (paperId: string, questionId: string) => void;
  complete: (paperId: string, now?: number) => void;
  abandon: (paperId: string) => void;
  reload: () => void;
}

function describeError(error: unknown): string {
  return error instanceof Error && error.message.trim().length > 0
    ? error.message
    : String(error);
}

/**
 * `kg:shenlun-paper:v1` 的 React 读写层（M24.6）
 *
 * 写入立即落盘；同页 `CustomEvent` + 跨 Tab `storage` 同步。
 * 损坏数据由 parser 回退空态，不阻塞题库/作答页。
 */
export function useShenlunPaperSessions(): ShenlunPaperSessionController {
  const [sessions, setSessions] = useState<ShenlunPaperSessionV1>(
    emptyShenlunPaperSessions,
  );
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const sessionsRef = useRef<ShenlunPaperSessionV1>(sessions);

  const readStored = useCallback((merge = false): void => {
    try {
      const raw = window.localStorage.getItem(SHENLUN_PAPER_SESSION_KEY);
      const parsed = parseShenlunPaperSessions(raw);
      const next = merge
        ? mergeShenlunPaperSessions(sessionsRef.current, parsed)
        : parsed;
      sessionsRef.current = next;
      setSessions(next);
      setStorageError(null);
    } catch (error) {
      const empty = emptyShenlunPaperSessions();
      sessionsRef.current = empty;
      setSessions(empty);
      setStorageError(
        `无法读取整卷会话（${describeError(error)}）；本次不阻塞题库与作答。`,
      );
    }
  }, []);

  useEffect(() => {
    readStored();
    setReady(true);
    const sync = (): void => readStored(true);
    const onStorage = (event: StorageEvent): void => {
      if (event.key === null || event.key === SHENLUN_PAPER_SESSION_KEY) {
        sync();
      }
    };
    const onLocal = (): void => sync();
    window.addEventListener("storage", onStorage);
    window.addEventListener(SHENLUN_PAPER_SESSION_EVENT, onLocal);
    window.addEventListener("focus", sync);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(SHENLUN_PAPER_SESSION_EVENT, onLocal);
      window.removeEventListener("focus", sync);
    };
  }, [readStored]);

  const persist = useCallback((next: ShenlunPaperSessionV1): void => {
    sessionsRef.current = next;
    setSessions(next);
    try {
      window.localStorage.setItem(
        SHENLUN_PAPER_SESSION_KEY,
        JSON.stringify(next),
      );
      setStorageError(null);
      window.dispatchEvent(new Event(SHENLUN_PAPER_SESSION_EVENT));
    } catch (error) {
      setStorageError(
        `保存整卷会话失败（${describeError(error)}）；页面仍可继续，但刷新后可能丢失。`,
      );
    }
  }, []);

  const start = useCallback(
    (paperId: string, now: number = Date.now()): void => {
      persist(startPaperSession(sessionsRef.current, paperId, now));
    },
    [persist],
  );

  const touch = useCallback(
    (paperId: string, questionId: string): void => {
      persist(touchPaperSession(sessionsRef.current, paperId, questionId));
    },
    [persist],
  );

  const complete = useCallback(
    (paperId: string, now: number = Date.now()): void => {
      persist(completePaperSession(sessionsRef.current, paperId, now));
    },
    [persist],
  );

  const abandon = useCallback(
    (paperId: string): void => {
      persist(abandonPaperSession(sessionsRef.current, paperId));
    },
    [persist],
  );

  return {
    ready,
    sessions,
    storageError,
    start,
    touch,
    complete,
    abandon,
    reload: readStored,
  };
}
