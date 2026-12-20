"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Eye,
  FileCheck2,
  Flame,
  Highlighter,
  PenTool,
  RotateCcw,
  Save,
  Sparkles,
  Target,
} from "lucide-react";
import type {
  ShenlunMicroDrillSkillKind,
  ShenlunMicroDrillsSummary,
} from "@kg/db";
import type { ShenlunBankManifest } from "@kg/tutorial";
import {
  SHENLUN_ESSAY_DRILLS,
  SHENLUN_ESSAY_ROLE_KEYS,
  SHENLUN_ESSAY_ROLE_LABELS,
  SHENLUN_ESSAY_THEME_TYPES,
  type ShenlunEssayRoleKey,
} from "@kg/tutorial/shenlun-essay-drills";
import {
  BAILU_DIAGNOSTIC_BAD_ESSAYS,
  SHENLUN_COMPRESSION_DRILLS,
} from "@kg/tutorial/shenlun-course";
import {
  SHENLUN_PHRASE_CONVERSIONS,
  type ShenlunExpressionTheme,
} from "@kg/tutorial/shenlun-expressions";
import { ShenlunPage } from "@/components/shenlun/shenlun-page";
import {
  ShenlunProvinceFilter,
  persistShenlunProvinceFilter,
} from "@/components/shenlun/shenlun-province-filter";
import {
  GongwenFormatDrillPanel,
  PointHuntDrillPanel,
  type GongwenFormatDrillItem,
  type PointHuntDrillQuestion,
  type RecordMicroDrillFn,
} from "@/components/shenlun/drills/shenlun-extra-drills";
import { evaluatePhraseRecall } from "@/lib/shenlun-arsenal-srs";
import { predictBailuAudit } from "@/lib/shenlun-bailu-engine";
import {
  isShenlunShortReviewTitle,
  matchesShenlunTrackFilter,
  shenlunPaperProvinceDisplay,
  type ShenlunTrackFilter,
} from "@/lib/shenlun2-types";
import { cn } from "@/lib/cn";

export type DrillTab =
  | "audit-speed"
  | "point-hunt"
  | "compress"
  | "gongwen-format"
  | "essay-outline"
  | "bad-essay";

export type AuditWordBand =
  | "≤200字·极致压缩"
  | "250–350字·常规分条"
  | "≥400字·分层/成篇";

export type AuditSpecialMode =
  | "常规分条/标准成篇"
  | "一段话高密（不分条）"
  | "先写问题再写对策"
  | "局部内容（免头尾）";

export interface SavedEssayOutlineDraft {
  pickedTheme: string;
  title: string;
  thesis: string;
  pts: [string, string, string];
  updatedAt: number;
}

export interface AuditDrillQuestion {
  questionKey: string;
  paperId: string;
  year: number;
  province: ShenlunBankManifest["questions"][number]["province"];
  title: string;
  questionType: string;
  isShortReview: boolean;
  prompt: string;
  requirements: readonly string[];
  wordLimit: { min: number | null; max: number | null; label: string } | null;
  expectedObject: string;
  expectedWordBand: AuditWordBand;
  expectedSpecialMode: AuditSpecialMode;
}

const ROLE_CHIP_STYLE: Record<ShenlunEssayRoleKey, string> = {
  topic: "bg-riso-butter text-riso-ink border-line-strong font-bold",
  task: "bg-accent/15 text-accent border-accent/40 font-semibold",
  limit: "bg-warning/15 text-warning border-warning/40 font-semibold",
  material: "bg-mark/15 text-mark border-mark/40 font-semibold",
};

const CLICHE_PATTERN =
  /以[^，。！？；\s]{1,8}为笔|绘就[^，。！？；\s]{0,8}画卷|谱写[^，。！？；\s]{0,8}新篇|雄关漫道真如铁|追风赶月莫停留/u;

const COLLOQUIAL_CONVERSIONS = SHENLUN_PHRASE_CONVERSIONS.filter(
  (c) => c.theme !== "公文与短评衔接",
);

const COLLOQUIAL_THEMES: readonly ("all" | ShenlunExpressionTheme)[] = [
  "all",
  "小题通用概括",
  "产业升级",
  "基层治理",
  "文旅融合",
  "营商环境",
  "科技为民",
  "青年实干",
];

async function persistPref(key: string, value: unknown): Promise<void> {
  await fetch("/api/shenlun", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "setPref", key, value }),
  });
}

async function postMicroDrillRun(params: {
  skillKind: ShenlunMicroDrillSkillKind;
  totalCount: number;
  correctCount: number;
  payload?: Record<string, unknown>;
}): Promise<void> {
  await fetch("/api/shenlun", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "recordMicroDrill",
      skillKind: params.skillKind,
      totalCount: Math.max(1, params.totalCount),
      correctCount: Math.max(
        0,
        Math.min(Math.max(1, params.totalCount), params.correctCount),
      ),
      payloadJson: params.payload ? JSON.stringify(params.payload) : null,
    }),
  });
}

