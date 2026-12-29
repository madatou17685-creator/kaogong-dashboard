"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Bookmark,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  EyeOff,
  Grid3X3,
  Layers,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Trash2,
} from "lucide-react";
import type { ShenlunEssayAssetRecord } from "@kg/db";
import { computeDaysUntilExam } from "@kg/db/fsrs";
import {
  ARSENAL_CATEGORIES,
  SHENLUN_ARSENAL_CARDS,
  isShenlunArsenalCardSrsEligible,
  type ArsenalCategory,
  type ArsenalDomain,
  type ShenlunArsenalCard,
} from "@kg/tutorial/shenlun-arsenal";
import { ShenlunPage } from "@/components/shenlun/shenlun-page";
import { GongwenGridSpecimenCard } from "@/components/shenlun/gongwen-grid-specimen-card";
import {
  advanceSessionQueue,
  buildClozeText,
  computeNextSrsEntry,
  evaluatePhraseRecall,
  getArsenalCardDaysUntilDue,
  getArsenalCardStabilityDays,
  isArsenalCardDue,
  isArsenalCardMastered,
  previewArsenalSrsIntervals,
  sortArsenalFlashcardDeck,
  type ArsenalSrsEntry,
  type ArsenalSrsQuality,
} from "@/lib/shenlun-arsenal-srs";
import { scrollIntoViewSafe } from "@/lib/motion";
import { cn } from "@/lib/cn";

type ArsenalFilterTab = ArsenalCategory | "all" | "mine";
type DomainFilter = ArsenalDomain | "all";

export type { ArsenalSrsEntry };

export interface PersonalSrsReviewItem {
  id: string;
  kind: "mistake" | "starred-annotation";
  sourceLabel: string;
  questionKey: string;
  questionType?: string;
  front: string;
  back: string;
  insertText: string;
  badge: string;
}

function resolvePersonalSrsDomain(questionType?: string): ArsenalDomain {
  if (!questionType) return "小题通用";
  if (questionType.includes("写作") || questionType.includes("作文")) {
    return "大作文通用";
  }
  if (questionType.includes("概括")) return "概括题";
  if (questionType.includes("对策")) return "对策题";
  if (questionType.includes("分析")) return "综合分析";
  if (questionType.includes("公文") || questionType.includes("短评")) {
    return "应用文";
  }
  return "小题通用";
}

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

