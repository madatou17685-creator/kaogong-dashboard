"use client";

import { useEffect, useState } from "react";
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

  if (prevSyncKey !== syncKey) {
    setPrevSyncKey(syncKey);
    setActiveTab(initialTab);
  }

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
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
      <div className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-line bg-canvas">
        <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
          <div className="flex items-center gap-2">
            <BookOpenCheck className="size-4 text-mark" />
            <h2 className="text-sm font-semibold text-ink">
              申论考场速查卡（江苏 A + 浙江 A + 广东）
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭速查卡"
            className="inline-flex size-8 items-center justify-center rounded-control text-muted hover:bg-surface-2 hover:text-ink"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1 border-b border-line bg-surface px-4 py-2">
          {SHENLUN_CHEATSHEET_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "rounded-control px-2.5 py-1 text-xs font-medium transition-colors",
                tab.id === activeTab
                  ? "bg-mark/15 text-mark"
                  : "text-muted hover:bg-surface-2 hover:text-ink",
              )}
            >
              {tab.shortLabel}
            </button>
          ))}
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          <p className="text-xs leading-5 text-muted">{current.description}</p>
          {current.sections.map((section) => (
            <div
              key={section.title}
              className="overflow-hidden rounded-card border border-line bg-surface"
            >
              <div className="border-b border-line bg-surface-2/60 px-3 py-2 text-xs font-semibold text-ink">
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
