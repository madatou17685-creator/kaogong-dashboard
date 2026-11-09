"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Check, Copy, ExternalLink, Search, X } from "lucide-react";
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

type CategoryFilter = ShenlunSentenceCategory | "全部";
type ThemeFilter = ShenlunSentenceTheme | "全部";

export function EssayTrainPhrasePanel({
  drills,
  drill,
}: {
  drills: readonly ShenlunEssayDrill[];
  drill: ShenlunEssayDrill | null;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("全部");
  const [theme, setTheme] = useState<ThemeFilter>("全部");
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

  return (
    <section className="rounded-card border border-line bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-2xs tracking-wide text-accent">句库</p>
          <h2 className="mt-1 text-lg font-semibold tracking-tight text-ink">
            72 句，按用法与主题找
          </h2>
          <p className="mt-1 text-xs text-muted">
            同一篇不超过 3 句；句库是表达参考，不是评分标准。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {drill ? (
            <button
              type="button"
              onClick={() => setOnlyThis((current) => !current)}
              aria-pressed={onlyThis}
              data-shenlun-essay-train-only-this
              className={cn(
                "min-h-8 rounded-md border px-2.5 text-2xs transition-colors",
                onlyThis
                  ? "border-accent/40 bg-accent/10 text-accent"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              本题相关 {drill.phraseIds.length}
            </button>
          ) : null}
          <Link
            href="/shenlun/sentences"
            prefetch={false}
            className="inline-flex min-h-8 items-center gap-1 rounded-md border border-line px-2.5 text-2xs text-muted hover:text-ink"
          >
            完整句库
            <ExternalLink className="size-3" aria-hidden />
          </Link>
        </div>
      </div>

      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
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
            className="min-h-9 w-full rounded-md border border-line bg-surface-2 pl-7 pr-7 text-xs text-ink outline-none placeholder:text-subtle focus:border-accent/60"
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
            onChange={(event) => setTheme(event.target.value as ThemeFilter)}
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
                : SHENLUN_SENTENCES.filter((sentence) => sentence.category === item)
                    .length}
            </span>
          </button>
        ))}
      </div>

      <p className="mt-3 text-2xs text-subtle" role="status">
        {onlyThis && drill ? `本题相关 · ${drill.year} 年 · ` : ""}
        {results.length} 句
      </p>

      <div className="mt-2 grid gap-2 lg:grid-cols-2">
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
                <button
                  type="button"
                  onClick={() => copy(sentence.id, sentence.text)}
                  aria-label="复制句子"
                  className="inline-flex min-h-7 shrink-0 items-center gap-1 rounded-md border border-line bg-surface px-1.5 text-2xs text-muted hover:text-ink"
                >
                  {copiedId === sentence.id ? (
                    <Check className="size-3 text-positive" aria-hidden />
                  ) : (
                    <Copy className="size-3" aria-hidden />
                  )}
                  {copiedId === sentence.id ? "已复制" : "复制"}
                </button>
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
      {results.length === 0 ? (
        <p className="mt-3 rounded-md border border-line bg-surface-2/50 px-3 py-2 text-2xs text-subtle">
          没有找到匹配的句子；清空筛选或换一个关键词。
        </p>
      ) : null}
    </section>
  );
}