export function ShenlunArsenalView({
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

  // 闪卡会话状态（显式队列彻底杜绝「生疏」跳题与下标错位）
  const [sessionQueue, setSessionQueue] = useState<string[] | null>(null);
  const [sessionReviewedCount, setSessionReviewedCount] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [recallInput, setRecallInput] = useState("");
  const [onlyDueOrUnmastered, setOnlyDueOrUnmastered] = useState(true);
  const [onlyHighRoiSrs, setOnlyHighRoiSrs] = useState(true);
  const [clozeMode, setClozeMode] = useState(false);
  const [nowTs, setNowTs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowTs(Date.now());
    }, 60_000);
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

  // 统一同步 masteredIds 与 srsMap，彻底消除分裂（使用 ts-fsrs 生成有效记忆状态）
  const toggleMastered = useCallback(
    (id: string) => {
      const now = Date.now();
      const currentlyMastered = isArsenalCardMastered(
        id,
        srsMap,
        legacyMasteredSet,
        now,
      );
      setNowTs(now);
      setMasteredIds((prev) => {
        const next = currentlyMastered
          ? prev.filter((x) => x !== id)
          : prev.includes(id)
            ? prev
            : [...prev, id];
        void savePref("arsenal_mastered", next).catch(() => {});
        return next;
      });
      setSrsMap((prev) => {
        const nextEntry = computeNextSrsEntry(
          prev[id],
          currentlyMastered ? "again" : "good",
          now,
          { examDate },
        );
        const next = { ...prev, [id]: nextEntry };
        void savePref("arsenal_srs", next).catch(() => {});
        return next;
      });
    },
    [examDate, legacyMasteredSet, srsMap],
  );

  const personalSrsAsCards = useMemo<ShenlunArsenalCard[]>(() => {
    return initialPersonalSrsItems.map((item) => {
      const resolvedDomain = resolvePersonalSrsDomain(item.questionType);
      const isEssayItem = resolvedDomain === "大作文通用";
      return {
        id: item.id,
        category:
          item.kind === "mistake"
            ? isEssayItem
              ? "theory-effect"
              : "phrase-convert"
            : "case-quote",
        subCategory:
          item.kind === "mistake"
            ? `${isEssayItem ? "大作文漏点" : "个人真题漏点"} · ${item.badge}`
            : `星标材料好句 · ${item.badge}`,
        master: isEssayItem ? "克制政论" : "实证说理",
        domain: resolvedDomain,
        title: item.sourceLabel,
        mantra: item.badge,
        body: item.back,
        insertText: item.insertText,
        usageTip: `来源真题：${item.questionKey}`,
        flashcardFront: item.front,
        flashcardBack: item.back,
        tags: [item.sourceLabel, item.badge, item.questionKey, resolvedDomain],
        srsEligible: true,
      };
    });
  }, [initialPersonalSrsItems]);

  const personalAsArsenalCards = useMemo<ShenlunArsenalCard[]>(() => {
    return personalAssets.map((a) => {
      const text = parseAssetText(a.payloadJson);
      return {
        id: `personal-${a.id}`,
        category: "case-quote",
        subCategory: `个人素材 · ${a.theme ?? "自建"}`,
        master: "克制政论",
        domain: "大作文通用",
        title: a.title,
        mantra: `我的个人专属模板（${a.theme ?? "通用"}）`,
        body: text,
        insertText: text,
        usageTip: "写作工作台「素材武器库侧栏 → 我的」中可直接一键插入光标处。",
        flashcardFront: `【个人母版 · ${a.theme ?? "自建"}】闭眼默背「${a.title}」的核心骨架或好句：`,
        flashcardBack: text,
        tags: [a.theme ?? "个人母版", a.title],
        srsEligible: true,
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

  const allFlashcardCandidates = useMemo(() => {
    const base: ShenlunArsenalCard[] =
      tab === "mine"
        ? [...personalSrsAsCards, ...personalAsArsenalCards, ...filteredBuiltIn]
        : tab === "all" && domain === "all"
          ? [
              ...personalSrsAsCards,
              ...personalAsArsenalCards,
              ...filteredBuiltIn,
            ]
          : filteredBuiltIn;

    if (!onlyHighRoiSrs) return base;
    const highRoi = base.filter((c) =>
      isShenlunArsenalCardSrsEligible(c, starredSet),
    );
    return highRoi;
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
    for (const c of SHENLUN_ARSENAL_CARDS) map.set(c.id, c);
    return map;
  }, [personalAsArsenalCards, personalSrsAsCards]);

  const defaultQueueIds = useMemo(() => {
    const filtered = onlyDueOrUnmastered
      ? allFlashcardCandidates.filter((c) =>
          isArsenalCardDue(c.id, srsMap, legacyMasteredSet, nowTs),
        )
      : allFlashcardCandidates;
    return sortArsenalFlashcardDeck(filtered, srsMap, nowTs).map((c) => c.id);
  }, [
    allFlashcardCandidates,
    legacyMasteredSet,
    nowTs,
    onlyDueOrUnmastered,
    srsMap,
  ]);

  const effectiveQueue = sessionQueue ?? defaultQueueIds;
  const activeCardId = effectiveQueue[0] ?? null;
  const activeFlashcard: ShenlunArsenalCard | null = activeCardId
    ? (cardById.get(activeCardId) ?? null)
    : null;

  const isActivePhraseRecall = Boolean(
    activeFlashcard &&
      (activeFlashcard.category === "phrase-convert" ||
        activeFlashcard.category === "paragraph-compress") &&
      activeFlashcard.srsEligible === true &&
      !activeFlashcard.id.startsWith("mistake-"),
  );
  const recallInputChars = recallInput.replace(/\s+/gu, "").length;
  const activeTargetMaxChars = activeFlashcard?.targetMaxChars ?? null;

  const recallEvaluation = useMemo(() => {
    if (!activeFlashcard || !isActivePhraseRecall || !recallInput.trim()) {
      return null;
    }
    return evaluatePhraseRecall(recallInput, activeFlashcard.insertText);
  }, [activeFlashcard, isActivePhraseRecall, recallInput]);

  const daysUntilExam = useMemo(
    () => computeDaysUntilExam(examDate, nowTs),
    [examDate, nowTs],
  );

  const ratingPreviews = useMemo(
    () =>
      activeFlashcard
        ? previewArsenalSrsIntervals(srsMap[activeFlashcard.id], nowTs, {
            examDate,
          })
        : null,
    [activeFlashcard, examDate, nowTs, srsMap],
  );

  const rateFlashcard = useCallback(
    (quality: ArsenalSrsQuality) => {
      if (!activeFlashcard) return;
      const id = activeFlashcard.id;
      const now = Date.now();
      const nextEntry = computeNextSrsEntry(srsMap[id], quality, now, {
        examDate,
      });

      setNowTs(now);
      setSrsMap((cur) => {
        const next = { ...cur, [id]: nextEntry };
        void savePref("arsenal_srs", next).catch(() => {});
        return next;
      });
      setMasteredIds((cur) => {
        const shouldBeMastered = quality === "good" || quality === "easy";
        const has = cur.includes(id);
        if (shouldBeMastered === has) return cur;
        const next = shouldBeMastered
          ? [...cur, id]
          : cur.filter((x) => x !== id);
        void savePref("arsenal_mastered", next).catch(() => {});
        return next;
      });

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

  // 键盘快捷键：Space 翻面，1=生疏 2=模糊 3=记牢 4=秒背（仅在文本输入控件中放行，复选框绝不劫持 Space）
  useEffect(() => {
    if (mode !== "flashcard" || !activeFlashcard) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTextInput =
        target instanceof HTMLTextAreaElement ||
        (target instanceof HTMLInputElement &&
          target.type !== "checkbox" &&
          target.type !== "radio" &&
          target.type !== "button" &&
          target.type !== "submit") ||
        Boolean(target?.isContentEditable);
      if (isTextInput) {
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
      } else if (flipped && e.key === "4") {
        e.preventDefault();
        rateFlashcard("easy");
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
        resetFlashcardSession();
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

  const highRoiPool = useMemo(
    () => [
      ...personalSrsAsCards,
      ...personalAsArsenalCards,
      ...SHENLUN_ARSENAL_CARDS.filter((c) =>
        isShenlunArsenalCardSrsEligible(c, starredSet),
      ),
    ],
    [personalAsArsenalCards, personalSrsAsCards, starredSet],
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

  return (
    <ShenlunPage
      active="arsenal"
      eyebrow="学习 / 申论工坊 / 素材与速查"
      title="素材与速查"
      description="公文 5 档 25 格标准视觉格式图鉴 + 高 ROI 主动默写 SRS（56 组大白话→规范词、8 组段落极限压字、34 组鲜活案例、个人真题漏点与星标好句）。"
      catalog={`5 档公文格纸图鉴 · 高 ROI 记忆池 ${highRoiPool.length} 张 · 已记牢 ${highRoiMasteredCount} 张 · 待复习 ${highRoiDueCount} 张`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full border border-line-sheet bg-surface-2 p-0.5">
            <button
              type="button"
              onClick={() => setMode("gongwen")}
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium",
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
                "rounded-full px-3 py-1 text-xs font-medium",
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
                resetFlashcardSession();
              }}
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium",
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
      {/* 自建个人素材/好句卡片 */}
      {creating ? (
        <section className="riso-sheet space-y-3 p-4">
          <h2 className="font-display text-sm font-bold text-ink">
            新建个人专属素材 / 精修好句（同步至写作工作台侧栏与 SRS 闪卡）
          </h2>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="标题（如：社区嵌入式养老论证段 / 某省政策案例）"
              className="rounded-control border border-line bg-surface px-3 py-2 text-xs text-ink placeholder:text-subtle"
            />
            <input
              type="text"
              value={newTheme}
              onChange={(e) => setNewTheme(e.target.value)}
              placeholder="领域标签（如：政治民生 / 基层治理 / 规范词）"
              className="rounded-control border border-line bg-surface px-3 py-2 text-xs text-ink placeholder:text-subtle"
            />
          </div>
          <textarea
            value={newBody}
            onChange={(e) => setNewBody(e.target.value)}
            rows={4}
            placeholder="写下你的个人素材、精修好句或自总结的规范词……"
            className="w-full rounded-control border border-line bg-surface p-3 text-xs leading-6 text-ink placeholder:text-subtle"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="riso-tool px-3 py-1.5 text-xs text-muted hover:text-ink"
            >
              取消
            </button>
            <button
              type="button"
              disabled={savingAsset || !newTitle.trim() || !newBody.trim()}
              onClick={() => void handleCreateAsset()}
              className="riso-pill bg-riso-butter px-4 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-coral disabled:opacity-40"
            >
              {savingAsset ? "保存中…" : "存入素材武器库"}
            </button>
          </div>
        </section>
      ) : null}

      {/* 公文 5 档 25 格标准格式图鉴模式 */}
      {mode === "gongwen" ? (
        <GongwenGridSpecimenCard heading="公文与应用文 · 5 档 25 格标准格式图鉴（记 5 套版式通吃全题库）" />
      ) : null}

      {/* 分类条 + 领域筛选 + 搜索 */}
      {mode !== "gongwen" ? (
      <section className="riso-sheet space-y-3 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                setTab("all");
                resetFlashcardSession();
              }}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                tab === "all"
                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              全部 (
              {mode === "flashcard" && onlyHighRoiSrs
                ? highRoiPool.length
                : SHENLUN_ARSENAL_CARDS.length}
              )
            </button>
            {ARSENAL_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setTab(cat.id);
                  resetFlashcardSession();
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
                resetFlashcardSession();
              }}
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
              onChange={(e) => {
                setQuery(e.target.value);
                resetFlashcardSession();
              }}
              placeholder="搜规范词、民生案例、治理机理、速查规则……"
              className="w-full rounded-control border border-line bg-surface py-1.5 pl-8 pr-3 text-xs text-ink placeholder:text-subtle"
            />
          </div>
        </div>

        {/* 拆分主题领域与适用题型两组筛选，避免 15 个标签混排 */}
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
                onClick={() => {
                  setDomain(d.id);
                  resetFlashcardSession();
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
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="w-14 shrink-0 font-semibold text-subtle">
              适用题型
            </span>
            {QUESTION_TYPE_DOMAIN_FILTERS.map((d) => (
              <button
                key={d.id}
                type="button"
                aria-pressed={domain === d.id}
                onClick={() => {
                  setDomain(d.id);
                  resetFlashcardSession();
                }}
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
      ) : null}

      {/* 模式 1：高 ROI 间隔重复闪卡 + 主动规范词/压字默写 */}
      {mode === "gongwen" ? null : mode === "flashcard" ? (
        <section className="mx-auto max-w-2xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <span className="num font-mono">
              {effectiveQueue.length > 0
                ? `本轮剩余 ${effectiveQueue.length} 张 · 已完成 ${sessionReviewedCount} 次（Space 翻面 · 1生疏 / 2模糊 / 3记牢 / 4秒背）`
                : sessionReviewedCount > 0
                  ? `本轮待复习已全部清零（共复习 ${sessionReviewedCount} 次）`
                  : "当前筛选下暂无待复习记忆卡"}
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={onlyHighRoiSrs}
                  onChange={(e) => {
                    setOnlyHighRoiSrs(e.target.checked);
                    resetFlashcardSession();
                    e.currentTarget.blur();
                  }}
                />
                只背高 ROI 记忆卡
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={onlyDueOrUnmastered}
                  onChange={(e) => {
                    setOnlyDueOrUnmastered(e.target.checked);
                    resetFlashcardSession();
                    e.currentTarget.blur();
                  }}
                />
                只背到期卡
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={clozeMode}
                  onChange={(e) => {
                    setClozeMode(e.target.checked);
                    e.currentTarget.blur();
                  }}
                />
                <EyeOff className="size-3.5 text-mark" aria-hidden />
                挖空自测
              </label>
            </div>
          </div>

          {onlyHighRoiSrs ? (
            <p className="rounded-control border border-line bg-surface-2/60 px-3 py-2 text-2xs text-muted">
              高 ROI 队列仅含：<strong>个人真题漏点 &amp; 星标好句</strong>、
              <strong>56 组大白话→规范词</strong>、
              <strong>8 组段落极限压字</strong>、
              <strong>34 组鲜活政策案例（含政治民生）</strong>与你手动星标的卡片；方法口诀与结构参考已自动排除（不占背诵精力）。
            </p>
          ) : null}

          {activeFlashcard ? (
            <article className="riso-card space-y-5 p-6">
              <div className="flex items-center justify-between gap-2 text-2xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-riso-butter px-2.5 py-0.5 font-bold text-riso-ink">
                    {activeFlashcard.subCategory}
                  </span>
                  <span className="text-subtle">{activeFlashcard.domain}</span>
                  {(() => {
                    const entry = srsMap[activeFlashcard.id];
                    const stabilityDays = getArsenalCardStabilityDays(
                      entry,
                      nowTs,
                    );
                    const daysUntilDue = getArsenalCardDaysUntilDue(
                      entry,
                      nowTs,
                    );
                    return (
                      <>
                        {stabilityDays !== null ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-subtle num">
                            记忆稳定度 {stabilityDays} 天
                          </span>
                        ) : null}
                        {entry ? (
                          daysUntilDue === 0 ? (
                            <span className="rounded-full bg-negative/15 px-2 py-0.5 font-semibold text-negative">
                              {entry.level === 0 ? "生疏重测" : "今日到期"}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-subtle num">
                              <Clock3 className="size-3" aria-hidden />
                              预计 {daysUntilDue} 天后复习
                            </span>
                          )
                        ) : null}
                        {daysUntilExam !== null &&
                        daysUntilExam >= 1 &&
                        daysUntilExam <= 30 ? (
                          <span className="rounded-full border border-warning/40 bg-warning-soft px-2 py-0.5 font-semibold text-warning num">
                            考前 {daysUntilExam} 天冲刺收紧
                          </span>
                        ) : null}
                      </>
                    );
                  })()}
                </div>
                {!activeFlashcard.id.startsWith("personal-") &&
                !activeFlashcard.id.startsWith("mistake-") &&
                !activeFlashcard.id.startsWith("anno-") ? (
                  <button
                    type="button"
                    onClick={() => toggleStar(activeFlashcard.id)}
                    aria-label="星标收藏"
                    className={cn(
                      "tap-expand inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-2xs",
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
                  {isActivePhraseRecall
                    ? "主动产出转化（先打字再翻面核对）"
                    : "先闭眼回想（考场主动提取）"}
                </p>
                <h3 className="whitespace-pre-line font-display text-lg font-bold leading-relaxed text-ink">
                  {activeFlashcard.flashcardFront}
                </h3>

                {isActivePhraseRecall && !flipped ? (
                  <div className="space-y-1.5">
                    {activeTargetMaxChars ? (
                      <textarea
                        rows={3}
                        value={recallInput}
                        onChange={(e) => setRecallInput(e.target.value)}
                        placeholder={`请将上文极限压缩至 ${activeTargetMaxChars} 字以内（留硬事实、删口语铺垫）…`}
                        className="w-full rounded-control border border-line-strong bg-surface p-2.5 text-xs leading-6 text-ink placeholder:text-subtle"
                      />
                    ) : (
                      <input
                        type="text"
                        value={recallInput}
                        onChange={(e) => setRecallInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            setFlipped(true);
                          }
                        }}
                        placeholder="试着把上面的材料口语写成 15–25 字规范采分表达（回车翻面核对）…"
                        className="w-full rounded-control border border-line bg-surface px-3 py-2 text-xs text-ink placeholder:text-subtle"
                      />
                    )}
                    {activeTargetMaxChars ? (
                      <p
                        className={cn(
                          "num text-right font-mono text-2xs",
                          recallInputChars > activeTargetMaxChars
                            ? "font-bold text-negative"
                            : "text-positive",
                        )}
                      >
                        当前 {recallInputChars} / 红线 {activeTargetMaxChars} 字
                      </p>
                    ) : null}
                  </div>
                ) : null}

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
                  {recallEvaluation ? (
                    <div className="rounded-control border border-line bg-surface p-3 text-xs space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-ink">
                          你的规范转化：{recallInput}
                        </span>
                        <span
                          className={cn(
                            "num rounded-full px-2 py-0.5 text-2xs font-bold",
                            recallEvaluation.ratio >= 0.6
                              ? "bg-positive/15 text-positive"
                              : recallEvaluation.ratio > 0
                                ? "bg-warning/15 text-warning"
                                : "bg-negative/15 text-negative",
                          )}
                        >
                          核心词命中 {recallEvaluation.matchedTokens.length}/
                          {recallEvaluation.totalTokens}
                        </span>
                      </div>
                      {recallEvaluation.missingTokens.length > 0 ? (
                        <p className="text-2xs text-muted">
                          可补充采分实词：
                          <span className="font-semibold text-mark">
                            {recallEvaluation.missingTokens.join(" · ")}
                          </span>
                        </p>
                      ) : null}
                    </div>
                  ) : null}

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
                  <div className="grid gap-2 pt-2 sm:grid-cols-4">
                    <button
                      type="button"
                      onClick={() => rateFlashcard("again")}
                      className="riso-tool tap-control inline-flex min-h-11 items-center justify-center gap-1 border-negative/40 px-2.5 py-2 text-xs font-semibold text-negative hover:bg-negative/10"
                    >
                      <RotateCcw className="size-3.5 shrink-0" aria-hidden />
                      <span className="num">[1] 生疏 · 2 张后</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => rateFlashcard("hard")}
                      className="riso-tool tap-control inline-flex min-h-11 items-center justify-center gap-1 px-2.5 py-2 text-xs font-semibold text-warning hover:bg-warning/10"
                    >
                      <Clock3 className="size-3.5 shrink-0" aria-hidden />
                      <span className="num">
                        [2] 模糊 · {ratingPreviews?.hard.intervalDays ?? 2} 天后
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => rateFlashcard("good")}
                      className="riso-pill tap-control inline-flex min-h-11 items-center justify-center gap-1 bg-riso-mint px-3 py-2 text-xs font-bold text-riso-ink"
                    >
                      <CheckCircle2 className="size-3.5 shrink-0" aria-hidden />
                      <span className="num">
                        [3] 记牢 · {ratingPreviews?.good.intervalDays ?? 3} 天后
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => rateFlashcard("easy")}
                      className="riso-pill tap-control inline-flex min-h-11 items-center justify-center gap-1 bg-riso-butter px-3 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral"
                    >
                      <Sparkles className="size-3.5 shrink-0" aria-hidden />
                      <span className="num">
                        [4] 秒背 · {ratingPreviews?.easy.intervalDays ?? 8} 天后
                      </span>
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
          ) : (
            <div className="riso-sheet space-y-3 p-8 text-center">
              <CheckCircle2
                className="mx-auto size-8 text-positive"
                aria-hidden
              />
              <p className="text-sm font-bold text-ink">
                {sessionReviewedCount > 0
                  ? "本轮到期高 ROI 记忆卡已全部完成！"
                  : "当前筛选条件下暂无到期记忆卡"}
              </p>
              <p className="text-xs text-muted">
                {onlyHighRoiSrs && tab === "theory-effect"
                  ? "「政策理论」默认作为「纯速查参考卡」不进 SRS；如需强制闪卡浏览，可取消勾选上方「只背高 ROI 记忆卡」。"
                  : "可以切换「全部」或取消「只背到期卡」浏览全量素材，也可以去真题考场继续做题沉淀新漏点。"}
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setOnlyDueOrUnmastered(false);
                    resetFlashcardSession();
                  }}
                  className="riso-tool px-3.5 py-1.5 text-xs font-medium text-ink"
                >
                  浏览全部卡片
                </button>
                <button
                  type="button"
                  onClick={() => setMode("browse")}
                  className="riso-pill bg-riso-butter px-4 py-1.5 text-xs font-bold text-riso-ink"
                >
                  返回速查库
                </button>
              </div>
            </div>
          )}
        </section>
      ) : (
        /* 模式 2：分类速查 + 个人漏点/星标/自建管理 */
        <div className="space-y-6">
          {(tab === "mine" || (tab === "all" && domain === "all")) &&
          initialPersonalSrsItems.length > 0 ? (
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-ink">
                  我的真题漏点与星标材料好句（{initialPersonalSrsItems.length}）
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setTab("mine");
                    setMode("flashcard");
                    resetFlashcardSession();
                  }}
                  className="riso-pill inline-flex items-center gap-1 bg-riso-mint px-3 py-1 text-2xs font-bold text-riso-ink"
                >
                  <Layers className="size-3" aria-hidden />
                  专背个人漏点闪卡
                </button>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {initialPersonalSrsItems.slice(0, 12).map((item) => (
                  <article
                    key={item.id}
                    className="riso-sheet flex min-w-0 flex-col justify-between gap-2.5 overflow-hidden border-warning/35 p-4"
                  >
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-2xs">
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 font-bold",
                            item.kind === "mistake"
                              ? "bg-negative/15 text-negative"
                              : "bg-riso-butter text-riso-ink",
                          )}
                        >
                          {item.kind === "mistake" ? "真题漏点" : "星标好句"} ·{" "}
                          {item.badge}
                        </span>
                        <Link
                          href={`/shenlun/q/${item.questionKey}?returnTo=/shenlun/arsenal`}
                          className="tap-control inline-flex items-center gap-0.5 font-semibold text-mark hover:underline"
                        >
                          回原题
                          <ArrowRight className="size-3" aria-hidden />
                        </Link>
                      </div>
                      <h3 className="break-words text-xs font-bold text-ink">
                        {item.sourceLabel}
                      </h3>
                      <p className="whitespace-pre-line break-words text-xs leading-6 text-muted">
                        {item.back}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ) : null}

          {(tab === "mine" || (tab === "all" && domain === "all")) &&
          personalAssets.length > 0 ? (
            <section className="space-y-3">
              <h2 className="font-display text-base font-bold text-ink">
                我自建的个人素材与好句（{personalAssets.length}）
              </h2>
              <div className="grid gap-3.5 md:grid-cols-2">
                {personalAssets.map((asset) => {
                  const text = parseAssetText(asset.payloadJson);
                  return (
                    <article
                      key={asset.id}
                      className="riso-sheet min-w-0 space-y-2.5 overflow-hidden border-mark/35 p-4"
                    >
                      <div className="flex min-w-0 items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <span className="text-2xs font-semibold text-mark">
                            {asset.theme ?? "个人素材"}
                          </span>
                          <h3 className="break-words text-sm font-bold text-ink">
                            {asset.title}
                          </h3>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            data-inline-trigger="true"
                            onClick={() => handleCopy(asset.id, text)}
                            className="riso-tool px-2 py-1 text-2xs text-muted hover:text-ink"
                          >
                            {copiedId === asset.id ? "已复制" : "复制"}
                          </button>
                          <button
                            type="button"
                            data-inline-trigger="true"
                            onClick={() => void handleDeleteAsset(asset.id)}
                            aria-label="删除个人卡片"
                            className="riso-tool p-1 text-subtle hover:text-negative"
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
                const isMastered = isArsenalCardMastered(
                  card.id,
                  srsMap,
                  legacyMasteredSet,
                  nowTs,
                );
                const isSrs = isShenlunArsenalCardSrsEligible(card, starredSet);
                const isFocused = initialFocusId === card.id;
                const srsEntry = srsMap[card.id];
                const stabilityDays = getArsenalCardStabilityDays(
                  srsEntry,
                  nowTs,
                );
                const daysUntilDue = getArsenalCardDaysUntilDue(
                  srsEntry,
                  nowTs,
                );
                return (
                  <article
                    key={card.id}
                    id={`arsenal-${card.id}`}
                    className={cn(
                      "riso-sheet flex min-w-0 flex-col justify-between gap-3 overflow-hidden p-4",
                      isFocused && "border-line-strong bg-today-surface",
                    )}
                  >
                    <div className="min-w-0 space-y-2">
                      <div className="flex min-w-0 items-start justify-between gap-2">
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5 text-2xs text-subtle">
                            <span className="font-semibold text-mark">
                              {card.master} · {card.subCategory}
                            </span>
                            <span>·</span>
                            <span>{card.domain}</span>
                            <span
                              className={cn(
                                "rounded-full px-1.5 py-0.5 text-2xs font-semibold",
                                isSrs
                                  ? "bg-riso-mint/60 text-riso-ink"
                                  : "bg-surface-2 text-subtle",
                              )}
                            >
                              {isSrs ? "进 SRS" : "纯速查"}
                            </span>
                            {stabilityDays !== null ? (
                              <span className="rounded-full bg-surface-2 px-1.5 py-0.5 font-mono text-2xs num text-muted">
                                稳定 {stabilityDays}d
                              </span>
                            ) : null}
                            {srsEntry ? (
                              <span
                                className={cn(
                                  "rounded-full px-1.5 py-0.5 font-mono text-2xs num",
                                  daysUntilDue === 0
                                    ? "bg-negative/15 font-semibold text-negative"
                                    : "bg-surface-2 text-subtle",
                                )}
                              >
                                {daysUntilDue === 0
                                  ? "待复习"
                                  : `${daysUntilDue}天后`}
                              </span>
                            ) : null}
                          </div>
                          <h3 className="text-sm font-bold text-ink">
                            {card.title}
                          </h3>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            data-inline-trigger="true"
                            onClick={() => toggleStar(card.id)}
                            aria-label={isStarred ? "取消星标" : "加入星标"}
                            title={
                              isStarred
                                ? "已星标（同步进 SRS）"
                                : "星标收藏（加入个人 SRS）"
                            }
                            className={cn(
                              "riso-tool p-1.5",
                              isStarred
                                ? "border-line-strong bg-riso-butter text-riso-ink"
                                : "text-subtle hover:text-ink",
                            )}
                          >
                            <Star className="size-3.5" aria-hidden />
                          </button>
                          {isSrs ? (
                            <button
                              type="button"
                              data-inline-trigger="true"
                              onClick={() => toggleMastered(card.id)}
                              aria-label={isMastered ? "取消记牢" : "标为已记牢"}
                              title={
                                isMastered ? "已记牢（7 天内免复习）" : "标为已记牢"
                              }
                              className={cn(
                                "riso-tool p-1.5",
                                isMastered
                                  ? "border-positive bg-positive/15 text-positive"
                                  : "text-subtle hover:text-ink",
                              )}
                            >
                              <CheckCircle2 className="size-3.5" aria-hidden />
                            </button>
                          ) : null}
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
                          考场直接落地：
                        </span>
                        <p className="mt-0.5 whitespace-pre-line">
                          {card.insertText}
                        </p>
                      </div>
                      <div className="flex min-w-0 items-center justify-between gap-2 text-2xs text-subtle">
                        <span className="min-w-0 flex-1 truncate">
                          {card.usageTip}
                        </span>
                        <button
                          type="button"
                          data-inline-trigger="true"
                          onClick={() => handleCopy(card.id, card.insertText)}
                          className="riso-tool inline-flex shrink-0 items-center gap-1 px-2.5 py-1 text-2xs font-medium text-ink hover:bg-surface-2"
                        >
                          {copiedId === card.id ? (
                            <>
                              <Check
                                className="size-3 text-positive"
                                aria-hidden
                              />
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
