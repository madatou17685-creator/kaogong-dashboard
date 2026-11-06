"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  createEmptyShenlunTemplateStore,
  deleteShenlunSavedTemplate,
  incrementShenlunTemplateUsage,
  parseShenlunTemplateStore,
  saveShenlunTemplate,
  serializeShenlunTemplateStore,
  SHENLUN_TEMPLATE_STORAGE_KEY,
  upsertShenlunTemplateDraft,
  type ShenlunSavedTemplate,
  type ShenlunTemplateDraft,
  type ShenlunTemplateStoreV1,
} from "@/lib/shenlun-template";

export const SHENLUN_TEMPLATE_EVENT = "kg:shenlun-template:storage";

export interface ShenlunTemplateController {
  ready: boolean;
  store: ShenlunTemplateStoreV1;
  storageError: string | null;
  getDraft: (key: string) => ShenlunTemplateDraft | null;
  saveDraft: (draft: ShenlunTemplateDraft) => void;
  saveAsTemplate: (
    draft: ShenlunTemplateDraft,
    name: string,
    id?: string,
  ) => ShenlunSavedTemplate | null;
  deleteSaved: (id: string) => void;
  incrementUsage: (id: string) => void;
  reload: () => void;
}

function describeError(error: unknown): string {
  return error instanceof Error && error.message.trim().length > 0
    ? error.message
    : String(error);
}

/**
 * `kg:shenlun-template:v1` 的 React 读写层（M27）
 *
 * 与正式作答完全分开：不写 kg:shenlun:v1，不生成 attempt。
 * 同页用 CustomEvent 同步，跨 Tab 用 storage 事件；坏数据回退空态。
 */
export function useShenlunTemplateStore(): ShenlunTemplateController {
  const [store, setStore] = useState<ShenlunTemplateStoreV1>(
    createEmptyShenlunTemplateStore,
  );
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const storeRef = useRef<ShenlunTemplateStoreV1>(store);

  const readStored = useCallback((): void => {
    try {
      const raw = window.localStorage.getItem(SHENLUN_TEMPLATE_STORAGE_KEY);
      const parsed = parseShenlunTemplateStore(raw);
      storeRef.current = parsed;
      setStore(parsed);
      setStorageError(null);
    } catch (error) {
      const empty = createEmptyShenlunTemplateStore();
      storeRef.current = empty;
      setStore(empty);
      setStorageError(
        `无法读取模板（${describeError(error)}）；本次不阻塞作答。`,
      );
    }
  }, []);

  useEffect(() => {
    readStored();
    setReady(true);
    const sync = (): void => readStored();
    const onStorage = (event: StorageEvent): void => {
      if (event.key === null || event.key === SHENLUN_TEMPLATE_STORAGE_KEY) {
        sync();
      }
    };
    const onLocal = (): void => sync();
    window.addEventListener("storage", onStorage);
    window.addEventListener(SHENLUN_TEMPLATE_EVENT, onLocal);
    window.addEventListener("focus", sync);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(SHENLUN_TEMPLATE_EVENT, onLocal);
      window.removeEventListener("focus", sync);
    };
  }, [readStored]);

  const persist = useCallback((next: ShenlunTemplateStoreV1): void => {
    storeRef.current = next;
    setStore(next);
    try {
      window.localStorage.setItem(
        SHENLUN_TEMPLATE_STORAGE_KEY,
        serializeShenlunTemplateStore(next),
      );
      setStorageError(null);
      window.dispatchEvent(new Event(SHENLUN_TEMPLATE_EVENT));
    } catch (error) {
      setStorageError(
        `保存模板失败（${describeError(error)}）；页面仍可继续，但刷新后可能丢失。`,
      );
    }
  }, []);

  const getDraft = useCallback((key: string): ShenlunTemplateDraft | null => {
    return storeRef.current.drafts[key] ?? null;
  }, []);

  const saveDraft = useCallback(
    (draft: ShenlunTemplateDraft): void => {
      persist(upsertShenlunTemplateDraft(storeRef.current, draft));
    },
    [persist],
  );

  const saveAsTemplate = useCallback(
    (
      draft: ShenlunTemplateDraft,
      name: string,
      id?: string,
    ): ShenlunSavedTemplate | null => {
      const result = saveShenlunTemplate(storeRef.current, draft, name, {
        ...(id ? { id } : {}),
      });
      persist(result.store);
      return result.saved;
    },
    [persist],
  );

  const deleteSaved = useCallback(
    (id: string): void => {
      persist(deleteShenlunSavedTemplate(storeRef.current, id));
    },
    [persist],
  );

  const incrementUsage = useCallback(
    (id: string): void => {
      persist(incrementShenlunTemplateUsage(storeRef.current, id));
    },
    [persist],
  );

  return {
    ready,
    store,
    storageError,
    getDraft,
    saveDraft,
    saveAsTemplate,
    deleteSaved,
    incrementUsage,
    reload: readStored,
  };
}
