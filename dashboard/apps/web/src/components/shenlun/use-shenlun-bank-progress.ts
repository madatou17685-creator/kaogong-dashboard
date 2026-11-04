"use client";

import { useEffect, useRef, useState } from "react";
import {
  SHENLUN_STORAGE_KEY,
  emptyShenlunProgress,
  parseShenlunProgress,
  type ShenlunProgressV1,
} from "@/lib/shenlun-learning";

/**
 * 只读订阅 `kg:shenlun:v1`（M22.2 列表/统计用）
 *
 * 不写存储；同标签页写入由 `storage` 事件之外的组件各自刷新。
 * 读到坏 JSON 时回退空进度，不在页面上抛错。
 */
export function useShenlunBankProgress(): {
  ready: boolean;
  progress: ShenlunProgressV1;
  reload: () => void;
} {
  const [progress, setProgress] = useState<ShenlunProgressV1>(
    emptyShenlunProgress,
  );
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
    setProgress(parseShenlunProgress(raw));
  };

  useEffect(() => {
    mountedRef.current = true;
    reload();
    setReady(true);
    const onStorage = (event: StorageEvent): void => {
      if (event.key === SHENLUN_STORAGE_KEY) reload();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", reload);
    return () => {
      mountedRef.current = false;
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", reload);
    };
  }, []);

  return { ready, progress, reload };
}
