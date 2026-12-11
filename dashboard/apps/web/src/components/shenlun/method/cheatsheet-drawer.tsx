"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BookOpenCheck, X } from "lucide-react";
import {
  SHENLUN_CHEATSHEET_TABS,
  type ShenlunCheatsheetTab,
} from "@kg/tutorial/shenlun-method";
import { cn } from "@/lib/cn";

export function ShenlunCheatsheetDrawer({
  open,
  onClose,
  initialTab = "audit-reading",
}: {
  open: boolean;
  onClose: () => void;
  initialTab?: ShenlunCheatsheetTab["id"];
}) {
  const [activeTab, setActiveTab] =
    useState<ShenlunCheatsheetTab["id"]>(initialTab);
  const syncKey = `${initialTab}:${open ? "1" : "0"}`;
  const [prevSyncKey, setPrevSyncKey] = useState(syncKey);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  if (prevSyncKey !== syncKey) {
    setPrevSyncKey(syncKey);
    setActiveTab(initialTab);
  }

  useEffect(() => {
    if (!open) return;
    const prevFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const timer = window.setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 10);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === "Tab" && panelRef.current) {
        const focusables = panelRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
      prevFocus?.focus();
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  const current =
    SHENLUN_CHEATSHEET_TABS.find((t) => t.id === activeTab) ??
    SHENLUN_CHEATSHEET_TABS[0]!;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="申论考场速查卡"
      className="fixed inset-0 z-50 flex justify-end"
    >
      <div
        aria-hidden
        onClick={onClose}
        className="absolute inset-0 bg-scrim"
      />
      <div
        ref={panelRef}
        className="relative z-10 flex h-full w-full max-w-xl flex-col border-l-2 border-line-strong bg-surface shadow-card"
      >
        <div className="flex items-center justify-between gap-2 border-b-2 border-line-strong bg-surface-2 px-4 py-3">
          <div className="flex items-center gap-2">
            <BookOpenCheck className="size-4 text-mark" />
            <h2 className="font-display text-sm font-bold text-ink">
              申论考场速查卡（江苏 A + 浙江 A + 广东）
            </h2>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="关闭速查卡"
            className="riso-pill tap-control inline-flex size-9 items-center justify-center bg-surface text-ink"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 border-b border-line bg-surface-2 px-4 py-2.5">
          {SHENLUN_CHEATSHEET_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={tab.id === activeTab}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "tap-control rounded-full border px-2.5 py-1 text-xs font-medium transition-colors motion-reduce:transition-none",
                tab.id === activeTab
                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              {tab.shortLabel}
            </button>
          ))}
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto bg-canvas px-4 py-4">
          <p className="text-xs leading-5 text-muted">{current.description}</p>
          {current.sections.map((section) => (
            <div
              key={section.title}
              className="riso-card-sm overflow-hidden border-2 border-line-strong bg-surface"
            >
              <div className="border-b border-line bg-surface-2 px-3 py-2 text-xs font-bold text-ink">
                {section.title}
              </div>
              <dl className="divide-y divide-line text-xs">
                {section.rows.map((row) => (
                  <div
                    key={row.left}
                    className="grid gap-1.5 px-3 py-2 sm:grid-cols-[155px_minmax(0,1fr)]"
                  >
                    <dt className="font-medium text-ink">{row.left}</dt>
                    <dd className="leading-5 text-muted">{row.right}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}
