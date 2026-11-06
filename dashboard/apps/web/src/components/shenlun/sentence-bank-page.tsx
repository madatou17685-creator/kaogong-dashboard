"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { ArrowRight, Copy, Search, X } from "lucide-react";
import {
  SHENLUN_SENTENCES,
  SHENLUN_SENTENCE_CATEGORIES,
  SHENLUN_SENTENCE_CATEGORY_LABELS,
  SHENLUN_SENTENCE_THEMES,
  filterShenlunSentences,
  type ShenlunSentenceCategory,
  type ShenlunSentenceTheme,
} from "@kg/tutorial/shenlun-sentences";
import { cn } from "@/lib/cn";

type CategoryFilter = ShenlunSentenceCategory | "全部";
type ThemeFilter = ShenlunSentenceTheme | "全部";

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
      className={cn(
        "min-h-8 rounded-[4px] border px-2.5 text-[11px] transition-colors",
        active
          ? "border-accent/40 bg-accent/10 text-accent"
          : "border-line bg-surface text-muted hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

export function SentenceBankPage() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("全部");
  const [theme, setTheme] = useState<ThemeFilter>("全部");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const results = useMemo(
    () => filterShenlunSentences({ query, category, theme }),
    [query, category, theme],
  );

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
    <div data-shenlun-sentence-page className="space-y-4">
      <header className="space-y-2">
        <Link
          href="/shenlun"
          prefetch={false}
          className="inline-flex items-center gap-1 text-[11px] text-muted hover:text-ink"
        >
          <ArrowRight className="size-3 rotate-180" aria-hidden />
          申论学习中心
        </Link>
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">
            大作文句库
          </h1>
          <p className="mt-1 text-sm text-muted">
            {SHENLUN_SENTENCES.length} 条句式与短句 · 按类别、主题筛选，搜索正文或用法。
          </p>
          <p className="mt-1 text-[11px] text-subtle">
            句库只解决「怎么说」，不解决「写什么」；先有分论点和例子，再来找表达。
          </p>
        </div>
      </header>

      <section className="rounded-card border border-line bg-surface p-3">
        <label className="flex min-h-10 items-center gap-2 rounded-[6px] border border-line bg-surface-2 px-3">
          <Search className="size-4 text-subtle" aria-hidden />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            data-shenlun-sentence-search
            placeholder="搜句子、用法或主题，例如：压舱石 / 民生 / 只举未证"
            className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-subtle"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="清空搜索"
              className="rounded-[4px] p-1 text-subtle hover:text-ink"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          ) : null}
        </label>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[10px] text-subtle">类别</span>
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
          <span className="mr-1 text-[10px] text-subtle">主题</span>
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

      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-[11px] tabular-nums text-muted" data-shenlun-sentence-count>
          匹配 {results.length} 条
        </p>
        <p className="text-[10px] text-subtle">
          同一篇作文建议不超过 3 句；连续两句只有评价词，就删一句。
        </p>
      </div>

      {results.length === 0 ? (
        <section className="rounded-card border border-line bg-surface p-6 text-center">
          <p className="text-sm font-medium text-ink">没有匹配的句子</p>
          <p className="mt-1 text-[11px] text-subtle">
            换一个关键词，或把类别 / 主题清回「全部」。
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setCategory("全部");
              setTheme("全部");
            }}
            className="mt-3 inline-flex min-h-9 items-center rounded-[5px] border border-accent/40 bg-accent/10 px-3 text-[11px] text-accent"
          >
            清空筛选
          </button>
        </section>
      ) : (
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
                    <span className="rounded-[3px] border border-accent/30 bg-accent/10 px-1.5 py-0.5 text-[10px] text-accent">
                      {SHENLUN_SENTENCE_CATEGORY_LABELS[sentence.category]}
                    </span>
                    {sentence.themes.map((item) => (
                      <span
                        key={item}
                        className="rounded-[3px] border border-line px-1.5 py-0.5 text-[10px] text-subtle"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                  <p className="mt-2 text-[15px] leading-7 text-ink">
                    {sentence.text}
                  </p>
                  <p className="mt-1 text-[11px] leading-5 text-muted">
                    {sentence.usage}
                  </p>
                  <p className="mt-1 text-[10px] text-subtle">
                    来源：{sentence.source}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void copy(sentence.id, sentence.text)}
                  data-shenlun-sentence-copy={sentence.id}
                  className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-[4px] border border-line px-2 text-[10px] text-muted hover:text-ink"
                >
                  <Copy className="size-3" aria-hidden />
                  {copiedId === sentence.id ? "已复制" : "复制"}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <section className="rounded-card border border-line bg-surface p-4 text-[11px] leading-5 text-subtle">
        <p>
          句库整理自袁东 2027 大作文专项班复盘笔记（个人学习使用）；句式可改写，不要整段照搬。
        </p>
        <div className="mt-2 flex flex-wrap gap-3">
          <Link
            href="/shenlun/essay"
            prefetch={false}
            className="text-accent hover:text-ink"
          >
            去大作文专项练提纲
          </Link>
          <Link
            href="/shenlun/method/slm-14"
            prefetch={false}
            className="text-accent hover:text-ink"
          >
            分论点与论证方法
          </Link>
          <Link
            href="/shenlun/method/slm-15"
            prefetch={false}
            className="text-accent hover:text-ink"
          >
            结尾与 7 天计划
          </Link>
        </div>
      </section>
    </div>
  );
}
