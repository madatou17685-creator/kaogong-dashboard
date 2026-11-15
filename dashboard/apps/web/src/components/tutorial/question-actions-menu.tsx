"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import {
  Ban,
  NotebookPen,
  Pencil,
  RotateCcw,
  Tag,
} from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * 题卡操作菜单（M35.3）
 *
 * 头部只留收藏 + 更多；笔记、错因、批注、重做、排除选项都进菜单。
 * - aria-haspopup="menu" / aria-expanded
 * - 打开后焦点进第一项；Esc 关闭；Tab 焦点锁；关闭后焦点回触发按钮
 * - 菜单项 44px 命中区；移动端底部 sticky 行复用同一个组件
 */

export interface QuestionMenuExcludeOption {
  key: string;
  excluded: boolean;
}

export function QuestionActionsMenu({
  triggerContent,
  triggerLabel,
  triggerClassName,
  triggerDataAttribute,
  hasNote = false,
  showErrorItem = false,
  savedTagsCount = 0,
  canAnnotate = false,
  annotating = false,
  submitted = false,
  excludeOptions = [],
  onOpenNote,
  onToggleErrorPanel,
  onToggleAnnotate,
  onRedo,
  onToggleExclude,
}: {
  triggerContent: ReactNode;
  triggerLabel: string;
  triggerClassName?: string;
  triggerDataAttribute?: string;
  hasNote?: boolean;
  showErrorItem?: boolean;
  savedTagsCount?: number;
  canAnnotate?: boolean;
  annotating?: boolean;
  submitted?: boolean;
  excludeOptions?: QuestionMenuExcludeOption[];
  onOpenNote: () => void;
  onToggleErrorPanel: () => void;
  onToggleAnnotate: () => void;
  onRedo: () => void;
  onToggleExclude: (key: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const menuId = useId();

  const focusables = (): HTMLElement[] => {
    const panel = panelRef.current;
    if (!panel) return [];
    return Array.from(
      panel.querySelectorAll<HTMLElement>(
        '[role="menuitem"]:not([disabled]), [role="menuitemcheckbox"]:not([disabled])',
      ),
    );
  };

  useEffect(() => {
    if (!open) return;
    focusables()[0]?.focus();

    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        window.requestAnimationFrame(() => {
          triggerRef.current?.focus();
        });
        return;
      }
      if (
        event.key === "ArrowDown" ||
        event.key === "ArrowUp" ||
        event.key === "Home" ||
        event.key === "End"
      ) {
        const items = focusables();
        if (items.length === 0) return;
        event.preventDefault();
        const index = items.indexOf(document.activeElement as HTMLElement);
        const next =
          event.key === "Home"
            ? 0
            : event.key === "End"
              ? items.length - 1
              : event.key === "ArrowDown"
                ? index < 0
                  ? 0
                  : (index + 1) % items.length
                : index < 0
                  ? items.length - 1
                  : (index - 1 + items.length) % items.length;
        items[next]?.focus();
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusables();
      if (items.length === 0) {
        event.preventDefault();
        return;
      }
      const first = items[0]!;
      const last = items[items.length - 1]!;
      const active = document.activeElement;
      if (
        event.shiftKey &&
        (active === first || !panelRef.current?.contains(active))
      ) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (active === last || !panelRef.current?.contains(active))
      ) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const close = () => {
    setOpen(false);
    window.requestAnimationFrame(() => {
      triggerRef.current?.focus();
    });
  };

  const run = (action: () => void) => {
    close();
    action();
  };

  const itemClass =
    "flex min-h-11 w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-xs text-muted hover:bg-surface-2 hover:text-ink";

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        data-question-menu-trigger
        data-menu-trigger={triggerDataAttribute}
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={triggerLabel}
        title={triggerLabel}
        className={triggerClassName}
      >
        {triggerContent}
      </button>

      {open ? (
        <>
          <div
            aria-hidden
            onClick={close}
            className="fixed inset-0 z-20 bg-transparent"
          />
          <div
            ref={panelRef}
            id={menuId}
            role="menu"
            aria-label="题目操作"
            className="absolute right-0 top-full z-30 mt-1 max-h-[min(70vh,22rem)] w-48 overflow-y-auto rounded-card border border-line bg-canvas p-1"
          >
            <button
              type="button"
              role="menuitem"
              aria-label="本题笔记"
              onClick={() => run(onOpenNote)}
              className={itemClass}
            >
              <NotebookPen className="size-4 shrink-0" aria-hidden />
              <span className="flex-1">笔记</span>
              {hasNote ? (
                <span className="size-1.5 rounded-full bg-accent" aria-hidden />
              ) : null}
            </button>

            {showErrorItem ? (
              <button
                type="button"
                role="menuitem"
                aria-label={savedTagsCount > 0 ? "修改错因" : "记录错因"}
                onClick={() => run(onToggleErrorPanel)}
                className={itemClass}
              >
                <Tag className="size-4 shrink-0" aria-hidden />
                <span className="flex-1">
                  {savedTagsCount > 0 ? "修改错因" : "记录错因"}
                </span>
                {savedTagsCount > 0 ? (
                  <span className="size-1.5 rounded-full bg-negative" aria-hidden />
                ) : null}
              </button>
            ) : null}

            {canAnnotate ? (
              <button
                type="button"
                role="menuitemcheckbox"
                aria-label={annotating ? "退出批注" : "批注本题"}
                aria-checked={annotating}
                onClick={() => run(onToggleAnnotate)}
                className={itemClass}
              >
                <Pencil className="size-4 shrink-0" aria-hidden />
                <span className="flex-1">{annotating ? "退出批注" : "批注"}</span>
              </button>
            ) : null}

            {submitted ? (
              <button
                type="button"
                role="menuitem"
                aria-label="重做本题"
                onClick={() => run(onRedo)}
                className={itemClass}
              >
                <RotateCcw className="size-4 shrink-0" aria-hidden />
                <span className="flex-1">重做</span>
              </button>
            ) : null}

            {!submitted && excludeOptions.length > 0 ? (
              <div className="mt-1 border-t border-line pt-1">
                <p className="px-2 py-1 text-2xs text-subtle">排除选项（仅本地）</p>
                {excludeOptions.map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    role="menuitemcheckbox"
                    aria-label={
                      option.excluded
                        ? `取消排除选项 ${option.key}`
                        : `排除选项 ${option.key}`
                    }
                    aria-checked={option.excluded}
                    onClick={() => run(() => onToggleExclude(option.key))}
                    className={cn(
                      itemClass,
                      option.excluded ? "text-negative" : "",
                    )}
                  >
                    <Ban className="size-4 shrink-0" aria-hidden />
                    <span className="flex-1">
                      {option.excluded ? "取消排除" : "排除"} {option.key}
                    </span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}

export function isMenuKeyEvent(
  event: KeyboardEvent<HTMLElement> | globalThis.KeyboardEvent,
): boolean {
  const target = event.target;
  return (
    target instanceof Element &&
    target.closest('[role="menu"], [data-question-menu-trigger]') !== null
  );
}
