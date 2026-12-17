"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bookmark,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  EyeOff,
  Layers,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Trash2,
} from "lucide-react";
import type { ShenlunEssayAssetRecord } from "@kg/db";
import {
  ARSENAL_CATEGORIES,
  SHENLUN_ARSENAL_CARDS,
  type ArsenalCategory,
  type ArsenalDomain,
  type ShenlunArsenalCard,
} from "@kg/tutorial/shenlun-arsenal";
import { ShenlunPage } from "@/components/shenlun/shenlun-page";
import {
  isArsenalCardDue,
  nextFlashcardIndexAfterRate,
  sortArsenalFlashcardDeck,
  type ArsenalSrsEntry,
} from "@/lib/shenlun-arsenal-srs";
import { scrollIntoViewSafe } from "@/lib/motion";
import { cn } from "@/lib/cn";

type ArsenalFilterTab = ArsenalCategory | "all" | "mine";
type DomainFilter = ArsenalDomain | "all";

export type { ArsenalSrsEntry };

const DOMAIN_FILTERS: readonly { id: DomainFilter; label: string }[] = [
  { id: "all", label: "全部领域" },
  { id: "政治民生", label: "政治民生" },
  { id: "基层治理", label: "基层治理" },
  { id: "科技创新", label: "科技创新" },
  { id: "产业发展与乡村振兴", label: "产业与乡村" },
  { id: "生态绿色", label: "生态绿色" },
  { id: "行政执法", label: "执法与营商" },
  { id: "文化建设", label: "文化文旅" },
  { id: "青年实干", label: "青年实干" },
  { id: "小题通用", label: "小题通用" },
  { id: "概括题", label: "概括题" },
  { id: "对策题", label: "对策题" },
  { id: "综合分析", label: "综合分析" },
  { id: "应用文", label: "应用文" },
  { id: "大作文通用", label: "大作文通用" },
];

async function savePref(key: string, value: unknown): Promise<void> {
  await fetch("/api/shenlun", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "setPref", key, value }),
  });
}

function parseAssetText(payloadJson: string): string {
  try {
    const parsed = JSON.parse(payloadJson) as { text?: string };
    if (parsed.text) return parsed.text;
  } catch {
    // keep raw
  }
  return payloadJson;
}

function buildClozeText(text: string): string {
  // 对引号内核心词、中文顿号/逗号分隔的 4 字短语做考场挖空自测
  let masked = text.replace(/“([^”]{2,14})”/gu, "“【 ____ 】”");
  masked = masked.replace(/「([^」]{2,14})」/gu, "「【 ____ 】」");
  if (masked === text) {
    // 兜底：隔句遮蔽 4-6 字关键词段
    const segs = text.split(/([，。；、！？\n])/u);
    let idx = 0;
    masked = segs
      .map((seg) => {
        if (seg.length >= 6 && !/^[，。；、！？\n]$/u.test(seg)) {
          idx += 1;
          if (idx % 2 === 0) {
            return `${seg.slice(0, 2)}【 ____ 】${seg.slice(-2)}`;
          }
        }
        return seg;
      })
      .join("");
  }
  return masked;
}

