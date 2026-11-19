"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Check, Copy, Search, X } from "lucide-react";
import {
  SHENLUN_SENTENCES,
  SHENLUN_SENTENCE_CATEGORIES,
  SHENLUN_SENTENCE_CATEGORY_LABELS,
  SHENLUN_SENTENCE_THEMES,
  filterShenlunSentences,
  type ShenlunSentenceCategory,
  type ShenlunSentenceTheme,
} from "@kg/tutorial/shenlun-sentences";
import type { ShenlunEssayDrill } from "@kg/tutorial/shenlun-essay-drills";
import { cn } from "@/lib/cn";

export type SentenceCategoryFilter = ShenlunSentenceCategory | "全部";
export type SentenceThemeFilter = ShenlunSentenceTheme | "全部";

/**
 * 句库的共享状态与行为（M64.5）
 *
 * standalone 页面与 train 内嵌句库共用：搜索、类别、主题、本题相关、
 * 复制反馈、关联真题年份。布局由 SentenceFilterBar / SentenceResults 决定。
 */
export function useSentenceExplorer({
  drills = [],
  drill = null,
}: {
  drills?: readonly ShenlunEssayDrill[];
  drill?: ShenlunEssayDrill | null;
} = {}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<SentenceCategoryFilter>("全部");
  const [theme, setTheme] = useState<SentenceThemeFilter>("全部");
  const [onlyThis, setOnlyThis] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const linkedBySentence = useMemo(() => {
    const map = new Map<string, number[]>();
    for (const entry of drills) {
      for (const id of entry.phraseIds) {
        const years = map.get(id) ?? [];
        years.push(entry.year);
        map.set(id, years);
      }
    }
    return map;
  }, [drills]);

  const results = useMemo(() => {
    const filtered = filterShenlunSentences({ query, category, theme });
    if (!onlyThis || !drill) return filtered;
    return filtered.filter((sentence) => drill.phraseIds.includes(sentence.id));
  }, [category, drill, onlyThis, query, theme]);

  const copy = async (id: string, text: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1200);
    } catch {
      setCopiedId(null);
    }
  };

  const reset = (): void => {
    setQuery("");
    setCategory("全部");
    setTheme("全部");
  };

  return {
    query,
    setQuery,
    category,
    setCategory,
    theme,
    setTheme,
    onlyThis,
    setOnlyThis,
    copiedId,
    results,
    linkedBySentence,
    copy,
    reset,
  };
}

type ExplorerState = ReturnType<typeof useSentenceExplorer>;

function Chip({
  active,
  children,
  onClick,
}: {
  active: boolean;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      data-shenlun-sentence-category={active ? "active" : undefined}
      className={cn(
        "min-h-8 rounded-md border px-2.5 text-2xs transition-colors",
        active
          ? "border-accent/40 bg-accent/10 text-accent"
          : "border-line bg-surface text-muted hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

export function SentenceFilterBar({
  layout,
  explorer,
  drill = null,
}: {
  layout: "standalone" | "embedded";
  explorer: ExplorerState;
  drill?: ShenlunEssayDrill | null;
}) {
  const {
    query,
    setQuery,
    category,
    setCategory,
    theme,
    setTheme,
    onlyThis,
    setOnlyThis,
  } = explorer;

  if (layout === "standalone") {
    return (
      <section className="rounded-card border border-line bg-surface p-3">
        <label className="flex min-h-10 items-center gap-2 rounded-lg border border-line bg-surface-2 px-3">
          <Search className="size-4 text-subtle" aria-hidden />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            data-shenlun-sentence-search
            placeholder="搜句子、用法或主题，例如：压舱石 / 民生 / 只举未证"
            className="min-w-0 flex-1 bg-transparent text-[13px] text-ink placeholder:text-subtle"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="清空搜索"
              className="rounded-md p-1 text-subtle hover:text-ink"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          ) : null}
        </label>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-2xs text-subtle">类别</span>
          <Chip active={category === "全部"} onClick={() => setCategory("全部")}>
            全部
          </Chip>
          {SHENLUN_SENTENCE_CATEGORIES.map((item) => (
            <Chip
              key={item}
              active={category === item}
              onClick={() => setCategory(item)}
            >
              {SHENLUN_SENTENCE_CATEGORY_LABELS[item]}
            </Chip>
          ))}
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-2xs text-subtle">主题</span>
          <Chip active={theme === "全部"} onClick={() => setTheme("全部")}>
            全部
          </Chip>
          {SHENLUN_SENTENCE_THEMES.map((item) => (
            <Chip
              key={item}
              active={theme === item}
              onClick={() => setTheme(item)}
            >
              {item}
            </Chip>
          ))}
        </div>
      </section>
    );
  }

  return (
    <>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <span className="sr-only">搜索句子</span>
          <Search
            className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-subtle"
            aria-hidden
          />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            type="search"
            placeholder="搜索句子、用法或主题，如：创新"
            className="min-h-9 w-full rounded-md border border-line bg-surface-2 pl-7 pr-7 text-xs text-ink placeholder:text-subtle focus:border-accent/60"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="清空搜索"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-subtle hover:text-ink"
            >
              <X className="size-3" aria-hidden />
            </button>
          ) : null}
        </label>
        <label className="flex items-center gap-1 text-2xs text-subtle">
          主题
          <select
            value={theme}
            onChange={(event) =>
              setTheme(event.target.value as SentenceThemeFilter)
            }
            className="min-h-9 rounded-md border border-line bg-surface-2 px-2 text-xs text-ink"
          >
            <option value="全部">全部</option>
            {SHENLUN_SENTENCE_THEMES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {(["全部", ...SHENLUN_SENTENCE_CATEGORIES] as const).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setCategory(item)}
            aria-pressed={category === item}
            className={cn(
              "min-h-7 rounded-md border px-2 text-2xs transition-colors",
              category === item
                ? "border-accent/40 bg-accent/10 text-accent"
                : "border-line bg-surface text-muted hover:text-ink",
            )}
          >
            {item === "全部" ? "全部" : SHENLUN_SENTENCE_CATEGORY_LABELS[item]}
            <span className="ml-1 num text-subtle">
              {item === "全部"
                ? SHENLUN_SENTENCES.length
                : SHENLUN_SENTENCES.filter(
                    (sentence) => sentence.category === item,
                  ).length}
            </span>
          </button>
        ))}
      </div>

      {drill ? (
        <button
          type="button"
          onClick={() => setOnlyThis((current) => !current)}
          aria-pressed={onlyThis}
          data-shenlun-essay-train-only-this
          className={cn(
            "mt-2 min-h-8 rounded-md border px-2.5 text-2xs transition-colors",
            onlyThis
              ? "border-accent/40 bg-accent/10 text-accent"
              : "border-line bg-surface text-muted hover:text-ink",
          )}
        >
          本题相关 {drill.phraseIds.length}
        </button>
      ) : null}
    </>
  );
}

