"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Flame,
  Grid2X2,
  Layers,
  Maximize2,
  Menu,
  Minimize2,
  Pencil,
  RotateCcw,
} from "lucide-react";
import type {
  CourseLearningSnapshot,
  LearningErrorTag,
  LearningQuestionState,
} from "@kg/db";
import { padSetNo } from "@kg/qbank/client";
import type { QbankRevealedQuestion } from "@kg/qbank/types";
import { useAppShell } from "@/components/app-shell-context";
import { ThemeToggle } from "@/components/theme-toggle";
import { QbankAnalysisCard } from "@/components/qbank/qbank-analysis-card";
import {
  QbankApiError,
  emptyQbankQuestionState,
  postQbank,
} from "@/components/qbank/qbank-client-api";
import {
  QbankMaterialBlocks,
  analyzeMaterialLocatorMatches,
} from "@/components/qbank/qbank-material-panel";
import {
  LazyQuestionScratchpad,
  LazyQuestionScratchpadButton,
  type CustomScratchpadStorage,
} from "@/components/tutorial/workbench/lazy-scratchpad";
import { PracticeQuestionView } from "@/components/tutorial/workbench/practice-question-view";
import { LearningSessionProvider } from "@/components/tutorial/workbench/use-learning-session";
import {
  HotkeyHelpButton,
  type HotkeyHelpItem,
} from "@/components/workbench/hotkey-help-button";
import { useDrillShortcuts } from "@/lib/hooks/use-drill-shortcuts";
import { qbankQuestionToIR } from "@/lib/qbank-adapter";
import type { QbankDrillPageData } from "@/lib/queries/qbank";
import { cn } from "@/lib/cn";

const DynamicBlankScratchpadDrawer = dynamic(
  () =>
    import("@/components/workbench/blank-scratchpad-drawer").then(
      (mod) => mod.BlankScratchpadDrawer,
    ),
  { ssr: false },
);

type QueueStatusFilter = "all" | "unanswered" | "wrong";
const JUMP_PAGE_SIZE = 30;

const QBANK_DRILL_HOTKEYS: readonly HotkeyHelpItem[] = [
  { keys: ["A–D", "1–4"], label: "选中选项" },
  { keys: ["Enter"], label: "提交判定 / 判后进下一题" },
  { keys: ["←", "→"], label: "上一题 / 下一题" },
  { keys: ["P"], label: "开关空白演草纸 / 手写草稿" },
  { keys: ["?"], label: "打开 / 关闭本速查卡" },
];

interface QbankDrillResumeState {
  statusFilter: QueueStatusFilter;
  setFilter: number | "all";
  cursor: number;
}

function isQueueStatusFilter(value: unknown): value is QueueStatusFilter {
  return value === "all" || value === "unanswered" || value === "wrong";
}

