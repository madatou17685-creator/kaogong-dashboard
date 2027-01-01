"use client";

import { useEffect, useRef } from "react";

export type DrillShortcutAction =
  | { type: "select-option"; optionIndex: number; optionKey: string }
  | { type: "prev" }
  | { type: "next" }
  | { type: "enter" }
  | { type: "toggle-scratchpad" }
  | { type: "toggle-pause" }
  | { type: "toggle-help" };

export interface ShortcutKeyEventLike {
  key: string;
  code?: string;
  shiftKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  isComposing?: boolean;
  keyCode?: number;
  defaultPrevented?: boolean;
  targetEditable?: boolean;
  targetInteractive?: boolean;
}

export interface DrillShortcutCapabilities {
  /** 允许通过 A-E / 1-5 选中的选项键集合，如 ["A", "B", "C", "D"] */
  optionKeys?: readonly string[];
  canPrev?: boolean;
  canNext?: boolean;
  canEnter?: boolean;
  canToggleScratchpad?: boolean;
  canTogglePause?: boolean;
  canToggleHelp?: boolean;
  /** 焦点位于 button/a/summary 时是否仍响应 Enter（默认 false） */
  allowEnterOnInteractive?: boolean;
}

export type EnterBehaviorMode = "immediate" | "deferred";

export type EnterModeDecision = "submit" | "next" | "noop";

/**
 * 判断 DOM 事件目标是否处于文本/表单输入上下文：
 * `<input>` / `<textarea>` / `<select>` / `[contenteditable]` 时快捷键必须自动让出。
 */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== "object") return false;
  if (typeof HTMLElement !== "undefined" && target instanceof HTMLElement) {
    if (target.isContentEditable) return true;
    const editableAncestor = target.closest(
      'input, textarea, select, [contenteditable="true"], [contenteditable=""]',
    );
    return editableAncestor !== null;
  }
  const maybeEl = target as {
    tagName?: unknown;
    isContentEditable?: unknown;
  };
  if (maybeEl.isContentEditable === true) return true;
  if (typeof maybeEl.tagName === "string") {
    const tag = maybeEl.tagName.toUpperCase();
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
  }
  return false;
}

/**
 * 判断 DOM 事件目标是否处于按钮/链接等交互控件上：
 * Space / Enter 避免与原生按钮点击产生冲突。
 */
export function isInteractiveControlTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== "object") return false;
  if (typeof HTMLElement !== "undefined" && target instanceof HTMLElement) {
    return (
      target.closest('button, a, summary, [role="button"], [role="link"]') !==
      null
    );
  }
  const maybeEl = target as { tagName?: unknown; role?: unknown };
  if (typeof maybeEl.tagName === "string") {
    const tag = maybeEl.tagName.toUpperCase();
    if (tag === "BUTTON" || tag === "A" || tag === "SUMMARY") return true;
  }
  return maybeEl.role === "button" || maybeEl.role === "link";
}

/**
 * 纯函数快捷键解析器（供 Hook 与 Node 单测共享）：
 * - 自动忽略修饰键（Ctrl/Meta/Alt）、IME 组合输入、已被拦截的事件及输入控件焦点；
 * - Space 额外在按钮/链接焦点时让出；
 * - `?`（含 Shift+/ 与中文 `？`）触发帮助速查。
 */
export function resolveDrillShortcut(
  event: ShortcutKeyEventLike,
  caps: DrillShortcutCapabilities,
): DrillShortcutAction | null {
  if (
    event.defaultPrevented ||
    event.isComposing ||
    event.keyCode === 229 ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    event.targetEditable
  ) {
    return null;
  }

  const key = event.key;

  if (
    caps.canToggleHelp &&
    (key === "?" ||
      key === "？" ||
      (event.code === "Slash" && Boolean(event.shiftKey)))
  ) {
    return { type: "toggle-help" };
  }

  if (key === "ArrowLeft" && caps.canPrev) {
    return { type: "prev" };
  }

  if (key === "ArrowRight" && caps.canNext) {
    return { type: "next" };
  }

  if (
    key === "Enter" &&
    caps.canEnter &&
    (!event.targetInteractive || Boolean(caps.allowEnterOnInteractive))
  ) {
    return { type: "enter" };
  }

  if (caps.canToggleScratchpad && key.toLowerCase() === "p") {
    return { type: "toggle-scratchpad" };
  }

  if (
    caps.canTogglePause &&
    (key === " " || event.code === "Space") &&
    !event.targetInteractive
  ) {
    return { type: "toggle-pause" };
  }

  const optionKeys = caps.optionKeys;
  if (optionKeys && optionKeys.length > 0) {
    const upper = key.toUpperCase();
    const letterIdx = optionKeys.indexOf(upper);
    if (letterIdx !== -1 && /^[A-E]$/u.test(upper)) {
      return {
        type: "select-option",
        optionIndex: letterIdx,
        optionKey: optionKeys[letterIdx]!,
      };
    }
    if (/^[1-5]$/u.test(key)) {
      const digitIdx = Number(key) - 1;
      const matched = optionKeys[digitIdx];
      if (matched !== undefined) {
        return {
          type: "select-option",
          optionIndex: digitIdx,
          optionKey: matched,
        };
      }
    }
  }

  return null;
}

