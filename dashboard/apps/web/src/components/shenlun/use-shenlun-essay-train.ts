"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  clearShenlunEssayTrainDraft,
  createEmptyShenlunEssayTrainStore,
  evaluateShenlunEssayTrainAttempt,
  parseShenlunEssayTrainStore,
  readShenlunEssayTrainEntry,
  recordShenlunEssayTrainStep,
  saveShenlunEssayTrainDraft,
  serializeShenlunEssayTrainStore,
  SHENLUN_ESSAY_TRAIN_STORAGE_KEY,
  submitShenlunEssayTrainAttempt,
  type ShenlunEssayTrainAttempt,
  type ShenlunEssayTrainEntry,
  type ShenlunEssayTrainEvaluation,
  type ShenlunEssayTrainStepKey,
  type ShenlunEssayTrainStoreV1,
} from "@/lib/shenlun-essay-train";
import type { ShenlunEssayRoleKey } from "@kg/tutorial/shenlun-essay-drills";

export const SHENLUN_ESSAY_TRAIN_EVENT = "kg:shenlun-essay-train:storage";

export interface ShenlunEssayTrainController {
  ready: boolean;
  store: ShenlunEssayTrainStoreV1;
  storageError: string | null;
  get: (questionKey: string) => ShenlunEssayTrainEntry | null;
  recordStep: (
    questionKey: string,
    step: ShenlunEssayTrainStepKey,
    payload: {
      choice?: number;
      roles?: Partial<Record<ShenlunEssayRoleKey, number[]>>;
    },
    correct: boolean,
  ) => void;
  saveDraft: (questionKey: string, text: string) => void;
  submit: (
    questionKey: string,
    text: string,
  ) => ShenlunEssayTrainAttempt | null;
  evaluate: (
    questionKey: string,
    evaluation: ShenlunEssayTrainEvaluation,
    attemptId?: string,
  ) => void;
  clearDraft: (questionKey: string) => void;
  reload: () => void;
}

function describeError(error: unknown): string {
  return error instanceof Error && error.message.trim().length > 0
    ? error.message
    : String(error);
}

/**
 * `kg:shenlun-essay-train:v1` 的 React 读写层（M29）
 *
 * 与正式作答完全分开：不写 kg:shenlun:v1，不生成 attempt。
 * 同页用 CustomEvent 同步，跨 Tab 用 storage 事件；坏数据回退空态。
 */
export function useShenlunEssayTrain(): ShenlunEssayTrainController {
  const [store, setStore] = useState<ShenlunEssayTrainStoreV1>(
    createEmptyShenlunEssayTrainStore,
  );
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const storeRef = useRef<ShenlunEssayTrainStoreV1>(store);

  const readStored = useCallback((): void => {
    try {
      const raw = window.localStorage.getItem(
        SHENLUN_ESSAY_TRAIN_STORAGE_KEY,
      );
      const parsed = parseShenlunEssayTrainStore(raw);
      storeRef.current = parsed;
      setStore(parsed);
      setStorageError(null);
    } catch (error) {
      const empty = createEmptyShenlunEssayTrainStore();
      storeRef.current = empty;
      setStore(empty);
      setStorageError(
        `无法读取训练进度（${describeError(error)}）；本次不阻塞作答。`,
      );
    }
  }, []);

  useEffect(() => {
    readStored();
    setReady(true);
    const sync = (): void => readStored();
    const onStorage = (event: StorageEvent): void => {
      if (event.key === null || event.key === SHENLUN_ESSAY_TRAIN_STORAGE_KEY) {
        sync();
      }
    };
    const onLocal = (): void => sync();
    window.addEventListener("storage", onStorage);
    window.addEventListener(SHENLUN_ESSAY_TRAIN_EVENT, onLocal);
    window.addEventListener("focus", sync);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(SHENLUN_ESSAY_TRAIN_EVENT, onLocal);
      window.removeEventListener("focus", sync);
    };
  }, [readStored]);

  const persist = useCallback((next: ShenlunEssayTrainStoreV1): void => {
    storeRef.current = next;
    setStore(next);
    try {
      window.localStorage.setItem(
        SHENLUN_ESSAY_TRAIN_STORAGE_KEY,
        serializeShenlunEssayTrainStore(next),
      );
      setStorageError(null);
      window.dispatchEvent(new Event(SHENLUN_ESSAY_TRAIN_EVENT));
    } catch (error) {
      setStorageError(
        `保存训练进度失败（${describeError(error)}）；页面仍可继续，但刷新后可能丢失。`,
      );
    }
  }, []);

  const get = useCallback(
    (questionKey: string): ShenlunEssayTrainEntry | null =>
      readShenlunEssayTrainEntry(storeRef.current, questionKey),
    [],
  );

  const recordStep = useCallback(
    (
      questionKey: string,
      step: ShenlunEssayTrainStepKey,
      payload: {
        choice?: number;
        roles?: Partial<Record<ShenlunEssayRoleKey, number[]>>;
      },
      correct: boolean,
    ): void => {
      persist(
        recordShenlunEssayTrainStep(
          storeRef.current,
          questionKey,
          step,
          payload,
          correct,
        ),
      );
    },
    [persist],
  );

  const saveDraft = useCallback(
    (questionKey: string, text: string): void => {
      persist(saveShenlunEssayTrainDraft(storeRef.current, questionKey, text));
    },
    [persist],
  );

  const submit = useCallback(
    (questionKey: string, text: string): ShenlunEssayTrainAttempt | null => {
      const result = submitShenlunEssayTrainAttempt(
        storeRef.current,
        questionKey,
        text,
      );
      persist(result.store);
      return result.attempt;
    },
    [persist],
  );

  const evaluate = useCallback(
    (
      questionKey: string,
      evaluation: ShenlunEssayTrainEvaluation,
      attemptId?: string,
    ): void => {
      persist(
        evaluateShenlunEssayTrainAttempt(
          storeRef.current,
          questionKey,
          evaluation,
          { attemptId },
        ),
      );
    },
    [persist],
  );

  const clearDraft = useCallback(
    (questionKey: string): void => {
      persist(clearShenlunEssayTrainDraft(storeRef.current, questionKey));
    },
    [persist],
  );

  return {
    ready,
    store,
    storageError,
    get,
    recordStep,
    saveDraft,
    submit,
    evaluate,
    clearDraft,
    reload: readStored,
  };
}
