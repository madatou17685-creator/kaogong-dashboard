"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  ShenlunGuideDefinition,
  ShenlunGuideStep,
} from "@kg/tutorial/shenlun-fangfa/guided-practice";
import {
  completeShenlunGuidedGuideIfDone,
  createShenlunGuidedGuideState,
  emptyShenlunGuidedStore,
  getShenlunGuidedGuideState,
  goToShenlunGuidedStep,
  nextShenlunGuidedStep,
  parseShenlunGuidedStore,
  previousShenlunGuidedStep,
  resetShenlunGuidedGuide,
  revealShenlunGuidedEvidence,
  revealShenlunGuidedHint,
  revealShenlunGuidedSample,
  serializeShenlunGuidedStore,
  setShenlunGuidedDraft,
  setShenlunGuidedGuideState,
  setShenlunGuidedSelection,
  submitShenlunGuidedStep,
  SHENLUN_GUIDED_STORAGE_KEY,
  type ShenlunGuidedGuideState,
  type ShenlunGuidedStore,
} from "@/lib/shenlun-guided-learning";

const SAVE_DEBOUNCE_MS = 400;

export type ShenlunGuidedSaveState = "idle" | "saving" | "saved" | "error";

export interface ShenlunGuidedProgress {
  ready: boolean;
  state: ShenlunGuidedGuideState;
  hasStoredState: boolean;
  staleVersion: boolean;
  storageAvailable: boolean;
  saveState: ShenlunGuidedSaveState;
  setSelection: (step: ShenlunGuideStep, selection: readonly string[]) => void;
  submit: (step: ShenlunGuideStep, selection: readonly string[]) => void;
  setDraft: (stepId: string, text: string) => void;
  revealHint: (stepId: string, level: number) => void;
  revealEvidence: (stepId: string) => void;
  revealSample: (stepId: string) => void;
  goTo: (index: number) => void;
  next: () => void;
  previous: () => void;
  reset: () => void;
}

/**
 * 带做本机进度（M23.1）
 *
 * - 只读写 `kg:shenlun-method-guide:v1`；
 * - 首次操作后才落盘，避免「只是打开页面」就覆盖旧/损坏数据；
 * - 写入失败保留内存态，不阻断阅读；
 * - 重置只清当前 guide。
 */
export function useShenlunGuidedProgress(
  guide: Pick<
    ShenlunGuideDefinition,
    "guideId" | "guideVersion" | "questionKey" | "steps"
  >,
): ShenlunGuidedProgress {
  const [store, setStore] = useState<ShenlunGuidedStore>(
    emptyShenlunGuidedStore,
  );
  const [ready, setReady] = useState(false);
  const [storageAvailable, setStorageAvailable] = useState(true);
  const [saveState, setSaveState] = useState<ShenlunGuidedSaveState>("idle");
  const bootAtRef = useRef<number>(Date.now());
  const dirtyRef = useRef(false);
  const storeRef = useRef(store);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  storeRef.current = store;

  useEffect(() => {
    let available = true;
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(SHENLUN_GUIDED_STORAGE_KEY);
    } catch {
      available = false;
    }
    setStore(parseShenlunGuidedStore(raw));
    setStorageAvailable(available);
    setReady(true);
  }, []);

  const derived = useMemo(
    () => getShenlunGuidedGuideState(store, guide),
    [store, guide.guideId, guide.guideVersion],
  );
  const state =
    derived.state ??
    createShenlunGuidedGuideState(guide, bootAtRef.current);

  const persistNow = useCallback(() => {
    if (!dirtyRef.current) return;
    if (!storageAvailable) {
      setSaveState("error");
      return;
    }
    try {
      window.localStorage.setItem(
        SHENLUN_GUIDED_STORAGE_KEY,
        serializeShenlunGuidedStore(storeRef.current),
      );
      dirtyRef.current = false;
      setSaveState("saved");
    } catch {
      setSaveState("error");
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
    (mutator: (current: ShenlunGuidedGuideState) => ShenlunGuidedGuideState) => {
      const now = Date.now();
      setStore((previous) => {
        const current =
          getShenlunGuidedGuideState(previous, guide).state ??
          createShenlunGuidedGuideState(guide, now);
        const next = completeShenlunGuidedGuideIfDone(
          mutator(current),
          guide,
          now,
        );
        return setShenlunGuidedGuideState(previous, next);
      });
      dirtyRef.current = true;
      setSaveState("saving");
    },
    [guide.guideId, guide.guideVersion, guide.questionKey, guide.steps],
  );

  const setSelection = useCallback(
    (step: ShenlunGuideStep, selection: readonly string[]) => {
      update((current) =>
        setShenlunGuidedSelection(current, step, selection, Date.now()),
      );
    },
    [update],
  );

  const submit = useCallback(
    (step: ShenlunGuideStep, selection: readonly string[]) => {
      update((current) =>
        submitShenlunGuidedStep(current, step, selection, Date.now()),
      );
    },
    [update],
  );

  const setDraft = useCallback(
    (stepId: string, text: string) => {
      update((current) =>
        setShenlunGuidedDraft(current, stepId, text, Date.now()),
      );
    },
    [update],
  );

  const revealHint = useCallback(
    (stepId: string, level: number) => {
      update((current) =>
        revealShenlunGuidedHint(current, stepId, level, Date.now()),
      );
    },
    [update],
  );

  const revealEvidence = useCallback(
    (stepId: string) => {
      update((current) => revealShenlunGuidedEvidence(current, stepId, Date.now()));
    },
    [update],
  );

  const revealSample = useCallback(
    (stepId: string) => {
      update((current) => revealShenlunGuidedSample(current, stepId, Date.now()));
    },
    [update],
  );

  const goTo = useCallback(
    (index: number) => {
      update((current) => goToShenlunGuidedStep(current, guide, index));
    },
    [update, guide.steps.length],
  );

  const next = useCallback(() => {
    update((current) => nextShenlunGuidedStep(current, guide));
  }, [update, guide.steps.length]);

  const previous = useCallback(() => {
    update((current) => previousShenlunGuidedStep(current, guide));
  }, [update, guide.steps.length]);

  const reset = useCallback(() => {
    setStore((previous) => resetShenlunGuidedGuide(previous, guide.guideId));
    dirtyRef.current = true;
    setSaveState("saving");
  }, [guide.guideId]);

  return {
    ready,
    state,
    hasStoredState: derived.state !== null,
    staleVersion: derived.staleVersion,
    storageAvailable,
    saveState,
    setSelection,
    submit,
    setDraft,
    revealHint,
    revealEvidence,
    revealSample,
    goTo,
    next,
    previous,
    reset,
  };
}
