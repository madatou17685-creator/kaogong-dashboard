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
  type ArsenalDomain,
  type ShenlunArsenalCard,
} from "@kg/tutorial/shenlun-arsenal";
import { GongwenGridSpecimenCard } from "@/components/shenlun/gongwen-grid-specimen-card";
import { cn } from "@/lib/cn";

type DrawerCategory = ArsenalCategory | "all" | "mine" | "smart" | "gongwen";

function inferContextDomains(contextHint: string): ArsenalDomain[] {
  const domains: ArsenalDomain[] = [];
  if (/科技|创新|数字|智|AI|新质|产业升级|制造|数据|电力|电网|算力/u.test(contextHint)) {
    domains.push("科技创新");
  }
  if (/基层|社区|治理|网格|群众|调解|街道|窗口/u.test(contextHint)) {
    domains.push("基层治理");
  }
  if (/乡村|农村|农业|三农|百千万|县镇|农民|村/u.test(contextHint)) {
    domains.push("产业发展与乡村振兴");
  }
  if (/生态|绿色|环保|碳|绿美|山水|新能源|低碳|光伏/u.test(contextHint)) {
    domains.push("生态绿色");
  }
  if (/执法|法治|营商|监管|市场|行政|信用/u.test(contextHint)) {
    domains.push("行政执法");
  }
  if (/文化|文旅|非遗|历史|精神|书香|阅读|红楼/u.test(contextHint)) {
    domains.push("文化建设");
  }
  if (/青年|实干|干部|青春|奋斗|担当|人才/u.test(contextHint)) {
    domains.push("青年实干");
  }
  if (/民生|就业|养老|社保|教育|医疗|幸福|共富/u.test(contextHint)) {
    domains.push("政治民生");
  }
  return domains;
}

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
  onClose,
  onInsertText,
}: {
  open: boolean;
  defaultCategory?: ArsenalCategory | "all";
  personalAssets?: readonly ShenlunEssayAssetRecord[];
  starredIds?: readonly string[];
  contextHint?: string;
  onClose: () => void;
  onInsertText?: (text: string) => void;
}) {
  const matchedDomains = useMemo(
    () => inferContextDomains(contextHint),
    [contextHint],
  );
  const [category, setCategory] = useState<DrawerCategory>(() =>
    matchedDomains.length > 0 ? "smart" : defaultCategory,
  );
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
      const domainSet = new Set(matchedDomains);
      const isSmallQuestion = defaultCategory === "phrase-convert";
      const isGongwenContext =
        /公文|短评|简讯|简报|倡议|启事|发言|汇报|报告|通知|提纲|方案|宣传|约稿|点评/u.test(
          contextHint,
        );
      const matches = SHENLUN_ARSENAL_CARDS.filter((c) => {
        const hitDomain = domainSet.has(c.domain);
        const isSmallRelevant =
          isSmallQuestion &&
          ((c.category === "phrase-convert" &&
            (hitDomain ||
              c.domain === "小题通用" ||
              (isGongwenContext && c.domain === "应用文"))) ||
            c.category === "paragraph-compress");
        const isEssayRelevant =
          !isSmallQuestion &&
          hitDomain &&
          (c.category === "case-quote" ||
            c.category === "theory-effect" ||
            c.category === "phrase-convert");
        if (!isSmallRelevant && !isEssayRelevant) return false;
        if (!q) return true;
        return [c.title, c.mantra, c.body, c.domain, ...c.tags]
          .join(" ")
          .toLowerCase()
          .includes(q);
      });
      return matches.sort((a, b) => {
        const score = (c: ShenlunArsenalCard): number => {
          const exactDomain = domainSet.has(c.domain) ? 10 : 0;
          if (isSmallQuestion) {
            if (c.category === "phrase-convert" && exactDomain > 0) return 40;
            if (isGongwenContext && c.domain === "应用文") return 35;
            if (c.category === "phrase-convert") return 25;
            if (c.category === "paragraph-compress") return 20;
            return 0;
          }
          if (c.category === "case-quote" && c.srsEligible) return 40 + exactDomain;
          if (c.category === "theory-effect") return 30 + exactDomain;
          if (c.category === "case-quote") return 20 + exactDomain;
          return 10 + exactDomain;
        };
        return score(b) - score(a);
      });
    }
    return filterShenlunArsenal({ category, query });
  }, [category, contextHint, defaultCategory, matchedDomains, query, starredSet]);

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

  const renderBuiltInCard = (card: ShenlunArsenalCard) => (
    <article key={card.id} className="riso-sheet space-y-2 p-3 text-xs">
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5 text-2xs text-subtle">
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
            {matchedDomains.length > 0 ? (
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
                本题推荐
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

          {category === "smart" && matchedDomains.length > 0 ? (
            <p className="rounded-control border border-mark/30 bg-mark/8 px-2.5 py-1.5 text-2xs text-ink">
              {defaultCategory === "phrase-convert"
                ? "已按本题小题语境优先推送规范转化词与段落压字示例："
                : "已按本题主题优先推送鲜活实证案例与政策理论："}
              <strong className="text-mark">{matchedDomains.join(" · ")}</strong>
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
            items.map(renderBuiltInCard)
          )}
        </div>
      </aside>
    </div>
  );
}
