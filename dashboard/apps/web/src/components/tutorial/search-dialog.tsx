"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Clock, Search, X } from "lucide-react";
import {
  classifySearchHit,
  type TutorialSearchFilter,
  type TutorialSearchHit,
} from "@/lib/tutorial-search-core";
import { cn } from "@/lib/cn";

const RECENT_KEY_BASE = "kg:tutorial:search:recent:v1";

type SearchScope = "current" | "all";
type ResultFilter = "all" | TutorialSearchFilter;

const SCOPE_OPTIONS: Array<{ id: SearchScope; label: string }> = [
  { id: "current", label: "当前教程" },
  { id: "all", label: "全部教程" },
];

const FILTER_OPTIONS: Array<{ id: ResultFilter; label: string }> = [
  { id: "all", label: "全部" },
  { id: "note", label: "讲义" },
  { id: "question", label: "题目" },
  { id: "scan", label: "原稿" },
];

function recentKey(tutorialKey: string | null, scope: SearchScope): string {
  return scope === "all" || !tutorialKey
    ? `${RECENT_KEY_BASE}:all`
    : `${RECENT_KEY_BASE}:${tutorialKey}`;
}

const recentListeners = new Set<() => void>();
const EMPTY_RECENT: string[] = [];
let cachedRecentKey: string | undefined;
let cachedRecentRaw: string | null | undefined;
let cachedRecentList: string[] = EMPTY_RECENT;

function readRecentSnapshot(storageKey: string): string[] {
  if (typeof window === "undefined") return EMPTY_RECENT;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (storageKey === cachedRecentKey && raw === cachedRecentRaw) {
      return cachedRecentList;
    }
    const parsed: unknown = JSON.parse(raw ?? "[]");
    cachedRecentKey = storageKey;
    cachedRecentRaw = raw;
    cachedRecentList = Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string").slice(0, 5)
      : EMPTY_RECENT;
    return cachedRecentList;
  } catch {
    return EMPTY_RECENT;
  }
}

