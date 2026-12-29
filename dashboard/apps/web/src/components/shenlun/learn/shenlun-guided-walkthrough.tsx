"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Eye,
  Highlighter,
  MapPin,
  PanelLeftOpen,
  PenLine,
  Plus,
  RotateCcw,
  SkipForward,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { ShenlunInputMedium } from "@kg/db";
import type { ShenlunGuidedExampleConfig } from "@kg/tutorial/shenlun-curriculum";
import { GongwenGridSpecimenCard } from "@/components/shenlun/gongwen-grid-specimen-card";
import { ShenlunGuidedSpecializedDrills } from "@/components/shenlun/learn/shenlun-guided-specialized-drills";
import {
  AUDIT_ROLE_STYLE,
  GuidedMaterialPane,
} from "@/components/shenlun/learn/shenlun-guided-material-pane";
import type {
  GuidedExampleData,
  SmallGuidedExampleData,
} from "@/components/shenlun/learn/shenlun-guided-types";
import {
  WritingEditor,
  layoutShenlunText,
  type WritingEditorHandle,
} from "@/components/shenlun/workspace/writing-editor";
import {
  matchUserHighlightsToModel,
  type HighlightMatchResult,
  type UserMaterialHighlight,
} from "@/lib/shenlun-highlight-match";
import {
  extractPointMatchDetails,
  runShenlunEssayChecks,
  runShenlunSmallChecks,
} from "@/lib/shenlun-small-checks";
import { hasEssayCliche } from "@/lib/shenlun-cliche-rules";
import {
  decodeGuidedDraftPayload,
  encodeGuidedDraftPayload,
  evaluateGuidedBlindGate,
  evaluateGuidedPassGate,
  getLocalDateKey,
} from "@/lib/shenlun-guided-pass";
import { analyzeEssayDraftYuanDong } from "@/lib/shenlun-yuandong-engine";
import {
  buildShenlunAiGradingPrompt,
  type ShenlunAiPromptStyle,
} from "@/lib/shenlun2-prompt";
import {
  parseShenlunAiFeedback,
  type ParsedShenlunAiFeedback,
} from "@/lib/shenlun2-ai-parser";
import type { ShenlunUnifiedQuestionProjection } from "@/lib/shenlun2-types";
import { scrollIntoViewSafe } from "@/lib/motion";
import { cn } from "@/lib/cn";

type NarrowViewMode = "stacked" | "steps" | "material";

const FORM_ZH: Record<string, string> = {
  "one-paragraph": "一段话（不分条、不加序号）",
  bullets: "分条列点（前置提炼词）",
  "official-doc": "公文/应用文规范排版",
  free: "自然段落成文",
};

const TRAP_ZH: Record<string, string> = {
  background: "背景铺垫（非采分要素）",
  process: "过程/细节干扰（需砍掉）",
  "out-of-scope": "超范围/无关段落",
  duplicate: "重复表述（与已有采分点重合）",
};

function formatPointCountRange(range: readonly [number, number]): string {
  const [min, max] = range;
  return min === max ? `${min}` : `${min}–${max}`;
}

function formatAuditChipPreview(text: string): string {
  const cleaned = text.trim().replace(/^[，。、；：！？\s]+|[，。、；：！？\s]+$/gu, "");
  const display = cleaned || text.trim();
  return display.length > 18 ? `${display.slice(0, 18)}…` : display;
}

function scrollToDomId(id: string): void {
  const el = document.getElementById(id);
  if (el) scrollIntoViewSafe(el, { block: "center" });
}

/**
 * 渲染考生自写草稿中命中参考采分点关键词的高亮视图（Layer 2 同屏对照）
 */
function HighlightedDraftPreview({
  text,
  points,
}: {
  text: string;
  points: SmallGuidedExampleData["points"];
}) {
  const spans = useMemo(() => {
    const raw: Array<{ start: number; end: number }> = [];
    for (const pt of points) {
      const detail = extractPointMatchDetails(
        text,
        pt.pointId,
        pt.label,
        pt.materialEvidence.map((e) => e.quote),
      );
      for (const sp of detail.spans) {
        raw.push({ start: sp.start, end: sp.end });
      }
    }
    raw.sort((a, b) => a.start - b.start || b.end - a.end);
    const merged: Array<{ start: number; end: number }> = [];
    for (const sp of raw) {
      const last = merged[merged.length - 1];
      if (!last || sp.start > last.end) {
        merged.push({ ...sp });
      } else if (sp.end > last.end) {
        last.end = sp.end;
      }
    }
    return merged;
  }, [points, text]);

  if (!text.trim()) return null;

  const nodes: React.ReactNode[] = [];
  let cursor = 0;
  for (let i = 0; i < spans.length; i += 1) {
    const sp = spans[i]!;
    if (sp.start > cursor) nodes.push(text.slice(cursor, sp.start));
    nodes.push(
      <mark
        key={i}
        className="rounded-sm border-b-2 border-positive bg-positive/18 px-0.5 text-ink"
      >
        {text.slice(sp.start, sp.end)}
      </mark>,
    );
    cursor = sp.end;
  }
  if (cursor < text.length) nodes.push(text.slice(cursor));

  return (
    <div className="space-y-1.5 rounded-control border border-line bg-surface p-3 text-xs">
      <p className="text-2xs font-bold text-ink">
        你的成稿关键词命中透视（绿色底纹 = 命中参考采分词根，仅供参考请结合语义自查）
      </p>
      <p className="shenlun-scaled-sm whitespace-pre-line text-ink">{nodes}</p>
    </div>
  );
}

/**
 * Layer 3：外部 AI 零成本闭环精批卡（一键复制完整题干+材料+采分表 Prompt + 粘贴 JSON 即时解析）
 */
