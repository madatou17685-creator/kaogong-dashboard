"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Bookmark,
  Check,
  Copy,
  Grid3X3,
  Plus,
  Search,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import type { ShenlunEssayAssetRecord } from "@kg/db";
import {
  ARSENAL_CATEGORIES,
  SHENLUN_ARSENAL_CARDS,
  filterShenlunArsenal,
  type ArsenalCategory,
  type ShenlunArsenalCard,
} from "@kg/tutorial/shenlun-arsenal";
import {
  rankArsenalCardsForContext,
} from "@/lib/shenlun-arsenal-matcher";
import { GongwenGridSpecimenCard } from "@/components/shenlun/gongwen-grid-specimen-card";
import { cn } from "@/lib/cn";

type DrawerCategory = ArsenalCategory | "all" | "mine" | "smart" | "gongwen";

function parsePersonalAssetText(payloadJson: string): string {
  try {
    const parsed = JSON.parse(payloadJson) as { text?: string };
    if (typeof parsed.text === "string" && parsed.text.trim().length > 0) {
      return parsed.text.trim();
    }
  } catch {
    // fallback to raw
  }
  return payloadJson;
}

export function ArsenalSideDrawer({
  open,
  defaultCategory = "phrase-convert",
  personalAssets = [],
  starredIds = [],
  contextHint = "",
  materialContext = "",
  onClose,
  onInsertText,
}: {
  open: boolean;
  defaultCategory?: ArsenalCategory | "all";
  personalAssets?: readonly ShenlunEssayAssetRecord[];
  starredIds?: readonly string[];
  contextHint?: string;
  materialContext?: string;
  onClose: () => void;
  onInsertText?: (text: string) => void;
}) {
  const isEssayContext = defaultCategory !== "phrase-convert";
  const smartMatch = useMemo(
    () =>
      rankArsenalCardsForContext(SHENLUN_ARSENAL_CARDS, {
        promptText: contextHint,
        materialText: materialContext,
        isEssay: isEssayContext,
        topN: 8,
      }),
    [contextHint, isEssayContext, materialContext],
  );
  const matchedDomains = smartMatch.matchedDomains;
  const hasSmartContext =
    contextHint.trim().length > 0 || materialContext.trim().length > 0;
  const [category, setCategory] = useState<DrawerCategory>(() =>
    hasSmartContext && smartMatch.topCards.length > 0
      ? "smart"
      : defaultCategory,
  );
  const [showAllSmart, setShowAllSmart] = useState(false);
  const [query, setQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, open]);

  const starredSet = useMemo(() => new Set(starredIds), [starredIds]);

  const personalCards = useMemo(() => {
    const q = query.trim().toLowerCase();
    return personalAssets
      .map((a) => ({
        id: a.id,
        title: a.title,
        theme: a.theme ?? "个人母版",
        text: parsePersonalAssetText(a.payloadJson),
      }))
      .filter((a) => {
        if (!q) return true;
        return `${a.title} ${a.theme} ${a.text}`.toLowerCase().includes(q);
      });
  }, [personalAssets, query]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (category === "mine") {
      return SHENLUN_ARSENAL_CARDS.filter((c) => {
        if (!starredSet.has(c.id)) return false;
        if (!q) return true;
        return [c.title, c.mantra, c.body, c.domain, ...c.tags]
          .join(" ")
          .toLowerCase()
          .includes(q);
      });
    }
    if (category === "gongwen") {
      return [];
    }
    if (category === "smart") {
      const pool = showAllSmart
        ? [...smartMatch.topCards, ...smartMatch.restCards]
        : smartMatch.topCards;
      const filtered = q
        ? pool.filter((m) =>
            [m.card.title, m.card.mantra, m.card.body, m.card.domain, ...m.card.tags]
              .join(" ")
              .toLowerCase()
              .includes(q),
          )
        : pool;
      return filtered.map((m) => m.card);
    }
    return filterShenlunArsenal({ category, query });
  }, [category, query, showAllSmart, smartMatch, starredSet]);

  const smartMetaById = useMemo(() => {
    const map = new Map<string, { rank: number; matchedTerms: string[] }>();
    [...smartMatch.topCards, ...smartMatch.restCards].forEach((m, idx) => {
      map.set(m.card.id, { rank: idx + 1, matchedTerms: m.matchedTerms });
    });
    return map;
  }, [smartMatch]);

  if (!open) return null;

  const handleCopy = (id: string, text: string) => {
    if (!navigator.clipboard) return;
    void navigator.clipboard.writeText(text).then(() => {
      setCopiedId(id);
      window.setTimeout(
        () => setCopiedId((cur) => (cur === id ? null : cur)),
        1400,
      );
    });
  };

  const renderBuiltInCard = (card: ShenlunArsenalCard) => {
    const smartMeta = category === "smart" ? smartMetaById.get(card.id) : undefined;
    return (
      <article
        key={card.id}
        data-arsenal-smart-card={smartMeta ? smartMeta.rank : undefined}
        className="riso-sheet space-y-2 p-3 text-xs"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-1.5 text-2xs text-subtle">
              {smartMeta && smartMeta.rank <= 8 ? (
                <span className="rounded bg-riso-butter px-1.5 py-0.5 font-mono text-[10px] font-bold text-riso-ink num">
                  Top {smartMeta.rank}
                </span>
              ) : null}
              <span className="font-semibold text-mark">{card.subCategory}</span>
              <span>·</span>
              <span>{card.domain}</span>
              {starredSet.has(card.id) ? (
                <Star className="size-3 text-mark" aria-label="已星标" />
              ) : null}
            </div>
            <h3 className="font-bold text-ink">{card.title}</h3>
          </div>
          <span className="shrink-0 rounded-full border border-line bg-surface-2 px-2 py-0.5 text-2xs text-muted">
            {card.master}
          </span>
        </div>

        {smartMeta && smartMeta.matchedTerms.length > 0 ? (
          <p className="text-[11px] text-mark">
            命中词根：{smartMeta.matchedTerms.join(" · ")}
          </p>
        ) : null}

        <p className="text-2xs font-medium text-accent">{card.mantra}</p>
        <p className="whitespace-pre-line rounded-control bg-surface-2/70 p-2 text-2xs leading-5 text-ink">
          {card.insertText}
        </p>

        <div className="flex items-center justify-end gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={() => handleCopy(card.id, card.insertText)}
            className="riso-tool tap-compact inline-flex items-center gap-1 px-2.5 py-1 text-2xs text-muted hover:text-ink"
          >
            {copiedId === card.id ? (
              <>
                <Check className="size-3 text-positive" aria-hidden />
                已复制
              </>
            ) : (
              <>
                <Copy className="size-3" aria-hidden />
                复制
              </>
            )}
          </button>
          {onInsertText ? (
            <button
              type="button"
              onClick={() => onInsertText(card.insertText)}
              className="riso-pill tap-compact inline-flex items-center gap-1 bg-riso-butter px-2.5 py-1 text-2xs font-bold text-riso-ink hover:bg-riso-coral"
            >
              <Plus className="size-3" aria-hidden />
              插入光标处
            </button>
          ) : null}
        </div>
      </article>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="武器库侧栏"
    >
      <div aria-hidden onClick={onClose} className="absolute inset-0 bg-scrim" />
      <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l-2 border-line-strong bg-canvas shadow-card">
        <header className="flex items-center justify-between gap-2 border-b border-line bg-surface px-4 py-3">
          <div className="flex items-center gap-2">
            <Sparkles className="size-4 text-mark" aria-hidden />
            <div>
              <h2 className="font-display text-sm font-bold text-ink">
                申论素材武器库 · 随时呼出
              </h2>
              <p className="text-2xs text-subtle">
                已打通规范词、鲜活案例、速查方法与个人母版，点击直插光标处
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭武器库侧栏"
            className="riso-tool tap-expand inline-flex size-8 items-center justify-center text-muted hover:text-ink"
          >
            <X className="size-4" aria-hidden />
          </button>
        </header>

        {/* 搜索 + 分类切换 */}
        <div className="space-y-2.5 border-b border-line bg-surface-2/60 p-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-subtle"
              aria-hidden
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜规范词、案例、治理机理、速查口诀、我的母版……"
              className="w-full rounded-control border border-line bg-surface py-1.5 pl-8 pr-3 text-xs text-ink placeholder:text-subtle"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {hasSmartContext && smartMatch.topCards.length > 0 ? (
              <button
                type="button"
                onClick={() => setCategory("smart")}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-2xs font-medium transition-colors",
                  category === "smart"
                    ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                    : "border-mark/35 bg-mark/10 text-mark hover:bg-mark/15",
                )}
              >
                <Sparkles className="size-3" aria-hidden />
                本题推荐 Top {Math.min(8, smartMatch.topCards.length)}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setCategory("gongwen")}
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-2xs font-medium transition-colors",
                category === "gongwen"
                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              <Grid3X3 className="size-3" aria-hidden />
              公文格纸
            </button>
            <button
              type="button"
              onClick={() => setCategory("mine")}
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-2xs font-medium transition-colors",
                category === "mine"
                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              <Bookmark className="size-3" aria-hidden />
              我的 ({personalAssets.length + starredIds.length})
            </button>
            <button
              type="button"
              onClick={() => setCategory("all")}
              className={cn(
                "rounded-full border px-2.5 py-1 text-2xs font-medium transition-colors",
                category === "all"
                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              全部
            </button>
            {ARSENAL_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-2xs font-medium transition-colors",
                  category === cat.id
                    ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                    : "border-line bg-surface text-muted hover:text-ink",
                )}
              >
                {cat.shortLabel}
              </button>
            ))}
          </div>
        </div>

        {/* 卡片列表 */}
        <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
          {category === "gongwen" ? (
            <GongwenGridSpecimenCard compact />
          ) : null}

          {category === "smart" && hasSmartContext ? (
            <p
              data-arsenal-smart-top8
              className="rounded-control border border-mark/30 bg-mark/8 px-2.5 py-1.5 text-2xs text-ink"
            >
              已按当前题干与材料本地词根置顶最贴题{" "}
              <strong className="num text-mark">
                Top {Math.min(8, smartMatch.topCards.length)}
              </strong>{" "}
              素材
              {matchedDomains.length > 0 ? (
                <>
                  （主领域：<strong className="text-mark">{matchedDomains.join(" · ")}</strong>）
                </>
              ) : null}
            </p>
          ) : null}

          {(category === "mine" || category === "all") &&
          personalCards.length > 0 ? (
            <div className="space-y-2">
              <p className="text-2xs font-bold text-mark">
                我自建的个人母版与金句 ({personalCards.length})
              </p>
              {personalCards.map((asset) => (
                <article
                  key={asset.id}
                  className="riso-sheet space-y-2 border-mark/40 p-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-2xs font-semibold text-mark">
                        {asset.theme}
                      </span>
                      <h3 className="font-bold text-ink">{asset.title}</h3>
                    </div>
                    <span className="rounded-full bg-riso-butter/70 px-2 py-0.5 text-2xs font-semibold text-riso-ink">
                      个人母版
                    </span>
                  </div>
                  <p className="whitespace-pre-line rounded-control bg-surface-2/70 p-2 text-2xs leading-5 text-ink">
                    {asset.text}
                  </p>
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopy(asset.id, asset.text)}
                      className="riso-tool tap-compact inline-flex items-center gap-1 px-2.5 py-1 text-2xs text-muted hover:text-ink"
                    >
                      {copiedId === asset.id ? "已复制" : "复制"}
                    </button>
                    {onInsertText ? (
                      <button
                        type="button"
                        onClick={() => onInsertText(asset.text)}
                        className="riso-pill tap-compact inline-flex items-center gap-1 bg-riso-butter px-2.5 py-1 text-2xs font-bold text-riso-ink hover:bg-riso-coral"
                      >
                        <Plus className="size-3" aria-hidden />
                        插入光标处
                      </button>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>
          ) : null}

          {category !== "gongwen" &&
          items.length === 0 &&
          !(category === "mine" && personalCards.length > 0) ? (
            <p className="py-10 text-center text-xs text-subtle">
              {category === "mine"
                ? "还没有星标卡片或个人母版；前往「素材武器库」星标或新建母版后，这里会立刻同步。"
                : "没有匹配的武器卡，换个分类或关键词试试。"}
            </p>
          ) : (
            <>
              {items.map(renderBuiltInCard)}
              {category === "smart" && !showAllSmart && smartMatch.restCards.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setShowAllSmart(true)}
                  className="riso-tool w-full py-2 text-2xs font-medium text-muted hover:text-ink"
                >
                  展开其余 {smartMatch.restCards.length} 张相关素材
                </button>
              ) : null}
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
