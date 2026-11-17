"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Menu, X } from "lucide-react";
import type { TutorialIndex } from "@kg/tutorial";
import { Outline, type OutlineChapterBadge } from "@/components/tutorial/outline";

/**
 * 移动端目录抽屉（T9.8 / M15.4）
 *
 * <1024 显示按钮；打开后左侧抽屉 + 遮罩，Esc/遮罩关闭，锁定 body 滚动。
 * Tab 焦点锁在抽屉内；关闭后焦点回到触发按钮。
 */
export function MobileOutlineDrawer({
  index,
  currentPageId,
  basePath,
  chapterBadges = {},
  compactOutline = false,
  triggerContent,
  triggerLabel = "打开教程目录",
  triggerClassName,
}: {
  index: TutorialIndex;
  currentPageId: string;
  basePath: string;
  chapterBadges?: Record<string, OutlineChapterBadge[]>;
  compactOutline?: boolean;
  /** 移动底栏可替换图标/文案；默认保持工具条原样。 */
  triggerContent?: ReactNode;
  triggerLabel?: string;
  triggerClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    closeRef.current?.focus();

    const focusables = (): HTMLElement[] => {
      const dialog = dialogRef.current;
      if (!dialog) return [];
      return Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => !element.hasAttribute("aria-hidden"));
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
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
        (active === first || !dialogRef.current?.contains(active))
      ) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (active === last || !dialogRef.current?.contains(active))
      ) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      const target = triggerRef.current ?? previous;
      target?.focus();
    };
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        data-reader-chrome
        onClick={() => setOpen(true)}
        aria-expanded={open}
        aria-controls="tutorial-outline-drawer"
        aria-label={triggerLabel}
        title={triggerLabel}
        className={
          triggerClassName ??
          `inline-flex size-11 items-center justify-center rounded-lg border border-line bg-surface text-muted hover:bg-surface-2 hover:text-ink ${
            compactOutline ? "xl:hidden" : "lg:hidden"
          }`
        }
      >
        {triggerContent ?? <Menu className="size-4" aria-hidden />}
      </button>

      {open
        ? createPortal(
            <div
              data-outline-overlay
              className={`fixed inset-0 z-50 ${compactOutline ? "xl:hidden" : "lg:hidden"}`}
            >
              <div
                aria-hidden
                onClick={() => setOpen(false)}
                className="absolute inset-0 bg-black/60"
              />
              <aside
                ref={dialogRef}
                id="tutorial-outline-drawer"
                role="dialog"
                aria-modal="true"
                aria-label="教程目录"
                className="relative flex h-full w-[min(84vw,320px)] flex-col border-r border-line bg-canvas"
              >
                <div className="flex h-12 items-center justify-between border-b border-line px-3">
                  <span className="text-xs font-semibold text-ink">
                    教程目录
                  </span>
                  <button
                    ref={closeRef}
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label="关闭目录"
                    className="inline-flex size-11 items-center justify-center rounded-card text-muted hover:bg-surface-2 hover:text-ink"
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto p-3">
                  <Outline
                    index={index}
                    currentPageId={currentPageId}
                    basePath={basePath}
                    chapterBadges={chapterBadges}
                    variant="drawer"
                  />
                </div>
              </aside>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
