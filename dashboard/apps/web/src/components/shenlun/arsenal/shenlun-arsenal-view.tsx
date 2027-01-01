"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Grid3X3,
  Layers,
  Plus,
  SlidersHorizontal,
} from "lucide-react";
import type { ShenlunEssayAssetRecord } from "@kg/db";
import { computeDaysUntilExam } from "@kg/db/fsrs";
import {
  ARSENAL_CATEGORIES,
  isShenlunArsenalCardSrsEligible,
  type ShenlunArsenalCard,
} from "@kg/tutorial/shenlun-arsenal-meta";
import { ShenlunPage } from "@/components/shenlun/shenlun-page";
import {
  advanceSessionQueue,
  computeNextSrsEntry,
  isArsenalCardDue,
  isArsenalCardMastered,
  sortArsenalFlashcardDeck,
  type ArsenalSrsEntry,
  type ArsenalSrsQuality,
} from "@/lib/shenlun-arsenal-srs";
import { scrollIntoViewSafe } from "@/lib/motion";
import { cn } from "@/lib/cn";
import { ArsenalCreateForm } from "./arsenal-create-form";
import {
  ArsenalFilterBar,
  type ArsenalFilterTab,
  type DomainFilter,
} from "./arsenal-filter-bar";
import {
  buildPersonalAssetCards,
  buildPersonalSrsCards,
  saveArsenalPref,
  saveArsenalSrsCard,
  type PersonalSrsReviewItem,
} from "./arsenal-helpers";
import {
  ARSENAL_PAGE_SIZE,
  ArsenalBrowseGrid,
} from "./arsenal-browse-grid";
import { ArsenalFlashcardDeck } from "./arsenal-flashcard-deck";

const DynamicGongwenGridSpecimenCard = dynamic(
  () =>
    import("@/components/shenlun/gongwen-grid-specimen-card").then(
      (mod) => mod.GongwenGridSpecimenCard,
    ),
  {
    ssr: false,
    loading: () => (
      <div
        aria-busy="true"
        className="riso-sheet flex min-h-[420px] items-center justify-center p-6 text-xs text-subtle"
      >
        正在按需加载公文 5 档 25 格标准版式图鉴…
      </div>
    ),
  },
);

export type { ArsenalSrsEntry, PersonalSrsReviewItem };

