"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  parseReaderUiPreferences,
  writeHideQuestionHints,
} from "@/lib/tutorial-ui-preferences";

/**
 * 阅读器 UI 偏好（M34.3）
 *
 * 与字号共用 `kg:tutorial:v1:{tutorialKey}:ui`；只负责
 * hideQuestionHints，写入时保留 fontScale 等未知字段。
 * 没有 Provider 时返回默认值（默认不隐藏），不抛错，
 * 便于其它页面复用 QuestionCard。
 */

interface ReaderUiPreferencesValue {
  ready: boolean;
  hideQuestionHints: boolean;
  setHideQuestionHints: (value: boolean) => void;
}

const FALLBACK: ReaderUiPreferencesValue = {
  ready: false,
  hideQuestionHints: false,
  setHideQuestionHints: () => undefined,
};

const ReaderUiPreferencesContext =
  createContext<ReaderUiPreferencesValue>(FALLBACK);

export function readerUiStorageKey(tutorialKey: string): string {
  return `kg:tutorial:v1:${tutorialKey}:ui`;
}

export function ReaderUiPreferencesProvider({
  tutorialKey,
  children,
}: {
  tutorialKey: string;
  children: ReactNode;
}) {
  const storageKey = readerUiStorageKey(tutorialKey);
  const [hideQuestionHints, setHideQuestionHintsState] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setReady(false);
    try {
      setHideQuestionHintsState(
        parseReaderUiPreferences(
          window.localStorage.getItem(storageKey),
        ).hideQuestionHints,
      );
    } catch {
      setHideQuestionHintsState(false);
    }
    setReady(true);
  }, [storageKey]);

  useEffect(() => {
    if (!ready) return;
    try {
      const raw = window.localStorage.getItem(storageKey);
      window.localStorage.setItem(
        storageKey,
        writeHideQuestionHints(raw, hideQuestionHints),
      );
    } catch {
      // localStorage 不可用时只在当前会话生效
    }
  }, [hideQuestionHints, ready, storageKey]);

  const setHideQuestionHints = useCallback((value: boolean) => {
    setHideQuestionHintsState(value);
  }, []);

  const value = useMemo<ReaderUiPreferencesValue>(
    () => ({ ready, hideQuestionHints, setHideQuestionHints }),
    [ready, hideQuestionHints, setHideQuestionHints],
  );

  return (
    <ReaderUiPreferencesContext.Provider value={value}>
      {children}
    </ReaderUiPreferencesContext.Provider>
  );
}

export function useReaderUiPreferences(): ReaderUiPreferencesValue {
  return useContext(ReaderUiPreferencesContext);
}