function subscribeRecent(listener: () => void): () => void {
  recentListeners.add(listener);
  if (typeof window === "undefined") {
    return () => {
      recentListeners.delete(listener);
    };
  }
  const onStorage = () => listener();
  window.addEventListener("storage", onStorage);
  return () => {
    recentListeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function writeRecent(storageKey: string, next: string[]): void {
  const serialized = JSON.stringify(next);
  cachedRecentKey = storageKey;
  cachedRecentRaw = serialized;
  cachedRecentList = next;
  try {
    window.localStorage.setItem(storageKey, serialized);
  } catch {
    // 忽略 localStorage 不可用
  }
  for (const listener of recentListeners) listener();
}

function Highlighted({
  text,
  query,
}: {
  text: string;
  query: string;
}) {
  const needle = query.trim();
  if (needle.length === 0) return <>{text}</>;
  const haystack = text.toLocaleLowerCase();
  const lowerNeedle = needle.toLocaleLowerCase();
  const parts: ReactNode[] = [];
  let cursor = 0;
  let index = haystack.indexOf(lowerNeedle);
  let key = 0;
  while (index !== -1) {
    if (index > cursor) parts.push(text.slice(cursor, index));
    parts.push(
      <mark
        key={`mark-${key}`}
        className="rounded-control bg-accent/20 px-0.5 text-ink"
      >
        {text.slice(index, index + needle.length)}
      </mark>,
    );
    key += 1;
    cursor = index + needle.length;
    index = haystack.indexOf(lowerNeedle, cursor);
  }
  if (cursor < text.length) parts.push(text.slice(cursor));
  return <>{parts}</>;
}

function matchLabel(match: TutorialSearchHit["match"]): string {
  if (match === "title") return "标题";
  if (match === "analysis") return "解析";
  if (match === "scan") return "原稿";
  return "正文";
}

/** 教程搜索：顶部按钮 + Ctrl/Cmd+K（T9.10 / T10.1 / M34.4 / M35.1） */
export function TutorialSearch({
  tutorialKey = null,
  defaultScope = "current",
}: {
  /** 阅读页传当前教程；首页不传，范围固定/默认「全部教程」。 */
  tutorialKey?: string | null;
  /** 首页传 "all"；阅读页默认 "current"。 */
  defaultScope?: SearchScope;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<SearchScope>(
    tutorialKey ? defaultScope : "all",
  );
  const [filter, setFilter] = useState<ResultFilter>("all");
  const [results, setResults] = useState<TutorialSearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const activeRecentKey = recentKey(tutorialKey, scope);
  const recent = useSyncExternalStore(
    subscribeRecent,
    () => readRecentSnapshot(activeRecentKey),
    () => EMPTY_RECENT,
  );
  const inputRef = useRef<HTMLInputElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const scopeOptions = tutorialKey
    ? SCOPE_OPTIONS
    : SCOPE_OPTIONS.filter((option) => option.id === "all");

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
  }, [open]);

  const trimmedQuery = query.trim();

  useEffect(() => {
    if (!open || trimmedQuery.length === 0) return;

    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({ q: trimmedQuery });
      if (scope === "all" || !tutorialKey) params.set("scope", "all");
      else params.set("key", tutorialKey);
      fetch(`/api/tutorials/search?${params.toString()}`, {
        signal: controller.signal,
      })
        .then(async (response) => {
          if (!response.ok) {
            throw new Error(`搜索接口返回 ${response.status}`);
          }
          return response.json() as Promise<{ results?: TutorialSearchHit[] }>;
        })
        .then((data) => {
          setResults(Array.isArray(data.results) ? data.results : []);
          setLoading(false);
        })
        .catch((caught: unknown) => {
          if (caught instanceof DOMException && caught.name === "AbortError") {
            return;
          }
          setResults([]);
          setError(
            caught instanceof Error ? caught.message : "搜索失败，请稍后重试",
          );
          setLoading(false);
        });
    }, 180);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [trimmedQuery, open, tutorialKey, scope]);

  const activeResults = useMemo(
    () => (trimmedQuery.length === 0 ? [] : results),
    [results, trimmedQuery],
  );
  const activeError = trimmedQuery.length === 0 ? null : error;
  const activeLoading = trimmedQuery.length === 0 ? false : loading;

  const remember = (value: string) => {
    const next = [value, ...recent.filter((item) => item !== value)].slice(0, 5);
    writeRecent(activeRecentKey, next);
  };

  const counts = useMemo(() => {
    const base: Record<ResultFilter, number> = {
      all: activeResults.length,
      note: 0,
      question: 0,
      scan: 0,
    };
    for (const result of activeResults) {
      base[classifySearchHit(result)] += 1;
    }
    return base;
  }, [activeResults]);

  const filtered = useMemo(
    () =>
      activeResults.filter(
        (result) => filter === "all" || classifySearchHit(result) === filter,
      ),
    [activeResults, filter],
  );

  const groups = useMemo(() => {
    const byTutorial = new Map<
      string,
      {
        tutorialKey: string;
        tutorialTitle: string;
        basePath: string;
        pages: Map<
          string,
          { pageId: string; pageTitle: string; hits: TutorialSearchHit[] }
        >;
      }
    >();
    for (const hit of filtered) {
      let tutorial = byTutorial.get(hit.tutorialKey);
      if (!tutorial) {
        tutorial = {
          tutorialKey: hit.tutorialKey,
          tutorialTitle: hit.tutorialTitle,
          basePath: hit.basePath,
          pages: new Map(),
        };
        byTutorial.set(hit.tutorialKey, tutorial);
      }
      let page = tutorial.pages.get(hit.pageId);
      if (!page) {
        page = { pageId: hit.pageId, pageTitle: hit.pageTitle, hits: [] };
        tutorial.pages.set(hit.pageId, page);
      }
      page.hits.push(hit);
    }
    return [...byTutorial.values()].map((tutorial) => ({
      ...tutorial,
      pages: [...tutorial.pages.values()],
      total: [...tutorial.pages.values()].reduce(
        (sum, page) => sum + page.hits.length,
        0,
      ),
    }));
  }, [filtered]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        className="riso-tool tap-expand inline-flex h-8 min-w-8 items-center justify-center gap-1 px-2 text-xs font-medium text-ink hover:bg-riso-butter hover:text-riso-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        aria-label="搜索教程"
        title="搜索教程（⌘K）"
      >
        <Search className="size-3.5 shrink-0" aria-hidden />
        <span className="hidden xl:inline">搜索</span>
        <kbd className="hidden rounded border border-line bg-surface-2 px-1 text-2xs text-subtle xl:inline">
          ⌘K
        </kbd>
      </button>

      {open
        ? createPortal(
            <div data-search-overlay className="fixed inset-0 z-[60] flex items-start justify-center px-4 pt-[8dvh]">
              <div
                aria-hidden
                onClick={() => setOpen(false)}
                className="absolute inset-0 bg-scrim"
              />
              <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-label="搜索教程"
                className="relative w-full max-w-xl overflow-hidden rounded-card border-2 border-line-strong bg-canvas shadow-card"
              >
                <div className="flex items-center gap-2 border-b border-line px-3 py-2">
                  <Search className="size-4 text-subtle" aria-hidden />
                  <input
                    ref={inputRef}
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder={
                      scope === "all" || !tutorialKey
                        ? "搜索全部行测教程，例如「比重」"
                        : "搜索标题与正文，例如「比重」"
                    }
                    aria-label="搜索关键词"
                    className="min-w-0 flex-1 bg-transparent px-1 py-1 text-sm text-ink placeholder:text-subtle "
                  />
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label="关闭搜索"
                    className="inline-flex size-7 items-center justify-center rounded-control text-muted hover:bg-surface-2 hover:text-ink"
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 border-b border-line px-3 py-2">
                  <span className="text-2xs text-subtle">范围</span>
                  {scopeOptions.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      data-search-scope={option.id}
                      onClick={() => setScope(option.id)}
                      aria-pressed={scope === option.id}
                      className={cn(
                        "tap-compact inline-flex h-7 items-center rounded-control border px-2 text-2xs",
                        scope === option.id
                          ? "border-accent/40 bg-accent/10 font-medium text-accent"
                          : "border-line text-muted hover:bg-surface-2 hover:text-ink",
                      )}
                    >
                      {option.label}
                    </button>
                  ))}
                  <span className="mx-1 text-subtle" aria-hidden>
                    |
                  </span>
                  <span className="text-2xs text-subtle">筛选</span>
                  {FILTER_OPTIONS.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      data-search-filter={option.id}
                      onClick={() => setFilter(option.id)}
                      aria-pressed={filter === option.id}
                      className={cn(
                        "tap-compact inline-flex h-7 items-center rounded-control border px-2 text-2xs",
                        filter === option.id
                          ? "border-accent/40 bg-accent/10 font-medium text-accent"
                          : "border-line text-muted hover:bg-surface-2 hover:text-ink",
                      )}
                    >
                      {option.label}
                      <span className="ml-1 num">{counts[option.id]}</span>
                    </button>
                  ))}
                </div>

                <div className="max-h-[58dvh] overflow-y-auto p-2">
                  {query.trim().length === 0 ? (
                    recent.length > 0 ? (
                      <div className="space-y-1">
                        <p className="px-2 py-1 text-xs text-subtle">最近搜索</p>
                        {recent.map((item) => (
                          <button
                            key={item}
                            type="button"
                            onClick={() => setQuery(item)}
                            className="flex w-full items-center gap-2 rounded-control px-2 py-1.5 text-left text-sm text-muted hover:bg-surface-2 hover:text-ink"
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
                  ) : activeLoading ? (
                    <p className="px-2 py-6 text-center text-xs text-subtle">
                      搜索中…
                    </p>
                  ) : activeError ? (
                    <div
                      data-search-error
                      className="px-2 py-6 text-center text-xs text-negative"
                      role="status"
                    >
                      {activeError}；请检查本地服务后重试。
                    </div>
                  ) : activeResults.length === 0 ? (
                    <p className="px-2 py-6 text-center text-xs text-subtle">
                      没有找到「{query.trim()}」
                    </p>
                  ) : filtered.length === 0 ? (
                    <p className="px-2 py-6 text-center text-xs text-subtle">
                      当前筛选下没有结果，可切回「全部」。
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {groups.map((group) => (
                        <section
                          key={group.tutorialKey}
                          data-search-group={group.tutorialKey}
                        >
                          <p className="flex items-baseline gap-2 px-2 py-1 text-xs font-medium text-ink">
                            {group.tutorialTitle}
                            <span className="num text-2xs font-normal text-subtle">
                              {group.total} 条
                            </span>
                          </p>
                          {group.pages.map((page) => (
                            <div key={page.pageId} className="mt-1">
                              <p className="flex flex-wrap items-baseline gap-2 px-3 py-0.5 text-2xs text-subtle">
                                <span className="text-muted">{page.pageTitle}</span>
                                <span>{page.pageId}</span>
                              </p>
                              <ul>
                                {page.hits.map((hit) => (
                                  <li key={`${hit.pageId}-${hit.blockId}-${hit.match}`}>
                                    <Link
                                      href={
                                        hit.href ??
                                        `${hit.basePath}/${hit.pageId}#ir-block-${hit.blockId}`
                                      }
                                      prefetch={false}
                                      onClick={() => {
                                        remember(query.trim());
                                        setOpen(false);
                                      }}
                                      className="block rounded-control px-2 py-2 hover:bg-surface-2"
                                    >
                                      <p className="flex flex-wrap items-center gap-2 text-2xs text-subtle">
                                        <span className="rounded border border-line bg-surface-2 px-1 py-0.5">
                                          {hit.source === "scan" ? "原稿" : "讲义"}
                                        </span>
                                        <span>{matchLabel(hit.match)}命中</span>
                                        {hit.blockType ? (
                                          <span>
                                            {({
                                              heading: "小节标题",
                                              prose: "讲义正文",
                                              "worked-example": "母题精讲",
                                              callout: "要点提示",
                                              formula: "公式定理",
                                              table: "对照表格",
                                              compare: "双栏对比",
                                              diagram: "图示推导",
                                              "interactive-drill": "互动练习",
                                              "example-reveal": "随堂例题",
                                              practice: "练习题",
                                              "pdf-page": "讲义原稿",
                                            } as Record<string, string>)[hit.blockType] ?? hit.blockType}
                                          </span>
                                        ) : null}
                                      </p>
                                      <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted">
                                        <Highlighted text={hit.snippet} query={query} />
                                      </p>
                                    </Link>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ))}
                        </section>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between border-t border-line px-3 py-1.5 text-2xs text-subtle">
                  <span>
                    {scope === "all"
                      ? "全部行测教程 · 标题 > 正文 > 题干 > 原稿 · 最多 30 条"
                      : "当前教程 · 最多 20 条"}
                  </span>
                  <span>Esc 关闭</span>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