export function ShenlunArsenalView({
  initialStarredIds,
  initialMasteredIds,
  initialSrsMap = {},
  initialPersonalAssets,
  initialCategory = "all",
  initialMode = "browse",
  initialFocusId = null,
}: {
  initialStarredIds: readonly string[];
  initialMasteredIds: readonly string[];
  initialSrsMap?: Readonly<Record<string, ArsenalSrsEntry>>;
  initialPersonalAssets: readonly ShenlunEssayAssetRecord[];
  initialCategory?: ArsenalFilterTab;
  initialMode?: "browse" | "flashcard";
  initialFocusId?: string | null;
}) {
  const [tab, setTab] = useState<ArsenalFilterTab>(initialCategory);
  const [domain, setDomain] = useState<DomainFilter>("all");
  const [mode, setMode] = useState<"browse" | "flashcard">(initialMode);
  const [query, setQuery] = useState("");
  const [starredIds, setStarredIds] = useState<string[]>(() => [
    ...initialStarredIds,
  ]);
  const [masteredIds, setMasteredIds] = useState<string[]>(() => [
    ...initialMasteredIds,
  ]);
  const [srsMap, setSrsMap] = useState<Record<string, ArsenalSrsEntry>>(() => ({
    ...initialSrsMap,
  }));
  const [personalAssets, setPersonalAssets] = useState<
    ShenlunEssayAssetRecord[]
  >(() => [...initialPersonalAssets]);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newTheme, setNewTheme] = useState("通用母版");
  const [newBody, setNewBody] = useState("");
  const [savingAsset, setSavingAsset] = useState(false);

  // 闪卡状态（支持遗忘曲线到期优先 + 挖空自测 + 键盘快捷键）
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [onlyDueOrUnmastered, setOnlyDueOrUnmastered] = useState(true);
  const [clozeMode, setClozeMode] = useState(false);
  const [nowTs, setNowTs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowTs(Date.now());
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  const starredSet = useMemo(() => new Set(starredIds), [starredIds]);
  const masteredSet = useMemo(() => new Set(masteredIds), [masteredIds]);

  // 自动滚动至 ?focus=<cardId>
  useEffect(() => {
    if (!initialFocusId || mode !== "browse") return;
    const el = document.getElementById(`arsenal-${initialFocusId}`);
    if (el) {
      scrollIntoViewSafe(el, { block: "center" });
    }
  }, [initialFocusId, mode]);

  const toggleStar = useCallback((id: string) => {
    setStarredIds((prev) => {
      const next = prev.includes(id)
        ? prev.filter((x) => x !== id)
        : [...prev, id];
      void savePref("arsenal_stars", next).catch(() => {});
      return next;
    });
  }, []);

  const toggleMastered = useCallback((id: string) => {
    setMasteredIds((prev) => {
      const next = prev.includes(id)
        ? prev.filter((x) => x !== id)
        : [...prev, id];
      void savePref("arsenal_mastered", next).catch(() => {});
      return next;
    });
  }, []);

  const personalAsArsenalCards = useMemo<ShenlunArsenalCard[]>(() => {
    return personalAssets.map((a) => {
      const text = parseAssetText(a.payloadJson);
      return {
        id: `personal-${a.id}`,
        category: "yuandong-essay",
        subCategory: `个人母版 · ${a.theme ?? "自建"}`,
        master: "双师融合",
        domain: "大作文通用",
        title: a.title,
        mantra: `我的个人专属模板（${a.theme ?? "通用"}）`,
        body: text,
        insertText: text,
        usageTip: "写作工作台「武器库侧栏 → 我的」中可直接一键插入光标处。",
        flashcardFront: `【个人母版 · ${a.theme ?? "自建"}】闭眼默背「${a.title}」的核心骨架或金句：`,
        flashcardBack: text,
        tags: [a.theme ?? "个人母版", a.title],
      };
    });
  }, [personalAssets]);

  const filteredBuiltIn = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SHENLUN_ARSENAL_CARDS.filter((c) => {
      if (tab === "mine") {
        if (!starredSet.has(c.id)) return false;
      } else if (tab !== "all" && c.category !== tab) {
        return false;
      }
      if (domain !== "all" && c.domain !== domain) return false;
      if (!q) return true;
      return [c.title, c.mantra, c.body, c.subCategory, c.domain, ...c.tags]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [domain, query, starredSet, tab]);

  const { flashcardDeck, usingDueFilter } = useMemo(() => {
    const base: ShenlunArsenalCard[] =
      tab === "mine"
        ? [...personalAsArsenalCards, ...filteredBuiltIn]
        : tab === "all" && domain === "all"
          ? [...personalAsArsenalCards, ...filteredBuiltIn]
          : filteredBuiltIn;

    const filtered = onlyDueOrUnmastered
      ? base.filter((c) => isArsenalCardDue(c.id, srsMap, masteredSet, nowTs))
      : base;
    const activeDueFilter = onlyDueOrUnmastered && filtered.length > 0;
    const list = activeDueFilter ? filtered : base;
    return {
      flashcardDeck: sortArsenalFlashcardDeck(list, srsMap, nowTs),
      usingDueFilter: activeDueFilter,
    };
  }, [
    domain,
    filteredBuiltIn,
    masteredSet,
    nowTs,
    onlyDueOrUnmastered,
    personalAsArsenalCards,
    srsMap,
    tab,
  ]);

  const safeIndex =
    flashcardDeck.length > 0 ? cardIndex % flashcardDeck.length : 0;
  const activeFlashcard: ShenlunArsenalCard | null =
    flashcardDeck[safeIndex] ?? null;

  const rateFlashcard = useCallback(
    (quality: "again" | "hard" | "good") => {
      if (!activeFlashcard) return;
      const id = activeFlashcard.id;
      const prev = srsMap[id];
      const dayMs = 86_400_000;
      const now = Date.now();
      let nextEntry: ArsenalSrsEntry;
      if (quality === "again") {
        nextEntry = { dueAt: now, intervalDays: 0, level: 0 };
        if (masteredSet.has(id)) toggleMastered(id);
      } else if (quality === "hard") {
        nextEntry = { dueAt: now + 2 * dayMs, intervalDays: 2, level: 1 };
      } else {
        const nextInterval = Math.min(
          30,
          Math.max(4, (prev?.intervalDays ?? 2) * 2),
        );
        nextEntry = {
          dueAt: now + nextInterval * dayMs,
          intervalDays: nextInterval,
          level: (prev?.level ?? 0) + 1,
        };
        if (!masteredSet.has(id)) toggleMastered(id);
      }
      const removedFromDeck = usingDueFilter && quality !== "again";
      setNowTs(now);
      setSrsMap((cur) => {
        const next = { ...cur, [id]: nextEntry };
        void savePref("arsenal_srs", next).catch(() => {});
        return next;
      });
      setCardIndex(
        nextFlashcardIndexAfterRate({
          currentIndex: safeIndex,
          deckLengthBefore: flashcardDeck.length,
          removedFromDeck,
        }),
      );
      setFlipped(false);
    },
    [
      activeFlashcard,
      flashcardDeck.length,
      masteredSet,
      safeIndex,
      srsMap,
      toggleMastered,
      usingDueFilter,
    ],
  );

  // 键盘快捷键：Space 翻面，1=生疏 2=模糊 3=记牢
  useEffect(() => {
    if (mode !== "flashcard" || !activeFlashcard) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        setFlipped((v) => !v);
      } else if (flipped && e.key === "1") {
        e.preventDefault();
        rateFlashcard("again");
      } else if (flipped && e.key === "2") {
        e.preventDefault();
        rateFlashcard("hard");
      } else if (flipped && e.key === "3") {
        e.preventDefault();
        rateFlashcard("good");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeFlashcard, flipped, mode, rateFlashcard]);

  const handleCopy = (id: string, text: string) => {
    if (!navigator.clipboard) return;
    void navigator.clipboard.writeText(text).then(() => {
      setCopiedId(id);
      window.setTimeout(
        () => setCopiedId((cur) => (cur === id ? null : cur)),
        1500,
      );
    });
  };

  const handleCreateAsset = async () => {
    if (!newTitle.trim() || !newBody.trim()) return;
    setSavingAsset(true);
    try {
      const res = await fetch("/api/shenlun", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "upsertEssayAsset",
          kind: "custom_material",
          title: newTitle.trim(),
          theme: newTheme.trim() || "通用母版",
          payloadJson: JSON.stringify({ text: newBody.trim() }),
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as { asset?: ShenlunEssayAssetRecord };
        if (json.asset) {
          setPersonalAssets((prev) => [json.asset!, ...prev]);
        }
        setNewTitle("");
        setNewBody("");
        setCreating(false);
        setTab("mine");
      }
    } finally {
      setSavingAsset(false);
    }
  };

  const handleDeleteAsset = async (id: string) => {
    const res = await fetch("/api/shenlun", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "deleteEssayAsset", id }),
    });
    if (res.ok) {
      setPersonalAssets((prev) => prev.filter((a) => a.id !== id));
    }
  };

  const builtInMasteredCount = useMemo(() => {
    const builtInIds = new Set(SHENLUN_ARSENAL_CARDS.map((c) => c.id));
    return masteredIds.filter((id) => builtInIds.has(id)).length;
  }, [masteredIds]);

  const dueCount = useMemo(() => {
    return SHENLUN_ARSENAL_CARDS.filter((c) =>
      isArsenalCardDue(c.id, srsMap, masteredSet, nowTs),
    ).length;
  }, [masteredSet, nowTs, srsMap]);

  return (
    <ShenlunPage
      active="arsenal"
      eyebrow="学习 / 申论工坊 / 武器库"
      title="申论武器库"
      description="按八大主题领域一键聚齐白鹭口诀、袁东五位一体句库、10 哲理 10 效应与经典案例；内置间隔复习闪卡、关键词挖空自测与个人母版同步工作台。"
      catalog={`内置 ${SHENLUN_ARSENAL_CARDS.length} 张 · 已记牢 ${builtInMasteredCount} 张 · 待复习 ${dueCount} 张 · 个人母版 ${personalAssets.length} 张`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full border border-line-sheet bg-surface-2 p-0.5">
            <button
              type="button"
              onClick={() => setMode("browse")}
              className={cn(
                "tap-compact rounded-full px-3 py-1 text-xs font-medium",
                mode === "browse"
                  ? "bg-riso-butter font-bold text-riso-ink"
                  : "text-muted hover:text-ink",
              )}
            >
              速查库
            </button>
            <button
              type="button"
              onClick={() => {
                setNowTs(Date.now());
                setMode("flashcard");
                setCardIndex(0);
                setFlipped(false);
              }}
              className={cn(
                "tap-compact inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium",
                mode === "flashcard"
                  ? "bg-riso-butter font-bold text-riso-ink"
                  : "text-muted hover:text-ink",
              )}
            >
              <Layers className="size-3.5" aria-hidden />
              间隔闪卡
            </button>
          </div>
          <button
            type="button"
            onClick={() => setCreating((v) => !v)}
            className="riso-pill tap-control inline-flex min-h-9 items-center gap-1 bg-riso-butter px-3.5 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-coral"
          >
            <Plus className="size-3.5" aria-hidden />
            自建母版/金句
          </button>
        </div>
      }
    >
      {/* 自建个人母版卡片 */}
      {creating ? (
        <section className="riso-sheet space-y-3 p-4">
          <h2 className="font-display text-sm font-bold text-ink">
            新建个人黄金母版 / 万能金句（同步至写作工作台侧栏与闪卡）
          </h2>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="标题（如：我的基层治理万能开头）"
              className="rounded-control border border-line bg-surface px-3 py-2 text-xs text-ink placeholder:text-subtle"
            />
            <input
              type="text"
              value={newTheme}
              onChange={(e) => setNewTheme(e.target.value)}
              placeholder="分类标签（如：基层治理 / 政治民生 / 结尾）"
              className="rounded-control border border-line bg-surface px-3 py-2 text-xs text-ink placeholder:text-subtle"
            />
          </div>
          <textarea
            value={newBody}
            onChange={(e) => setNewBody(e.target.value)}
            rows={4}
            placeholder="写下你的个人母版、精修好句或高频口诀……"
            className="w-full rounded-control border border-line bg-surface p-3 text-xs leading-6 text-ink placeholder:text-subtle"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="riso-tool tap-compact px-3 py-1.5 text-xs text-muted hover:text-ink"
            >
              取消
            </button>
            <button
              type="button"
              disabled={savingAsset || !newTitle.trim() || !newBody.trim()}
              onClick={() => void handleCreateAsset()}
              className="riso-pill tap-compact bg-riso-butter px-4 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-coral disabled:opacity-40"
            >
              {savingAsset ? "保存中…" : "存入我的武器库"}
            </button>
          </div>
        </section>
      ) : null}

      {/* 分类条 + 八大主题领域聚齐筛选 + 搜索 */}
      <section className="riso-sheet space-y-3 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                setTab("all");
                setCardIndex(0);
                setFlipped(false);
              }}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                tab === "all"
                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              全部 ({SHENLUN_ARSENAL_CARDS.length})
            </button>
            {ARSENAL_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setTab(cat.id);
                  setCardIndex(0);
                  setFlipped(false);
                }}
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
              onClick={() => {
                setTab("mine");
                setCardIndex(0);
                setFlipped(false);
              }}
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                tab === "mine"
                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              <Bookmark className="size-3" aria-hidden />
              我的星标与自建 ({starredIds.length + personalAssets.length})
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
              onChange={(e) => {
                setQuery(e.target.value);
                setCardIndex(0);
                setFlipped(false);
              }}
              placeholder="搜口诀、哲理、效应、五位一体……"
              className="w-full rounded-control border border-line bg-surface py-1.5 pl-8 pr-3 text-xs text-ink placeholder:text-subtle"
            />
          </div>
        </div>

        {/* 主题领域一键聚齐条 */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-line pt-2.5 text-2xs">
          <span className="font-semibold text-subtle">按考题领域聚齐：</span>
          {DOMAIN_FILTERS.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => {
                setDomain(d.id);
                setCardIndex(0);
                setFlipped(false);
              }}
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
      </section>

      {/* 模式 1：间隔重复闪卡 + 关键词挖空自测 */}
      {mode === "flashcard" ? (
        <section className="mx-auto max-w-2xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <span className="num font-mono">
              {flashcardDeck.length > 0
                ? `第 ${safeIndex + 1} / ${flashcardDeck.length} 张（空格翻面 · 1生疏 / 2模糊 / 3记牢）`
                : "当前筛选下暂无卡片"}
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={clozeMode}
                  onChange={(e) => setClozeMode(e.target.checked)}
                />
                <EyeOff className="size-3.5 text-mark" aria-hidden />
                挖空自测
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={onlyDueOrUnmastered}
                  onChange={(e) => {
                    setOnlyDueOrUnmastered(e.target.checked);
                    setCardIndex(0);
                    setFlipped(false);
                  }}
                />
                只背待复习卡
              </label>
            </div>
          </div>

          {activeFlashcard ? (
            <article className="riso-card space-y-5 p-6">
              <div className="flex items-center justify-between gap-2 text-2xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-riso-butter px-2.5 py-0.5 font-bold text-riso-ink">
                    {activeFlashcard.master} · {activeFlashcard.subCategory}
                  </span>
                  <span className="text-subtle">{activeFlashcard.domain}</span>
                  {srsMap[activeFlashcard.id]?.intervalDays ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-subtle num">
                      <Clock3 className="size-3" />
                      当前间隔 {srsMap[activeFlashcard.id]!.intervalDays} 天
                    </span>
                  ) : null}
                </div>
                {!activeFlashcard.id.startsWith("personal-") ? (
                  <button
                    type="button"
                    onClick={() => toggleStar(activeFlashcard.id)}
                    aria-label="星标收藏"
                    className={cn(
                      "tap-compact inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-2xs",
                      starredSet.has(activeFlashcard.id)
                        ? "bg-riso-butter font-bold text-riso-ink"
                        : "text-subtle hover:text-ink",
                    )}
                  >
                    <Star className="size-3.5" aria-hidden />
                    {starredSet.has(activeFlashcard.id) ? "已星标" : "星标"}
                  </button>
                ) : null}
              </div>

              <div className="space-y-3 py-2">
                <p className="text-2xs font-semibold uppercase tracking-wider text-mark">
                  先闭眼回想（考场主动提取）
                </p>
                <h3 className="font-display text-lg font-bold leading-relaxed text-ink">
                  {activeFlashcard.flashcardFront}
                </h3>
                {clozeMode && !flipped ? (
                  <div className="rounded-control border border-dashed border-mark/40 bg-surface-2/60 p-3.5 text-xs leading-6 text-ink">
                    <p className="mb-1 text-2xs font-semibold text-mark">
                      落地句挖空提示（试着补全空格内容）：
                    </p>
                    <p className="whitespace-pre-line">
                      {buildClozeText(activeFlashcard.insertText)}
                    </p>
                  </div>
                ) : null}
              </div>

              {flipped ? (
                <div className="space-y-3 border-t border-line pt-4">
                  <div className="rounded-control border border-mark/30 bg-surface-2/80 p-4">
                    <p className="text-2xs font-bold text-mark">核心答案</p>
                    <p className="mt-1 whitespace-pre-line text-sm leading-6 text-ink">
                      {activeFlashcard.flashcardBack}
                    </p>
                  </div>
                  <div className="rounded-control border border-line bg-surface p-3.5 text-xs leading-6 text-muted">
                    <p className="font-semibold text-ink">考场直接落地示范：</p>
                    <p className="mt-1 whitespace-pre-line text-ink">
                      {activeFlashcard.insertText}
                    </p>
                  </div>
                  <div className="grid gap-2 pt-2 sm:grid-cols-3">
                    <button
                      type="button"
                      onClick={() => rateFlashcard("again")}
                      className="riso-tool tap-control inline-flex min-h-10 items-center justify-center gap-1.5 border-negative/40 px-3 py-2 text-xs font-semibold text-negative hover:bg-negative/10"
                    >
                      <RotateCcw className="size-3.5" aria-hidden />
                      [1] 生疏 · 重背
                    </button>
                    <button
                      type="button"
                      onClick={() => rateFlashcard("hard")}
                      className="riso-tool tap-control inline-flex min-h-10 items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-warning hover:bg-warning/10"
                    >
                      <Clock3 className="size-3.5" aria-hidden />
                      [2] 模糊 · 2天后
                    </button>
                    <button
                      type="button"
                      onClick={() => rateFlashcard("good")}
                      className="riso-pill tap-control inline-flex min-h-10 items-center justify-center gap-1.5 bg-riso-mint px-4 py-2 text-xs font-bold text-riso-ink"
                    >
                      <CheckCircle2 className="size-4" aria-hidden />
                      [3] 记牢 · 延后
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => setFlipped(true)}
                    className="riso-pill tap-control inline-flex min-h-11 items-center gap-2 bg-riso-butter px-6 py-2.5 text-xs font-bold text-riso-ink hover:bg-riso-coral"
                  >
                    <Sparkles className="size-4" aria-hidden />
                    翻看核心答案与落地示范（Space）
                  </button>
                </div>
              )}
            </article>
          ) : null}
        </section>
      ) : (
        /* 模式 2：分类速查 + 个人母版管理 */
        <div className="space-y-6">
          {(tab === "mine" || (tab === "all" && domain === "all")) &&
          personalAssets.length > 0 ? (
            <section className="space-y-3">
              <h2 className="font-display text-base font-bold text-ink">
                我自建的个人母版与金句（{personalAssets.length}）
              </h2>
              <div className="grid gap-3.5 md:grid-cols-2">
                {personalAssets.map((asset) => {
                  const text = parseAssetText(asset.payloadJson);
                  return (
                    <article
                      key={asset.id}
                      className="riso-sheet space-y-2.5 border-mark/35 p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-2xs font-semibold text-mark">
                            {asset.theme ?? "个人母版"}
                          </span>
                          <h3 className="text-sm font-bold text-ink">
                            {asset.title}
                          </h3>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleCopy(asset.id, text)}
                            className="riso-tool tap-compact px-2 py-1 text-2xs text-muted hover:text-ink"
                          >
                            {copiedId === asset.id ? "已复制" : "复制"}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteAsset(asset.id)}
                            aria-label="删除个人卡片"
                            className="riso-tool tap-compact p-1 text-subtle hover:text-negative"
                          >
                            <Trash2 className="size-3.5" aria-hidden />
                          </button>
                        </div>
                      </div>
                      <p className="whitespace-pre-line text-xs leading-6 text-ink">
                        {text}
                      </p>
                    </article>
                  );
                })}
              </div>
            </section>
          ) : null}

          <section className="grid gap-3.5 md:grid-cols-2">
            {filteredBuiltIn.length === 0 ? (
              <div className="riso-sheet col-span-full p-8 text-center text-xs text-subtle">
                当前筛选下没有匹配的卡片，换个分类、领域或关键词试试。
              </div>
            ) : (
              filteredBuiltIn.map((card) => {
                const isStarred = starredSet.has(card.id);
                const isMastered = masteredSet.has(card.id);
                const isFocused = initialFocusId === card.id;
                return (
                  <article
                    key={card.id}
                    id={`arsenal-${card.id}`}
                    className={cn(
                      "riso-sheet flex flex-col justify-between gap-3 p-4",
                      isFocused && "border-line-strong bg-today-surface",
                    )}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5 text-2xs text-subtle">
                            <span className="font-semibold text-mark">
                              {card.master} · {card.subCategory}
                            </span>
                            <span>·</span>
                            <span>{card.domain}</span>
                          </div>
                          <h3 className="text-sm font-bold text-ink">
                            {card.title}
                          </h3>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => toggleStar(card.id)}
                            aria-label={isStarred ? "取消星标" : "加入星标"}
                            className={cn(
                              "riso-tool tap-compact p-1.5",
                              isStarred
                                ? "border-line-strong bg-riso-butter text-riso-ink"
                                : "text-subtle hover:text-ink",
                            )}
                          >
                            <Star className="size-3.5" aria-hidden />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleMastered(card.id)}
                            aria-label={isMastered ? "取消记牢" : "标为已记牢"}
                            className={cn(
                              "riso-tool tap-compact p-1.5",
                              isMastered
                                ? "border-positive bg-positive/15 text-positive"
                                : "text-subtle hover:text-ink",
                            )}
                          >
                            <CheckCircle2 className="size-3.5" aria-hidden />
                          </button>
                        </div>
                      </div>

                      <p className="rounded-control bg-surface-2/80 px-2.5 py-1.5 text-xs font-semibold text-accent">
                        {card.mantra}
                      </p>
                      <p className="whitespace-pre-line text-xs leading-6 text-muted">
                        {card.body}
                      </p>
                    </div>

                    <div className="space-y-2 border-t border-line pt-2.5">
                      <div className="rounded-control border border-line bg-surface-2/50 p-2.5 text-xs leading-5 text-ink">
                        <span className="text-2xs font-semibold text-mark">
                          考场直接套用：
                        </span>
                        <p className="mt-0.5 whitespace-pre-line">
                          {card.insertText}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-2xs text-subtle">
                        <span className="truncate">{card.usageTip}</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(card.id, card.insertText)}
                          className="riso-tool tap-compact inline-flex shrink-0 items-center gap-1 px-2.5 py-1 text-2xs font-medium text-ink hover:bg-surface-2"
                        >
                          {copiedId === card.id ? (
                            <>
                              <Check className="size-3 text-positive" aria-hidden />
                              已复制
                            </>
                          ) : (
                            <>
                              <Copy className="size-3" aria-hidden />
                              复制落地句
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </section>
        </div>
      )}
    </ShenlunPage>
  );
}