function GuidedExternalAiLoop({
  unifiedQuestion,
  answerText,
  inputMedium,
  charCount,
  gridCells,
  outlineSummary,
}: {
  unifiedQuestion: ShenlunUnifiedQuestionProjection;
  answerText: string;
  inputMedium: ShenlunInputMedium;
  charCount: number;
  gridCells: number;
  outlineSummary?: string | null;
}) {
  const [copiedStyle, setCopiedStyle] = useState<ShenlunAiPromptStyle | null>(
    null,
  );
  const [fallbackModal, setFallbackModal] = useState<string | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [rawAiText, setRawAiText] = useState("");

  const parsed: ParsedShenlunAiFeedback | null = useMemo(() => {
    if (rawAiText.trim().length < 12) return null;
    return parseShenlunAiFeedback({
      rawText: rawAiText.trim(),
      question: unifiedQuestion,
    });
  }, [rawAiText, unifiedQuestion]);

  const handleCopyPrompt = (style: ShenlunAiPromptStyle) => {
    const prompt = buildShenlunAiGradingPrompt({
      question: unifiedQuestion,
      answerText,
      inputMedium,
      charCount,
      gridCells,
      style,
      outlineSummary,
    });
    if (!navigator.clipboard) {
      setFallbackModal(prompt);
      return;
    }
    void navigator.clipboard
      .writeText(prompt)
      .then(() => {
        setCopiedStyle(style);
        window.setTimeout(() => setCopiedStyle(null), 2000);
      })
      .catch(() => setFallbackModal(prompt));
  };

  return (
    <div
      data-guided-ai-loop
      className="space-y-2.5 rounded-control border-2 border-line-strong bg-surface p-3.5 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <p className="font-mono text-[11px] font-bold uppercase tracking-wide text-mark">
            第 3 层反馈 · 外部 AI 零成本精批
          </p>
          <p className="text-2xs text-muted">
            一键打包题干+给定资料+采分表+你的成稿，发给任意外部 AI 精批后粘贴回看解析
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleCopyPrompt("standard")}
            className="riso-pill tap-compact inline-flex items-center gap-1 bg-riso-butter px-2.5 py-1 text-2xs font-bold text-riso-ink hover:bg-riso-coral"
          >
            {copiedStyle === "standard" ? (
              <Check className="size-3" />
            ) : (
              <Copy className="size-3" />
            )}
            {copiedStyle === "standard" ? "已复制精批 Prompt" : "复制 AI 精批"}
          </button>
          <button
            type="button"
            onClick={() => handleCopyPrompt("upgrade")}
            className="riso-pill tap-compact inline-flex items-center gap-1 bg-surface px-2.5 py-1 text-2xs font-semibold text-ink hover:bg-surface-2"
          >
            {copiedStyle === "upgrade" ? (
              <Check className="size-3 text-positive" />
            ) : (
              <Sparkles className="size-3" />
            )}
            {copiedStyle === "upgrade" ? "已复制升格 Prompt" : "复制升格改写"}
          </button>
          <button
            type="button"
            onClick={() => setPasteOpen((v) => !v)}
            className="riso-tool tap-compact inline-flex items-center gap-1 px-2.5 py-1 text-2xs font-semibold text-ink hover:bg-surface-2"
          >
            <ClipboardPaste className="size-3" />
            {pasteOpen ? "收起粘贴框" : "粘贴 AI 反馈"}
          </button>
        </div>
      </div>

      {pasteOpen ? (
        <div className="space-y-2 rounded-control border border-line bg-surface-2/60 p-3">
          <textarea
            rows={4}
            value={rawAiText}
            onChange={(e) => setRawAiText(e.target.value)}
            placeholder="粘贴外部 AI 给你的全文反馈（包含 shenlun-grading-json 代码块即可自动解析估分、档位与逐条得失）…"
            className="w-full rounded-control border border-line-strong bg-surface p-2 text-xs leading-6 text-ink"
          />
          {parsed ? (
            <div className="space-y-2 rounded-control border border-line bg-surface p-2.5 text-2xs">
              <div className="flex flex-wrap items-center gap-2">
                {parsed.estimatedScore !== null ? (
                  <span className="num rounded bg-riso-butter px-2 py-0.5 font-mono font-bold text-riso-ink">
                    AI 估分 {parsed.estimatedScore}
                    {unifiedQuestion.maxScore
                      ? `/${unifiedQuestion.maxScore}`
                      : ""}
                  </span>
                ) : null}
                {parsed.tier ? (
                  <span className="rounded border border-line bg-surface-2 px-2 py-0.5 font-semibold text-ink">
                    {parsed.tier}
                  </span>
                ) : null}
                {parsed.parseWarning ? (
                  <span className="text-warning">{parsed.parseWarning}</span>
                ) : null}
              </div>
              {parsed.summary ? (
                <p className="font-medium leading-5 text-ink">
                  {parsed.summary}
                </p>
              ) : null}
              {parsed.topActions.length > 0 ? (
                <ul className="list-disc space-y-0.5 pl-4 text-muted">
                  {parsed.topActions.map((act, i) => (
                    <li key={i}>{act}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {fallbackModal !== null ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            aria-hidden
            onClick={() => setFallbackModal(null)}
            className="absolute inset-0 bg-scrim"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="手动复制 AI 精批 Prompt"
            className="riso-card relative z-10 flex max-h-[85dvh] w-full max-w-2xl flex-col gap-3 bg-surface p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-display text-sm font-bold text-ink">
                手动复制 AI 精批 Prompt
              </h4>
              <button
                type="button"
                aria-label="关闭弹窗"
                onClick={() => setFallbackModal(null)}
                className="rounded-control p-1 text-subtle hover:text-ink"
              >
                <X className="size-4" />
              </button>
            </div>
            <textarea
              readOnly
              rows={12}
              value={fallbackModal}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full rounded-control border border-line-strong bg-surface-2 p-2.5 text-xs leading-5 text-ink"
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function ShenlunGuidedWalkthrough({
  courseKey,
  lessonSlug,
  config,
  data,
  unifiedQuestion = null,
  initialDraft,
  initialCompleted,
  practicedBankCount = 0,
  onBlindAbandoned,
  onCompleted,
  onGoToBank,
}: {
  courseKey: string;
  lessonSlug: string;
  config: ShenlunGuidedExampleConfig;
  data: GuidedExampleData;
  unifiedQuestion?: ShenlunUnifiedQuestionProjection | null;
  initialDraft: string;
  initialCompleted: boolean;
  practicedBankCount?: number;
  onBlindAbandoned?: () => void;
  onCompleted: () => void;
  onGoToBank: () => void;
}) {
  const initialDecoded = useMemo(
    () => decodeGuidedDraftPayload(initialDraft),
    [initialDraft],
  );
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stepsPaneRef = useRef<HTMLElement | null>(null);
  const editorRef = useRef<WritingEditorHandle | null>(null);
  const lastSavedRef = useRef<string>(
    encodeGuidedDraftPayload(
      initialDecoded.text,
      initialDecoded.checkedPoints,
      initialDecoded.blindAbandonedDate,
    ),
  );

  // 小题 3 步：1=自己审题, 2=纯白原文自由划线找点, 3=25格/纸笔成稿与三层反馈
  // 大作文 2 步：1=审题立意与分论点快核, 2=完整1000字25格/纸笔自由篇幅写稿
  const maxStep = data.kind === "small" ? 3 : 2;
  const [step, setStep] = useState<1 | 2 | 3>(
    initialCompleted ? (maxStep as 2 | 3) : 1,
  );
  const [wideMaterialOpen, setWideMaterialOpen] = useState(true);
  const [narrowView, setNarrowView] = useState<NarrowViewMode>("stacked");
  const [selectedMatId, setSelectedMatId] = useState("all");
  const [activeChunkIdx, setActiveChunkIdx] = useState<number | null>(0);
  const [activeCandidateId, setActiveCandidateId] = useState<string | null>(
    null,
  );
  const [activeEssayAnchorParaId, setActiveEssayAnchorParaId] = useState<
    string | null
  >(null);

  // 小题 Step 1：自审输入与核对状态（零选择题）
  const [auditObjectNote, setAuditObjectNote] = useState("");
  const [auditFlags, setAuditFlags] = useState<string[]>([]);
  const [auditRevealed, setAuditRevealed] = useState(initialCompleted);

  // 小题 Step 2 & 大作文 Step 1：纯白原文自由划线
  const [userHighlights, setUserHighlights] = useState<UserMaterialHighlight[]>(
    [],
  );
  const [highlightGraded, setHighlightGraded] = useState(false);

  // 大作文 Step 1：立意与 3 条分论点自写
  const [essayTitle, setEssayTitle] = useState("");
  const [essayThesis, setEssayThesis] = useState("");
  const [essayPts, setEssayPts] = useState<[string, string, string]>([
    "",
    "",
    "",
  ]);
  const [essayOutlineRevealed, setEssayOutlineRevealed] = useState(false);

  // 写稿与三层反馈状态
  const [inputMedium, setInputMedium] =
    useState<ShenlunInputMedium>("keyboard");
  const [draftText, setDraftText] = useState(initialDecoded.text);
  const [checkedPoints, setCheckedPoints] = useState<string[]>(
    initialDecoded.checkedPoints,
  );
  const [blindAbandonedDate, setBlindAbandonedDate] = useState<string | null>(
    initialDecoded.blindAbandonedDate,
  );
  const [firstAttemptBlocked, setFirstAttemptBlocked] = useState(false);
  const [compareOpen, setCompareOpen] = useState(
    initialCompleted || initialDecoded.blindAbandonedDate !== null,
  );
  const [completed, setCompleted] = useState(initialCompleted);
  const [refIdx, setRefIdx] = useState(0);
  const [saveState, setSaveState] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [archiving, setArchiving] = useState(false);
  const [archivedToBank, setArchivedToBank] = useState(false);
  const [submittedPaperChars, setSubmittedPaperChars] = useState<number>(0);
  const [autoArchiveOnPass, setAutoArchiveOnPass] = useState(false);

  const [prevSlug, setPrevSlug] = useState(lessonSlug);
  if (prevSlug !== lessonSlug) {
    setPrevSlug(lessonSlug);
    const nextMax = data.kind === "small" ? 3 : 2;
    setStep(initialCompleted ? (nextMax as 2 | 3) : 1);
    setSelectedMatId("all");
    setActiveChunkIdx(0);
    setActiveCandidateId(null);
    setActiveEssayAnchorParaId(null);
    setAuditObjectNote("");
    setAuditFlags([]);
    setAuditRevealed(initialCompleted);
    setUserHighlights([]);
    setHighlightGraded(false);
    setEssayTitle("");
    setEssayThesis("");
    setEssayPts(["", "", ""]);
    setEssayOutlineRevealed(false);
    setDraftText(initialDecoded.text);
    setCheckedPoints(initialDecoded.checkedPoints);
    setBlindAbandonedDate(initialDecoded.blindAbandonedDate);
    setFirstAttemptBlocked(false);
    setCompareOpen(
      initialCompleted || initialDecoded.blindAbandonedDate !== null,
    );
    setCompleted(initialCompleted);
    setArchivedToBank(false);
    setSubmittedPaperChars(0);
    setSaveState("idle");
  }

  useEffect(() => {
    lastSavedRef.current = encodeGuidedDraftPayload(
      initialDecoded.text,
      initialDecoded.checkedPoints,
      initialDecoded.blindAbandonedDate,
    );
  }, [
    initialDecoded.blindAbandonedDate,
    initialDecoded.checkedPoints,
    initialDecoded.text,
    lessonSlug,
  ]);

  const targetMax = config.writeTargetChars;
  const minPassChars =
    config.minPassChars ?? Math.max(40, Math.round(targetMax * 0.45));
  const charCount = draftText.replace(/\s+/gu, "").length;
  const gridCells = useMemo(
    () => layoutShenlunText(draftText, targetMax).physicalCellCount,
    [draftText, targetMax],
  );
  const effectiveSmallMax =
    data.kind === "small" ? (data.wordLimit?.max ?? targetMax) : null;
  const smallGridRedLine =
    effectiveSmallMax && effectiveSmallMax > 0
      ? Math.ceil(effectiveSmallMax * 1.05)
      : null;
  const isSmallOverRedLine =
    data.kind === "small" &&
    inputMedium === "keyboard" &&
    smallGridRedLine !== null &&
    gridCells > smallGridRedLine;
  const effectiveSubmittedChars =
    inputMedium === "paper"
      ? Math.max(submittedPaperChars, charCount)
      : charCount;
  const totalCheckItems =
    data.kind === "small" ? data.points.length : data.drill.checks.length;
  const passGate = useMemo(
    () =>
      evaluateGuidedPassGate({
        kind: data.kind,
        inputMedium,
        draftText,
        effectiveSubmittedChars,
        minPassChars,
        isSmallOverRedLine,
        checkedCount: checkedPoints.length,
        totalCheckItems,
        points:
          data.kind === "small"
            ? data.points.map((pt) => ({
                label: pt.label,
                anchorQuotes: pt.materialEvidence.map((e) => e.quote),
              }))
            : undefined,
        coverageContext:
          data.kind === "small"
            ? { questionType: data.questionType, prompt: data.prompt }
            : undefined,
        essayKeywords:
          data.kind === "essay"
            ? [
                data.drill.keywords.a,
                data.drill.keywords.b,
                data.drill.keywords.c,
              ].filter((k): k is string => Boolean(k))
            : undefined,
      }),
    [
      checkedPoints.length,
      data,
      draftText,
      effectiveSubmittedChars,
      inputMedium,
      isSmallOverRedLine,
      minPassChars,
      totalCheckItems,
    ],
  );
  const blindGate = useMemo(
    () =>
      evaluateGuidedBlindGate({
        passGate,
        blindAbandonedDate,
        practicedBankCount,
      }),
    [blindAbandonedDate, passGate, practicedBankCount],
  );
  const meetsCharFloor = passGate.meetsCharFloor;
  const hasSelfChecked = passGate.meetsSelfCheck;
  const canConfirmPass = passGate.canPass && blindGate.canMarkMastered;
  const hasSmallAuditInput =
    auditObjectNote.trim().length >= 3 || auditFlags.length > 0;

  const guidedMaterialCorpus = useMemo(
    () =>
      data.materials
        .flatMap((m) => m.paragraphs.map((p) => p.text))
        .join("\n"),
    [data.materials],
  );

  const gradedResult: HighlightMatchResult | null = useMemo(() => {
    if (data.kind !== "small" || !highlightGraded) return null;
    return matchUserHighlightsToModel(
      userHighlights,
      data.materials,
      data.model.candidates,
    );
  }, [data, highlightGraded, userHighlights]);

  const liveChecks = useMemo(() => {
    if (charCount < 12) return [];
    if (data.kind === "small") {
      return runShenlunSmallChecks({
        answerText: draftText,
        gridCells,
        wordLimitMax: data.wordLimit?.max ?? targetMax,
        questionType: data.questionType,
        isShortReview: data.isShortReview,
        prompt: data.prompt,
        requirements: data.requirements,
        checks: data.model.checks,
        materialCorpus: guidedMaterialCorpus,
      });
    }
    return runShenlunEssayChecks({
      answerText: draftText,
      gridCells,
      province: data.drill.province,
      paperId: data.paperId,
      wordLimitMin: data.wordLimit?.min ?? Math.round(targetMax * 0.85),
      wordLimitMax: data.wordLimit?.max ?? targetMax,
      wordLimitLabel: data.wordLimit?.label ?? `${targetMax}字`,
      keywords: data.drill.keywords,
      scope: config.essayFocusSection ?? "full",
      minPassChars,
    });
  }, [charCount, config.essayFocusSection, data, draftText, gridCells, guidedMaterialCorpus, minPassChars, targetMax]);

  const essayDiagnosis = useMemo(() => {
    if (data.kind !== "essay" || charCount < 40) return null;
    const kws = [
      data.drill.keywords.a,
      data.drill.keywords.b,
      data.drill.keywords.c,
    ].filter((k): k is string => Boolean(k));
    return analyzeEssayDraftYuanDong({
      answerText: draftText,
      gridCells,
      wordLimit: data.wordLimit,
      keywords: kws,
      genre: data.drill.genre,
      province: data.drill.province,
      paperId: data.paperId,
      scope: config.essayFocusSection ?? "full",
      minPassChars,
    });
  }, [charCount, config.essayFocusSection, data, draftText, gridCells, minPassChars]);

  const essayOutlineLiveCheck = useMemo(() => {
    if (data.kind !== "essay") return null;
    const reqKeywords = [
      data.drill.keywords.a,
      data.drill.keywords.b,
      data.drill.keywords.c,
    ].filter((k): k is string => Boolean(k && k.trim().length > 0));
    const head = `${essayTitle} ${essayThesis}`;
    const covered = reqKeywords.filter(
      (kw) => head.includes(kw) || (kw.length >= 4 && head.includes(kw.slice(0, 2))),
    );
    const missing = reqKeywords.filter((kw) => !covered.includes(kw));
    const full = `${essayTitle} ${essayThesis} ${essayPts.join(" ")}`;
    return {
      covered,
      missing,
      allCovered: reqKeywords.length > 0 && missing.length === 0,
      hasCliche: hasEssayCliche(full),
      filledPts: essayPts.filter((p) => p.trim().length >= 4).length,
      hasInput:
        essayTitle.trim().length >= 3 ||
        essayThesis.trim().length >= 6 ||
        essayPts.some((p) => p.trim().length >= 4),
    };
  }, [data, essayPts, essayThesis, essayTitle]);

  const persistDraft = useCallback(
    (
      textVal: string,
      checkedVal: readonly string[] = checkedPoints,
      abandonedVal: string | null = blindAbandonedDate,
    ) => {
      const encoded = encodeGuidedDraftPayload(
        textVal,
        checkedVal,
        abandonedVal,
      );
      lastSavedRef.current = encoded;
      setSaveState("saving");
      void fetch("/api/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "draft",
          courseKey,
          questionId: `guided:${lessonSlug}`,
          lessonId: lessonSlug,
          payload: encoded,
        }),
      })
        .then((res) => setSaveState(res.ok ? "saved" : "error"))
        .catch(() => setSaveState("error"));
    },
    [blindAbandonedDate, checkedPoints, courseKey, lessonSlug],
  );

  useEffect(() => {
    const encoded = encodeGuidedDraftPayload(
      draftText,
      checkedPoints,
      blindAbandonedDate,
    );
    if (encoded === lastSavedRef.current) return;
    if (
      draftText.replace(/\s+/gu, "").length === 0 &&
      checkedPoints.length === 0 &&
      !blindAbandonedDate
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      persistDraft(draftText, checkedPoints, blindAbandonedDate);
    }, 800);
    return () => window.clearTimeout(timer);
  }, [blindAbandonedDate, checkedPoints, draftText, persistDraft]);

  const handleAddHighlight = useCallback(
    (h: Omit<UserMaterialHighlight, "id">) => {
      setUserHighlights((prev) => {
        const dup = prev.some(
          (x) =>
            x.materialId === h.materialId &&
            x.paragraphId === h.paragraphId &&
            Math.abs(x.start - h.start) <= 2 &&
            Math.abs(x.end - h.end) <= 2,
        );
        if (dup) return prev;
        return [
          ...prev,
          {
            ...h,
            id: `hl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          },
        ];
      });
    },
    [],
  );

  const handleRemoveHighlight = useCallback((id: string) => {
    setUserHighlights((prev) => prev.filter((x) => x.id !== id));
  }, []);

  const ensureMaterialVisible = useCallback(
    (materialId?: string): boolean => {
      const isWide = (containerRef.current?.clientWidth ?? 1024) >= 800;
      let needsWait = false;
      if (isWide && !wideMaterialOpen) {
        setWideMaterialOpen(true);
        needsWait = true;
      } else if (!isWide && narrowView === "steps") {
        setNarrowView("stacked");
        needsWait = true;
      }
      if (materialId && selectedMatId !== "all" && selectedMatId !== materialId) {
        setSelectedMatId("all");
        needsWait = true;
      }
      return needsWait;
    },
    [narrowView, selectedMatId, wideMaterialOpen],
  );

  const locateCandidate = useCallback(
    (cid: string, materialId?: string) => {
      setActiveCandidateId(cid);
      const needsWait = ensureMaterialVisible(materialId);
      if (needsWait) {
        window.requestAnimationFrame(() => scrollToDomId(`guided-cand-${cid}`));
      } else {
        scrollToDomId(`guided-cand-${cid}`);
      }
    },
    [ensureMaterialVisible],
  );

  const locateParagraph = useCallback(
    (paragraphId: string, materialId?: string) => {
      setActiveEssayAnchorParaId(paragraphId);
      const needsWait = ensureMaterialVisible(materialId);
      if (needsWait) {
        window.requestAnimationFrame(() =>
          scrollToDomId(`guided-essay-anchor-${paragraphId}`),
        );
      } else {
        scrollToDomId(`guided-essay-anchor-${paragraphId}`);
      }
    },
    [ensureMaterialVisible],
  );

  const handleSubmitGuided = (paperEstimatedChars?: number) => {
    if (inputMedium === "paper" && typeof paperEstimatedChars === "number") {
      setSubmittedPaperChars(Math.max(0, Math.round(paperEstimatedChars)));
    }
    persistDraft(draftText, checkedPoints, blindAbandonedDate);
    // 方案 A 防剧透门禁：首答未命中核心要点或疑似水字时，不解锁参考答案并提示先回看材料补写
    if (!completed && !compareOpen && !blindGate.canUnlockReference) {
      setFirstAttemptBlocked(true);
      return;
    }
    setFirstAttemptBlocked(false);
    // 先解锁三层反馈与自检门禁，不跳过自查/控格红线直接标记过关
    setCompareOpen(true);
  };

  const handleAbandonBlindAndReveal = () => {
    const todayKey = getLocalDateKey();
    setBlindAbandonedDate(todayKey);
    setFirstAttemptBlocked(false);
    setCompareOpen(true);
    persistDraft(draftText, checkedPoints, todayKey);
    onBlindAbandoned?.();
  };

  const handleConfirmGuidedPass = () => {
    if (!canConfirmPass) return;
    persistDraft(draftText, checkedPoints);
    void fetch("/api/learning", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "answer",
        courseKey,
        questionId: `guided:${lessonSlug}`,
        lessonId: lessonSlug,
        source: "lesson",
        choice: `guided-done:${effectiveSubmittedChars}chars`,
        correct: true,
      }),
    }).catch(() => {});
    if (autoArchiveOnPass && !archivedToBank && effectiveSubmittedChars >= 20) {
      void handleArchiveToReviewCenter(effectiveSubmittedChars);
    }
    setCompleted(true);
    onCompleted();
  };

  const handleArchiveToReviewCenter = async (overrideChars?: number) => {
    if (archiving) return;
    setArchiving(true);
    try {
      const finalChars = overrideChars ?? Math.max(charCount, submittedPaperChars);
      const res = await fetch("/api/shenlun", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submitAttempt",
          questionKey: data.questionKey,
          paperId: data.paperId,
          mode: "initial",
          inputMedium,
          answerText: draftText,
          charCount: finalChars,
          gridCells: inputMedium === "paper" && charCount === 0 ? finalChars : gridCells,
          elapsedSec: 0,
        }),
      });
      if (res.ok) setArchivedToBank(true);
    } finally {
      setArchiving(false);
    }
  };

  const outlineSummary = useMemo(() => {
    if (data.kind !== "essay") return null;
    const parts: string[] = [];
    if (essayTitle.trim()) parts.push(`标题：${essayTitle.trim()}`);
    if (essayThesis.trim()) parts.push(`总论点：${essayThesis.trim()}`);
    const filled = essayPts.filter((p) => p.trim().length > 0);
    if (filled.length > 0) parts.push(`分论点：${filled.join(" ｜ ")}`);
    return parts.length > 0 ? parts.join("\n") : null;
  }, [data.kind, essayPts, essayThesis, essayTitle]);

  const materialPaneStep: 1 | 2 | 3 | 4 =
    data.kind === "small"
      ? step === 1
        ? 1
        : 4
      : step === 1
        ? essayOutlineRevealed
          ? 2
          : 1
        : 4;

  const freeHighlightMode: "off" | "collecting" | "graded" =
    data.kind === "small"
      ? step === 2
        ? highlightGraded
          ? "graded"
          : "collecting"
        : "off"
      : step === 1 && !essayOutlineRevealed
        ? "collecting"
        : "off";

  const stepTabs =
    data.kind === "small"
      ? ([
          [1, "① 审题定边界"],
          [2, "② 原文划线找点"],
          [3, "③ 成稿与三层反馈"],
        ] as const)
      : ([
          [1, "① 审题与立意提纲"],
          [2, "② 写稿与三层反馈"],
        ] as const);

  const activeReference =
    data.references[refIdx % Math.max(1, data.references.length)];

  const canPassNow = meetsCharFloor && !isSmallOverRedLine;

  return (
    <div
      ref={containerRef}
      data-guided-practice-v5
      className="@container/guided space-y-3"
    >
      {/* 紧凑带练导览栏：题名 + 状态 + 步进条同层收敛 */}
      <section className="riso-sheet space-y-2.5 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="shrink-0 rounded-full border border-line-strong bg-riso-mint px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
              新题带练
            </span>
            <span className="num shrink-0 font-mono text-xs font-semibold text-mark">
              {data.year} {data.provinceDisplay}
            </span>
            <h2 className="min-w-0 truncate font-display text-sm font-bold text-ink sm:text-base">
              {data.title}
            </h2>
            {completed ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-positive/15 px-2 py-0.5 text-2xs font-bold text-positive">
                <CheckCircle2 className="size-3" aria-hidden />
                已过关
              </span>
            ) : null}
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            {!wideMaterialOpen ? (
              <button
                type="button"
                onClick={() => setWideMaterialOpen(true)}
                className="riso-pill tap-compact hidden items-center gap-1 bg-riso-mint px-2.5 py-1 text-xs font-bold text-riso-ink hover:bg-riso-butter @[800px]/guided:inline-flex"
              >
                <PanelLeftOpen className="size-3.5" aria-hidden />
                展开材料
              </button>
            ) : null}
            <Link
              href={`/shenlun/q/${data.paperId}/${data.questionId}?returnTo=${encodeURIComponent(`/shenlun/learn/${lessonSlug}?tab=practice`)}`}
              className="riso-tool tap-compact inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-ink hover:bg-riso-mint hover:text-riso-ink"
            >
              <BookOpen className="size-3" aria-hidden />
              独立考场
            </Link>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-line pt-2.5">
          <div
            role="tablist"
            aria-label="例题带练步骤"
            className={cn(
              "grid w-full gap-1.5 sm:flex sm:w-auto sm:flex-wrap",
              data.kind === "small" ? "grid-cols-1" : "grid-cols-2",
            )}
          >
            {stepTabs.map(([num, label]) => {
              const active = step === num;
              const passed = step > num;
              return (
                <button
                  key={num}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setStep(num);
                    if (narrowView === "material") setNarrowView("stacked");
                  }}
                  className={cn(
                    "tap-compact whitespace-nowrap rounded-control border px-3 py-1.5 text-xs transition-colors",
                    active
                      ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                      : passed
                        ? "border-positive/35 bg-positive/8 font-medium text-ink"
                        : "border-transparent bg-surface-2/70 font-medium text-muted hover:text-ink",
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <p className="min-w-0 flex-1 text-xs leading-5 text-muted @[1050px]/guided:text-right">
            {config.focusNote}
          </p>
        </div>
      </section>

      {/* 双栏主体：桌面端等高视口锁定 + 左右各自独立滚动 */}
      <div
        className={cn(
          "grid items-stretch gap-3.5 @[800px]/guided:h-[calc(100dvh-168px)] @[800px]/guided:min-h-[540px] @[800px]/guided:grid-rows-[minmax(0,1fr)]",
          wideMaterialOpen
            ? "@[800px]/guided:grid-cols-[minmax(0,1.38fr)_minmax(0,1fr)]"
            : "grid-cols-1",
        )}
      >
        <div
          className={cn(
            "min-h-0 min-w-0",
            !wideMaterialOpen && "@[800px]/guided:hidden",
            narrowView === "steps" && "hidden @[800px]/guided:block",
          )}
        >
          <GuidedMaterialPane
            data={data}
            step={materialPaneStep}
            selectedMatId={selectedMatId}
            onSelectMatId={setSelectedMatId}
            activeCandidateId={activeCandidateId}
            activeBucketCandidateIds={new Set()}
            onSelectCandidate={setActiveCandidateId}
            activeChunkIdx={activeChunkIdx}
            onSelectChunkIdx={setActiveChunkIdx}
            activeEssayAnchorParaId={activeEssayAnchorParaId}
            onSelectEssayAnchor={setActiveEssayAnchorParaId}
            step4ShowHints={compareOpen}
            onToggleStep4Hints={() => setCompareOpen((v) => !v)}
            narrowMode={narrowView === "material" ? "material" : "stacked"}
            onToggleNarrowExpand={() =>
              setNarrowView((m) => (m === "material" ? "stacked" : "material"))
            }
            onCloseMaterial={() => {
              const isWide = (containerRef.current?.clientWidth ?? 1024) >= 800;
              if (isWide) setWideMaterialOpen(false);
              else setNarrowView("steps");
            }}
            onJumpToSteps={() => {
              setNarrowView("stacked");
              window.requestAnimationFrame(() => {
                if (stepsPaneRef.current) {
                  scrollIntoViewSafe(stepsPaneRef.current, { block: "start" });
                }
              });
            }}
            suppressPromptChunks={
              data.kind === "small" ? !auditRevealed : !essayOutlineRevealed
            }
            freeHighlightMode={freeHighlightMode}
            userHighlights={userHighlights}
            onAddUserHighlight={handleAddHighlight}
            onRemoveUserHighlight={handleRemoveHighlight}
            gradedResult={gradedResult}
            showSourceMeta={false}
            fillSplitHeight
          />
        </div>

        <section
          ref={stepsPaneRef}
          className={cn(
            "riso-sheet shenlun-pane-scroll min-h-0 min-w-0 space-y-4 p-4 sm:p-5",
            narrowView === "material" && "hidden @[800px]/guided:block",
          )}
        >
          {narrowView === "steps" ? (
            <div className="flex justify-end @[800px]/guided:hidden">
              <button
                type="button"
                onClick={() => setNarrowView("stacked")}
                className="riso-pill tap-compact inline-flex items-center gap-1 bg-riso-mint px-2.5 py-1 text-2xs font-bold text-riso-ink"
              >
                <PanelLeftOpen className="size-3" aria-hidden />
                展开题干与材料原文
              </button>
            </div>
          ) : null}

          {/* ── 小题 Step 1：自己审题定边界（零选择题） ───────────────── */}
          {data.kind === "small" && step === 1 ? (
            <div className="space-y-4">
              <div className="space-y-1">
                <span className="inline-block rounded-full border border-line-strong/30 bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
                  第 1 步 · 先自己审题定边界
                </span>
                <h3 className="font-display text-base font-bold text-ink">
                  看
                  <span className="hidden @[800px]/guided:inline">左侧</span>
                  <span className="@[800px]/guided:hidden">上方</span>
                  全新真题题干，用一句话写清作答对象与特殊硬约束
                </h3>
              </div>

              <div className="space-y-3 rounded-control border border-line bg-surface-2/50 p-3.5 text-xs">
                <label className="block space-y-1">
                  <span className="font-bold text-ink">
                    1. 本题核心作答对象是什么？（自己提炼 1 句话）
                  </span>
                  <input
                    type="text"
                    value={auditObjectNote}
                    onChange={(e) => setAuditObjectNote(e.target.value)}
                    placeholder="例如：概括 M 村发展林下经济的主要做法与成效…"
                    className="w-full rounded-control border border-line-strong bg-surface px-3 py-2 text-xs text-ink placeholder:text-subtle focus:border-accent"
                  />
                </label>

                <div className="space-y-1.5">
                  <p className="font-bold text-ink">
                    2. 勾选本题存在的形式硬开关（可多选或全不选）：
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      "一段话（不分条/无序号）",
                      "先梳理问题、再提对策",
                      "公文格式（需判 5 档）",
                      "免头尾/局部内容",
                      "去编号夹叙夹议（短评）",
                    ].map((flag) => {
                      const on = auditFlags.includes(flag);
                      return (
                        <button
                          key={flag}
                          type="button"
                          aria-pressed={on}
                          onClick={() =>
                            setAuditFlags((prev) =>
                              prev.includes(flag)
                                ? prev.filter((x) => x !== flag)
                                : [...prev, flag],
                            )
                          }
                          className={cn(
                            "tap-compact rounded-full border px-2.5 py-1 text-2xs transition-colors",
                            on
                              ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                              : "border-line bg-surface text-muted hover:text-ink",
                          )}
                        >
                          {on ? "✓ " : ""}
                          {flag}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    data-reveal-small-audit-btn
                    disabled={!auditRevealed && !hasSmallAuditInput}
                    onClick={() => setAuditRevealed((v) => !v)}
                    className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-3.5 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-coral disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Eye className="size-3.5" aria-hidden />
                    {auditRevealed ? "收起标准审题对照" : "核对标准审题边界"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="riso-tool tap-compact inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-2"
                  >
                    进入第 2 步划线找点
                    <ArrowRight className="size-3.5" aria-hidden />
                  </button>
                </div>
                {!auditRevealed && !hasSmallAuditInput ? (
                  <p className="text-2xs text-subtle">
                    先在上方写 1 句核心作答对象（≥3 字）或勾选至少 1 个形式硬开关，再解锁标准审题对照（防零思考剧透）。
                  </p>
                ) : null}
              </div>

              {auditRevealed ? (
                <div className="space-y-3 rounded-control border-2 border-line-strong bg-surface p-3.5 text-xs">
                  <p className="font-bold text-mark">标准审题边界对照</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div className="rounded-control border border-line bg-surface-2/60 p-2.5">
                      <p className="text-2xs text-subtle">精准作答对象</p>
                      <p className="mt-0.5 font-bold text-ink">
                        {data.model.audit.expected.object}
                      </p>
                    </div>
                    <div className="rounded-control border border-line bg-surface-2/60 p-2.5">
                      <p className="text-2xs text-subtle">呈现形式与要点预判</p>
                      <p className="mt-0.5 font-bold text-ink">
                        {FORM_ZH[data.model.audit.expected.answerForm] ??
                          data.model.audit.expected.answerForm}
                      </p>
                      <p className="num text-2xs text-mark">
                        约 {formatPointCountRange(data.model.audit.expected.pointCountRange)} 个采分点
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {data.model.audit.chunks.map((ch, idx) => (
                      <button
                        key={idx}
                        type="button"
                        title={ch.text}
                        onClick={() => setActiveChunkIdx(idx)}
                        className={cn(
                          "rounded-full border px-2 py-0.5 text-2xs",
                          activeChunkIdx === idx
                            ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                            : "border-line bg-surface-2 text-muted",
                        )}
                      >
                        {AUDIT_ROLE_STYLE[ch.role].label}：
                        {formatAuditChipPreview(ch.text)}
                      </button>
                    ))}
                  </div>
                  {data.model.audit.traps.length > 0 ? (
                    <div className="rounded-control border border-negative/30 bg-negative/5 p-2.5 text-2xs">
                      <p className="font-bold text-negative">审题雷区：</p>
                      <ul className="mt-1 space-y-0.5 text-ink">
                        {data.model.audit.traps.map((t, i) => (
                          <li key={i}>• {t}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          {/* ── 小题 Step 2：纯白原文自由划线找点（零选择题） ────────── */}
          {data.kind === "small" && step === 2 ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <span className="inline-block rounded-full border border-line-strong/30 bg-riso-mint px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
                    第 2 步 · 纯白原文自由划线找点
                  </span>
                  <h3 className="font-display text-base font-bold text-ink">
                    在
                    <span className="hidden @[800px]/guided:inline">左侧</span>
                    <span className="@[800px]/guided:hidden">上方</span>
                    干净原文上拖选采分句，写稿前先练“眼力”
                  </h3>
                </div>
                <button
                  type="button"
                  data-skip-highlight-btn
                  onClick={() => setStep(3)}
                  className="riso-tool tap-compact inline-flex items-center gap-1 px-2.5 py-1 text-2xs font-medium text-muted hover:text-ink"
                >
                  <SkipForward className="size-3" aria-hidden />
                  跳过划线直接写稿
                </button>
              </div>

              {!highlightGraded ? (
                <div className="space-y-3">
                  <div className="rounded-control border border-line bg-surface-2/60 p-3 text-xs leading-6 text-muted">
                    <p className="flex items-center gap-1.5 font-bold text-ink">
                      <Highlighter className="size-3.5 text-mark" aria-hidden />
                      已划出 {userHighlights.length} 处线索（在
                      <span className="hidden @[800px]/guided:inline">左栏</span>
                      <span className="@[800px]/guided:hidden">上方材料中</span>
                      拖选文字即自动加入）
                    </p>
                    <p className="mt-0.5 text-2xs">
                      建议围绕本题作答对象划出约{" "}
                      {formatPointCountRange(data.model.audit.expected.pointCountRange)}{" "}
                      个核心采分点对应的硬事实/做法/痛点句，跳过人物故事与背景铺垫。
                    </p>
                  </div>

                  {userHighlights.length > 0 ? (
                    <ul className="max-h-[300px] space-y-1.5 overflow-y-auto pr-1 text-xs">
                      {userHighlights.map((h, idx) => (
                        <li
                          key={h.id}
                          className="flex items-start justify-between gap-2 rounded-control border border-line bg-surface p-2.5"
                        >
                          <div className="min-w-0 flex-1">
                            <span className="mr-1.5 font-mono text-2xs font-bold text-mark">
                              #{idx + 1} {h.materialId.toUpperCase()}
                            </span>
                            <span className="text-ink">「{h.quote}」</span>
                          </div>
                          <button
                            type="button"
                            aria-label="删除该条划线"
                            onClick={() => handleRemoveHighlight(h.id)}
                            className="shrink-0 p-1 text-subtle hover:text-negative"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="rounded-control border border-dashed border-line-strong/50 bg-surface p-5 text-center text-xs text-muted">
                      还没有划线：请在
                      <span className="hidden @[800px]/guided:inline">左栏</span>
                      <span className="@[800px]/guided:hidden">上方</span>
                      给定资料中用鼠标拖选你认为的采分句。
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="riso-tool tap-control inline-flex items-center gap-1 px-3 py-1.5 text-xs text-ink hover:bg-surface-2"
                    >
                      <ArrowLeft className="size-3.5" />
                      上一步
                    </button>
                    <button
                      type="button"
                      data-grade-highlights-btn
                      onClick={() => setHighlightGraded(true)}
                      className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral"
                    >
                      <CheckCircle2 className="size-3.5" />
                      核对找点战报（与真题模型比对）
                    </button>
                  </div>
                </div>
              ) : gradedResult ? (
                <div data-highlight-report className="space-y-3.5">
                  {/* 找点战报总览（按独立采分点口径聚合，与审题预判点位数一致） */}
                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="rounded-control border border-positive/40 bg-positive/10 p-2.5">
                      <p className="num font-mono text-lg font-bold text-positive">
                        {gradedResult.hitPointCount}/{gradedResult.totalPoints}
                      </p>
                      <p className="text-2xs text-ink">
                        ✓ 命中采分点 ({gradedResult.hitRate}%)
                      </p>
                    </div>
                    <div className="rounded-control border border-warning/40 bg-riso-butter/40 p-2.5">
                      <p className="num font-mono text-lg font-bold text-warning">
                        {gradedResult.missedPointCount}
                      </p>
                      <p className="text-2xs text-ink">⚠ 漏掉采分点</p>
                    </div>
                    <div className="rounded-control border border-negative/40 bg-negative/10 p-2.5">
                      <p className="num font-mono text-lg font-bold text-negative">
                        {gradedResult.hitTrapCandidates.length}
                      </p>
                      <p className="text-2xs text-ink">✗ 误划陷阱</p>
                    </div>
                  </div>

                  {/* 漏掉的采分点（每漏 1 个独立采分点仅提示 1 条核心代表句，不再对已命中点重复报漏） */}
                  {gradedResult.missedPointCandidates.length > 0 ? (
                    <div className="space-y-1.5 rounded-control border border-warning/40 bg-riso-butter/20 p-3 text-xs">
                      <p className="font-bold text-ink">
                        ⚠ 漏掉的核心采分点（点击立刻在
                        <span className="hidden @[800px]/guided:inline">左栏</span>
                        <span className="@[800px]/guided:hidden">上方</span>
                        原文定位）：
                      </p>
                      <div className="space-y-1.5">
                        {gradedResult.missedPointCandidates.map((c) => (
                          <button
                            key={c.candidateId}
                            type="button"
                            onClick={() =>
                              locateCandidate(c.candidateId, c.materialId)
                            }
                            className="flex w-full items-start justify-between gap-2 rounded-control border border-line bg-surface p-2 text-left hover:border-line-strong"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="font-medium text-ink">「{c.quote}」</p>
                              <p className="mt-0.5 text-2xs text-muted">
                                {c.note}
                              </p>
                            </div>
                            <MapPin className="mt-0.5 size-3.5 shrink-0 text-accent" />
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-control border border-positive/35 bg-positive/8 px-3 py-2 text-xs font-semibold text-positive">
                      ✓ 全部 {gradedResult.totalPoints} 个独立采分点均已命中，无整点遗漏！
                    </div>
                  )}

                  {/* 已命中采分点的同点补充线索（可折叠） */}
                  {gradedResult.pointGroups.some(
                    (g) => g.hit && g.otherCandidates.length > 0,
                  ) ? (
                    <details className="rounded-control border border-line bg-surface-2/50 p-2.5 text-xs">
                      <summary className="cursor-pointer select-none text-2xs font-semibold text-muted hover:text-ink">
                        查看已命中采分点的其余同点原文表述（可选复核，不计漏点）
                      </summary>
                      <div className="mt-2 space-y-1.5">
                        {gradedResult.pointGroups
                          .filter((g) => g.hit && g.otherCandidates.length > 0)
                          .map((g) => (
                            <div
                              key={g.pointId}
                              className="rounded-control border border-line bg-surface p-2 text-2xs"
                            >
                              <p className="font-semibold text-positive">
                                ✓ 已命中：{g.primaryCandidate.note}
                              </p>
                              <div className="mt-1 space-y-1">
                                {g.otherCandidates.map((sib) => (
                                  <button
                                    key={sib.candidateId}
                                    type="button"
                                    onClick={() =>
                                      locateCandidate(
                                        sib.candidateId,
                                        sib.materialId,
                                      )
                                    }
                                    className="block w-full text-left text-muted hover:text-ink"
                                  >
                                    • 同点佐证：「{sib.quote}」
                                  </button>
                                ))}
                              </div>
                            </div>
                          ))}
                      </div>
                    </details>
                  ) : null}

                  {/* 误划的陷阱 */}
                  {gradedResult.hitTrapCandidates.length > 0 ? (
                    <div className="space-y-1.5 rounded-control border border-negative/35 bg-negative/6 p-3 text-xs">
                      <p className="font-bold text-negative">
                        ✗ 误划的背景/干扰陷阱（写稿时坚决砍掉）：
                      </p>
                      <div className="space-y-1">
                        {gradedResult.hitTrapCandidates.map((c) => (
                          <button
                            key={c.candidateId}
                            type="button"
                            onClick={() =>
                              locateCandidate(c.candidateId, c.materialId)
                            }
                            className="w-full rounded-control border border-negative/25 bg-surface p-2 text-left"
                          >
                            <p className="text-muted line-through">
                              「{c.quote}」
                            </p>
                            <p className="mt-0.5 text-2xs text-negative">
                              陷阱类型：{c.trap ? (TRAP_ZH[c.trap] ?? c.trap) : "干扰项"}
                              {c.note ? ` · ${c.note}` : ""}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setHighlightGraded(false);
                        setUserHighlights([]);
                      }}
                      className="riso-tool tap-compact inline-flex items-center gap-1 px-3 py-1.5 text-xs text-muted hover:text-ink"
                    >
                      <RotateCcw className="size-3.5" />
                      清空重划
                    </button>
                    <button
                      type="button"
                      onClick={() => setStep(3)}
                      className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral"
                    >
                      <PenLine className="size-3.5" />
                      带着线索进入第 3 步写稿（25 格/纸笔）
                      <ArrowRight className="size-3.5" />
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {/* ── 大作文 Step 1：审题立意与 3 条分论点快核 ─────────────── */}
          {data.kind === "essay" && step === 1 ? (
            <div className="space-y-4">
              <div className="space-y-1">
                <span className="inline-block rounded-full border border-line-strong/30 bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
                  第 1 步 · 先列立意与 3 条分论点（
                  <span className="hidden @[800px]/guided:inline">左栏</span>
                  <span className="@[800px]/guided:hidden">上方材料</span>
                  可随手划线存素材）
                </span>
                <h3 className="font-display text-base font-bold text-ink">
                  动笔前 3 分钟锁死主题词与骨架，防跑题、防交叉
                </h3>
              </div>

              <div className="space-y-2.5 text-xs">
                <label className="block space-y-1">
                  <span className="font-bold text-ink">拟定标题</span>
                  <input
                    type="text"
                    value={essayTitle}
                    onChange={(e) => setEssayTitle(e.target.value)}
                    placeholder="紧扣题干核心主题词拟出克制政论标题…"
                    className="w-full rounded-control border border-line-strong bg-surface px-3 py-2 text-xs text-ink"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-bold text-ink">总论点（1 句话）</span>
                  <input
                    type="text"
                    value={essayThesis}
                    onChange={(e) => setEssayThesis(e.target.value)}
                    placeholder="点透主题词逻辑关系…"
                    className="w-full rounded-control border border-line-strong bg-surface px-3 py-2 text-xs text-ink"
                  />
                </label>
                <div className="space-y-1.5">
                  <p className="font-bold text-ink">3 条分论点骨架</p>
                  {[0, 1, 2].map((idx) => (
                    <input
                      key={idx}
                      type="text"
                      value={essayPts[idx]}
                      onChange={(e) => {
                        const val = e.target.value;
                        setEssayPts((prev) => {
                          const next: [string, string, string] = [...prev];
                          next[idx] = val;
                          return next;
                        });
                      }}
                      placeholder={`分论点 ${idx + 1}…`}
                      className="w-full rounded-control border border-line bg-surface px-3 py-1.5 text-xs text-ink"
                    />
                  ))}
                </div>
              </div>

              {essayOutlineLiveCheck?.hasInput ? (
                <div className="flex flex-wrap items-center gap-2 rounded-control border border-line bg-surface-2/60 px-3 py-2 text-2xs">
                  {essayOutlineLiveCheck.allCovered ? (
                    <span className="font-bold text-positive">
                      ✓ 关键词已全覆盖（{essayOutlineLiveCheck.covered.join(" + ")}）
                    </span>
                  ) : (
                    <span className="font-bold text-warning">
                      ⚠ 标题/总论点待补关键词：{essayOutlineLiveCheck.missing.join("、")}
                    </span>
                  )}
                  {essayOutlineLiveCheck.hasCliche ? (
                    <span className="font-bold text-negative">
                      · 检出套话，建议换材料实词
                    </span>
                  ) : null}
                </div>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  data-reveal-essay-outline-btn
                  disabled={!essayOutlineRevealed && !essayOutlineLiveCheck?.hasInput}
                  onClick={() => setEssayOutlineRevealed((v) => !v)}
                  className="riso-tool tap-compact inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Eye className="size-3.5" />
                  {essayOutlineRevealed
                    ? "收起参考立意与锚点"
                    : "核对参考立意与多角度方案"}
                </button>
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral"
                >
                  <PenLine className="size-3.5" />
                  进入第 2 步：25 格完整作答纸写稿
                  <ArrowRight className="size-3.5" />
                </button>
              </div>
              {!essayOutlineRevealed && !essayOutlineLiveCheck?.hasInput ? (
                <p className="text-2xs text-subtle">
                  先动笔拟出标题（≥3 字）、总论点（≥6 字）或至少 1 条分论点（≥4 字），再解锁参考立意与材料锚点。
                </p>
              ) : null}

              {essayOutlineRevealed ? (
                <div className="space-y-2.5 rounded-control border-2 border-line-strong bg-surface-2/60 p-3.5 text-xs">
                  <p className="font-bold text-mark">
                    参考立意（{data.drill.themeType} · {data.drill.genre}）
                  </p>
                  <p className="font-display text-sm font-bold text-ink">
                    《{data.drill.referenceTitle}》
                  </p>
                  <p className="text-ink">{data.drill.referenceThesis}</p>
                  <ol className="list-decimal space-y-1 pl-4 text-ink">
                    {data.drill.referencePoints.map((pt, i) => (
                      <li key={i}>{pt.text}</li>
                    ))}
                  </ol>
                  {data.drill.materialAnchors &&
                  data.drill.materialAnchors.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {data.drill.materialAnchors.map((anc) => (
                        <button
                          key={`${anc.materialId}:${anc.paragraphId}`}
                          type="button"
                          onClick={() =>
                            locateParagraph(anc.paragraphId, anc.materialId)
                          }
                          className="riso-tool tap-compact inline-flex items-center gap-1 px-2 py-0.5 text-2xs text-ink"
                        >
                          <MapPin className="size-3 text-accent" />
                          {anc.materialId.toUpperCase()} · {anc.note}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          {/* ── 终极写稿步：小题 Step 3 / 大作文 Step 2（统一 WritingEditor + 三层反馈） ── */}
          {step === maxStep ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <span className="inline-block rounded-full border border-line-strong/30 bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
                    {data.kind === "small"
                      ? "第 3 步 · 25 格/纸笔成稿与三层反馈"
                      : "第 2 步 · 完整 25 格作答纸写稿与反馈"}
                  </span>
                  <h3 className="font-display text-base font-bold text-ink">
                    {config.writeTaskTitle}
                  </h3>
                  <p className="text-xs leading-5 text-muted">
                    {config.writeTaskPrompt}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStep((maxStep - 1) as 1 | 2)}
                  className="riso-tool tap-compact inline-flex items-center gap-1 px-2.5 py-1 text-2xs text-muted hover:text-ink"
                >
                  <ArrowLeft className="size-3" />
                  返回上一步
                </button>
              </div>

              {/* 过关门槛说明（需满足篇幅 + 控格红线 + 自检打钩，防止水字或超格直通） */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-mark/30 bg-mark/6 px-3 py-2 text-2xs text-ink">
                <span>
                  {data.kind === "essay"
                    ? `过关门槛：写满 ≥${minPassChars} 字（纸笔模式据实填写估算字数）并完成自查打钩后可标记「已过关」；同一张 ${targetMax} 字格纸支持续写全篇。`
                    : `过关门槛：成稿 ≥${minPassChars} 字（纸笔模式按估算字数校验）、物理占格不超 ${smallGridRedLine ?? targetMax} 格红线，并完成下方逐点自查后标记「已过关」。`}
                </span>
                <span className="num font-mono font-bold text-mark">
                  当前 {charCount} 字 · {gridCells} 格
                </span>
              </div>

              {/* 专项互动实操台（第 02 讲四刀压字 / 第 05 讲问题↔对策核销 / 第 09 讲盲判公文 5 档） */}
              {config.drillMode && config.drillMode !== "standard" ? (
                <ShenlunGuidedSpecializedDrills
                  lessonSlug={lessonSlug}
                  config={config}
                  currentChars={charCount}
                  currentCells={gridCells}
                  targetMax={targetMax}
                  userHighlights={userHighlights}
                  onLoadIntoEditor={(snippet, mode = "replace") =>
                    editorRef.current?.insertAtCursor(snippet, mode)
                  }
                />
              ) : null}

              {/* 病文诊改原文块（第 15 讲等标准诊改课使用；02/09 讲已由上方专项实操台承载） */}
              {config.flawedDraftForRevision &&
              config.drillMode !== "compression" &&
              config.drillMode !== "gongwen-tier" ? (
                <div className="space-y-1.5 rounded-control border border-negative/35 bg-negative/5 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-negative">
                      {config.flawedDraftLabel ??
                        "待诊改病段原稿（先找空话/无材料病根，再在下方重写升格）"}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        editorRef.current?.insertAtCursor(
                          config.flawedDraftForRevision!,
                          "replace",
                        )
                      }
                      className="riso-tool tap-compact px-2 py-0.5 text-2xs text-ink"
                    >
                      载入编辑器直接改
                    </button>
                  </div>
                  <p className="leading-6 text-muted">
                    {config.flawedDraftForRevision}
                  </p>
                </div>
              ) : null}

              {/* 已划出的原文线索一键插入条 */}
              {userHighlights.length > 0 ? (
                <details className="rounded-control border border-line bg-surface-2/50 p-2.5 text-xs">
                  <summary className="cursor-pointer select-none text-2xs font-bold text-mark">
                    我在原文划出的 {userHighlights.length} 条线索（点击可直接插入编辑框）
                  </summary>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {userHighlights.map((h) => (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() =>
                          editorRef.current?.insertAtCursor(h.quote, "cursor")
                        }
                        className="inline-flex max-w-full items-center gap-1 rounded-control border border-line bg-surface px-2 py-1 text-left text-2xs text-ink hover:border-line-strong hover:bg-riso-butter/30"
                      >
                        <Plus className="size-3 shrink-0 text-mark" />
                        <span className="truncate">{h.quote}</span>
                      </button>
                    ))}
                  </div>
                </details>
              ) : null}

              {/* 大作文 Step 1 提纲一键带入 */}
              {data.kind === "essay" && outlineSummary ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-surface-2/50 px-3 py-2 text-2xs">
                  <span className="line-clamp-1 text-muted">
                    已列提纲：{outlineSummary.replace(/\n/g, " · ")}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      editorRef.current?.insertAtCursor(
                        [essayTitle, essayThesis, ...essayPts]
                          .filter((s) => s.trim().length > 0)
                          .join("\n"),
                        "append",
                      )
                    }
                    className="riso-tool tap-compact shrink-0 px-2 py-0.5 font-semibold text-mark"
                  >
                    将提纲带入编辑器
                  </button>
                </div>
              ) : null}

              {/* 小题可选偷看归并桶支架 + 公文 25 格速查 */}
              {data.kind === "small" ? (
                <div className="space-y-2">
                  <details className="rounded-control border border-line bg-surface-2/40 p-2.5 text-xs">
                    <summary className="cursor-pointer select-none text-2xs font-semibold text-muted hover:text-ink">
                      卡壳了？展开查看本题参考归并桶提示（建议先独立成稿）
                    </summary>
                    <ol className="mt-2 list-decimal space-y-1 pl-4 text-2xs leading-5 text-ink">
                      {data.model.buckets.map((b) => (
                        <li key={b.bucketId}>
                          <strong>{b.label}：</strong>
                          <span className="text-muted">{b.rationale}</span>
                        </li>
                      ))}
                    </ol>
                  </details>

                  {config.gongwenTierId && config.drillMode !== "gongwen-tier" ? (
                    <details className="rounded-control border border-mark/30 bg-surface-2/40 p-2.5 text-xs">
                      <summary className="cursor-pointer select-none text-2xs font-bold text-mark">
                        展开速查：本题对应公文 25 格占格骨架
                      </summary>
                      <div className="mt-2">
                        <GongwenGridSpecimenCard
                          defaultTierId={config.gongwenTierId}
                          lockTier
                          compact
                        />
                      </div>
                    </details>
                  ) : null}
                </div>
              ) : null}

              {/* 统一 WritingEditor（25 格真实预览 + 打印格纸 + 纸笔双媒介 + 实时规则体检） */}
              <WritingEditor
                editorRef={editorRef}
                answerText={draftText}
                inputMedium={inputMedium}
                wordLimitMax={targetMax}
                wordLimitLabel={data.wordLimit?.label ?? `${targetMax}字`}
                printTitle={`${data.title}（${data.questionKey}）`}
                placeholder={config.writePlaceholder}
                submitLabel={
                  compareOpen
                    ? "刷新对照与三层反馈"
                    : "提交成稿 · 解锁三层反馈与自查"
                }
                submitting={false}
                saveState={saveState}
                liveChecks={liveChecks}
                onChangeText={(nextText) => setDraftText(nextText)}
                onChangeMedium={setInputMedium}
                onSubmit={handleSubmitGuided}
              />

              {/* 方案 A 防剧透拦截条：首答未命中要点或疑似水字时不解锁参考答案 */}
              {firstAttemptBlocked && !compareOpen ? (
                <div
                  role="alert"
                  data-guided-first-attempt-blocked
                  className="space-y-2.5 rounded-card border-2 border-negative/60 bg-negative/8 p-3.5 text-xs"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle
                      className="mt-0.5 size-4 shrink-0 text-negative"
                      aria-hidden
                    />
                    <div className="space-y-1">
                      <p className="font-bold text-ink">
                        首答尚未命中核心要点或疑似水字，参考答案暂未解锁
                      </p>
                      <p className="text-2xs leading-5 text-muted">
                        {blindGate.reason}。请先回看左侧给定资料独立补写后再点提交（独立补写命中要点后即可正常解锁并一次过关）。
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-negative/25 pt-2">
                    <span className="text-2xs text-subtle">
                      若确实写不下去，可主动选择对照学习（不发放虚假过关）：
                    </span>
                    <button
                      type="button"
                      data-abandon-blind-reveal-btn
                      onClick={handleAbandonBlindAndReveal}
                      className="riso-tool tap-control px-3 py-1.5 text-2xs font-semibold text-negative hover:bg-negative/10"
                    >
                      放弃盲测，直接看示范复盘
                    </button>
                  </div>
                </div>
              ) : null}

              {/* ── 零成本三层反馈区 ─────────────────────────────────── */}
              {compareOpen ? (
                <div
                  data-guided-feedback-layers
                  className="space-y-4 border-t-2 border-line-strong pt-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-display text-sm font-bold text-ink">
                      三层零成本闭环反馈（实时体检 → 同屏自查 → 外部 AI 精批）
                    </p>
                    {completed ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-positive/15 px-2.5 py-0.5 text-2xs font-bold text-positive">
                        <CheckCircle2 className="size-3.5" />
                        本讲带练已过关
                      </span>
                    ) : !canPassNow ? (
                      <span className="inline-flex items-center gap-1 text-2xs font-medium text-warning">
                        <AlertTriangle className="size-3.5" />
                        {isSmallOverRedLine
                          ? `占格超红线（${gridCells}/${smallGridRedLine} 格），请先压字后再过关`
                          : `尚差 ${Math.max(1, minPassChars - effectiveSubmittedChars)} 字达标过关`}
                      </span>
                    ) : null}
                  </div>

                  {/* 大作文 Layer 1.5：远东四维关键词防跑题矩阵 */}
                  {data.kind === "essay" && essayDiagnosis ? (
                    <div className="space-y-2 rounded-control border border-line bg-surface-2/60 p-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-ink">
                          大作文防跑题关键词四维分布 & 段落配重
                        </span>
                        <span className="text-2xs font-semibold text-mark">
                          {essayDiagnosis.estimatedTierHint}
                        </span>
                      </div>
                      {essayDiagnosis.keywordHits.length > 0 ? (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-2xs">
                            <caption className="sr-only">
                              大作文防跑题关键词四维分布与段落配重
                            </caption>
                            <thead>
                              <tr className="border-b border-line text-subtle">
                                <th scope="col" className="py-1 pr-2">核心关键词</th>
                                <th scope="col" className="px-2 py-1">标题</th>
                                <th scope="col" className="px-2 py-1">开头</th>
                                <th scope="col" className="px-2 py-1">主体段命中</th>
                                <th scope="col" className="px-2 py-1">结尾</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-line/60">
                              {essayDiagnosis.keywordHits.map((kh) => (
                                <tr key={kh.keyword}>
                                  <td className="py-1 pr-2 font-bold text-ink">
                                    {kh.keyword}
                                  </td>
                                  <td className="px-2 py-1">
                                    {kh.inTitle ? "✓" : "—"}
                                  </td>
                                  <td className="px-2 py-1">
                                    {kh.inOpening ? "✓" : "—"}
                                  </td>
                                  <td className="num px-2 py-1">
                                    {kh.inBodyCount} 段
                                  </td>
                                  <td className="px-2 py-1">
                                    {kh.inEnding ? "✓" : "—"}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  {/* Layer 2：小题同屏高亮 + 参考答案 + 逐点自检 */}
                  {data.kind === "small" ? (
                    <div className="space-y-3">
                      <HighlightedDraftPreview
                        text={draftText}
                        points={data.points}
                      />

                      {data.references.length > 0 ? (
                        <div className="space-y-2 rounded-control border border-line bg-surface-2/50 p-3 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-mark">
                              参考示范对照
                            </span>
                            {data.references.length > 1 ? (
                              <div className="flex flex-wrap gap-1">
                                {data.references.map((r, i) => (
                                  <button
                                    key={r.referenceId}
                                    type="button"
                                    onClick={() => setRefIdx(i)}
                                    className={cn(
                                      "rounded-full border px-2 py-0.5 text-2xs",
                                      i === refIdx % data.references.length
                                        ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                                        : "border-line bg-surface text-muted",
                                    )}
                                  >
                                    {r.label}
                                  </button>
                                ))}
                              </div>
                            ) : null}
                          </div>
                          {activeReference ? (
                            <p className="shenlun-scaled-sm whitespace-pre-line leading-6 text-ink">
                              {activeReference.answerText}
                            </p>
                          ) : null}
                        </div>
                      ) : null}

                      {/* 逐点自检打钩 */}
                      <div className="space-y-1.5 rounded-control border border-line bg-surface p-3 text-xs">
                        <p className="font-bold text-ink">
                          逐点核对清单（已勾选 {checkedPoints.length}/
                          {data.points.length} 条）
                        </p>
                        <div className="space-y-1.5">
                          {data.points.map((pt, idx) => {
                            const checked = checkedPoints.includes(pt.pointId);
                            const ev = pt.materialEvidence[0];
                            return (
                              <div
                                key={pt.pointId}
                                className={cn(
                                  "flex items-start justify-between gap-2 rounded-control border p-2",
                                  checked
                                    ? "border-positive/40 bg-positive/8"
                                    : "border-line bg-surface-2/40",
                                )}
                              >
                                <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() =>
                                      setCheckedPoints((prev) =>
                                        prev.includes(pt.pointId)
                                          ? prev.filter(
                                              (id) => id !== pt.pointId,
                                            )
                                          : [...prev, pt.pointId],
                                      )
                                    }
                                    className="mt-1 size-3.5 accent-positive"
                                  />
                                  <span className="leading-5 text-ink">
                                    <span className="mr-1 font-mono text-2xs text-subtle">
                                      {String(idx + 1).padStart(2, "0")}
                                    </span>
                                    {pt.label}
                                  </span>
                                </label>
                                {ev ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      locateParagraph(ev.paragraphId)
                                    }
                                    className="inline-flex shrink-0 items-center gap-0.5 text-2xs text-accent hover:underline"
                                  >
                                    <MapPin className="size-3" />
                                    原文
                                  </button>
                                ) : null}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* 大作文 Layer 2：参考范文与核心段对照 + 一类文红线打钩 */
                    <div className="space-y-3">
                      {activeReference ? (
                        <details className="rounded-control border border-line bg-surface-2/50 p-3 text-xs">
                          <summary className="cursor-pointer select-none font-bold text-mark">
                            展开对照参考一类范文（{activeReference.label}）
                          </summary>
                          <p className="shenlun-scaled-sm mt-2 whitespace-pre-line leading-6 text-ink">
                            {activeReference.answerText}
                          </p>
                        </details>
                      ) : null}

                      <div className="space-y-1.5 rounded-control border border-line bg-surface p-3 text-xs">
                        <p className="font-bold text-ink">
                          本题一类文红线自检（已勾选 {checkedPoints.length}/
                          {data.drill.checks.length} 条）
                        </p>
                        {data.drill.checks.map((ck, idx) => {
                          const cid = `ec-${idx}`;
                          const checked = checkedPoints.includes(cid);
                          return (
                            <label
                              key={cid}
                              className={cn(
                                "flex cursor-pointer items-start gap-2 rounded-control border p-2",
                                checked
                                  ? "border-positive/40 bg-positive/8"
                                  : "border-line bg-surface-2/40",
                              )}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setCheckedPoints((prev) =>
                                    prev.includes(cid)
                                      ? prev.filter((id) => id !== cid)
                                      : [...prev, cid],
                                  )
                                }
                                className="mt-1 size-3.5 accent-positive"
                              />
                              <span className="leading-5 text-ink">{ck}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Layer 3：外部 AI 精批闭环 */}
                  {unifiedQuestion ? (
                    <GuidedExternalAiLoop
                      unifiedQuestion={unifiedQuestion}
                      answerText={draftText}
                      inputMedium={inputMedium}
                      charCount={charCount}
                      gridCells={gridCells}
                      outlineSummary={outlineSummary}
                    />
                  ) : null}

                  {/* 过关验收门禁卡 & 沉淀精修复盘 & 去 Tab 3 真题实战 */}
                  <div
                    data-guided-pass-gate
                    className="space-y-3 rounded-control border-2 border-line-strong bg-surface-2/75 p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-bold text-ink">
                        过关验收门禁（完成自查后手动确认，杜绝水字与超格直通）
                      </p>
                      <span className="text-2xs text-subtle">
                        {completed
                          ? "已通过验收"
                          : !blindGate.canMarkMastered
                            ? "已学方法（对照复盘 · 暂不可直接过关）"
                            : "4 项全绿即可标记过关"}
                      </span>
                    </div>

                    <ul className="grid gap-1.5 text-2xs sm:grid-cols-2 lg:grid-cols-4">
                      <li
                        className={cn(
                          "rounded-control border px-2.5 py-1.5 font-medium",
                          meetsCharFloor
                            ? "border-positive/40 bg-positive/10 text-positive"
                            : "border-warning/40 bg-warning/10 text-warning",
                        )}
                      >
                        {meetsCharFloor ? "✓" : "⚠"} 篇幅达标：
                        {effectiveSubmittedChars}/{minPassChars} 字
                        {inputMedium === "paper" ? "（纸笔估算）" : ""}
                      </li>
                      <li
                        className={cn(
                          "rounded-control border px-2.5 py-1.5 font-medium",
                          !isSmallOverRedLine
                            ? "border-positive/40 bg-positive/10 text-positive"
                            : "border-negative/40 bg-negative/10 text-negative",
                        )}
                      >
                        {!isSmallOverRedLine ? "✓" : "✗"}{" "}
                        {data.kind === "small"
                          ? `控格红线：${gridCells}/${smallGridRedLine ?? targetMax} 格`
                          : "篇幅模式：核心段/全篇自由"}
                      </li>
                      <li
                        className={cn(
                          "rounded-control border px-2.5 py-1.5 font-medium",
                          passGate.notRepetitiveSpam && passGate.meetsPointCoverage
                            ? "border-positive/40 bg-positive/10 text-positive"
                            : "border-negative/40 bg-negative/10 text-negative",
                        )}
                      >
                        {passGate.notRepetitiveSpam && passGate.meetsPointCoverage
                          ? "✓ 实质作答：非重复水字"
                          : !passGate.notRepetitiveSpam
                            ? `✗ 重复水字：重复率 ${Math.round(passGate.repetitionRatio * 100)}%`
                            : "✗ 未命中本题材料要点"}
                      </li>
                      <li
                        className={cn(
                          "rounded-control border px-2.5 py-1.5 font-medium",
                          hasSelfChecked
                            ? "border-positive/40 bg-positive/10 text-positive"
                            : "border-warning/40 bg-warning/10 text-warning",
                        )}
                      >
                        {hasSelfChecked ? "✓" : "⚠"} 自查清单：已勾{" "}
                        {checkedPoints.length}/{totalCheckItems} 条
                        {passGate.requiredSelfCheckCount > 0
                          ? `（至少 ${passGate.requiredSelfCheckCount} 条）`
                          : ""}
                      </li>
                    </ul>

                    {!completed &&
                    (passGate.blockingReasons.length > 0 ||
                      !blindGate.canMarkMastered) ? (
                      <p
                        role="status"
                        data-guided-pass-block-reason
                        className="rounded-control border border-negative/35 bg-negative/8 px-2.5 py-1.5 text-2xs font-medium text-negative"
                      >
                        暂不可过关：
                        {[
                          ...passGate.blockingReasons,
                          ...(!blindGate.canMarkMastered && blindGate.reason
                            ? [blindGate.reason]
                            : []),
                        ].join("；")}
                      </p>
                    ) : null}

                    {!completed ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 text-2xs text-muted">
                          <input
                            type="checkbox"
                            checked={autoArchiveOnPass}
                            onChange={(e) =>
                              setAutoArchiveOnPass(e.target.checked)
                            }
                            className="size-3.5 accent-positive"
                          />
                          可选：过关时同步沉淀至精修复盘（默认关闭，避免混入独立真题实战计数）
                        </label>
                        <button
                          type="button"
                          data-confirm-guided-pass-btn
                          disabled={!canConfirmPass}
                          onClick={handleConfirmGuidedPass}
                          className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-mint px-4 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-butter disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <CheckCircle2 className="size-3.5" />
                          确认自查无误 · 标记本讲过关
                        </button>
                      </div>
                    ) : null}

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {archivedToBank ? (
                          <Link
                            href={`/shenlun/q/${data.paperId}/${data.questionId}`}
                            className="riso-pill tap-compact inline-flex items-center gap-1 bg-riso-mint px-3 py-1 font-bold text-riso-ink"
                          >
                            <CheckCircle2 className="size-3.5" />
                            已沉淀至精修复盘 · 去写红笔二稿 →
                          </Link>
                        ) : (
                          <button
                            type="button"
                            disabled={archiving || effectiveSubmittedChars < 20}
                            onClick={() => void handleArchiveToReviewCenter()}
                            className="riso-tool tap-compact inline-flex items-center gap-1 px-3 py-1.5 font-semibold text-ink hover:bg-riso-butter hover:text-riso-ink disabled:opacity-40"
                          >
                            {archiving
                              ? "沉淀中…"
                              : "手动沉淀成稿至精修复盘（开启二稿 Diff）"}
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={onGoToBank}
                        className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-4 py-1.5 font-bold text-riso-ink hover:bg-riso-coral"
                      >
                        进入 3 · 脱手真题实战
                        <ArrowRight className="size-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