export function SentenceResults({
  layout,
  explorer,
}: {
  layout: "standalone" | "embedded";
  explorer: ExplorerState;
}) {
  const { results, linkedBySentence, copiedId, copy, reset } = explorer;

  if (results.length === 0) {
    if (layout === "embedded") {
      return (
        <p className="mt-3 rounded-md border border-line bg-surface-2/50 px-3 py-2 text-2xs text-subtle">
          没有找到匹配的句子；清空筛选或换一个关键词。
        </p>
      );
    }
    return (
      <section className="rounded-card border border-line bg-surface p-6 text-center">
        <p className="text-sm font-medium text-ink">没有匹配的句子</p>
        <p className="mt-1 text-2xs text-subtle">
          换一个关键词，或把类别 / 主题清回「全部」。
        </p>
        <button
          type="button"
          onClick={reset}
          className="mt-3 inline-flex min-h-9 items-center rounded-md border border-accent/40 bg-accent/10 px-3 text-2xs text-accent"
        >
          清空筛选
        </button>
      </section>
    );
  }

  if (layout === "standalone") {
    return (
      <div className="grid gap-2">
        {results.map((sentence) => (
          <article
            key={sentence.id}
            data-shenlun-sentence={sentence.id}
            className="rounded-card border border-line bg-surface p-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-[3px] border border-accent/30 bg-accent/10 px-1.5 py-0.5 text-2xs text-accent">
                    {SHENLUN_SENTENCE_CATEGORY_LABELS[sentence.category]}
                  </span>
                  {sentence.themes.map((item) => (
                    <span
                      key={item}
                      className="rounded-[3px] border border-line px-1.5 py-0.5 text-2xs text-subtle"
                    >
                      {item}
                    </span>
                  ))}
                </div>
                <p className="mt-2 text-[15px] leading-7 text-ink">
                  {sentence.text}
                </p>
                <p className="mt-1 text-2xs leading-5 text-muted">
                  {sentence.usage}
                </p>
                <p className="mt-1 text-2xs text-subtle">
                  来源：{sentence.source}
                </p>
              </div>
              <CopyButton
                copied={copiedId === sentence.id}
                dataId={sentence.id}
                onClick={() => copy(sentence.id, sentence.text)}
              />
            </div>
          </article>
        ))}
      </div>
    );
  }

  return (
    <div className="grid gap-2 lg:grid-cols-2">
      {results.map((sentence) => {
        const years = linkedBySentence.get(sentence.id) ?? [];
        return (
          <article
            key={sentence.id}
            data-shenlun-essay-train-phrase={sentence.id}
            className="rounded-lg border border-line bg-surface-2/40 p-3"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs leading-6 text-ink">{sentence.text}</p>
              <CopyButton
                copied={copiedId === sentence.id}
                onClick={() => copy(sentence.id, sentence.text)}
              />
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-2xs">
              <span className="rounded-[3px] border border-line px-1 py-0.5 text-subtle">
                {SHENLUN_SENTENCE_CATEGORY_LABELS[sentence.category]}
              </span>
              {sentence.themes.map((item) => (
                <span key={item} className="text-subtle">
                  {item}
                </span>
              ))}
              {years.length > 0 ? (
                <span className="ml-auto text-accent">
                  用在哪：{years.join(" / ")}
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-2xs leading-5 text-muted">{sentence.usage}</p>
          </article>
        );
      })}
    </div>
  );
}

function CopyButton({
  copied,
  onClick,
  dataId,
}: {
  copied: boolean;
  onClick: () => void;
  dataId?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="复制句子"
      data-shenlun-sentence-copy={dataId}
      className="inline-flex min-h-7 shrink-0 items-center gap-1 rounded-md border border-line bg-surface px-1.5 text-2xs text-muted hover:text-ink"
    >
      {copied ? (
        <Check className="size-3 text-positive" aria-hidden />
      ) : (
        <Copy className="size-3" aria-hidden />
      )}
      {copied ? "已复制" : "复制"}
    </button>
  );
}
