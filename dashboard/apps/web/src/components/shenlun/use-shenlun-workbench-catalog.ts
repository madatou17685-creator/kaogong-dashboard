"use client";

import { useEffect, useState } from "react";
import {
  emptyShenlunWorkbenchStore,
  parseShenlunWorkbenchStore,
  SHENLUN_WORKBENCH_KEY,
  type ShenlunWorkbenchStoreV1,
} from "@/lib/shenlun-method-workbench-learning";

export interface ShenlunWorkbenchCatalogProgress {
  ready: boolean;
  store: ShenlunWorkbenchStoreV1;
  error: string | null;
}

/**
 * 工作台目录的只读进度（M64）
 *
 * 一次读取 `kg:shenlun-method-workbench:v1`，不按题创建编辑 hook；
 * 监听 storage + focus，跨标签页/回到页面时刷新。
 */
export function useShenlunWorkbenchCatalog(): ShenlunWorkbenchCatalogProgress {
  const [store, setStore] = useState<ShenlunWorkbenchStoreV1>(
    emptyShenlunWorkbenchStore,
  );
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const read = (): void => {
      let raw: string | null = null;
      try {
        raw = window.localStorage.getItem(SHENLUN_WORKBENCH_KEY);
      } catch (readError) {
        setStore(emptyShenlunWorkbenchStore());
        setError(
          `本机工作台读取失败：${
            readError instanceof Error ? readError.message : String(readError)
          }`,
        );
        return;
      }
      const parsed = parseShenlunWorkbenchStore(raw);
      setStore(parsed.store);
      setError(parsed.error);
    };

    read();
    setReady(true);
    const onStorage = (event: StorageEvent): void => {
      if (event.key === null || event.key === SHENLUN_WORKBENCH_KEY) read();
    };
    const onFocus = (): void => read();
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  return { ready, store, error };
}
