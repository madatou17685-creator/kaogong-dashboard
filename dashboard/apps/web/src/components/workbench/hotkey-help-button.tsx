"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { HelpCircle, Keyboard, X } from "lucide-react";
import { useDrillShortcuts } from "@/lib/hooks/use-drill-shortcuts";
import { cn } from "@/lib/cn";

export interface HotkeyHelpItem {
  keys: readonly string[];
  label: string;
  hint?: string;
}

export function HotkeyHelpButton({
  items,
  title = "刷题快捷键速查",
  subtitle = "聚焦在输入框内或按住 Ctrl / Cmd / Alt 时自动让出。",
  className,
  listenShortcut = true,
  compact = false,
}: {
  items: readonly HotkeyHelpItem[];
  title?: string;
  subtitle?: string;
  className?: string;
  /** 是否监听全局 `?` 快捷键打开/收起（默认 true） */
  listenShortcut?: boolean;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  const toggle = useCallback(() => {
    setOpen((prev) => !prev);
  }, []);

  useDrillShortcuts({
    enabled: listenShortcut,
    onToggleHelp: toggle,
  });

  useEffect(() => {
    if (!open) return;
    closeBtnRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const handleClose = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="打开快捷键速查（快捷键 ?）"
        title="快捷键速查（?）"
        className={cn(
          "riso-tool tap-expand inline-flex shrink-0 items-center justify-center gap-1 text-xs font-semibold text-ink hover:bg-riso-butter hover:text-riso-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
          compact ? "size-8" : "size-9 sm:h-9 sm:w-auto sm:px-2.5",
          open && "bg-riso-butter text-riso-ink",
          className,
        )}
      >
        <HelpCircle className="size-4" aria-hidden />
        {compact ? null : <span className="hidden sm:inline">快捷键</span>}
      </button>

      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            aria-hidden
            onClick={handleClose}
            className="absolute inset-0 bg-scrim"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="hotkey-help-dialog-title"
            data-testid="hotkey-help-dialog"
            className="riso-card relative w-full max-w-md space-y-4 bg-surface p-5"
          >
            <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
              <div className="space-y-1">
                <h2
                  id="hotkey-help-dialog-title"
                  className="flex items-center gap-2 font-display text-base font-bold text-ink"
                >
                  <Keyboard className="size-4 text-accent" aria-hidden />
                  {title}
                </h2>
                <p className="text-2xs leading-4 text-muted">{subtitle}</p>
              </div>
              <button
                ref={closeBtnRef}
                type="button"
                onClick={handleClose}
                aria-label="关闭快捷键速查"
                className="riso-tool tap-expand inline-flex size-9 shrink-0 items-center justify-center text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>

            <ul className="space-y-2">
              {items.map((item, idx) => (
                <li
                  key={`${item.keys.join("+")}-${idx}`}
                  className="flex items-center justify-between gap-3 rounded-control border border-line bg-surface-2/60 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-ink">{item.label}</p>
                    {item.hint ? (
                      <p className="text-2xs text-subtle">{item.hint}</p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
                    {item.keys.map((k) => (
                      <kbd
                        key={k}
                        className="inline-flex min-w-6 items-center justify-center rounded-[4px] border border-line-strong bg-surface px-1.5 py-0.5 font-mono text-2xs font-bold text-ink"
                      >
                        {k}
                      </kbd>
                    ))}
                  </div>
                </li>
              ))}
            </ul>

            <div className="flex items-center justify-between border-t border-line pt-2.5 text-2xs text-subtle">
              <span>按 ? 或 Esc 随时关闭</span>
              <button
                type="button"
                onClick={handleClose}
                className="riso-pill tap-control bg-riso-butter px-3 py-1 text-xs font-bold text-riso-ink hover:bg-riso-coral focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                知道了
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