/**
 * 统一 Enter 键状态机：
 * - 单题即判（immediate）：未提交且已选 → 提交判定；已提交且有下一题 → 进入下一题；
 * - 延迟交卷模考（deferred）：已选答且有下一题 → 进入下一题。
 */
export function resolveEnterModeAction(state: {
  mode: EnterBehaviorMode;
  submitted: boolean;
  hasSelection: boolean;
  hasNext: boolean;
}): EnterModeDecision {
  if (state.mode === "deferred") {
    return state.hasSelection && state.hasNext ? "next" : "noop";
  }
  if (!state.submitted) {
    return state.hasSelection ? "submit" : "noop";
  }
  return state.hasNext ? "next" : "noop";
}

export interface UseDrillShortcutsOptions {
  /** 是否启用全局监听（默认 true） */
  enabled?: boolean;
  /** 支持 A-E / 1-5 选中的选项键列表 */
  optionKeys?: readonly string[];
  onSelectOption?: (optionKey: string, optionIndex: number) => void;
  onPrev?: () => void;
  onNext?: () => void;
  onEnter?: () => void;
  onToggleScratchpad?: () => void;
  onTogglePause?: () => void;
  onToggleHelp?: () => void;
  /** 焦点在按钮上时是否仍允许全局 Enter（默认 false） */
  allowEnterOnInteractive?: boolean;
}

/**
 * 跨工坊统一刷题快捷键 Hook：
 * 覆盖 /qbank 模考、/qbank 专项刷题、/tutorials/practice、/suansuan。
 */
export function useDrillShortcuts(options: UseDrillShortcutsOptions): void {
  const optionsRef = useRef(options);

  useEffect(() => {
    optionsRef.current = options;
  });

  const enabled = options.enabled ?? true;

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (event: KeyboardEvent): void => {
      const current = optionsRef.current;
      const action = resolveDrillShortcut(
        {
          key: event.key,
          code: event.code,
          shiftKey: event.shiftKey,
          ctrlKey: event.ctrlKey,
          metaKey: event.metaKey,
          altKey: event.altKey,
          isComposing: event.isComposing,
          keyCode: event.keyCode,
          defaultPrevented: event.defaultPrevented,
          targetEditable: isEditableTarget(event.target),
          targetInteractive: isInteractiveControlTarget(event.target),
        },
        {
          optionKeys: current.onSelectOption ? current.optionKeys : undefined,
          canPrev: Boolean(current.onPrev),
          canNext: Boolean(current.onNext),
          canEnter: Boolean(current.onEnter),
          canToggleScratchpad: Boolean(current.onToggleScratchpad),
          canTogglePause: Boolean(current.onTogglePause),
          canToggleHelp: Boolean(current.onToggleHelp),
          allowEnterOnInteractive: current.allowEnterOnInteractive,
        },
      );

      if (!action) return;

      event.preventDefault();
      switch (action.type) {
        case "select-option":
          current.onSelectOption?.(action.optionKey, action.optionIndex);
          break;
        case "prev":
          current.onPrev?.();
          break;
        case "next":
          current.onNext?.();
          break;
        case "enter":
          current.onEnter?.();
          break;
        case "toggle-scratchpad":
          current.onToggleScratchpad?.();
          break;
        case "toggle-pause":
          current.onTogglePause?.();
          break;
        case "toggle-help":
          current.onToggleHelp?.();
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [enabled]);
}
