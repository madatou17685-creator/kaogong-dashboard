"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Clock, Search, X } from "lucide-react";
import { cn } from "@/lib/cn";

const RECENT_KEY_BASE = "kg:tutorial:search:recent:v1";

interface Result {
  pageId: string;
  pageTitle: string;
  blockId: string;
  snippet: string;
  source?: "note" | "scan";
}

function recentKey(tutorialKey: string): string {
  return `${RECENT_KEY_BASE}:${tutorialKey}`;
}

function readRecent(tutorialKey: string): string[] {
  try {
    const parsed: unknown = JSON.parse(
      window.localStorage.getItem(recentKey(tutorialKey)) ?? "[]",
    );
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string").slice(0, 5)
      : [];
  } catch {
    return [];
  }
}

/** 教程搜索：顶部按钮 + Ctrl/Cmd+K（T9.10 / T10.1） */
export function TutorialSearch({
  tutorialKey,
  basePath,
}: {
  tutorialKey: string;
  basePath: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [loading, setLoading] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!open) return;
    setRecent(readRecent(tutorialKey));
    const activeElement = document.activeElement;
    const previous =
      activeElement instanceof HTMLElement && activeElement !== document.body
        ? activeElement
        : triggerRef.current;
    inputRef.current?.focus();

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
      previous?.focus();
    };
  }, [open, tutorialKey]);

  useEffect(() => {
    if (!open) return;
    const value = query.trim();
    if (value.length === 0) {
      setResults([]);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    const timer = setTimeout(() => {
      fetch(
        `/api/tutorials/search?key=${encodeURIComponent(tutorialKey)}&q=${encodeURIComponent(value)}`,
        { signal: controller.signal },
      )
        .then((response) => response.json() as Promise<{ results: Result[] }>)
        .then((data) => {
          setResults(Array.isArray(data.results) ? data.results : []);
          setLoading(false);
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === "AbortError") return;
          setResults([]);
          setLoading(false);
        });
    }, 180);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [query, open, tutorialKey]);

  const remember = (value: string) => {
    const next = [value, ...recent.filter((item) => item !== value)].slice(0, 5);
    setRecent(next);
    try {
      window.localStorage.setItem(recentKey(tutorialKey), JSON.stringify(next));
    } catch {
      // 忽略 localStorage 不可用
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex size-11 items-center justify-center gap-1 rounded-[6px] border border-line text-[11px] text-muted hover:bg-surface-2 hover:text-ink xl:size-auto xl:px-2 xl:py-1"
        aria-label="搜索教程"
        title="搜索教程（⌘K）"
      >
        <Search className="size-3.5" aria-hidden />
        <span className="hidden xl:inline">搜索</span>
        <kbd className="hidden rounded border border-line bg-surface-2 px-1 text-[10px] text-subtle xl:inline">
          ⌘K
        </kbd>
      </button>

      {open ? (
        <div className="fixed inset-0 z-[60] flex items-start justify-center px-4 pt-[12vh]">
          <div
            aria-hidden
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-black/70"
          />
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="搜索教程"
            className="relative w-full max-w-xl overflow-hidden rounded-card border border-line bg-canvas"
          >
            <div className="flex items-center gap-2 border-b border-line px-3 py-2">
              <Search className="size-4 text-subtle" aria-hidden />
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索标题与正文，例如「比重」"
                aria-label="搜索关键词"
                className="min-w-0 flex-1 bg-transparent px-1 py-1 text-sm text-ink placeholder:text-subtle focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="关闭搜索"
                className="inline-flex size-7 items-center justify-center rounded-[4px] text-muted hover:bg-surface-2 hover:text-ink"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-2">
              {query.trim().length === 0 ? (
                recent.length > 0 ? (
                  <div className="space-y-1">
                    <p className="px-2 py-1 text-[11px] text-subtle">
                      最近搜索
                    </p>
                    {recent.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setQuery(item)}
                        className="flex w-full items-center gap-2 rounded-[6px] px-2 py-1.5 text-left text-sm text-muted hover:bg-surface-2 hover:text-ink"
                      >
                        <Clock className="size-3.5 text-subtle" aria-hidden />
                        {item}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="px-2 py-6 text-center text-xs text-subtle">
                    输入关键词开始搜索；支持 Ctrl/Cmd + K
                  </p>
                )
              ) : loading ? (
                <p className="px-2 py-6 text-center text-xs text-subtle">
                  搜索中…
                </p>
              ) : results.length === 0 ? (
                <p className="px-2 py-6 text-center text-xs text-subtle">
                  没有找到「{query.trim()}」
                </p>
              ) : (
                <ul className="space-y-1">
                  {results.map((result) => (
                    <li key={`${result.pageId}-${result.blockId}`}>
                      <Link
                        href={`${basePath}/${result.pageId}#tutorial-block-${result.blockId}`}
                        prefetch={false}
                        onClick={() => {
                          remember(query.trim());
                          setOpen(false);
                        }}
                        className={cn(
                          "block rounded-[6px] px-2 py-2 hover:bg-surface-2",
                        )}
                      >
                        <p className="text-xs font-medium text-ink">
                          {result.pageTitle}
                          <span className="ml-2 font-normal text-subtle">
                            {result.source === "scan" ? "原稿" : "讲义"}
                          </span>
                          <span className="ml-2 font-normal text-subtle">
                            {result.pageId}
                          </span>
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-[11px] leading-5 text-muted">
                          {result.snippet}
                        </p>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-line px-3 py-1.5 text-[10px] text-subtle">
              <span>中文按 String.includes 匹配，最多 20 条</span>
              <span>Esc 关闭</span>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