export function ShenlunDrillsView({
  auditQuestions,
  pointHuntItems = [],
  gongwenFormatItems = [],
  initialDoneIds = [],
  initialTab = "audit-speed",
  initialProvince = "all",
  initialMicroDrillsSummary,
  initialOutlineDrafts = {},
}: {
  auditQuestions: readonly AuditDrillQuestion[];
  pointHuntItems?: readonly PointHuntDrillQuestion[];
  gongwenFormatItems?: readonly GongwenFormatDrillItem[];
  initialDoneIds?: readonly string[];
  initialTab?: DrillTab;
  initialProvince?: ShenlunTrackFilter;
  initialMicroDrillsSummary?: ShenlunMicroDrillsSummary;
  initialOutlineDrafts?: Readonly<Record<string, SavedEssayOutlineDraft>>;
}) {
  const [tab, setTab] = useState<DrillTab>(initialTab);
  const [provinceFilter, setProvinceFilter] =
    useState<ShenlunTrackFilter>(initialProvince);
  const [doneIds, setDoneIds] = useState<string[]>(() => [...initialDoneIds]);
  const [runStats, setRunStats] = useState<{
    runs: number;
    items: number;
    correct: number;
  }>(() => ({
    runs: initialMicroDrillsSummary?.totalRuns ?? 0,
    items: initialMicroDrillsSummary?.totalItems ?? 0,
    correct: initialMicroDrillsSummary?.totalCorrect ?? 0,
  }));

  const doneSet = useMemo(() => new Set(doneIds), [doneIds]);

  const markDone = useCallback((id: string) => {
    setDoneIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      void persistPref("drills_done", next).catch(() => {});
      return next;
    });
  }, []);

  const recordRun: RecordMicroDrillFn = useCallback((params) => {
    const total = Math.max(1, params.totalCount);
    const correct = Math.max(0, Math.min(total, params.correctCount));
    setRunStats((prev) => ({
      runs: prev.runs + 1,
      items: prev.items + total,
      correct: prev.correct + correct,
    }));
    void postMicroDrillRun({ ...params, totalCount: total, correctCount: correct }).catch(
      () => {},
    );
  }, []);

  // 按省份过滤四类真题驱动的微训
  const filteredAuditQuestions = useMemo(
    () =>
      auditQuestions.filter((q) =>
        matchesShenlunTrackFilter(
          { province: q.province, paperId: q.paperId },
          provinceFilter,
        ),
      ),
    [auditQuestions, provinceFilter],
  );

  const filteredPointHuntItems = useMemo(
    () =>
      pointHuntItems.filter((q) =>
        matchesShenlunTrackFilter(
          { province: q.province, paperId: q.paperId },
          provinceFilter,
        ),
      ),
    [pointHuntItems, provinceFilter],
  );

  const filteredGongwenItems = useMemo(
    () =>
      gongwenFormatItems.filter((q) =>
        matchesShenlunTrackFilter(
          { province: q.province, paperId: q.paperId },
          provinceFilter,
        ),
      ),
    [gongwenFormatItems, provinceFilter],
  );

  const filteredEssayDrills = useMemo(
    () =>
      SHENLUN_ESSAY_DRILLS.filter((d) =>
        matchesShenlunTrackFilter(
          {
            province: d.province,
            paperId: d.questionKey.split("/")[0] ?? "",
          },
          provinceFilter,
        ),
      ),
    [provinceFilter],
  );

  // --- 1. 大作文 10 分钟破题立意 + 分论点快训（17 道真题 + 实时关键词/套话校验 + 持久化） ---
  const [outlineDrafts, setOutlineDrafts] = useState<
    Record<string, SavedEssayOutlineDraft>
  >(() => ({ ...initialOutlineDrafts }));
  const [essayIdx, setEssayIdx] = useState(0);
  const activeEssay =
    filteredEssayDrills[essayIdx % Math.max(1, filteredEssayDrills.length)] ??
    SHENLUN_ESSAY_DRILLS[0]!;
  const initialActiveOutline = outlineDrafts[activeEssay.drillId];
  const [activeBrush, setActiveBrush] = useState<ShenlunEssayRoleKey>("topic");
  const [chunkMarks, setChunkMarks] = useState<
    Record<number, ShenlunEssayRoleKey | null>
  >({});
  const [pickedTheme, setPickedTheme] = useState<string>(
    () => initialActiveOutline?.pickedTheme ?? "",
  );
  const [myTitle, setMyTitle] = useState(
    () => initialActiveOutline?.title ?? "",
  );
  const [myThesis, setMyThesis] = useState(
    () => initialActiveOutline?.thesis ?? "",
  );
  const [myPts, setMyPts] = useState<[string, string, string]>(
    () => initialActiveOutline?.pts ?? ["", "", ""],
  );
  const [revealEssay, setRevealEssay] = useState(false);
  const [outlineSavedNotice, setOutlineSavedNotice] = useState(false);

  const loadEssayDraft = useCallback(
    (drillId: string, drafts: Record<string, SavedEssayOutlineDraft>) => {
      const saved = drafts[drillId];
      setChunkMarks({});
      setPickedTheme(saved?.pickedTheme ?? "");
      setMyTitle(saved?.title ?? "");
      setMyThesis(saved?.thesis ?? "");
      setMyPts(saved?.pts ?? ["", "", ""]);
      setRevealEssay(false);
      setOutlineSavedNotice(false);
    },
    [],
  );

  const resetEssayDraft = () => {
    setChunkMarks({});
    setPickedTheme("");
    setMyTitle("");
    setMyThesis("");
    setMyPts(["", "", ""]);
    setRevealEssay(false);
    setOutlineSavedNotice(false);
  };

  const persistCurrentOutline = useCallback(
    (drillId: string) => {
      const draft: SavedEssayOutlineDraft = {
        pickedTheme,
        title: myTitle.trim(),
        thesis: myThesis.trim(),
        pts: [myPts[0].trim(), myPts[1].trim(), myPts[2].trim()],
        updatedAt: Date.now(),
      };
      setOutlineDrafts((prev) => {
        const next = { ...prev, [drillId]: draft };
        void persistPref("drills_essay_outlines", next).catch(() => {});
        return next;
      });
      setOutlineSavedNotice(true);
    },
    [myPts, myThesis, myTitle, pickedTheme],
  );

  const essayChunkAccuracy = useMemo(() => {
    let expectedCount = 0;
    let hit = 0;
    activeEssay.chunks.forEach((c, idx) => {
      if (c.role !== null) {
        expectedCount += 1;
        if (chunkMarks[idx] === c.role) hit += 1;
      }
    });
    return { hit, expectedCount };
  }, [activeEssay.chunks, chunkMarks]);

  const essayLiveCheck = useMemo(() => {
    const reqKeywords = [
      activeEssay.keywords.a,
      activeEssay.keywords.b,
      activeEssay.keywords.c,
    ].filter((k): k is string => Boolean(k && k.trim().length > 0));
    const combinedHead = `${myTitle} ${myThesis}`;
    const coveredKeywords = reqKeywords.filter((kw) => {
      if (combinedHead.includes(kw)) return true;
      // 支持核心 2 字词根匹配（如“新质生产力”或拆分词）
      return kw.length >= 4 && combinedHead.includes(kw.slice(0, 2));
    });
    const missingKeywords = reqKeywords.filter(
      (kw) => !coveredKeywords.includes(kw),
    );
    const fullText = `${myTitle} ${myThesis} ${myPts.join(" ")}`;
    const hasCliche = CLICHE_PATTERN.test(fullText);
    const filledPoints = myPts.filter((p) => p.trim().length >= 4).length;
    const hasMeaningfulInput =
      Boolean(pickedTheme) ||
      myTitle.trim().length >= 4 ||
      myThesis.trim().length >= 6 ||
      filledPoints > 0;
    return {
      reqKeywords,
      coveredKeywords,
      missingKeywords,
      allKeywordsCovered:
        reqKeywords.length > 0 && missingKeywords.length === 0,
      hasCliche,
      filledPoints,
      hasMeaningfulInput,
    };
  }, [activeEssay.keywords, myPts, myThesis, myTitle, pickedTheme]);

  // --- 2. 30 秒审题秒判快训（三维度判别：母题 + 字数带 + 特殊形式开关） ---
  const [auditIdx, setAuditIdx] = useState(0);
  const activeAudit =
    filteredAuditQuestions[
      auditIdx % Math.max(1, filteredAuditQuestions.length)
    ] ?? null;
  const [guessType, setGuessType] = useState("");
  const [guessWordBand, setGuessWordBand] = useState<AuditWordBand | "">("");
  const [guessSpecialMode, setGuessSpecialMode] = useState<
    AuditSpecialMode | ""
  >("");
  const [auditRevealed, setAuditRevealed] = useState(false);

  const auditPrediction = useMemo(() => {
    if (!activeAudit) return null;
    return predictBailuAudit({
      questionType: activeAudit.questionType,
      isShortReview: activeAudit.isShortReview,
      prompt: activeAudit.prompt,
      requirements: activeAudit.requirements,
      wordLimit: activeAudit.wordLimit,
    });
  }, [activeAudit]);

  const expectedAuditType = activeAudit?.isShortReview
    ? "浙江短评"
    : (activeAudit?.questionType ?? "");

  // --- 3. 主动压字与规范词转化训（56 组规范词 + 8 道段落极限压字） ---
  const [compressMode, setCompressMode] = useState<"phrase" | "paragraph">(
    "phrase",
  );
  const [phraseTheme, setPhraseTheme] = useState<
    "all" | ShenlunExpressionTheme
  >("all");
  const filteredPhrases = useMemo(
    () =>
      COLLOQUIAL_CONVERSIONS.filter(
        (c) => phraseTheme === "all" || c.theme === phraseTheme,
      ),
    [phraseTheme],
  );
  const [phraseIdx, setPhraseIdx] = useState(0);
  const activePhrase =
    filteredPhrases[phraseIdx % Math.max(1, filteredPhrases.length)] ??
    COLLOQUIAL_CONVERSIONS[0]!;
  const [phraseInput, setPhraseInput] = useState("");
  const [phraseRevealed, setPhraseRevealed] = useState(false);

  const phraseEval = useMemo(() => {
    if (!phraseInput.trim()) return null;
    return evaluatePhraseRecall(phraseInput, activePhrase.formal);
  }, [activePhrase.formal, phraseInput]);

  const [cmpIdx, setCmpIdx] = useState(0);
  const activeCmp =
    SHENLUN_COMPRESSION_DRILLS[cmpIdx % SHENLUN_COMPRESSION_DRILLS.length]!;
  const [cmpInput, setCmpInput] = useState("");
  const [cmpRevealed, setCmpRevealed] = useState(false);
  const cmpChars = cmpInput.replace(/\s+/gu, "").length;
  const rawCmpChars = activeCmp.rawMaterial.replace(/\s+/gu, "").length;
  const cmpEval = useMemo(() => {
    if (!cmpInput.trim()) return null;
    return evaluatePhraseRecall(cmpInput, activeCmp.modelCompressed);
  }, [activeCmp.modelCompressed, cmpInput]);

  // --- 4. 病文诊改与主动升格改写 ---
  const [badIdx, setBadIdx] = useState(0);
  const activeBad =
    BAILU_DIAGNOSTIC_BAD_ESSAYS[badIdx % BAILU_DIAGNOSTIC_BAD_ESSAYS.length]!;
  const [pickedFlaws, setPickedFlaws] = useState<string[]>([]);
  const [badRevealed, setBadRevealed] = useState(false);
  const [badRewrite, setBadRewrite] = useState("");
  const [badRewriteCompared, setBadRewriteCompared] = useState(false);
  const badRewriteChars = badRewrite.replace(/\s+/gu, "").length;
  const badRewriteHasCliche = CLICHE_PATTERN.test(badRewrite);

  const handleProvinceChange = (next: ShenlunTrackFilter) => {
    setProvinceFilter(next);
    persistShenlunProvinceFilter(next);
    setAuditIdx(0);
    setGuessType("");
    setGuessWordBand("");
    setGuessSpecialMode("");
    setAuditRevealed(false);
    setEssayIdx(0);
    const nextEssays = SHENLUN_ESSAY_DRILLS.filter((d) =>
      matchesShenlunTrackFilter(
        { province: d.province, paperId: d.questionKey.split("/")[0] ?? "" },
        next,
      ),
    );
    if (nextEssays[0]) {
      loadEssayDraft(nextEssays[0].drillId, outlineDrafts);
    }
  };

  const totalDrills =
    auditQuestions.length +
    pointHuntItems.length +
    COLLOQUIAL_CONVERSIONS.length +
    SHENLUN_COMPRESSION_DRILLS.length +
    gongwenFormatItems.length +
    SHENLUN_ESSAY_DRILLS.length +
    BAILU_DIAGNOSTIC_BAD_ESSAYS.length;

  const accuracyPct =
    runStats.items > 0
      ? Math.round((runStats.correct / runStats.items) * 100)
      : null;

  return (
    <ShenlunPage
      active="drills"
      eyebrow="学习 / 申论工坊 / 专项微训"
      title="申论 6 大主动微训场"
      description="拒绝被动猜选项：全真语境找点、56 组大白话→规范词动手压字、18 道真题公文格式排雷、大作文立意实时校验与病段升格改写，训练正确率自动写入本机账本。"
      catalog={`已完成 ${doneIds.length} / ${totalDrills} 项${runStats.runs > 0 ? ` · 累计实训 ${runStats.runs} 轮${accuracyPct !== null ? `（综合命中率 ${accuracyPct}%）` : ""}` : ""}`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/shenlun"
            className="riso-tool tap-control inline-flex min-h-9 items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-2"
          >
            回题型教程
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      }
    >
      {/* 全局省份筛选条（联动审题、找点、公文格式、大作文立意四大真题微训） */}
      <section className="riso-sheet flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="space-y-0.5">
          <p className="text-xs font-bold text-ink">
            考区聚焦（同步影响审题秒判 / 语境找点 / 公文排雷 / 大作文立意）
          </p>
          <p className="text-2xs text-subtle">
            所有作答需先完成实质输入或判别才可揭晓对照，真实命中率自动沉淀至本机复盘账本。
          </p>
        </div>
        <ShenlunProvinceFilter
          value={provinceFilter}
          onChange={handleProvinceChange}
        />
      </section>

      {/* 6 大专项模式切换 */}
      <section className="riso-sheet flex flex-wrap gap-1.5 p-2">
        {(
          [
            {
              id: "audit-speed" as const,
              label: `30 秒审题秒判 (${filteredAuditQuestions.length})`,
              icon: Clock3,
            },
            {
              id: "point-hunt" as const,
              label: `语境找点剔噪 (${filteredPointHuntItems.length})`,
              icon: Highlighter,
            },
            {
              id: "compress" as const,
              label: `规范词与压字 (${COLLOQUIAL_CONVERSIONS.length + SHENLUN_COMPRESSION_DRILLS.length})`,
              icon: PenTool,
            },
            {
              id: "gongwen-format" as const,
              label: `公文格式排雷 (${filteredGongwenItems.length})`,
              icon: FileCheck2,
            },
            {
              id: "essay-outline" as const,
              label: `大作文立意校验 (${filteredEssayDrills.length})`,
              icon: Target,
            },
            {
              id: "bad-essay" as const,
              label: `病文诊改升格 (${BAILU_DIAGNOSTIC_BAD_ESSAYS.length})`,
              icon: Flame,
            },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                "tap-compact inline-flex items-center gap-1.5 rounded-control px-3 py-2 text-xs font-medium transition-colors",
                active
                  ? "bg-riso-butter font-bold text-riso-ink"
                  : "text-muted hover:bg-surface-2 hover:text-ink",
              )}
            >
              <Icon className="size-3.5" aria-hidden />
              {item.label}
            </button>
          );
        })}
      </section>

      {/* 模式 A：语境找点剔噪（44 题完整自然段上下文） */}
      {tab === "point-hunt" ? (
        <PointHuntDrillPanel
          key={provinceFilter}
          items={filteredPointHuntItems}
          doneSet={doneSet}
          onMarkDone={markDone}
          onRecordRun={recordRun}
        />
      ) : null}

      {/* 模式 B：真题公文格式排雷（18 道官方真题） */}
      {tab === "gongwen-format" ? (
        <GongwenFormatDrillPanel
          key={provinceFilter}
          items={filteredGongwenItems}
          doneSet={doneSet}
          onMarkDone={markDone}
          onRecordRun={recordRun}
        />
      ) : null}

      {/* 模式 1：大作文 10 分钟立意校验 + 本地持久化 + 多角度提纲对照 */}
      {tab === "essay-outline" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-muted">
              当前考区共{" "}
              <strong className="num text-ink">
                {filteredEssayDrills.length}
              </strong>{" "}
              道大作文真题（提纲草稿自动持久化）
            </span>
            <div className="flex items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  const nextIdx =
                    (essayIdx - 1 + filteredEssayDrills.length) %
                    Math.max(1, filteredEssayDrills.length);
                  setEssayIdx(nextIdx);
                  const nextDrill = filteredEssayDrills[nextIdx];
                  if (nextDrill) {
                    loadEssayDraft(nextDrill.drillId, outlineDrafts);
                  }
                }}
                className="riso-tool tap-compact inline-flex items-center gap-1 px-2.5 py-1 text-muted hover:text-ink"
              >
                <ChevronLeft className="size-3.5" />
                上一题
              </button>
              <span className="num font-mono text-subtle">
                {(essayIdx % Math.max(1, filteredEssayDrills.length)) + 1} /{" "}
                {filteredEssayDrills.length}
              </span>
              <button
                type="button"
                onClick={() => {
                  const nextIdx =
                    (essayIdx + 1) % Math.max(1, filteredEssayDrills.length);
                  setEssayIdx(nextIdx);
                  const nextDrill = filteredEssayDrills[nextIdx];
                  if (nextDrill) {
                    loadEssayDraft(nextDrill.drillId, outlineDrafts);
                  }
                }}
                className="riso-tool tap-compact inline-flex items-center gap-1 px-2.5 py-1 text-muted hover:text-ink"
              >
                下一题
                <ChevronRight className="size-3.5" />
              </button>
            </div>
          </div>

          <article className="riso-sheet space-y-5 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-2xs">
                  <span className="rounded-full bg-riso-butter px-2.5 py-0.5 font-bold text-riso-ink">
                    {activeEssay.year}{" "}
                    {shenlunPaperProvinceDisplay(
                      activeEssay.province,
                      activeEssay.questionKey.split("/")[0] ?? "",
                    )}
                  </span>
                  {doneSet.has(`essay-${activeEssay.drillId}`) ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-positive">
                      <CheckCircle2 className="size-3.5" />
                      已练过
                    </span>
                  ) : null}
                  {outlineSavedNotice || outlineDrafts[activeEssay.drillId] ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-subtle">
                      <Save className="size-3" aria-hidden />
                      提纲已存本机
                    </span>
                  ) : null}
                </div>
                <h2 className="font-display text-base font-bold text-ink">
                  第一步：用画笔圈出题干关键词角色（防跑题第一关）
                </h2>
              </div>
              <Link
                href={`/shenlun/q/${activeEssay.questionKey}?returnTo=/shenlun/drills?tab=essay-outline`}
                className="text-2xs font-semibold text-accent hover:underline"
              >
                打开完整双栏工作台写全文 →
              </Link>
            </div>

            {/* 角色画笔 + 逐字可点击题干切块 */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-1.5 text-2xs">
                <span className="font-semibold text-muted">选择画笔：</span>
                {SHENLUN_ESSAY_ROLE_KEYS.map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => setActiveBrush(role)}
                    className={cn(
                      "rounded-full border px-2.5 py-1 transition-colors",
                      activeBrush === role
                        ? ROLE_CHIP_STYLE[role]
                        : "border-line bg-surface text-muted hover:text-ink",
                    )}
                  >
                    {SHENLUN_ESSAY_ROLE_LABELS[role]}
                  </button>
                ))}
                <span className="text-subtle">（点击下方题干短语标记或取消）</span>
              </div>

              <div className="rounded-control border border-line bg-surface p-4 text-sm leading-8 text-ink">
                {activeEssay.chunks.map((chunk, idx) => {
                  const marked = chunkMarks[idx] ?? null;
                  const showCorrect = revealEssay && chunk.role !== null;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() =>
                        setChunkMarks((prev) => ({
                          ...prev,
                          [idx]: prev[idx] === activeBrush ? null : activeBrush,
                        }))
                      }
                      className={cn(
                        "inline rounded px-1 py-0.5 text-left transition-colors",
                        marked
                          ? cn("border", ROLE_CHIP_STYLE[marked])
                          : "hover:bg-surface-2",
                        showCorrect &&
                          !marked &&
                          "border border-dashed border-mark/60 bg-mark/10",
                      )}
                    >
                      {chunk.text}
                      {marked ? (
                        <sup className="ml-0.5 text-2xs">
                          [{SHENLUN_ESSAY_ROLE_LABELS[marked].slice(0, 2)}]
                        </sup>
                      ) : showCorrect && chunk.role ? (
                        <sup className="ml-0.5 text-2xs text-mark">
                          [标:{SHENLUN_ESSAY_ROLE_LABELS[chunk.role].slice(0, 2)}]
                        </sup>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 第二步：判型 + 写标题、总论点、3 分论点 + 实时体检 */}
            <div className="space-y-3 border-t border-line pt-4">
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-ink">
                  第二步：秒判主题类型 + 写出标题、总论点与 3 条分论点（实时校验核心词覆盖与反套话）
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {SHENLUN_ESSAY_THEME_TYPES.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setPickedTheme(t)}
                      className={cn(
                        "rounded-full border px-2.5 py-1 text-2xs font-medium",
                        pickedTheme === t
                          ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                          : "border-line bg-surface text-muted hover:text-ink",
                      )}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <input
                  type="text"
                  value={myTitle}
                  onChange={(e) => setMyTitle(e.target.value)}
                  placeholder="我的拟题（保留题干核心实词，克制政论风）"
                  className="rounded-control border border-line bg-surface px-3 py-2 text-xs text-ink placeholder:text-subtle"
                />
                <input
                  type="text"
                  value={myThesis}
                  onChange={(e) => setMyThesis(e.target.value)}
                  placeholder="我的总论点（与标题严格同向，不漏双主题任一端）"
                  className="rounded-control border border-line bg-surface px-3 py-2 text-xs text-ink placeholder:text-subtle"
                />
              </div>

              <div className="grid gap-2">
                {myPts.map((pt, idx) => (
                  <input
                    key={idx}
                    type="text"
                    value={pt}
                    onChange={(e) =>
                      setMyPts(
                        myPts.map((v, i) =>
                          i === idx ? e.target.value : v,
                        ) as [string, string, string],
                      )
                    }
                    placeholder={`分论点 ${idx + 1}（保持并列/递进清晰，彼此不交叉）`}
                    className="rounded-control border border-line bg-surface px-3 py-2 text-xs text-ink placeholder:text-subtle"
                  />
                ))}
              </div>

              {/* 实时写作校验条 */}
              {(myTitle.trim() || myThesis.trim() || essayLiveCheck.filledPoints > 0) ? (
                <div className="flex flex-wrap items-center gap-2 rounded-control border border-line bg-surface-2/60 px-3 py-2 text-2xs">
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 font-semibold",
                      essayLiveCheck.allKeywordsCovered
                        ? "bg-positive/15 text-positive"
                        : "bg-warning/15 text-warning",
                    )}
                  >
                    {essayLiveCheck.allKeywordsCovered
                      ? `核心词全部命中 (${essayLiveCheck.coveredKeywords.length}/${essayLiveCheck.reqKeywords.length}) ✓`
                      : `标题/总论点尚缺关键词：${essayLiveCheck.missingKeywords.join("、")}`}
                  </span>
                  <span className="rounded-full bg-surface px-2 py-0.5 text-muted">
                    已写分论点 {essayLiveCheck.filledPoints} / 3
                  </span>
                  {essayLiveCheck.hasCliche ? (
                    <span className="rounded-full bg-negative/15 px-2 py-0.5 font-bold text-negative">
                      ⚠️ 检测到八股套壳（以…为笔/绘就画卷/雄关漫道），建议改写为克制政论实词！
                    </span>
                  ) : null}
                </div>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={resetEssayDraft}
                    className="riso-tool tap-compact inline-flex items-center gap-1 px-3 py-1.5 text-xs text-muted hover:text-ink"
                  >
                    <RotateCcw className="size-3.5" />
                    清空重写
                  </button>
                  <button
                    type="button"
                    disabled={!essayLiveCheck.hasMeaningfulInput}
                    onClick={() => persistCurrentOutline(activeEssay.drillId)}
                    className="riso-tool tap-compact inline-flex items-center gap-1 px-3 py-1.5 text-xs text-ink hover:bg-surface-2 disabled:opacity-45"
                  >
                    <Save className="size-3.5" />
                    保存提纲
                  </button>
                </div>
                <button
                  type="button"
                  disabled={!essayLiveCheck.hasMeaningfulInput}
                  onClick={() => {
                    persistCurrentOutline(activeEssay.drillId);
                    setRevealEssay(true);
                    markDone(`essay-${activeEssay.drillId}`);
                    const score =
                      (pickedTheme === activeEssay.themeType ? 1 : 0) +
                      (essayLiveCheck.allKeywordsCovered ? 1 : 0) +
                      (essayLiveCheck.filledPoints >= 2 && !essayLiveCheck.hasCliche
                        ? 1
                        : 0);
                    recordRun({
                      skillKind: "grouping",
                      totalCount: 3,
                      correctCount: score,
                      payload: {
                        tab: "essay-outline",
                        drillId: activeEssay.drillId,
                        themeMatch: pickedTheme === activeEssay.themeType,
                        allKeywordsCovered: essayLiveCheck.allKeywordsCovered,
                      },
                    });
                  }}
                  className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-riso-butter px-5 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral disabled:opacity-45"
                >
                  <Eye className="size-3.5" aria-hidden />
                  保存并对照参考立意（先填判型或提纲）
                </button>
              </div>
            </div>

            {/* 对照结果（左右对比 + 多角度替代提纲） */}
            {revealEssay ? (
              <div className="space-y-3 rounded-control border border-mark/40 bg-surface-2/70 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-mark">标准拆题对照</span>
                    <span className="rounded-full bg-surface px-2 py-0.5 text-2xs font-semibold text-ink">
                      标准主题：{activeEssay.themeType}
                    </span>
                    <span className="rounded-full bg-surface px-2 py-0.5 text-2xs font-semibold text-ink">
                      推荐文体：{activeEssay.genre}
                    </span>
                    {pickedTheme ? (
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-2xs font-bold",
                          pickedTheme === activeEssay.themeType
                            ? "bg-positive/15 text-positive"
                            : "bg-warning/15 text-warning",
                        )}
                      >
                        {pickedTheme === activeEssay.themeType
                          ? "主题判型完全准确 ✓"
                          : `你判为「${pickedTheme}」，注意辨析`}
                      </span>
                    ) : null}
                  </div>
                  <span className="num text-2xs text-subtle">
                    题干圈词命中 {essayChunkAccuracy.hit}/
                    {essayChunkAccuracy.expectedCount}
                  </span>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <div className="space-y-2 rounded-control border border-line bg-surface p-3">
                    <p className="font-bold text-accent">你的提纲实作</p>
                    <p>
                      <strong className="text-ink">标题：</strong>
                      {myTitle.trim() || "（未填）"}
                    </p>
                    <p>
                      <strong className="text-ink">总论点：</strong>
                      {myThesis.trim() || "（未填）"}
                    </p>
                    <ol className="list-decimal space-y-1 pl-4 text-muted">
                      {myPts.map((pt, i) => (
                        <li key={i}>{pt.trim() || "（未填）"}</li>
                      ))}
                    </ol>
                  </div>

                  <div className="space-y-1.5 rounded-control border border-line bg-surface p-3">
                    <p className="font-bold text-ink">参考主线骨架</p>
                    <p>
                      <strong className="text-ink">核心关键词：</strong>
                      <span className="font-semibold text-mark">
                        {[
                          activeEssay.keywords.a,
                          activeEssay.keywords.b,
                          activeEssay.keywords.c,
                        ]
                          .filter(Boolean)
                          .join(" ＋ ")}
                      </span>
                    </p>
                    <p>
                      <strong className="text-ink">参考标题：</strong>
                      {activeEssay.referenceTitle}
                    </p>
                    <p>
                      <strong className="text-ink">参考总论点：</strong>
                      {activeEssay.referenceThesis}
                    </p>
                    <ol className="list-decimal space-y-1 pl-4 text-ink">
                      {activeEssay.referencePoints.map((rp) => (
                        <li key={rp.text}>{rp.text}</li>
                      ))}
                    </ol>
                    <p className="text-2xs text-muted">
                      <strong>文体说明：</strong>
                      {activeEssay.genreReason}
                    </p>
                  </div>
                </div>

                {/* 多角度替代立意（考场并非只有唯一写法） */}
                {activeEssay.alternativeAngles &&
                activeEssay.alternativeAngles.length > 0 ? (
                  <div className="space-y-2 border-t border-line pt-3">
                    <p className="font-bold text-ink">
                      考场同样可拿一类文的多角度替代立意（打破唯一模板迷思）：
                    </p>
                    <div className="grid gap-2.5 md:grid-cols-2">
                      {activeEssay.alternativeAngles.map((alt) => (
                        <div
                          key={alt.angleLabel}
                          className="space-y-1 rounded-control border border-line bg-surface p-3 text-2xs"
                        >
                          <p className="font-bold text-mark">
                            {alt.angleLabel}
                          </p>
                          <p className="text-ink">{alt.thesis}</p>
                          <ol className="list-decimal space-y-0.5 pl-4 text-muted">
                            {alt.subpoints.map((p) => (
                              <li key={p}>{p}</li>
                            ))}
                          </ol>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </article>
        </div>
      ) : null}

      {/* 模式 2：30 秒审题秒判快训（3 维度精准判定 + 真实作答对象揭示） */}
      {tab === "audit-speed" ? (
        activeAudit && auditPrediction ? (
          <article className="riso-sheet space-y-5 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
              <div className="flex flex-wrap items-center gap-2 text-2xs">
                <span className="rounded-full bg-riso-butter px-2.5 py-0.5 font-bold text-riso-ink">
                  {activeAudit.year}{" "}
                  {shenlunPaperProvinceDisplay(
                    activeAudit.province,
                    activeAudit.paperId,
                  )}
                </span>
                <span className="num font-mono text-subtle">
                  第 {(auditIdx % filteredAuditQuestions.length) + 1} /{" "}
                  {filteredAuditQuestions.length} 题
                </span>
                {doneSet.has(`audit-${activeAudit.questionKey}`) ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-positive">
                    <CheckCircle2 className="size-3.5" />
                    已秒判
                  </span>
                ) : null}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setAuditIdx(
                      (i) =>
                        (i - 1 + filteredAuditQuestions.length) %
                        filteredAuditQuestions.length,
                    );
                    setGuessType("");
                    setGuessWordBand("");
                    setGuessSpecialMode("");
                    setAuditRevealed(false);
                  }}
                  className="riso-tool tap-compact px-2.5 py-1 text-xs text-muted hover:text-ink"
                >
                  上一题
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuditIdx((i) => (i + 1) % filteredAuditQuestions.length);
                    setGuessType("");
                    setGuessWordBand("");
                    setGuessSpecialMode("");
                    setAuditRevealed(false);
                  }}
                  className="riso-tool tap-compact px-2.5 py-1 text-xs text-muted hover:text-ink"
                >
                  下一题
                </button>
              </div>
            </div>

            <div className="space-y-2 rounded-control border border-line bg-surface-2/60 p-4">
              <p className="text-sm font-semibold leading-6 text-ink">
                {activeAudit.prompt}
              </p>
              {activeAudit.requirements.length > 0 ? (
                <ul className="list-disc space-y-0.5 pl-4 text-xs text-muted">
                  {activeAudit.requirements.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              ) : null}
              <p className="font-mono text-2xs text-mark">
                字数要求：{activeAudit.wordLimit?.label ?? "见题干"}
              </p>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <p className="text-xs font-bold text-ink">1. 秒判母题类型：</p>
                <div className="flex flex-wrap gap-1.5">
                  {["归纳概括", "综合分析", "提出对策", "公文写作", "浙江短评"].map(
                    (t) => (
                      <button
                        key={t}
                        type="button"
                        disabled={auditRevealed}
                        onClick={() => setGuessType(t)}
                        className={cn(
                          "rounded-full border px-3 py-1 text-xs font-medium",
                          guessType === t
                            ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                            : "border-line bg-surface text-muted hover:text-ink",
                        )}
                      >
                        {t}
                      </button>
                    ),
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold text-ink">
                  2. 字数带与行距粒度：
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      "≤200字·极致压缩",
                      "250–350字·常规分条",
                      "≥400字·分层/成篇",
                    ] as const
                  ).map((b) => (
                    <button
                      key={b}
                      type="button"
                      disabled={auditRevealed}
                      onClick={() => setGuessWordBand(b)}
                      className={cn(
                        "rounded-full border px-3 py-1 text-xs font-medium",
                        guessWordBand === b
                          ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                          : "border-line bg-surface text-muted hover:text-ink",
                      )}
                    >
                      {b}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold text-ink">
                  3. 特殊形式开关：
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      "常规分条/标准成篇",
                      "一段话高密（不分条）",
                      "先写问题再写对策",
                      "局部内容（免头尾）",
                    ] as const
                  ).map((m) => (
                    <button
                      key={m}
                      type="button"
                      disabled={auditRevealed}
                      onClick={() => setGuessSpecialMode(m)}
                      className={cn(
                        "rounded-full border px-3 py-1 text-xs font-medium",
                        guessSpecialMode === m
                          ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                          : "border-line bg-surface text-muted hover:text-ink",
                      )}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={!guessType || !guessWordBand || !guessSpecialMode || auditRevealed}
                onClick={() => {
                  setAuditRevealed(true);
                  markDone(`audit-${activeAudit.questionKey}`);
                  const hits =
                    (guessType === expectedAuditType ? 1 : 0) +
                    (guessWordBand === activeAudit.expectedWordBand ? 1 : 0) +
                    (guessSpecialMode === activeAudit.expectedSpecialMode
                      ? 1
                      : 0);
                  recordRun({
                    skillKind: "grouping",
                    totalCount: 3,
                    correctCount: hits,
                    payload: {
                      tab: "audit-speed",
                      questionKey: activeAudit.questionKey,
                      hits,
                    },
                  });
                }}
                className="riso-pill tap-control bg-riso-butter px-5 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral disabled:opacity-45"
              >
                核对审题标准（完成三项判别后提交）
              </button>
            </div>

            {auditRevealed ? (
              <div className="space-y-2.5 rounded-control border border-mark/40 bg-surface-2/70 p-4 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-2xs font-bold",
                      guessType === expectedAuditType
                        ? "bg-positive/15 text-positive"
                        : "bg-negative/15 text-negative",
                    )}
                  >
                    题型：{expectedAuditType}
                    {guessType === expectedAuditType ? " ✓" : "（再校准）"}
                  </span>
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-2xs font-bold",
                      guessWordBand === activeAudit.expectedWordBand
                        ? "bg-positive/15 text-positive"
                        : "bg-warning/15 text-warning",
                    )}
                  >
                    字数带：{activeAudit.expectedWordBand}（
                    {auditPrediction.estimatedSentences}）
                  </span>
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-2xs font-bold",
                      guessSpecialMode === activeAudit.expectedSpecialMode
                        ? "bg-positive/15 text-positive"
                        : "bg-negative/15 text-negative",
                    )}
                  >
                    形式开关：{activeAudit.expectedSpecialMode}
                    {guessSpecialMode === activeAudit.expectedSpecialMode
                      ? " ✓"
                      : "（注意别漏）"}
                  </span>
                </div>
                <p className="text-ink">
                  <strong className="text-mark">核心作答对象：</strong>
                  {activeAudit.expectedObject}
                </p>
                <p className="text-ink">
                  <strong className="text-mark">本题型口诀：</strong>
                  {auditPrediction.mantra}
                </p>
                {auditPrediction.anomalyNote ? (
                  <p className="text-warning">{auditPrediction.anomalyNote}</p>
                ) : null}
                {auditPrediction.requirementHints.length > 0 ? (
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {auditPrediction.requirementHints.map((h) => (
                      <div
                        key={h.keyword}
                        className="rounded-control border border-line bg-surface px-2.5 py-1.5 text-2xs"
                      >
                        <strong className="text-ink">{h.keyword}：</strong>
                        <span className="text-muted">{h.action}</span>
                      </div>
                    ))}
                  </div>
                ) : null}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <Link
                    href={`/shenlun/q/${activeAudit.questionKey}?returnTo=/shenlun/drills?tab=audit-speed`}
                    className="text-xs font-semibold text-accent hover:underline"
                  >
                    趁热进入本题双栏工作台实练 →
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setAuditIdx(
                        (i) => (i + 1) % filteredAuditQuestions.length,
                      );
                      setGuessType("");
                      setGuessWordBand("");
                      setGuessSpecialMode("");
                      setAuditRevealed(false);
                    }}
                    className="riso-pill tap-control bg-riso-mint px-4 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-butter"
                  >
                    下一题 →
                  </button>
                </div>
              </div>
            ) : null}
          </article>
        ) : (
          <div className="riso-sheet p-5 text-xs text-muted">
            当前省份筛选下暂无审题秒判题目，请切换上方省份筛选。
          </div>
        )
      ) : null}

      {/* 模式 3：规范词主动转化（56 组）+ 段落极限压字（8 组） */}
      {tab === "compress" ? (
        <article className="riso-sheet space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <div className="inline-flex rounded-full border border-line bg-surface-2 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setCompressMode("phrase")}
                className={cn(
                  "rounded-full px-3 py-1 font-medium transition-colors",
                  compressMode === "phrase"
                    ? "bg-riso-butter font-bold text-riso-ink"
                    : "text-muted hover:text-ink",
                )}
              >
                大白话→规范词主动转化 ({COLLOQUIAL_CONVERSIONS.length})
              </button>
              <button
                type="button"
                onClick={() => setCompressMode("paragraph")}
                className={cn(
                  "rounded-full px-3 py-1 font-medium transition-colors",
                  compressMode === "paragraph"
                    ? "bg-riso-butter font-bold text-riso-ink"
                    : "text-muted hover:text-ink",
                )}
              >
                真题段落极限压字 ({SHENLUN_COMPRESSION_DRILLS.length})
              </button>
            </div>
          </div>

          {compressMode === "phrase" ? (
            <div className="space-y-4">
              {/* 主题筛选条 */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5 text-2xs">
                  {COLLOQUIAL_THEMES.map((th) => (
                    <button
                      key={th}
                      type="button"
                      onClick={() => {
                        setPhraseTheme(th);
                        setPhraseIdx(0);
                        setPhraseInput("");
                        setPhraseRevealed(false);
                      }}
                      className={cn(
                        "rounded-full border px-2.5 py-0.5 font-medium",
                        phraseTheme === th
                          ? "border-mark bg-mark/12 font-bold text-mark"
                          : "border-line bg-surface text-muted hover:text-ink",
                      )}
                    >
                      {th === "all" ? "全部 56 组" : th}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setPhraseIdx(
                        (i) =>
                          (i - 1 + filteredPhrases.length) %
                          filteredPhrases.length,
                      );
                      setPhraseInput("");
                      setPhraseRevealed(false);
                    }}
                    className="riso-tool tap-compact px-2.5 py-1 text-muted hover:text-ink"
                  >
                    上一组
                  </button>
                  <span className="num font-mono text-subtle">
                    {(phraseIdx % filteredPhrases.length) + 1} /{" "}
                    {filteredPhrases.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPhraseIdx((i) => (i + 1) % filteredPhrases.length);
                      setPhraseInput("");
                      setPhraseRevealed(false);
                    }}
                    className="riso-tool tap-compact px-2.5 py-1 text-muted hover:text-ink"
                  >
                    下一组
                  </button>
                </div>
              </div>

              <div className="space-y-1.5 rounded-control border border-line bg-surface-2/60 p-4">
                <div className="flex flex-wrap items-center gap-2 text-2xs">
                  <span className="rounded-full bg-riso-butter px-2 py-0.5 font-bold text-riso-ink">
                    {activePhrase.theme}
                  </span>
                  <span className="text-subtle">{activePhrase.usage}</span>
                  {doneSet.has(`phrase-${activePhrase.id}`) ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-positive">
                      <CheckCircle2 className="size-3" />
                      已练过
                    </span>
                  ) : null}
                </div>
                <p className="text-sm font-medium leading-7 text-ink">
                  材料大白话：「{activePhrase.colloquial}」
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-ink">
                    动手把上面大白话压成 15–28 字申论规范采分表达：
                  </span>
                  <span className="num font-mono text-subtle">
                    当前 {phraseInput.replace(/\s+/gu, "").length} 字（原文{" "}
                    {activePhrase.colloquial.replace(/\s+/gu, "").length} 字）
                  </span>
                </div>
                <input
                  type="text"
                  value={phraseInput}
                  onChange={(e) => setPhraseInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      phraseInput.trim().length >= 4 &&
                      !phraseRevealed
                    ) {
                      e.preventDefault();
                      setPhraseRevealed(true);
                      markDone(`phrase-${activePhrase.id}`);
                      const ev = evaluatePhraseRecall(
                        phraseInput,
                        activePhrase.formal,
                      );
                      recordRun({
                        skillKind: "compress",
                        totalCount: Math.max(1, ev.totalTokens),
                        correctCount: ev.matchedTokens.length,
                        payload: {
                          tab: "compress-phrase",
                          id: activePhrase.id,
                        },
                      });
                    }
                  }}
                  placeholder="试着删口语词，用精准政务动宾短语概括（至少写 4 字，回车提交）……"
                  className="w-full rounded-control border border-line bg-surface px-3 py-2.5 text-sm text-ink placeholder:text-subtle"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={phraseInput.trim().length < 4 || phraseRevealed}
                    onClick={() => {
                      setPhraseRevealed(true);
                      markDone(`phrase-${activePhrase.id}`);
                      const ev = evaluatePhraseRecall(
                        phraseInput,
                        activePhrase.formal,
                      );
                      recordRun({
                        skillKind: "compress",
                        totalCount: Math.max(1, ev.totalTokens),
                        correctCount: ev.matchedTokens.length,
                        payload: {
                          tab: "compress-phrase",
                          id: activePhrase.id,
                        },
                      });
                    }}
                    className="riso-pill tap-control bg-riso-butter px-5 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral disabled:opacity-45"
                  >
                    提交核对规范词
                  </button>
                </div>
              </div>

              {phraseRevealed ? (
                <div className="space-y-2.5 rounded-control border border-mark/40 bg-surface-2/70 p-4 text-xs">
                  {phraseEval ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-2xs font-bold",
                          phraseEval.ratio >= 0.6
                            ? "bg-positive/15 text-positive"
                            : phraseEval.ratio > 0
                              ? "bg-warning/15 text-warning"
                              : "bg-negative/15 text-negative",
                        )}
                      >
                        核心采分词命中 {phraseEval.matchedTokens.length} /{" "}
                        {phraseEval.totalTokens}
                      </span>
                      {phraseEval.missingTokens.length > 0 ? (
                        <span className="text-2xs text-muted">
                          可补充实词：
                          <strong className="text-mark">
                            {phraseEval.missingTokens.join(" · ")}
                          </strong>
                        </span>
                      ) : (
                        <span className="text-2xs font-semibold text-positive">
                          核心实词精准命中！
                        </span>
                      )}
                    </div>
                  ) : null}
                  <p className="font-bold text-mark">
                    标准规范表达（
                    {activePhrase.formal.replace(/\s+/gu, "").length} 字）：
                  </p>
                  <p className="rounded-control border border-line bg-surface p-3 text-sm font-semibold text-ink">
                    {activePhrase.formal}
                  </p>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setPhraseIdx((i) => (i + 1) % filteredPhrases.length);
                        setPhraseInput("");
                        setPhraseRevealed(false);
                      }}
                      className="riso-pill tap-control bg-riso-mint px-4 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-butter"
                    >
                      下一组 →
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-2xs">
                  <span className="rounded-full bg-riso-butter px-2.5 py-0.5 font-bold text-riso-ink">
                    {activeCmp.tag}
                  </span>
                  <span className="text-subtle">{activeCmp.source}</span>
                  <span className="num font-mono font-semibold text-mark">
                    原文 {rawCmpChars} 字 → 目标 ≤ {activeCmp.targetMaxChars} 字
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCmpIdx(
                        (i) =>
                          (i - 1 + SHENLUN_COMPRESSION_DRILLS.length) %
                          SHENLUN_COMPRESSION_DRILLS.length,
                      );
                      setCmpInput("");
                      setCmpRevealed(false);
                    }}
                    className="riso-tool tap-compact px-2.5 py-1 text-xs text-muted hover:text-ink"
                  >
                    上一题
                  </button>
                  <span className="num font-mono text-xs text-subtle">
                    {(cmpIdx % SHENLUN_COMPRESSION_DRILLS.length) + 1} /{" "}
                    {SHENLUN_COMPRESSION_DRILLS.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCmpIdx((i) => (i + 1) % SHENLUN_COMPRESSION_DRILLS.length);
                      setCmpInput("");
                      setCmpRevealed(false);
                    }}
                    className="riso-tool tap-compact px-2.5 py-1 text-xs text-muted hover:text-ink"
                  >
                    下一题
                  </button>
                </div>
              </div>

              <div className="rounded-control border border-line bg-surface-2/60 p-4 text-sm leading-7 text-ink">
                {activeCmp.rawMaterial}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-ink">
                    请用「前置提炼词 + 规范动宾短句」极限压缩：
                  </span>
                  <span
                    className={cn(
                      "num font-mono font-bold",
                      cmpChars > activeCmp.targetMaxChars
                        ? "text-negative"
                        : cmpChars > 0
                          ? "text-positive"
                          : "text-subtle",
                    )}
                  >
                    {cmpChars} / {activeCmp.targetMaxChars} 字
                    {cmpChars > 0
                      ? `（压缩率 ${Math.max(0, Math.round((1 - cmpChars / rawCmpChars) * 100))}%）`
                      : ""}
                  </span>
                </div>
                <textarea
                  value={cmpInput}
                  onChange={(e) => setCmpInput(e.target.value)}
                  rows={3}
                  placeholder="动手删掉故事细节与数字罗列，保留核心动宾原词并加前置词（至少写 8 字）……"
                  className="w-full rounded-control border border-line bg-surface p-3 text-sm leading-6 text-ink placeholder:text-subtle"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={cmpChars < 8 || cmpRevealed}
                    onClick={() => {
                      setCmpRevealed(true);
                      markDone(activeCmp.id);
                      const ev = evaluatePhraseRecall(
                        cmpInput,
                        activeCmp.modelCompressed,
                      );
                      const withinLimit = cmpChars <= activeCmp.targetMaxChars ? 1 : 0;
                      recordRun({
                        skillKind: "compress",
                        totalCount: ev.totalTokens + 1,
                        correctCount: ev.matchedTokens.length + withinLimit,
                        payload: {
                          tab: "compress-paragraph",
                          id: activeCmp.id,
                          chars: cmpChars,
                          withinLimit: Boolean(withinLimit),
                        },
                      });
                    }}
                    className="riso-pill tap-control bg-riso-butter px-5 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral disabled:opacity-45"
                  >
                    提交核对高密示范稿
                  </button>
                </div>
              </div>

              {cmpRevealed ? (
                <div className="space-y-2.5 rounded-control border border-mark/40 bg-surface-2/70 p-4 text-xs">
                  {cmpEval ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-2xs font-bold",
                          cmpChars <= activeCmp.targetMaxChars
                            ? "bg-positive/15 text-positive"
                            : "bg-negative/15 text-negative",
                        )}
                      >
                        {cmpChars <= activeCmp.targetMaxChars
                          ? `字数达标 (${cmpChars} ≤ ${activeCmp.targetMaxChars} 字) ✓`
                          : `超出目标 ${cmpChars - activeCmp.targetMaxChars} 字`}
                      </span>
                      <span className="rounded-full bg-surface px-2.5 py-0.5 text-2xs font-semibold text-ink">
                        核心词命中 {cmpEval.matchedTokens.length} /{" "}
                        {cmpEval.totalTokens}
                      </span>
                    </div>
                  ) : null}
                  <p className="font-bold text-mark">
                    高分示范（
                    {activeCmp.modelCompressed.replace(/\s+/gu, "").length} 字）：
                  </p>
                  <p className="rounded-control border border-line bg-surface p-3 text-sm font-medium text-ink">
                    {activeCmp.modelCompressed}
                  </p>
                  <ul className="list-disc space-y-1 pl-4 text-muted">
                    {activeCmp.keyTransformations.map((k) => (
                      <li key={k}>{k}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          )}
        </article>
      ) : null}

      {/* 模式 4：病文找茬 + 动手升格改写 */}
      {tab === "bad-essay" ? (
        <article className="riso-sheet space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <div>
              <div className="flex items-center gap-2 text-2xs">
                <span className="rounded-full bg-riso-coral/35 px-2.5 py-0.5 font-bold text-riso-ink">
                  {activeBad.sourceRef}
                </span>
                <span className="text-subtle">{activeBad.essayTopic}</span>
                {doneSet.has(activeBad.id) ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-positive">
                    <CheckCircle2 className="size-3" />
                    已诊改
                  </span>
                ) : null}
              </div>
              <h2 className="mt-1 font-display text-base font-bold text-ink">
                {activeBad.title}
              </h2>
            </div>
            <div className="flex items-center gap-1.5">
              {BAILU_DIAGNOSTIC_BAD_ESSAYS.map((b, i) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    setBadIdx(i);
                    setPickedFlaws([]);
                    setBadRevealed(false);
                    setBadRewrite("");
                    setBadRewriteCompared(false);
                  }}
                  className={cn(
                    "num rounded-full border px-2.5 py-1 text-2xs font-semibold",
                    badIdx === i
                      ? "border-line-strong bg-riso-butter text-riso-ink"
                      : "border-line bg-surface text-muted hover:text-ink",
                  )}
                >
                  病文 0{i + 1}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-control border border-negative/30 bg-negative/5 p-4 text-sm leading-7 text-ink">
            <p className="mb-1.5 text-2xs font-bold text-negative">
              考生习作原文（第一步：先找出真正会导致掉档的硬伤）：
            </p>
            {activeBad.flawedExcerpt}
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold text-ink">
              勾选你诊断出的真实病根（可多选，注意避开伪装成建议的干扰项）：
            </p>
            <div className="space-y-1.5">
              {activeBad.flawOptions.map((opt) => {
                const checked = pickedFlaws.includes(opt.id);
                return (
                  <label
                    key={opt.id}
                    className={cn(
                      "flex cursor-pointer items-start gap-2.5 rounded-control border p-3 text-xs transition-colors",
                      badRevealed
                        ? opt.isTrueFlaw
                          ? "border-positive/50 bg-positive/10"
                          : checked
                            ? "border-negative/50 bg-negative/10"
                            : "border-line bg-surface"
                        : checked
                          ? "border-line-strong bg-riso-butter/35"
                          : "border-line bg-surface hover:bg-surface-2/60",
                    )}
                  >
                    <input
                      type="checkbox"
                      disabled={badRevealed}
                      checked={checked}
                      onChange={() =>
                        setPickedFlaws((prev) =>
                          prev.includes(opt.id)
                            ? prev.filter((x) => x !== opt.id)
                            : [...prev, opt.id],
                        )
                      }
                      className="mt-0.5 shrink-0"
                    />
                    <div className="space-y-1">
                      <span className="font-semibold text-ink">{opt.label}</span>
                      {badRevealed ? (
                        <p className="text-2xs leading-5 text-muted">
                          {opt.isTrueFlaw ? "✅ 真实病根：" : "ℹ️ 干扰项："}
                          {opt.explanation}
                        </p>
                      ) : null}
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {!badRevealed ? (
            <div className="flex justify-end">
              <button
                type="button"
                disabled={pickedFlaws.length === 0}
                onClick={() => {
                  setBadRevealed(true);
                  const totalOpts = activeBad.flawOptions.length;
                  const correctOpts = activeBad.flawOptions.filter(
                    (o) => o.isTrueFlaw === pickedFlaws.includes(o.id),
                  ).length;
                  recordRun({
                    skillKind: "grouping",
                    totalCount: totalOpts,
                    correctCount: correctOpts,
                    payload: {
                      tab: "bad-essay",
                      id: activeBad.id,
                      correctOpts,
                    },
                  });
                }}
                className="riso-pill tap-control bg-riso-butter px-5 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral disabled:opacity-45"
              >
                <Sparkles className="mr-1 inline size-3.5" aria-hidden />
                提交病根诊断并进入动手升格
              </button>
            </div>
          ) : (
            <div className="space-y-4 border-t border-line pt-4">
              <p className="flex items-start gap-1.5 rounded-control border border-line bg-surface px-3 py-2 text-2xs font-medium text-mark">
                <AlertTriangle
                  className="mt-0.5 size-3.5 shrink-0"
                  aria-hidden
                />
                <span>{activeBad.takeaway}</span>
              </p>

              {/* 第二步：动手升格改写 */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-ink">
                    第二步：动手将上面病段改写为 100–200 字一类文段落（先改写再看示范）：
                  </span>
                  <span className="num font-mono text-subtle">
                    当前 {badRewriteChars} 字
                  </span>
                </div>
                <textarea
                  value={badRewrite}
                  onChange={(e) => setBadRewrite(e.target.value)}
                  rows={5}
                  placeholder="照着上面诊断出的病根重写这段（如：先亮分论点/紧扣双主题/用道理+压缩案例替代空对策）……"
                  className="w-full rounded-control border border-line bg-surface p-3 text-sm leading-6 text-ink placeholder:text-subtle"
                />
                {badRewriteHasCliche ? (
                  <p className="text-2xs font-bold text-negative">
                    ⚠️ 你的改写里含有八股套壳（以…为笔/绘就画卷/雄关漫道），建议换回克制实词！
                  </p>
                ) : null}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={badRewriteChars < 30}
                    onClick={() => {
                      setBadRewriteCompared(true);
                      markDone(activeBad.id);
                    }}
                    className="riso-pill tap-control bg-riso-mint px-5 py-2 text-xs font-bold text-riso-ink hover:bg-riso-butter disabled:opacity-45"
                  >
                    提交升格改写并对标一类文示范（至少 30 字）
                  </button>
                </div>
              </div>

              {badRewriteCompared ? (
                <div className="grid gap-3 md:grid-cols-2 text-xs">
                  <div className="space-y-1.5 rounded-control border border-line bg-surface p-4">
                    <p className="font-bold text-accent">
                      你的升格改写（{badRewriteChars} 字）：
                    </p>
                    <p className="leading-7 text-ink">{badRewrite}</p>
                  </div>
                  <div className="space-y-1.5 rounded-control border border-positive/40 bg-positive/8 p-4">
                    <p className="font-bold text-positive">一类文升格示范：</p>
                    <p className="leading-7 text-ink">
                      {activeBad.upgradedRewrite}
                    </p>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </article>
      ) : null}
    </ShenlunPage>
  );
}

export { isShenlunShortReviewTitle };
