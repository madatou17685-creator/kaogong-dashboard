"use client";

import { Bookmark, Search } from "lucide-react";
import {
  ARSENAL_CATEGORIES,
  type ArsenalCategory,
  type ArsenalDomain,
} from "@kg/tutorial/shenlun-arsenal-meta";
import { cn } from "@/lib/cn";

export type ArsenalFilterTab = ArsenalCategory | "all" | "mine";
export type DomainFilter = ArsenalDomain | "all";

const THEME_DOMAIN_FILTERS: readonly { id: DomainFilter; label: string }[] = [
  { id: "all", label: "全部" },
  { id: "政治民生", label: "政治民生" },
  { id: "基层治理", label: "基层治理" },
  { id: "科技创新", label: "科技创新" },
  { id: "产业发展与乡村振兴", label: "产业与乡村" },
  { id: "生态绿色", label: "生态绿色" },
  { id: "行政执法", label: "执法与营商" },
  { id: "文化建设", label: "文化文旅" },
  { id: "青年实干", label: "青年实干" },
];

const QUESTION_TYPE_DOMAIN_FILTERS: readonly {
  id: DomainFilter;
  label: string;
}[] = [
  { id: "小题通用", label: "小题通用" },
  { id: "概括题", label: "概括题" },
  { id: "对策题", label: "对策题" },
  { id: "综合分析", label: "综合分析" },
  { id: "应用文", label: "应用文" },
  { id: "大作文通用", label: "大作文通用" },
];

export function ArsenalFilterBar({
  mode,
  tab,
  domain,
  query,
  onlyHighRoiSrs,
  highRoiPoolCount,
  builtInCount,
  mineTotalCount,
  onSelectTab,
  onSelectDomain,
  onChangeQuery,
}: {
  mode: "browse" | "flashcard";
  tab: ArsenalFilterTab;
  domain: DomainFilter;
  query: string;
  onlyHighRoiSrs: boolean;
  highRoiPoolCount: number;
  builtInCount: number;
  mineTotalCount: number;
  onSelectTab: (next: ArsenalFilterTab) => void;
  onSelectDomain: (next: DomainFilter) => void;
  onChangeQuery: (next: string) => void;
}) {
  return (
    <section className="riso-sheet space-y-3 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => onSelectTab("all")}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
              tab === "all"
                ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                : "border-line bg-surface text-muted hover:text-ink",
            )}
          >
            全部 (
            {mode === "flashcard" && onlyHighRoiSrs
              ? highRoiPoolCount
              : builtInCount}
            )
          </button>
          {ARSENAL_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectTab(cat.id)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                tab === cat.id
                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              {cat.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => onSelectTab("mine")}
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
              tab === "mine"
                ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                : "border-line bg-surface text-muted hover:text-ink",
            )}
          >
            <Bookmark className="size-3" aria-hidden />
            我的漏点 · 星标 · 自建 ({mineTotalCount})
          </button>
        </div>

        <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-subtle"
            aria-hidden
          />
          <input
            type="search"
            value={query}
            onChange={(e) => onChangeQuery(e.target.value)}
            placeholder="搜规范词、民生案例、治理机理、速查规则……"
            className="w-full rounded-control border border-line bg-surface py-1.5 pl-8 pr-3 text-xs text-ink placeholder:text-subtle"
          />
        </div>
      </div>

      <div className="space-y-2 border-t border-line pt-2.5 text-2xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="w-14 shrink-0 font-semibold text-subtle">
            内容主题
          </span>
          {THEME_DOMAIN_FILTERS.map((d) => (
            <button
              key={d.id}
              type="button"
              aria-pressed={domain === d.id}
              onClick={() => onSelectDomain(d.id)}
              className={cn(
                "rounded-full border px-2.5 py-0.5 transition-colors",
                domain === d.id
                  ? "border-mark bg-mark/12 font-bold text-mark"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              {d.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="w-14 shrink-0 font-semibold text-subtle">
            适用题型
          </span>
          {QUESTION_TYPE_DOMAIN_FILTERS.map((d) => (
            <button
              key={d.id}
              type="button"
              aria-pressed={domain === d.id}
              onClick={() => onSelectDomain(d.id)}
              className={cn(
                "rounded-full border px-2.5 py-0.5 transition-colors",
                domain === d.id
                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