export function ShenlunArsenalView({
  builtInCards,
  initialStarredIds,
  initialMasteredIds,
  initialSrsMap = {},
  initialPersonalAssets,
  initialPersonalSrsItems = [],
  initialCategory = "all",
  initialMode = "browse",
  initialFocusId = null,
  examDate = null,
}: {
  builtInCards: readonly ShenlunArsenalCard[];
  initialStarredIds: readonly string[];
  initialMasteredIds: readonly string[];
  initialSrsMap?: Readonly<Record<string, ArsenalSrsEntry>>;
  initialPersonalAssets: readonly ShenlunEssayAssetRecord[];
  initialPersonalSrsItems?: readonly PersonalSrsReviewItem[];
  initialCategory?: ArsenalFilterTab;
  initialMode?: "gongwen" | "browse" | "flashcard";
  initialFocusId?: string | null;
  examDate?: string | null;
}) {
  const [tab, setTab] = useState<ArsenalFilterTab>(initialCategory);
  const [domain, setDomain] = useState<DomainFilter>("all");
  const [mode, setMode] = useState<"gongwen" | "browse" | "flashcard">(
    initialMode,
  );
  const [query, setQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(() => {
    if (!initialFocusId) return ARSENAL_PAGE_SIZE;
    const idx = builtInCards.findIndex((c) => c.id === initialFocusId);
    return idx >= ARSENAL_PAGE_SIZE ? idx + 1 : ARSENAL_PAGE_SIZE;
  });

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

  const [sessionQueue, setSessionQueue] = useState<string[] | null>(null);
  const [sessionReviewedCount, setSessionReviewedCount] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [recallInput, setRecallInput] = useState("");
  const [onlyDueOrUnmastered, setOnlyDueOrUnmastered] = useState(true);
  const [onlyHighRoiSrs, setOnlyHighRoiSrs] = useState(true);
  const [clozeMode, setClozeMode] = useState(false);
  const [flashcardFilterExpanded, setFlashcardFilterExpanded] = useState(false);
  const [nowTs, setNowTs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowTs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const starredSet = useMemo(() => new Set(starredIds), [starredIds]);
  const legacyMasteredSet = useMemo(() => new Set(masteredIds), [masteredIds]);

  const resetFlashcardSession = useCallback(() => {
    setSessionQueue(null);
    setSessionReviewedCount(0);
    setFlipped(false);
    setRecallInput("");
  }, []);

  const resetFilterState = useCallback(() => {
    setVisibleCount(ARSENAL_PAGE_SIZE);
    resetFlashcardSession();
  }, [resetFlashcardSession]);

  useEffect(() => {
    if (!initialFocusId || mode !== "browse") return;
    const el = document.getElementById(`arsenal-${initialFocusId}`);
    if (el) scrollIntoViewSafe(el, { block: "center" });
  }, [initialFocusId, mode, visibleCount]);

  const toggleStar = useCallback((id: string) => {
    setStarredIds((prev) => {
      const next = prev.includes(id)
        ? prev.filter((x) => x !== id)
        : [...prev, id];
      void saveArsenalPref("arsenal_stars", next).catch(() => {});
      return next;
    });
  }, []);

  const toggleMastered = useCallback(
    (id: string) => {
      const now = Date.now();
      const currentlyMastered = isArsenalCardMastered(
        id,
        srsMap,
        legacyMasteredSet,
        now,
      );
      const nextMastered = !currentlyMastered;
      const nextEntry = computeNextSrsEntry(
        srsMap[id],
        nextMastered ? "good" : "again",
        now,
        { examDate },
      );
      setNowTs(now);
      setMasteredIds((prev) =>
        nextMastered
          ? prev.includes(id)
            ? prev
            : [...prev, id]
          : prev.filter((x) => x !== id),
      );
      setSrsMap((prev) => ({ ...prev, [id]: nextEntry }));
      void saveArsenalSrsCard(id, nextEntry, nextMastered).catch(() => {});
    },
    [examDate, legacyMasteredSet, srsMap],
  );

  const personalSrsAsCards = useMemo<ShenlunArsenalCard[]>(
    () => buildPersonalSrsCards(initialPersonalSrsItems),
    [initialPersonalSrsItems],
  );

  const personalAsArsenalCards = useMemo<ShenlunArsenalCard[]>(
    () => buildPersonalAssetCards(personalAssets),
    [personalAssets],
  );

  const filteredBuiltIn = useMemo(() => {
    const q = query.trim().toLowerCase();
    return builtInCards.filter((c) => {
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
  }, [builtInCards, domain, query, starredSet, tab]);

  const allFlashcardCandidates = useMemo(() => {
    const base: ShenlunArsenalCard[] =
      tab === "mine"
        ? [...personalSrsAsCards, ...personalAsArsenalCards, ...filteredBuiltIn]
        : tab === "all" && domain === "all"
          ? [...personalSrsAsCards, ...personalAsArsenalCards, ...filteredBuiltIn]
          : filteredBuiltIn;
    if (!onlyHighRoiSrs) return base;
    return base.filter((c) => isShenlunArsenalCardSrsEligible(c, starredSet));
  }, [
    domain,
    filteredBuiltIn,
    onlyHighRoiSrs,
    personalAsArsenalCards,
    personalSrsAsCards,
    starredSet,
    tab,
  ]);

  const cardById = useMemo(() => {
    const map = new Map<string, ShenlunArsenalCard>();
    for (const c of personalSrsAsCards) map.set(c.id, c);
    for (const c of personalAsArsenalCards) map.set(c.id, c);
    for (const c of builtInCards) map.set(c.id, c);
    return map;
  }, [builtInCards, personalAsArsenalCards, personalSrsAsCards]);

  const defaultQueueIds = useMemo(() => {
    const filtered = onlyDueOrUnmastered
      ? allFlashcardCandidates.filter((c) =>
          isArsenalCardDue(c.id, srsMap, legacyMasteredSet, nowTs),
        )
      : allFlashcardCandidates;
    return sortArsenalFlashcardDeck(filtered, srsMap, nowTs).map((c) => c.id);
  }, [allFlashcardCandidates, legacyMasteredSet, nowTs, onlyDueOrUnmastered, srsMap]);

  const effectiveQueue = sessionQueue ?? defaultQueueIds;
  const activeCardId = effectiveQueue[0] ?? null;
  const activeFlashcard: ShenlunArsenalCard | null = activeCardId
    ? (cardById.get(activeCardId) ?? null)
    : null;

  const daysUntilExam = useMemo(
    () => computeDaysUntilExam(examDate, nowTs),
    [examDate, nowTs],
  );

  const rateFlashcard = useCallback(
    (quality: ArsenalSrsQuality) => {
      if (!activeFlashcard) return;
      const id = activeFlashcard.id;
      const now = Date.now();
      const nextEntry = computeNextSrsEntry(srsMap[id], quality, now, {
        examDate,
      });
      const shouldBeMastered = quality === "good" || quality === "easy";

      setNowTs(now);
      setSrsMap((cur) => ({ ...cur, [id]: nextEntry }));
      setMasteredIds((cur) => {
        const has = cur.includes(id);
        if (shouldBeMastered === has) return cur;
        return shouldBeMastered ? [...cur, id] : cur.filter((x) => x !== id);
      });
      void saveArsenalSrsCard(id, nextEntry, shouldBeMastered).catch(() => {});

      const nextQueue = advanceSessionQueue(
        effectiveQueue,
        id,
        quality,
        !onlyDueOrUnmastered,
      );
      setSessionQueue(nextQueue);
      setSessionReviewedCount((c) => c + 1);
      setFlipped(false);
      setRecallInput("");
    },
    [activeFlashcard, effectiveQueue, examDate, onlyDueOrUnmastered, srsMap],
  );

  const handleCopy = useCallback((id: string, text: string) => {
    if (!navigator.clipboard) return;
    void navigator.clipboard.writeText(text).then(() => {
      setCopiedId(id);
      window.setTimeout(
        () => setCopiedId((cur) => (cur === id ? null : cur)),
        1500,
      );
    });
  }, []);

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
        if (json.asset) setPersonalAssets((prev) => [json.asset!, ...prev]);
        setNewTitle("");
        setNewBody("");
        setCreating(false);
        setTab("mine");
        resetFilterState();
      }
    } finally {
      setSavingAsset(false);
    }
  };

  const handleDeleteAsset = useCallback(async (id: string) => {
    const res = await fetch("/api/shenlun", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "deleteEssayAsset", id }),
    });
    if (res.ok) {
      setPersonalAssets((prev) => prev.filter((a) => a.id !== id));
    }
  }, []);

  const highRoiPool = useMemo(
    () => [
      ...personalSrsAsCards,
      ...personalAsArsenalCards,
      ...builtInCards.filter((c) => isShenlunArsenalCardSrsEligible(c, starredSet)),
    ],
    [builtInCards, personalAsArsenalCards, personalSrsAsCards, starredSet],
  );

  const highRoiMasteredCount = useMemo(
    () =>
      highRoiPool.filter((c) =>
        isArsenalCardMastered(c.id, srsMap, legacyMasteredSet, nowTs),
      ).length,
    [highRoiPool, legacyMasteredSet, nowTs, srsMap],
  );

  const highRoiDueCount = useMemo(
    () =>
      highRoiPool.filter((c) =>
        isArsenalCardDue(c.id, srsMap, legacyMasteredSet, nowTs),
      ).length,
    [highRoiPool, legacyMasteredSet, nowTs, srsMap],
  );

  const mineTotalCount =
    initialPersonalSrsItems.length + starredIds.length + personalAssets.length;

  const activeFilterSummary = useMemo(() => {
    const parts: string[] = [];
    if (tab === "mine") {
      parts.push("我的漏点/星标");
    } else if (tab !== "all") {
      const cat = ARSENAL_CATEGORIES.find((c) => c.id === tab);
      if (cat) parts.push(cat.label);
    }
    if (domain !== "all") parts.push(domain);
    if (query.trim()) parts.push(`关键词「${query.trim()}」`);
    return parts.length > 0 ? parts.join(" · ") : "全部核心记忆卡";
  }, [domain, query, tab]);

  return (
    <ShenlunPage
      active="arsenal"
      eyebrow="学习 / 申论工坊 / 素材与速查"
      title="素材与速查"
      description={
        mode === "flashcard"
          ? "沉浸背卡模式：Space 翻面，键盘 1–4 盲刷评分。"
          : "公文 5 档 25 格标准视觉格式图鉴 + 核心素材主动默写（56 组大白话→规范词、8 组段落极限压字、34 组鲜活案例、个人真题漏点与星标好句）。"
      }
      catalog={
        mode === "flashcard"
          ? `记忆池 ${highRoiPool.length} 张 · 已记牢 ${highRoiMasteredCount} 张 · 待复习 ${highRoiDueCount} 张`
          : `5 档公文格纸图鉴 · 核心记忆池 ${highRoiPool.length} 张 · 已记牢 ${highRoiMasteredCount} 张 · 待复习 ${highRoiDueCount} 张`
      }
      className={mode === "flashcard" ? "space-y-3" : undefined}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full border border-line-sheet bg-surface-2 p-0.5">
            <button
              type="button"
              onClick={() => setMode("gongwen")}
              className={cn(
                "tap-control inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium",
                mode === "gongwen"
                  ? "bg-riso-butter font-bold text-riso-ink"
                  : "text-muted hover:text-ink",
              )}
            >
              <Grid3X3 className="size-3.5" aria-hidden />
              公文 5 档格纸
            </button>
            <button
              type="button"
              onClick={() => setMode("browse")}
              className={cn(
                "tap-control rounded-full px-3 py-1 text-xs font-medium",
                mode === "browse"
                  ? "bg-riso-butter font-bold text-riso-ink"
                  : "text-muted hover:text-ink",
              )}
            >
              素材速查库
            </button>
            <button
              type="button"
              onClick={() => {
                setNowTs(Date.now());
                setMode("flashcard");
                setFlashcardFilterExpanded(false);
                resetFlashcardSession();
              }}
              className={cn(
                "tap-control inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium",
                mode === "flashcard"
                  ? "bg-riso-butter font-bold text-riso-ink"
                  : "text-muted hover:text-ink",
              )}
            >
              <Layers className="size-3.5" aria-hidden />
              高 ROI 默写 ({highRoiDueCount})
            </button>
          </div>
          <button
            type="button"
            onClick={() => setCreating((v) => !v)}
            className="riso-pill tap-control inline-flex min-h-9 items-center gap-1 bg-riso-butter px-3.5 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-coral"
          >
            <Plus className="size-3.5" aria-hidden />
            自建素材/好句
          </button>
        </div>
      }
    >
      {creating ? (
        <ArsenalCreateForm
          newTitle={newTitle}
          newTheme={newTheme}
          newBody={newBody}
          savingAsset={savingAsset}
          onChangeTitle={setNewTitle}
          onChangeTheme={setNewTheme}
          onChangeBody={setNewBody}
          onCancel={() => setCreating(false)}
          onSubmit={() => void handleCreateAsset()}
        />
      ) : null}

      {mode === "gongwen" ? (
        <DynamicGongwenGridSpecimenCard heading="公文与应用文 · 5 档 25 格标准格式图鉴（记 5 套版式通吃全题库）" />
      ) : null}

      {mode === "flashcard" ? (
        <div
          data-arsenal-flashcard-filter-bar
          className="riso-sheet flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-xs"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="num font-mono font-bold text-ink">
              当前队列 {effectiveQueue.length} 张
            </span>
            <span className="text-2xs text-subtle">· {activeFilterSummary}</span>
          </div>
          <button
            type="button"
            data-arsenal-toggle-filter-btn
            aria-expanded={flashcardFilterExpanded}
            onClick={() => setFlashcardFilterExpanded((v) => !v)}
            className="riso-tool tap-control inline-flex min-h-9 items-center gap-1.5 px-3 py-1 text-2xs font-semibold text-ink hover:bg-surface-2"
          >
            <SlidersHorizontal className="size-3.5" aria-hidden />
            {flashcardFilterExpanded ? "收起筛选" : "调整筛选"}
            {flashcardFilterExpanded ? (
              <ChevronUp className="size-3.5" aria-hidden />
            ) : (
              <ChevronDown className="size-3.5" aria-hidden />
            )}
          </button>
        </div>
      ) : null}

      {mode === "browse" || (mode === "flashcard" && flashcardFilterExpanded) ? (
        <ArsenalFilterBar
          mode={mode}
          tab={tab}
          domain={domain}
          query={query}
          onlyHighRoiSrs={onlyHighRoiSrs}
          highRoiPoolCount={highRoiPool.length}
          builtInCount={builtInCards.length}
          mineTotalCount={mineTotalCount}
          onSelectTab={(next) => {
            setTab(next);
            resetFilterState();
          }}
          onSelectDomain={(next) => {
            setDomain(next);
            resetFilterState();
          }}
          onChangeQuery={(next) => {
            setQuery(next);
            resetFilterState();
          }}
        />
      ) : null}

      {mode === "gongwen" ? null : mode === "flashcard" ? (
        <ArsenalFlashcardDeck
          tab={tab}
          effectiveQueueLength={effectiveQueue.length}
          sessionReviewedCount={sessionReviewedCount}
          activeFlashcard={activeFlashcard}
          srsMap={srsMap}
          starredSet={starredSet}
          nowTs={nowTs}
          daysUntilExam={daysUntilExam}
          examDate={examDate}
          onlyHighRoiSrs={onlyHighRoiSrs}
          onlyDueOrUnmastered={onlyDueOrUnmastered}
          clozeMode={clozeMode}
          flipped={flipped}
          recallInput={recallInput}
          onToggleOnlyHighRoi={(checked) => {
            setOnlyHighRoiSrs(checked);
            resetFlashcardSession();
          }}
          onToggleOnlyDue={(checked) => {
            setOnlyDueOrUnmastered(checked);
            resetFlashcardSession();
          }}
          onToggleCloze={setClozeMode}
          onSetFlipped={setFlipped}
          onChangeRecallInput={setRecallInput}
          onToggleStar={toggleStar}
          onRate={rateFlashcard}
          onBrowseAll={() => {
            setOnlyDueOrUnmastered(false);
            resetFlashcardSession();
          }}
          onBackToBrowse={() => setMode("browse")}
        />
      ) : (
        <ArsenalBrowseGrid
          tab={tab}
          domain={domain}
          filteredBuiltIn={filteredBuiltIn}
          visibleCount={visibleCount}
          initialPersonalSrsItems={initialPersonalSrsItems}
          personalAssets={personalAssets}
          starredSet={starredSet}
          legacyMasteredSet={legacyMasteredSet}
          srsMap={srsMap}
          nowTs={nowTs}
          initialFocusId={initialFocusId}
          copiedId={copiedId}
          onCopy={handleCopy}
          onToggleStar={toggleStar}
          onToggleMastered={toggleMastered}
          onDeleteAsset={(id) => void handleDeleteAsset(id)}
          onOpenPersonalFlashcards={() => {
            setTab("mine");
            setMode("flashcard");
            setFlashcardFilterExpanded(false);
            resetFlashcardSession();
          }}
          onLoadMore={(step) => setVisibleCount((c) => c + step)}
          onShowAll={() => setVisibleCount(filteredBuiltIn.length)}
        />
      )}
    </ShenlunPage>
  );
}
