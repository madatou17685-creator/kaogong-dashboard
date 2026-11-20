"use client";

import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "kg:shenlun-material-view:v1";

export type ShenlunMaterialViewMode = "full" | "focus";

export interface ShenlunMaterialViewState {
  mode: ShenlunMaterialViewMode;
  showParagraphNumbers: boolean;
}

const DEFAULT_STATE: ShenlunMaterialViewState = {
  mode: "full",
  showParagraphNumbers: false,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseStored(raw: string | null): ShenlunMaterialViewState | null {
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;
    const mode = parsed.mode;
    const showParagraphNumbers = parsed.showParagraphNumbers;
    return {
      mode: mode === "focus" ? "focus" : "full",
      showParagraphNumbers: showParagraphNumbers === true,
    };
  } catch {
    return null;
  }
}

/**
 * 给定资料阅读偏好（M63）
 *
 * 只存本机：默认全文，可切「只看本步」；段落编号可开关。
 * 存储失败不影响阅读，静默回退到默认值。
 */
export function useShenlunMaterialView(
  initial: Partial<ShenlunMaterialViewState> = {},
): ShenlunMaterialViewState & {
  ready: boolean;
  setMode: (mode: ShenlunMaterialViewMode) => void;
  setShowParagraphNumbers: (show: boolean) => void;
  toggleParagraphNumbers: () => void;
} {
  const [state, setState] = useState<ShenlunMaterialViewState>({
    ...DEFAULT_STATE,
    ...initial,
  });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let stored: ShenlunMaterialViewState | null = null;
    try {
      stored = parseStored(window.localStorage.getItem(STORAGE_KEY));
    } catch {
      stored = null;
    }
    if (stored) {
      setState((current) => ({
        ...current,
        ...stored,
      }));
    }
    setReady(true);
  }, []);

  const persist = useCallback((next: ShenlunMaterialViewState) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // 阅读偏好不是关键数据；写入失败时仅本次生效。
    }
  }, []);

  const update = useCallback(
    (patch: Partial<ShenlunMaterialViewState>) => {
      setState((current) => {
        const next = { ...current, ...patch };
        persist(next);
        return next;
      });
    },
    [persist],
  );

  return {
    ...state,
    ready,
    setMode: (mode) => update({ mode }),
    setShowParagraphNumbers: (showParagraphNumbers) =>
      update({ showParagraphNumbers }),
    toggleParagraphNumbers: () =>
      update({ showParagraphNumbers: !state.showParagraphNumbers }),
  };
}
