"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, Plus, Search, X } from "lucide-react";
import {
  SHENLUN_EXPRESSION_THEMES,
  SHENLUN_PHRASE_CONVERSIONS,
  type ShenlunExpressionTheme,
} from "@kg/tutorial/shenlun-expressions";
import { cn } from "@/lib/cn";

export function PhraseConversionDrawer({
  open,
  onClose,
  initialTheme = "全部",
  onInsert,
}: {
  open: boolean;
  onClose: () => void;
  initialTheme?: "全部" | ShenlunExpressionTheme;
  onInsert?: (formalText: string) => void;
}) {
  const [theme, setTheme] = useState<"全部" | ShenlunExpressionTheme>(initialTheme);
  const [prevInitTheme, setPrevInitTheme] = useState(initialTheme);
  if (prevInitTheme !== initialTheme) {
    setPrevInitTheme(initialTheme);
    setTheme(initialTheme);
  }
  const [query, setQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const prevFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 10);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === "Tab" && panelRef.current) {
        const focusables = panelRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
      prevFocus?.focus();
    };
  }, [open, onClose]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SHENLUN_PHRASE_CONVERSIONS.filter((item) => {
      if (theme !== "全部" && item.theme !== theme) return false;
      if (!q) return true;
      return (
        item.colloquial.toLowerCase().includes(q) ||
        item.formal.toLowerCase().includes(q) ||
        item.usage.toLowerCase().includes(q)
      );
    });
  }, [query, theme]);

  if (!open) return null;

  const handleCopy = (id: string, text: string) => {
    if (!navigator.clipboard) return;
    void navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopiedId(id);
        window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1500);
      })
      .catch(() => {});
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        aria-hidden
        onClick={onClose}
        className="absolute inset-0 bg-scrim"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="规范词转换对照库（80 条）"
        className="relative z-10 flex h-full w-[min(94vw,540px)] flex-col border-l-2 border-line-strong bg-surface shadow-card"
      >
        <div className="flex items-center justify-between gap-2 border-b-2 border-line-strong bg-surface-2 px-4 py-3">
          <div>
            <p className="font-mono text-[11px] font-bold uppercase tracking-[0.06em] text-muted">
              大白话 → 申论规范表达
            </p>
            <h2 className="font-display text-base font-bold text-ink">
              规范词转换对照库（{SHENLUN_PHRASE_CONVERSIONS.length} 条）
            </h2>
          </div>
          <button
            type="button"
            aria-label="关闭规范词库"
            onClick={onClose}
            className="riso-pill tap-control inline-flex size-9 items-center justify-center bg-surface text-ink"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="space-y-2.5 border-b border-line bg-surface-2 p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 size-3.5 text-subtle" />
            <input
              ref={searchInputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜大白话、规范词或适用场景…"
              aria-label="搜索规范词"
              className="w-full rounded-control border-2 border-line-strong bg-surface py-1.5 pl-8 pr-3 text-xs text-ink"
            />
          </div>
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              aria-pressed={theme === "全部"}
              onClick={() => setTheme("全部")}
              className={cn(
                "tap-control rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors motion-reduce:transition-none",
                theme === "全部"
                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              全部 ({SHENLUN_PHRASE_CONVERSIONS.length})
            </button>
            {SHENLUN_EXPRESSION_THEMES.map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={theme === t}
                onClick={() => setTheme(t)}
                className={cn(
                  "tap-control rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors motion-reduce:transition-none",
                  theme === t
                    ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                    : "border-line bg-surface text-muted hover:text-ink",
                )}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          {items.length === 0 ? (
            <div className="rounded-card border border-line bg-surface-2 p-4 text-center text-xs text-muted">
              当前筛选下没有匹配的规范词转化条目，试试清空关键词或切换「全部」。
            </div>
          ) : (
            <ul className="space-y-2">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="space-y-1.5 rounded-control border border-line bg-surface-2 p-2.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-control border border-line bg-surface px-1.5 py-0.5 text-[11px] text-muted">
                          {item.theme}
                        </span>
                        <span className="text-2xs text-subtle line-through">
                          {item.colloquial}
                        </span>
                      </div>
                      <p className="font-semibold text-ink">→ {item.formal}</p>
                      <p className="text-[11px] leading-5 text-muted">
                        {item.usage}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col gap-1">
                      {onInsert ? (
                        <button
                          type="button"
                          onClick={() => onInsert(item.formal)}
                          className="riso-pill tap-control inline-flex items-center justify-center gap-1 bg-riso-butter px-2.5 py-1 text-[11px] font-bold text-riso-ink"
                        >
                          <Plus className="size-3" />
                          插入
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => handleCopy(item.id, item.formal)}
                        className="riso-pill tap-control inline-flex items-center justify-center gap-1 bg-surface px-2.5 py-1 text-[11px] text-ink"
                      >
                        {copiedId === item.id ? (
                          <>
                            <Check className="size-3 text-positive" />
                            已复制
                          </>
                        ) : (
                          <>
                            <Copy className="size-3" />
                            复制
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
