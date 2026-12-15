"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { RotateCcw, Search, X } from "lucide-react";
import { cn } from "@/lib/cn";
import type {
  KeypointFilterParams,
  KeypointGapFilter,
  KeypointSampleFilter,
} from "@kg/db";

const SEARCH_MAX_LEN = 80;

const SAMPLE_OPTIONS: ReadonlyArray<{
  value: KeypointSampleFilter;
  label: string;
}> = [
  { value: "all", label: "全部样本" },
  { value: "sufficient", label: "样本充足 (n≥10)" },
  { value: "low", label: "样本不足 (n<10)" },
];

const GAP_OPTIONS: ReadonlyArray<{
  value: KeypointGapFilter;
  label: string;
}> = [
  { value: "all", label: "全部缺口" },
  { value: "has_gap", label: "有缺口" },
  { value: "met", label: "已达标" },
];

function buildFilterHref(
  base: {
    sort: string;
    dir: "asc" | "desc";
    module: string | null;
    sample: KeypointSampleFilter;
    gap: KeypointGapFilter;
    q: string;
  },
  patch: Partial<{
    module: string | null;
    sample: KeypointSampleFilter;
    gap: KeypointGapFilter;
    q: string;
  }>,
): string {
  const nextModule = patch.module !== undefined ? patch.module : base.module;
  const nextSample = patch.sample !== undefined ? patch.sample : base.sample;
  const nextGap = patch.gap !== undefined ? patch.gap : base.gap;
  const nextQ = (patch.q !== undefined ? patch.q : base.q)
    .trim()
    .slice(0, SEARCH_MAX_LEN);

  const query = new URLSearchParams({
    sort: base.sort,
    dir: base.dir,
    page: "1",
  });
  if (nextModule) query.set("module", nextModule);
  if (nextSample !== "all") query.set("sample", nextSample);
  if (nextGap !== "all") query.set("gap", nextGap);
  if (nextQ) query.set("q", nextQ);
  return `/modules?${query.toString()}#keypoints`;
}

export function KeypointFilterBar({
  modules,
  filters,
  sort,
  dir,
  totalCount,
  filteredCount,
}: {
  modules: readonly string[];
  filters: KeypointFilterParams;
  sort: string;
  dir: "asc" | "desc";
  totalCount: number;
  filteredCount: number;
}) {
  const router = useRouter();
  const [keyword, setKeyword] = useState(filters.q);
  const [prevFilterQ, setPrevFilterQ] = useState(filters.q);

  if (prevFilterQ !== filters.q) {
    setPrevFilterQ(filters.q);
    setKeyword(filters.q);
  }

  const base = {
    sort,
    dir,
    module: filters.module,
    sample: filters.sample,
    gap: filters.gap,
    q: filters.q,
  };

  const hasActive =
    filters.module !== null ||
    filters.sample !== "all" ||
    filters.gap !== "all" ||
    filters.q !== "";

  const resetHref = buildFilterHref(base, {
    module: null,
    sample: "all",
    gap: "all",
    q: "",
  });

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    router.push(buildFilterHref(base, { q: keyword }), { scroll: false });
  };

  const handleClearSearch = () => {
    setKeyword("");
    if (filters.q !== "") {
      router.push(buildFilterHref(base, { q: "" }), { scroll: false });
    }
  };

  return (
    <div
      className="space-y-3 border-b-2 border-line bg-surface-2/40 px-4 py-3.5 sm:px-6"
      role="region"
      aria-label="考点优先级筛选"
    >
      {/* 模块筛选 */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-2xs font-semibold text-muted">模块</span>
        <FilterPill
          href={buildFilterHref(base, { module: null })}
          active={filters.module === null}
        >
          全部
        </FilterPill>
        {modules.map((mod) => (
          <FilterPill
            key={mod}
            href={buildFilterHref(base, { module: mod })}
            active={filters.module === mod}
          >
            {mod}
          </FilterPill>
        ))}
      </div>

      {/* 样本量 + 缺口 + 关键词搜索 */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-0.5 text-2xs font-semibold text-muted">样本</span>
            {SAMPLE_OPTIONS.map((opt) => (
              <FilterPill
                key={opt.value}
                href={buildFilterHref(base, { sample: opt.value })}
                active={filters.sample === opt.value}
              >
                {opt.label}
              </FilterPill>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-0.5 text-2xs font-semibold text-muted">缺口</span>
            {GAP_OPTIONS.map((opt) => (
              <FilterPill
                key={opt.value}
                href={buildFilterHref(base, { gap: opt.value })}
                active={filters.gap === opt.value}
              >
                {opt.label}
              </FilterPill>
            ))}
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex w-full min-w-0 items-center gap-1.5 sm:w-auto"
          role="search"
          aria-label="按考点名称或路径筛选"
        >
          <div className="relative min-w-0 flex-1 sm:w-56 sm:flex-initial">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-subtle"
              aria-hidden
            />
            <input
              type="search"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="搜索考点名或路径…"
              maxLength={SEARCH_MAX_LEN}
              aria-label="搜索考点名称或路径"
              className="h-8 w-full rounded-full border-[1.5px] border-line-sheet bg-surface pl-8 pr-9 text-xs text-ink placeholder:text-subtle focus:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            />
            {keyword !== "" ? (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="清除关键词"
                className="tap-expand absolute right-1.5 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full text-subtle transition-colors hover:bg-surface-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
              >
                <X className="size-3" aria-hidden />
              </button>
            ) : null}
          </div>
          <button
            type="submit"
            className="riso-tool tap-expand inline-flex h-8 shrink-0 items-center px-3 text-xs font-semibold text-ink hover:bg-riso-butter hover:text-riso-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            筛选
          </button>
        </form>
      </div>

      {hasActive ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2 text-2xs text-muted">
          <span className="num">
            已筛出 <strong className="text-ink">{filteredCount}</strong> / 共{" "}
            {totalCount} 个叶子考点
          </span>
          <Link
            href={resetHref}
            prefetch={false}
            scroll={false}
            className="tap-inline inline-flex items-center gap-1 font-medium text-accent transition-colors hover:text-accent-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <RotateCcw className="size-3" aria-hidden />
            重置筛选
          </Link>
        </div>
      ) : null}
    </div>
  );
}

function FilterPill({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: string;
}) {
  return (
    <Link
      href={href}
      prefetch={false}
      scroll={false}
      aria-current={active ? "true" : undefined}
      className={cn(
        "tap-expand inline-flex h-8 items-center rounded-full border-[1.5px] px-2.5 text-2xs transition-[color,background-color,border-color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
        active
          ? "border-line-strong bg-riso-coral font-bold text-riso-ink"
          : "border-line-sheet bg-surface font-medium text-muted hover:border-line-strong hover:bg-riso-butter/60 hover:text-riso-ink",
      )}
    >
      {children}
    </Link>
  );
}