export function QbankDrillWorkbench({
  initialData,
  initialCursor = 0,
}: {
  initialData: QbankDrillPageData;
  initialCursor?: number;
}) {
  const { openMobileNav } = useAppShell();
  const {
    definition,
    courseKey,
    mode,
    category,
    reviewTab,
    materialsById,
    items,
    counts,
  } = initialData;
  const bankKey = definition.bankKey;
  const hasRefAcc = definition.structure?.hasReferenceAccuracy !== false;
  const pitfallLabel = hasRefAcc ? "低正确率坑题" : "难题与重点题";
  const notesHeading = definition.subject === "tuxing" ? "笔记点拨" : "花生批注";

  const [snapshot, setSnapshot] = useState<CourseLearningSnapshot>(
    initialData.snapshot,
  );
  const [revealedMap, setRevealedMap] = useState<
    Record<string, QbankRevealedQuestion>
  >(() => {
    const map: Record<string, QbankRevealedQuestion> = {};
    for (const item of items) {
      if (item.revealed) map[item.question.id] = item.revealed;
    }
    return map;
  });
  const [statusFilter, setStatusFilter] = useState<QueueStatusFilter>("all");
  const [setFilter, setSetFilter] = useState<number | "all">("all");
  const [cursor, setCursor] = useState(initialCursor);
  const [jumpInput, setJumpInput] = useState("");
  const [jumpOpen, setJumpOpen] = useState(false);
  const [jumpPage, setJumpPage] = useState(
    Math.floor(initialCursor / JUMP_PAGE_SIZE),
  );
  const [mobileMaterialOpen, setMobileMaterialOpen] = useState(true);
  const [mobilePane, setMobilePane] = useState<"split" | "material" | "question">(
    "split",
  );
  const [wideMaterialPane, setWideMaterialPane] = useState(false);
  const [scratchpadOpen, setScratchpadOpen] = useState(false);
  const [blankPadOpen, setBlankPadOpen] = useState(false);
  const [hideMaterialInk, setHideMaterialInk] = useState(false);
  const resumeHydratedRef = useRef(false);

  const drillResumeKey = useMemo(
    () =>
      `kg:qbank:drill:v1:${bankKey}:${mode}:${category ?? ""}:${reviewTab}`,
    [bankKey, category, mode, reviewTab],
  );
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [peekingId, setPeekingId] = useState<string | null>(null);
  const [historyPeekMap, setHistoryPeekMap] = useState<
    Record<
      string,
      {
        revealed: QbankRevealedQuestion;
        questionState: LearningQuestionState;
        noteText: string;
      }
    >
  >({});
  const [errorState, setErrorState] = useState<{
    message: string;
    mockSetNo?: number;
  } | null>(null);
  const [locatorHighlights, setLocatorHighlights] = useState<
    Record<string, boolean>
  >({});

  const availableSetNos = useMemo(
    () => [...new Set(items.map((it) => it.setNo))].sort((a, b) => a - b),
    [items],
  );

  const visibleItems = useMemo(() => {
    return items.filter((item) => {
      if (setFilter !== "all" && item.setNo !== setFilter) return false;
      if (statusFilter === "all") return true;
      const st = snapshot.questions[item.question.id];
      const answered = (st?.attemptCount ?? 0) > 0;
      if (statusFilter === "unanswered") return !answered;
      return Boolean(
        st &&
          (st.latestAttemptCorrect === false ||
            st.firstAttemptCorrect === false ||
            st.errorTags.length > 0),
      );
    });
  }, [items, setFilter, snapshot.questions, statusFilter]);

  const safeCursor =
    visibleItems.length > 0
      ? Math.min(cursor, visibleItems.length - 1)
      : 0;
  const current = visibleItems[safeCursor] ?? null;

  const jumpToIndex = useCallback(
    (nextIndex: number) => {
      if (visibleItems.length === 0) return;
      const clamped = Math.max(0, Math.min(visibleItems.length - 1, nextIndex));
      setCursor(clamped);
      setJumpPage(Math.floor(clamped / JUMP_PAGE_SIZE));
    },
    [visibleItems.length],
  );

  // 刷新恢复 statusFilter / setFilter / cursor（优先读 URL searchParams，其次 sessionStorage）
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const params = new URLSearchParams(window.location.search);
        const urlStatus = params.get("status");
        const urlSet = params.get("set");
        const urlI = params.get("i");

        const rawSaved = window.sessionStorage.getItem(drillResumeKey);
        const saved = rawSaved
          ? (JSON.parse(rawSaved) as Partial<QbankDrillResumeState>)
          : null;

        let nextStatus: QueueStatusFilter = "all";
        if (isQueueStatusFilter(urlStatus)) nextStatus = urlStatus;
        else if (saved && isQueueStatusFilter(saved.statusFilter)) {
          nextStatus = saved.statusFilter;
        }

        let nextSet: number | "all" = "all";
        if (urlSet !== null && urlSet !== "all") {
          const parsedSet = Number(urlSet);
          if (
            Number.isInteger(parsedSet) &&
            availableSetNos.includes(parsedSet)
          ) {
            nextSet = parsedSet;
          }
        } else if (
          urlSet === null &&
          saved &&
          typeof saved.setFilter === "number" &&
          availableSetNos.includes(saved.setFilter)
        ) {
          nextSet = saved.setFilter;
        }

        let nextCursor = initialCursor;
        if (urlI !== null) {
          const parsedI = Number(urlI);
          if (Number.isInteger(parsedI) && parsedI >= 1) {
            nextCursor = Math.max(0, parsedI - 1);
          }
        } else if (saved && typeof saved.cursor === "number" && saved.cursor >= 0) {
          nextCursor = saved.cursor;
        }

        setStatusFilter(nextStatus);
        setSetFilter(nextSet);
        setCursor(nextCursor);
        setJumpPage(Math.floor(nextCursor / JUMP_PAGE_SIZE));
      } catch {
        // 忽略无效存储
      } finally {
        resumeHydratedRef.current = true;
      }
    }, 0);
    return () => window.clearTimeout(timer);
    // 仅在队列键切换或挂载时恢复一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drillResumeKey]);

  // 将 statusFilter / setFilter / cursor 同步至 sessionStorage 与 URL（replaceState 不触发服务端重挂载）
  useEffect(() => {
    if (!resumeHydratedRef.current) return;
    try {
      const payload: QbankDrillResumeState = {
        statusFilter,
        setFilter,
        cursor: safeCursor,
      };
      window.sessionStorage.setItem(drillResumeKey, JSON.stringify(payload));
    } catch {
      // 忽略
    }
    try {
      const url = new URL(window.location.href);
      if (statusFilter === "all") url.searchParams.delete("status");
      else url.searchParams.set("status", statusFilter);
      if (setFilter === "all") url.searchParams.delete("set");
      else url.searchParams.set("set", String(setFilter));
      if (safeCursor <= 0) url.searchParams.delete("i");
      else url.searchParams.set("i", String(safeCursor + 1));
      window.history.replaceState(null, "", `${url.pathname}${url.search}`);
    } catch {
      // 忽略
    }
  }, [drillResumeKey, safeCursor, setFilter, statusFilter]);

  const currentHasMaterialBlocks = Boolean(
    current && (materialsById[current.materialId]?.blocks.length ?? 0) > 0,
  );

  useDrillShortcuts({
    enabled: visibleItems.length > 0,
    onPrev: safeCursor > 0 ? () => jumpToIndex(safeCursor - 1) : undefined,
    onNext:
      safeCursor < visibleItems.length - 1
        ? () => jumpToIndex(safeCursor + 1)
        : undefined,
    onToggleScratchpad: currentHasMaterialBlocks
      ? () => setBlankPadOpen((v) => !v)
      : undefined,
  });

  const handleServerSubmit = useCallback(
    async (questionId: string, choice: string, durationMs: number) => {
      setSubmittingId(questionId);
      setErrorState(null);
      try {
        const res = await postQbank({
          action: "submit-question",
          bankKey,
          questionId,
          choice,
          durationMs,
        });
        const revealed = res.revealed as QbankRevealedQuestion;
        const qState = res.questionState as LearningQuestionState | null;
        setRevealedMap((prev) => ({ ...prev, [questionId]: revealed }));
        setHistoryPeekMap((prev) => {
          if (!(questionId in prev)) return prev;
          const next = { ...prev };
          delete next[questionId];
          return next;
        });
        if (qState) {
          setSnapshot((prev) => ({
            ...prev,
            questions: { ...prev.questions, [questionId]: qState },
          }));
        }
      } catch (error) {
        if (error instanceof QbankApiError && error.status === 409) {
          setErrorState({ message: error.message, mockSetNo: error.setNo });
        } else {
          setErrorState({
            message: error instanceof Error ? error.message : "提交失败",
          });
        }
      } finally {
        setSubmittingId(null);
      }
    },
    [bankKey],
  );

  const saveQbankAnnotation = useCallback(
    (targetId: string, strokesJson: string, aspect: number | null) => {
      const updatedAt = Date.now();
      setSnapshot((prev) => ({
        ...prev,
        annotations: {
          ...prev.annotations,
          [targetId]: {
            courseKey,
            targetId,
            strokesJson,
            aspect,
            updatedAt,
          },
        },
      }));
      void postQbank({
        action: "save-annotation",
        bankKey,
        targetId,
        strokesJson,
        aspect,
      }).catch(() => undefined);
    },
    [bankKey, courseKey],
  );

  const handleToggleHistoryPeek = useCallback(
    async (questionId: string) => {
      if (historyPeekMap[questionId]) {
        setHistoryPeekMap((prev) => {
          const next = { ...prev };
          delete next[questionId];
          return next;
        });
        return;
      }
      setPeekingId(questionId);
      setErrorState(null);
      try {
        const res = await fetch(
          `/api/qbank?mode=reveal-attempted&bankKey=${encodeURIComponent(bankKey)}&questionId=${encodeURIComponent(questionId)}`,
          { cache: "no-store" },
        );
        const data = (await res.json().catch(() => ({}))) as Record<
          string,
          unknown
        >;
        if (!res.ok) {
          throw new QbankApiError(
            typeof data.error === "string"
              ? data.error
              : `查看历史解析失败 (${res.status})`,
            {
              status: res.status,
              code: typeof data.code === "string" ? data.code : undefined,
              setNo: typeof data.setNo === "number" ? data.setNo : undefined,
            },
          );
        }
        setHistoryPeekMap((prev) => ({
          ...prev,
          [questionId]: {
            revealed: data.revealed as QbankRevealedQuestion,
            questionState: data.questionState as LearningQuestionState,
            noteText: typeof data.noteText === "string" ? data.noteText : "",
          },
        }));
      } catch (error) {
        if (error instanceof QbankApiError && error.status === 409) {
          setErrorState({ message: error.message, mockSetNo: error.setNo });
        } else {
          setErrorState({
            message:
              error instanceof Error ? error.message : "查看历史解析失败",
          });
        }
      } finally {
        setPeekingId(null);
      }
    },
    [bankKey, historyPeekMap],
  );

  const headingLabel =
    mode === "category"
      ? `题型专项 · ${category ?? "全部"}`
      : mode === "pitfall"
        ? hasRefAcc
          ? "低正确率坑题专项（< 60%）"
          : `${pitfallLabel}专项`
        : reviewTab === "due"
          ? "FSRS-6 到期复习"
          : reviewTab === "favorite"
            ? "收藏题目复习"
            : "错题本复习";

  const totalJumpPages = Math.max(
    1,
    Math.ceil(visibleItems.length / JUMP_PAGE_SIZE),
  );
  const clampedJumpPage = Math.min(jumpPage, totalJumpPages - 1);
  const jumpSliceStart = clampedJumpPage * JUMP_PAGE_SIZE;
  const jumpSlice = visibleItems.slice(
    jumpSliceStart,
    jumpSliceStart + JUMP_PAGE_SIZE,
  );

  return (
    <LearningSessionProvider initialSnapshot={snapshot}>
      <div className={cn("min-w-0 space-y-4", blankPadOpen && "pb-72")}>
        <header className="sticky top-0 z-30 -mx-4 flex h-14 items-center justify-between gap-2 border-b-2 border-line-strong bg-canvas px-4 lg:-mx-10 lg:px-10">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={openMobileNav}
              aria-label="打开导航"
              className="riso-tool tap-expand inline-flex size-9 shrink-0 items-center justify-center text-ink lg:hidden"
            >
              <Menu className="size-4" aria-hidden />
            </button>
            <Link
              href={`/qbank?bank=${encodeURIComponent(bankKey)}`}
              className="tap-expand inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full border border-line-sheet bg-surface px-2.5 py-1 text-xs font-medium text-ink hover:bg-surface-2"
            >
              <ArrowLeft className="size-3.5" aria-hidden />
              <span className="hidden sm:inline">返回题库</span>
            </Link>
            <h1
              title={headingLabel}
              className="truncate font-display text-sm font-bold text-ink"
            >
              {headingLabel}
            </h1>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="font-mono text-xs num text-muted">
              {visibleItems.length > 0
                ? `${safeCursor + 1} / ${visibleItems.length}`
                : "0 / 0"}
            </span>
            <HotkeyHelpButton items={QBANK_DRILL_HOTKEYS} compact />
            <ThemeToggle />
          </div>
        </header>

        {/* 顶层 3 态专项模式切换（全模式常驻可见） */}
        <div className="space-y-2.5">
          <nav
            className="flex flex-wrap items-center gap-2"
            aria-label="专项模式切换"
          >
            <Link
              href={`/qbank/${bankKey}/drill?mode=pitfall`}
              className={cn(
                "tap-control inline-flex min-h-9 items-center gap-1.5 rounded-full border-2 px-3 py-1 text-xs font-medium transition-colors",
                mode === "pitfall"
                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink shadow-control"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              <Flame className="size-3.5 text-negative" aria-hidden />
              {pitfallLabel}
              <span className="font-mono num">{counts.pitfall}</span>
            </Link>
            <Link
              href={`/qbank/${bankKey}/drill?mode=category`}
              className={cn(
                "tap-control inline-flex min-h-9 items-center gap-1.5 rounded-full border-2 px-3 py-1 text-xs font-medium transition-colors",
                mode === "category"
                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink shadow-control"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              <Layers className="size-3.5" aria-hidden />
              按题型分类
            </Link>
            <Link
              href={`/qbank/${bankKey}/drill?mode=review&tab=${counts.due > 0 ? "due" : "wrong"}`}
              className={cn(
                "tap-control inline-flex min-h-9 items-center gap-1.5 rounded-full border-2 px-3 py-1 text-xs font-medium transition-colors",
                mode === "review"
                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink shadow-control"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              <RotateCcw className="size-3.5" aria-hidden />
              复习与错题
              <span className="font-mono num">
                {counts.due}/{counts.wrong}
              </span>
            </Link>
          </nav>

          {/* 二级子队列切换 */}
          {mode === "category" ? (
            <nav className="flex flex-wrap gap-2" aria-label="题型分类切换">
              {initialData.availableCategories.map((cat) => (
                <Link
                  key={cat}
                  href={`/qbank/${bankKey}/drill?mode=category&category=${encodeURIComponent(cat)}`}
                  className={cn(
                    "tap-control inline-flex min-h-9 items-center rounded-full border px-3 py-1 text-xs font-medium",
                    cat === category
                      ? "border-line-strong bg-riso-mint font-bold text-riso-ink"
                      : "border-line bg-surface text-muted hover:text-ink",
                  )}
                >
                  {cat}
                </Link>
              ))}
            </nav>
          ) : null}

          {mode === "review" ? (
            <nav className="flex flex-wrap gap-2" aria-label="复习队列切换">
              <Link
                href={`/qbank/${bankKey}/drill?mode=review&tab=due`}
                className={cn(
                  "tap-control inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium",
                  reviewTab === "due"
                    ? "border-line-strong bg-riso-mint font-bold text-riso-ink"
                    : "border-line bg-surface text-muted hover:text-ink",
                )}
              >
                到期复习 <span className="font-mono num">{counts.due}</span>
              </Link>
              <Link
                href={`/qbank/${bankKey}/drill?mode=review&tab=wrong`}
                className={cn(
                  "tap-control inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium",
                  reviewTab === "wrong"
                    ? "border-line-strong bg-riso-mint font-bold text-riso-ink"
                    : "border-line bg-surface text-muted hover:text-ink",
                )}
              >
                错题本 <span className="font-mono num">{counts.wrong}</span>
              </Link>
              <Link
                href={`/qbank/${bankKey}/drill?mode=review&tab=favorite`}
                className={cn(
                  "tap-control inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium",
                  reviewTab === "favorite"
                    ? "border-line-strong bg-riso-mint font-bold text-riso-ink"
                    : "border-line bg-surface text-muted hover:text-ink",
                )}
              >
                收藏 <span className="font-mono num">{counts.favorite}</span>
              </Link>
            </nav>
          ) : null}

          {/* 大队列筛选与快速跳题工具条 */}
          {items.length > 0 ? (
            <div className="riso-sheet space-y-2.5 px-3.5 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { key: "all", label: "全部" },
                      { key: "unanswered", label: "仅未做" },
                      { key: "wrong", label: "曾错/标错" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => {
                        setStatusFilter(opt.key);
                        setCursor(0);
                        setJumpPage(0);
                      }}
                      className={cn(
                        "tap-control rounded-full border px-2.5 py-1 text-2xs font-medium transition-colors",
                        statusFilter === opt.key
                          ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                          : "border-line bg-surface text-muted hover:text-ink",
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}

                  {availableSetNos.length > 1 ? (
                    <label className="inline-flex items-center gap-1 text-2xs text-muted">
                      <span className="sr-only">按套卷筛选</span>
                      <select
                        aria-label="按套卷筛选"
                        value={setFilter === "all" ? "all" : String(setFilter)}
                        onChange={(e) => {
                          const v = e.target.value;
                          setSetFilter(v === "all" ? "all" : Number(v));
                          setCursor(0);
                          setJumpPage(0);
                        }}
                        className="rounded-control border border-line bg-surface px-2 py-1 font-mono text-2xs text-ink"
                      >
                        <option value="all">全部套卷（{items.length}题）</option>
                        {availableSetNos.map((no) => (
                          <option key={no} value={String(no)}>
                            第 {padSetNo(no)} 套
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <form
                    className="inline-flex items-center gap-1"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const target = Number(jumpInput.trim());
                      if (
                        Number.isInteger(target) &&
                        target >= 1 &&
                        target <= visibleItems.length
                      ) {
                        jumpToIndex(target - 1);
                        setJumpInput("");
                      }
                    }}
                  >
                    <label htmlFor="drill-jump-input" className="text-2xs text-muted">
                      跳至第
                    </label>
                    <input
                      id="drill-jump-input"
                      type="number"
                      min={1}
                      max={Math.max(1, visibleItems.length)}
                      value={jumpInput}
                      onChange={(e) => setJumpInput(e.target.value)}
                      placeholder={String(safeCursor + 1)}
                      className="w-16 rounded-control border border-line bg-surface px-2 py-1 font-mono text-2xs num text-ink"
                    />
                    <button
                      type="submit"
                      className="tap-control rounded-control border border-line-sheet bg-surface px-2.5 py-1 text-2xs font-semibold text-ink hover:bg-surface-2"
                    >
                      跳转
                    </button>
                  </form>

                  <button
                    type="button"
                    aria-expanded={jumpOpen}
                    onClick={() => setJumpOpen((v) => !v)}
                    className={cn(
                      "tap-control inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-2xs font-medium",
                      jumpOpen
                        ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                        : "border-line bg-surface text-ink hover:bg-surface-2",
                    )}
                  >
                    <Grid2X2 className="size-3" aria-hidden />
                    题号跳板
                  </button>
                </div>
              </div>

              {jumpOpen && visibleItems.length > 0 ? (
                <div className="space-y-2 border-t border-line pt-2.5">
                  <div className="flex items-center justify-between gap-2 text-2xs text-muted">
                    <span className="font-mono num">
                      第 {jumpSliceStart + 1}–
                      {Math.min(
                        jumpSliceStart + JUMP_PAGE_SIZE,
                        visibleItems.length,
                      )}{" "}
                      题（共 {visibleItems.length} 题）
                    </span>
                    {totalJumpPages > 1 ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={clampedJumpPage <= 0}
                          onClick={() =>
                            setJumpPage((p) => Math.max(0, p - 1))
                          }
                          className="tap-compact rounded-control border border-line bg-surface px-2 py-0.5 text-2xs text-ink disabled:opacity-40"
                        >
                          上一页
                        </button>
                        <span className="font-mono num">
                          {clampedJumpPage + 1}/{totalJumpPages}
                        </span>
                        <button
                          type="button"
                          disabled={clampedJumpPage >= totalJumpPages - 1}
                          onClick={() =>
                            setJumpPage((p) =>
                              Math.min(totalJumpPages - 1, p + 1),
                            )
                          }
                          className="tap-compact rounded-control border border-line bg-surface px-2 py-0.5 text-2xs text-ink disabled:opacity-40"
                        >
                          下一页
                        </button>
                      </div>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-6 gap-1 sm:grid-cols-10">
                    {jumpSlice.map((it, offset) => {
                      const idx = jumpSliceStart + offset;
                      const st = snapshot.questions[it.question.id];
                      const answered = (st?.attemptCount ?? 0) > 0;
                      const latestOk = st?.latestAttemptCorrect === true;
                      const latestBad = st?.latestAttemptCorrect === false;
                      return (
                        <button
                          key={it.question.id}
                          type="button"
                          onClick={() => {
                            jumpToIndex(idx);
                            setJumpOpen(false);
                          }}
                          className={cn(
                            "tap-compact flex min-h-8 items-center justify-center rounded-[4px] border font-mono text-2xs num transition-colors",
                            idx === safeCursor
                              ? "border-line-strong bg-riso-butter font-bold text-riso-ink ring-1 ring-line-strong"
                              : latestOk
                                ? "border-positive/40 bg-positive-soft text-positive"
                                : latestBad
                                  ? "border-negative/40 bg-negative-soft text-negative"
                                  : answered
                                    ? "border-mark/40 bg-mark/20 text-ink"
                                    : "border-line bg-surface text-muted hover:text-ink",
                          )}
                        >
                          {idx + 1}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {errorState ? (
          <div
            role="alert"
            className="riso-sheet flex flex-wrap items-center justify-between gap-2 border-negative/60 bg-negative-soft px-4 py-2.5 text-xs font-medium text-negative"
          >
            <span>{errorState.message}</span>
            {errorState.mockSetNo ? (
              <Link
                href={`/qbank/${bankKey}/set/${errorState.mockSetNo}?mode=mock`}
                className="riso-pill tap-control inline-flex min-h-8 items-center gap-1 bg-riso-butter px-3 py-1 text-2xs font-bold text-riso-ink"
              >
                返回第 {padSetNo(errorState.mockSetNo)} 套继续模考
                <ArrowRight className="size-3" aria-hidden />
              </Link>
            ) : null}
          </div>
        ) : null}

        {!current ? (
          <div className="riso-card space-y-3 p-8 text-center">
            <p className="font-display text-lg font-bold text-ink">
              {items.length > 0
                ? "当前筛选条件下暂无匹配题目"
                : "当前队列暂无待练题目"}
            </p>
            <p className="text-xs text-muted">
              {items.length > 0
                ? "可切换回「全部」筛选条件继续练习。"
                : mode === "review" && reviewTab === "due" && counts.wrong > 0
                  ? `今日暂无 FSRS 到期题，但错题本已有 ${counts.wrong} 道活跃错题可直接盲测重做。`
                  : "可先刷整套模考或按" + pitfallLabel + " / 题型分类专项突破。"}
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              {items.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter("all");
                    setSetFilter("all");
                    setCursor(0);
                  }}
                  className="riso-pill tap-control inline-flex min-h-10 items-center bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink"
                >
                  重置筛选查看全部（{items.length}）
                </button>
              ) : null}
              {mode === "review" && reviewTab === "due" && counts.wrong > 0 ? (
                <Link
                  href={`/qbank/${bankKey}/drill?mode=review&tab=wrong`}
                  className="riso-pill tap-control inline-flex min-h-10 items-center bg-accent px-4 py-2 text-xs font-bold text-accent-ink hover:bg-accent-strong"
                >
                  去刷错题本（{counts.wrong}）
                </Link>
              ) : null}
              {counts.pitfall > 0 && mode !== "pitfall" ? (
                <Link
                  href={`/qbank/${bankKey}/drill?mode=pitfall`}
                  className="riso-pill tap-control inline-flex min-h-10 items-center bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink"
                >
                  去练{pitfallLabel}（{counts.pitfall}）
                </Link>
              ) : null}
              <Link
                href={`/qbank?bank=${encodeURIComponent(bankKey)}`}
                className="riso-pill tap-control inline-flex min-h-10 items-center bg-surface px-4 py-2 text-xs font-semibold text-ink hover:bg-surface-2"
              >
                返回题库首页
              </Link>
            </div>
          </div>
        ) : (
          (() => {
            const currentMaterial = materialsById[current.materialId];
            if (!currentMaterial) return null;
            const submittedRev = revealedMap[current.question.id];
            const peeked = !submittedRev
              ? historyPeekMap[current.question.id]
              : undefined;
            const rev = submittedRev ?? peeked?.revealed;
            const qIR = qbankQuestionToIR(current.question, rev);
            const lessonId = qIR.lessonId;
            const rawState = snapshot.questions[current.question.id];
            const hasHistoryAttempt = Boolean(
              rawState &&
                (rawState.attemptCount > 0 ||
                  (rawState.currentChoice !== null &&
                    rawState.currentChoice !== undefined)),
            );
            const isBlindReviewState =
              mode === "review" && !submittedRev && !peeked;
            const effectiveState = isBlindReviewState
              ? rawState
                ? { ...rawState, currentChoice: null, currentCorrect: null }
                : undefined
              : peeked
                ? {
                    ...peeked.questionState,
                    currentChoice:
                      peeked.questionState.currentChoice ?? "__GIVE_UP__",
                  }
                : rawState;
            const effectiveNoteText = isBlindReviewState
              ? ""
              : (peeked?.noteText ??
                snapshot.notes[current.question.id]?.noteText ??
                "");
            const isStandaloneMaterial = currentMaterial.blocks.length === 0;
            const hasTableInMaterial = currentMaterial.blocks.some(
              (b) => b.type === "table",
            );
            // 盲测重做态下隐藏历史笔迹防剧透，仅用独立临时草稿键
            const inkTargetId = isStandaloneMaterial
              ? isBlindReviewState
                ? `q:${current.question.id}:drill`
                : `q:${current.question.id}`
              : isBlindReviewState
                ? `mat:${currentMaterial.id}:drill:${current.question.id}`
                : `mat:${currentMaterial.id}`;
            const savedInk = snapshot.annotations[inkTargetId];
            const scratchpadStorage: CustomScratchpadStorage = {
              strokesJson: savedInk?.strokesJson,
              aspect: savedInk?.aspect ?? null,
              updatedAt: savedInk?.updatedAt,
              onSave: (strokesJson, aspect) =>
                saveQbankAnnotation(inkTargetId, strokesJson, aspect),
            };
            const adapter = {
              questionState: effectiveState,
              submitAnswer: () => undefined,
              saveDraft: (input: {
                questionId: string;
                lessonId: string;
                choice: string | null;
                excludedKeys: string[];
                payload?: string | null;
              }) => {
                void postQbank({ action: "save-draft", bankKey, ...input }).catch(
                  () => undefined,
                );
              },
              redoQuestions: (questionIds: string[]) => {
                setHistoryPeekMap((prev) => {
                  const next = { ...prev };
                  for (const qId of questionIds) delete next[qId];
                  return next;
                });
                setSnapshot((prev) => {
                  const nextQs = { ...prev.questions };
                  for (const qId of questionIds) {
                    const st = nextQs[qId];
                    if (st) {
                      nextQs[qId] = {
                        ...st,
                        currentChoice: null,
                        currentCorrect: null,
                      };
                    }
                  }
                  return { ...prev, questions: nextQs };
                });
                setRevealedMap((prev) => {
                  const next = { ...prev };
                  for (const qId of questionIds) delete next[qId];
                  return next;
                });
                void postQbank({
                  action: "redo-questions",
                  bankKey,
                  questionIds,
                }).catch(() => undefined);
              },
              setErrorTags: (qId: string, tags: LearningErrorTag[]) => {
                setSnapshot((prev) => {
                  const st =
                    prev.questions[qId] ??
                    emptyQbankQuestionState(courseKey, qId, lessonId);
                  return {
                    ...prev,
                    questions: { ...prev.questions, [qId]: { ...st, errorTags: tags } },
                  };
                });
                void postQbank({
                  action: "set-error-tags",
                  bankKey,
                  questionId: qId,
                  tags,
                }).catch(() => undefined);
              },
              toggleFavorite: (qId: string, lId?: string) => {
                setSnapshot((prev) => {
                  const st =
                    prev.questions[qId] ??
                    emptyQbankQuestionState(courseKey, qId, lId ?? lessonId);
                  return {
                    ...prev,
                    questions: {
                      ...prev.questions,
                      [qId]: { ...st, favorite: !st.favorite },
                    },
                  };
                });
                void postQbank({
                  action: "toggle-favorite",
                  bankKey,
                  questionId: qId,
                  lessonId: lId ?? lessonId,
                }).catch(() => undefined);
              },
              noteText: effectiveNoteText,
              onSaveNote: (qId: string, text: string, lId?: string) => {
                setSnapshot((prev) => ({
                  ...prev,
                  notes: {
                    ...prev.notes,
                    [qId]: {
                      courseKey,
                      targetId: qId,
                      lessonId: lId ?? lessonId,
                      noteText: text,
                      updatedAt: Date.now(),
                    },
                  },
                }));
                void postQbank({
                  action: "save-note",
                  bankKey,
                  targetId: qId,
                  noteText: text,
                  lessonId: lId ?? lessonId,
                }).catch(() => undefined);
              },
            };

            const peekBanner =
              mode === "review" && !submittedRev && hasHistoryAttempt ? (
                <div className="riso-sheet flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-xs">
                  <span className="text-muted">
                    {peeked
                      ? "当前为只读历史复盘视图（不新增答题尝试记录）"
                      : "已自动隐藏历史答案、解析与笔记，支持盲测主动回忆重做"}
                  </span>
                  <button
                    type="button"
                    disabled={peekingId === current.question.id}
                    onClick={() =>
                      void handleToggleHistoryPeek(current.question.id)
                    }
                    className={cn(
                      "tap-control inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors disabled:opacity-50",
                      peeked
                        ? "border-line-strong bg-riso-butter text-riso-ink"
                        : "border-line-sheet bg-surface text-ink hover:border-line-strong hover:bg-surface-2",
                    )}
                  >
                    {peeked ? (
                      <>
                        <EyeOff className="size-3.5" aria-hidden />
                        返回盲测重做
                      </>
                    ) : (
                      <>
                        <Eye className="size-3.5" aria-hidden />
                        {peekingId === current.question.id
                          ? "加载中..."
                          : "查看历史解析/笔记"}
                      </>
                    )}
                  </button>
                </div>
              ) : null;

            const navFooter = (
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={safeCursor <= 0}
                  onClick={() => jumpToIndex(safeCursor - 1)}
                  className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-surface px-4 py-2 text-xs font-semibold text-ink disabled:opacity-40"
                >
                  <ArrowLeft className="size-3.5" aria-hidden />
                  上一题
                </button>
                <button
                  type="button"
                  disabled={safeCursor >= visibleItems.length - 1}
                  onClick={() => jumpToIndex(safeCursor + 1)}
                  className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink disabled:opacity-40"
                >
                  下一题
                  <ArrowRight className="size-3.5" aria-hidden />
                </button>
              </div>
            );

            if (isStandaloneMaterial) {
              return (
                <div className="mx-auto max-w-4xl space-y-3">
                  {peekBanner}
                  <PracticeQuestionView
                    key={`${current.question.id}:${peeked ? "peek" : "active"}`}
                    question={qIR}
                    indexLabel={`${current.setTitle} · 第 ${current.question.questionNo} 题`}
                    courseKey={courseKey}
                    sessionAdapter={adapter}
                    showScratchpad={true}
                    scratchpadTargetId={inkTargetId}
                    customScratchpadStorage={scratchpadStorage}
                    hideSharedMaterial={true}
                    globalShortcuts
                    hideSourceBeforeSubmit
                    hideDefaultAnalysis
                    hideDefaultErrorTagLink
                    onNextQuestion={
                      safeCursor < visibleItems.length - 1
                        ? () => jumpToIndex(safeCursor + 1)
                        : undefined
                    }
                    submittingServer={submittingId === current.question.id}
                    onServerSubmit={(choice, durationMs) =>
                      handleServerSubmit(current.question.id, choice, durationMs)
                    }
                    postSubmitExtra={
                      rev ? (
                        <QbankAnalysisCard
                          bankKey={bankKey}
                          revealed={rev}
                          hasReferenceAccuracy={hasRefAcc}
                          notesHeading={notesHeading}
                        />
                      ) : null
                    }
                  />
                  {navFooter}
                </div>
              );
            }

            const hasSavedMaterialStrokes = Boolean(
              savedInk?.strokesJson &&
                savedInk.strokesJson !== "[]" &&
                savedInk.strokesJson.trim() !== "",
            );
            const effectiveMaterialStorage: CustomScratchpadStorage =
              hideMaterialInk && !scratchpadOpen
                ? { ...scratchpadStorage, strokesJson: undefined }
                : scratchpadStorage;

            return (
              <div className="space-y-3">
                <div className="sticky top-[56px] z-20 -mx-4 flex items-center justify-between gap-2 border-b border-line bg-canvas px-4 py-1.5 lg:hidden">
                  <div
                    role="tablist"
                    aria-label="移动端材料与题目切换"
                    className="inline-flex rounded-full border border-line-strong bg-surface-2 p-0.5"
                  >
                    {(
                      [
                        { key: "split", label: "上下双窗" },
                        { key: "material", label: "看材料" },
                        { key: "question", label: "做题" },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        role="tab"
                        aria-selected={mobilePane === tab.key}
                        onClick={() => setMobilePane(tab.key)}
                        className={cn(
                          "tap-control min-h-9 rounded-full px-3 py-1 text-2xs font-semibold transition-colors",
                          mobilePane === tab.key
                            ? "bg-riso-butter text-riso-ink shadow-control"
                            : "text-muted hover:text-ink",
                        )}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setBlankPadOpen((v) => !v)}
                    aria-pressed={blankPadOpen}
                    className={cn(
                      "tap-control inline-flex min-h-9 items-center gap-1 rounded-full border px-3 py-1 text-2xs font-semibold",
                      blankPadOpen
                        ? "border-line-strong bg-riso-butter text-riso-ink"
                        : "border-line bg-surface text-ink",
                    )}
                  >
                    <Pencil className="size-3.5" aria-hidden />
                    演草纸
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
                <aside
                  className={cn(
                    "min-w-0 lg:sticky lg:top-[calc(var(--sticky-chrome-h,56px)+1rem)] lg:max-h-[calc(100dvh-var(--sticky-chrome-h,56px)-2rem)] lg:overflow-y-auto",
                    mobilePane === "question" && "hidden lg:block",
                    mobilePane === "split" &&
                      "max-h-[38dvh] overflow-y-auto rounded-card border border-line-sheet md:max-h-[42dvh] lg:max-h-[calc(100dvh-var(--sticky-chrome-h,56px)-2rem)] lg:border-0",
                    wideMaterialPane ? "lg:col-span-7" : "lg:col-span-5",
                  )}
                >
                  <section className="riso-sheet relative space-y-3 p-4">
                    <LazyQuestionScratchpad
                      questionId={inkTargetId}
                      courseKey={courseKey}
                      editing={scratchpadOpen}
                      onExit={() => setScratchpadOpen(false)}
                      customStorage={effectiveMaterialStorage}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
                      <span className="text-xs font-bold text-ink">
                        {current.setTitle} · {currentMaterial.title}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {hasTableInMaterial ? (
                          <button
                            type="button"
                            onClick={() => setWideMaterialPane((v) => !v)}
                            aria-pressed={wideMaterialPane}
                            className="hidden items-center gap-1 rounded-control border border-line bg-surface px-2 py-1 text-2xs font-medium text-muted hover:border-line-strong hover:text-ink lg:inline-flex"
                          >
                            {wideMaterialPane ? (
                              <>
                                <Minimize2 className="size-3" aria-hidden />
                                恢复分栏
                              </>
                            ) : (
                              <>
                                <Maximize2 className="size-3" aria-hidden />
                                宽栏看表
                              </>
                            )}
                          </button>
                        ) : null}
                        <LazyQuestionScratchpadButton
                          questionId={inkTargetId}
                          courseKey={courseKey}
                          editing={scratchpadOpen}
                          onToggle={() => {
                            setHideMaterialInk(false);
                            setScratchpadOpen((v) => !v);
                          }}
                          customStorage={effectiveMaterialStorage}
                        />
                        {hasSavedMaterialStrokes ? (
                          <button
                            type="button"
                            onClick={() => setHideMaterialInk((v) => !v)}
                            aria-pressed={hideMaterialInk}
                            className={cn(
                              "tap-control inline-flex items-center gap-1 rounded-control border px-2 py-1 text-2xs font-medium",
                              hideMaterialInk
                                ? "border-mark bg-mark-soft text-mark"
                                : "border-line bg-surface text-muted hover:text-ink",
                            )}
                          >
                            {hideMaterialInk ? (
                              <>
                                <Eye className="size-3" aria-hidden />
                                显示笔迹
                              </>
                            ) : (
                              <>
                                <EyeOff className="size-3" aria-hidden />
                                隐藏笔迹
                              </>
                            )}
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => setBlankPadOpen((v) => !v)}
                          aria-pressed={blankPadOpen}
                          className={cn(
                            "tap-control inline-flex items-center gap-1 rounded-control border px-2.5 py-1 text-xs font-semibold transition-colors",
                            blankPadOpen
                              ? "border-line-strong bg-riso-butter text-riso-ink"
                              : "border-line bg-surface text-ink hover:border-line-strong hover:bg-surface-2",
                          )}
                        >
                          <Pencil className="size-3.5" aria-hidden />
                          空白演草纸 (P)
                        </button>
                        <button
                          type="button"
                          aria-expanded={mobileMaterialOpen}
                          onClick={() => setMobileMaterialOpen((v) => !v)}
                          className="tap-control inline-flex items-center gap-1 rounded-control border border-line bg-surface px-2 py-1 text-2xs font-medium text-ink lg:hidden"
                        >
                          {mobileMaterialOpen ? (
                            <>
                              <ChevronUp className="size-3" aria-hidden />
                              收起
                            </>
                          ) : (
                            <>
                              <ChevronDown className="size-3" aria-hidden />
                              展开
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                    <div className={cn(!mobileMaterialOpen && "hidden lg:block")}>
                      <QbankMaterialBlocks
                        bankKey={bankKey}
                        blocks={currentMaterial.blocks}
                        locators={rev?.materialLocators}
                        highlightEnabled={Boolean(
                          rev && locatorHighlights[current.question.id],
                        )}
                      />
                    </div>
                  </section>
                </aside>

                <div
                  className={cn(
                    "min-w-0 space-y-3",
                    mobilePane === "material" && "hidden lg:block",
                    mobilePane === "split" &&
                      "md:max-h-[48dvh] md:overflow-y-auto md:pr-1 lg:max-h-none lg:overflow-visible lg:pr-0",
                    wideMaterialPane ? "lg:col-span-5" : "lg:col-span-7",
                  )}
                >
                  {peekBanner}

                  <PracticeQuestionView
                    key={`${current.question.id}:${peeked ? "peek" : "active"}`}
                    question={qIR}
                    indexLabel={`${current.setTitle} · 第 ${current.question.questionNo} 题`}
                    courseKey={courseKey}
                    sessionAdapter={adapter}
                    showScratchpad={false}
                    globalShortcuts
                    hideSourceBeforeSubmit
                    hideDefaultAnalysis
                    hideDefaultErrorTagLink
                    onNextQuestion={
                      safeCursor < visibleItems.length - 1
                        ? () => jumpToIndex(safeCursor + 1)
                        : undefined
                    }
                    submittingServer={submittingId === current.question.id}
                    onServerSubmit={(choice, durationMs) =>
                      handleServerSubmit(current.question.id, choice, durationMs)
                    }
                    postSubmitExtra={
                      rev ? (
                        <QbankAnalysisCard
                          bankKey={bankKey}
                          revealed={rev}
                          hasReferenceAccuracy={hasRefAcc}
                          notesHeading={notesHeading}
                          locatorHighlighted={Boolean(
                            locatorHighlights[current.question.id],
                          )}
                          locatorMatchKind={
                            analyzeMaterialLocatorMatches(
                              currentMaterial.blocks,
                              rev.materialLocators,
                            ).kind
                          }
                          onToggleLocatorHighlight={() =>
                            setLocatorHighlights((prev) => ({
                              ...prev,
                              [current.question.id]: !prev[current.question.id],
                            }))
                          }
                        />
                      ) : null
                    }
                  />

                  {navFooter}
                </div>
                </div>

                {blankPadOpen ? (
                  <DynamicBlankScratchpadDrawer
                    open={true}
                    onClose={() => setBlankPadOpen(false)}
                    sheetKey={`drill:${current.question.id}`}
                    sheetLabel={`${current.setTitle} · 第 ${current.question.questionNo} 题演草纸`}
                  />
                ) : null}
              </div>
            );
          })()
        )}
      </div>
    </LearningSessionProvider>
  );
}
