"use client";

import { useEffect, useRef, useState } from "react";
import {
  SHENLUN_STORAGE_KEY,
  emptyShenlunProgress,
  readShenlunProgressResult,
  type ShenlunProgressReadStatus,
  type ShenlunProgressV1,
} from "@/lib/shenlun-learning";
import { SHENLUN_PROGRESS_EVENT } from "@/components/tutorial/use-shenlun-progress";

/**
 * 只读订阅 `kg:shenlun:v1`（M22.2 列表/统计用）
 *
 * 不写存储；同标签页写入通过 `SHENLUN_PROGRESS_EVENT` 即时刷新，
 * 跨标签页通过 `storage` 事件。坏数据回退空进度，但把状态暴露给调用方。
 */
export function useShenlunBankProgress(): {
  ready: boolean;
  progress: ShenlunProgressV1;
  status: ShenlunProgressReadStatus;
  error: string | null;
  reload: () => void;
} {
  const [progress, setProgress] = useState<ShenlunProgressV1>(
    emptyShenlunProgress,
  );
  const [status, setStatus] =
    useState<ShenlunProgressReadStatus>("empty");
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const mountedRef = useRef(true);

  const reload = (): void => {
    if (!mountedRef.current) return;
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(SHENLUN_STORAGE_KEY);
    } catch {
      raw = null;
    }
    const result = readShenlunProgressResult(raw);
    setProgress(result.progress);
    setStatus(result.status);
    setError(
      result.status === "unreadable"
        ? "本机申论数据无法解析；请到作答页导出原始数据后重置。"
        : result.status === "version-mismatch"
          ? `本机申论数据版本为 ${String(result.rawSchemaVersion)}，当前只支持 v1。`
          : null,
    );
  };

  useEffect(() => {
    mountedRef.current = true;
    reload();
    setReady(true);
    const onStorage = (event: StorageEvent): void => {
      if (event.key === null || event.key === SHENLUN_STORAGE_KEY) reload();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(SHENLUN_PROGRESS_EVENT, reload);
    window.addEventListener("focus", reload);
    return () => {
      mountedRef.current = false;
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(SHENLUN_PROGRESS_EVENT, reload);
      window.removeEventListener("focus", reload);
    };
  }, []);

  return { ready, progress, status, error, reload };
}
