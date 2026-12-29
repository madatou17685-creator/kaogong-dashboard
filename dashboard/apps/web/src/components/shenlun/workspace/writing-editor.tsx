"use client";

import dynamic from "next/dynamic";
import {
  useCallback,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type Ref,
} from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  Grid3X3,
  Info,
  Keyboard,
  PenTool,
  Printer,
  Scissors,
  Send,
  X,
} from "lucide-react";
import {
  createDefaultProfile,
  layoutBlock,
  withProfile,
  type ParagraphMeta,
} from "@kg/tutorial/shenlun-layout";
import type { ShenlunInputMedium } from "@kg/db";
import type { SmallCheckItem } from "@/lib/shenlun-small-checks";
import {
  findFirstOverflowRange,
  findSentenceBoundsAtOffset,
  resolveGridCellSelection,
} from "@/lib/shenlun-grid-cursor";
import type { SaveIndicator } from "@/components/shenlun/workspace/use-shenlun-workspace";
import { printShenlunGridSheet } from "@/lib/shenlun-print";
import { cn } from "@/lib/cn";

const DynamicCompressionCoachPanel = dynamic(
  () =>
    import("@/components/shenlun/workspace/compression-coach-panel").then(
      (mod) => mod.CompressionCoachPanel,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="riso-sheet p-2.5 text-2xs text-subtle">
        正在加载四刀压字教练…
      </div>
    ),
  },
);

const GRID_COLUMNS = 25;
const GRID_PROFILE = withProfile(createDefaultProfile(), {
  columns: GRID_COLUMNS,
});

const DATE_LINE_RE =
  /^(?:\d{2,4}|[×xX〇○]{2,4})年(?:\d{1,2}|[×xX]{1,2})月(?:\d{1,2}|[×xX]{1,2})日$/u;
const SECTION_HEADER_RE =
  /^(?:[一二三四五六七八九十]+[、.．]|（[一二三四五六七八九十]+）|\d+[、.．)]|存在问题|主要问题|问题[：:]|对策|建议|措施|理由|背景|时间|地点|对象|要求|方式|附[：:])/u;
const SIGNATURE_SUFFIX_RE =
  /(?:局|委|厅|府|办|会|部|院|社|中心|小组|团队|工作组|社区|村委|公司|单位|市民|居民|群众|代表|全体|家人|女儿|儿子|小[一-龥])$/u;

/**
 * 自动识别标题居中、顶格称谓与右对齐落款/日期，使 25 格预览与 A4 打印还原真实考场格纸。
 */
export function detectShenlunParagraphMetas(
  text: string,
): Array<Partial<ParagraphMeta>> {
  const rawLines = text.replace(/\r\n?/g, "\n").split("\n");
  const nonEmptyIndices = rawLines
    .map((line, idx) => ({ idx, trimmed: line.trim() }))
    .filter((item) => item.trimmed.length > 0);
  if (nonEmptyIndices.length < 2) {
    return rawLines.map(() => ({}));
  }

  const metas: Array<Partial<ParagraphMeta>> = rawLines.map(() => ({}));
  const first = nonEmptyIndices[0]!;
  // 首行满足短标题特征（无句末标点、非分条序号、非称谓冒号）→ 居中标题
  if (
    first.trimmed.length >= 3 &&
    first.trimmed.length <= 25 &&
    !/[。；？！：:，,]$/u.test(first.trimmed) &&
    !SECTION_HEADER_RE.test(first.trimmed)
  ) {
    metas[first.idx] = { kind: "title", align: "center", indentCells: 0 };
  }

  // 前 3 个非空行中以冒号结尾的短称谓行（排除小节标题）→ 顶格称谓
  for (const item of nonEmptyIndices.slice(0, 3)) {
    if (metas[item.idx]?.kind === "title") continue;
    if (
      item.trimmed.length <= 22 &&
      /[：:]$/u.test(item.trimmed) &&
      !SECTION_HEADER_RE.test(item.trimmed)
    ) {
      metas[item.idx] = { kind: "normal", align: "left", indentCells: 0 };
      break;
    }
  }

  // 末 2 个非空行检测右对齐日期与落款单位
  const last = nonEmptyIndices[nonEmptyIndices.length - 1]!;
  const prev = nonEmptyIndices[nonEmptyIndices.length - 2];
  const lastIsDate = DATE_LINE_RE.test(last.trimmed);
  if (lastIsDate) {
    metas[last.idx] = { kind: "normal", align: "right", indentCells: 0 };
    if (
      prev &&
      prev.idx !== first.idx &&
      prev.trimmed.length <= 20 &&
      !/[。；？！]$/u.test(prev.trimmed)
    ) {
      metas[prev.idx] = { kind: "normal", align: "right", indentCells: 0 };
    }
  } else if (
    last.idx !== first.idx &&
    last.trimmed.length <= 18 &&
    !/[。；？！，,]$/u.test(last.trimmed) &&
    SIGNATURE_SUFFIX_RE.test(last.trimmed)
  ) {
    metas[last.idx] = { kind: "normal", align: "right", indentCells: 0 };
  }

  return metas;
}

export function layoutShenlunText(text: string, capacity: number) {
  return layoutBlock(
    {
      blockId: "shenlun-answer",
      blockTitle: "作答",
      text,
      capacity,
      paragraphs: detectShenlunParagraphMetas(text),
    },
    GRID_PROFILE,
  );
}

export function countNonSpaceChars(text: string): number {
  return text.replace(/\s+/g, "").length;
}

export interface WritingEditorHandle {
  insertAtCursor: (
    snippet: string,
    mode?: "cursor" | "append" | "replace",
  ) => void;
  selectRange: (start: number, end: number, label?: string) => void;
}

export function WritingEditor({
  answerText,
  inputMedium,
  wordLimitMax,
  wordLimitLabel,
  printTitle,
  placeholder,
  submitLabel,
  submitting,
  saveState = "idle",
  saveError = null,
  liveChecks,
  materialCorpus = null,
  customWaterWords,
  editorRef,
  viewMode: controlledViewMode,
  onChangeViewMode,
  onChangeText,
  onChangeMedium,
  onSubmit,
}: {
  answerText: string;
  inputMedium: ShenlunInputMedium;
  wordLimitMax: number | null;
  wordLimitLabel: string | null;
  printTitle?: string;
  placeholder: string;
  submitLabel: string;
  submitting: boolean;
  saveState?: SaveIndicator;
  saveError?: string | null;
  liveChecks?: readonly SmallCheckItem[];
  materialCorpus?: string | null;
  customWaterWords?: readonly string[];
  editorRef?: Ref<WritingEditorHandle>;
  viewMode?: "text" | "grid";
  onChangeViewMode?: (next: "text" | "grid") => void;
  onChangeText: (text: string, charCount: number, gridCells: number) => void;
  onChangeMedium: (medium: ShenlunInputMedium) => void;
  onSubmit: (paperEstimatedChars?: number) => void;
}) {
  const [internalViewMode, setInternalViewMode] = useState<"text" | "grid">(
    "text",
  );
  const viewMode = controlledViewMode ?? internalViewMode;
  const setViewMode = useCallback(
    (next: "text" | "grid" | ((v: "text" | "grid") => "text" | "grid")) => {
      const resolved = typeof next === "function" ? next(viewMode) : next;
      if (onChangeViewMode) {
        onChangeViewMode(resolved);
      } else {
        setInternalViewMode(resolved);
      }
    },
    [onChangeViewMode, viewMode],
  );
  const [paperChars, setPaperChars] = useState("");
  const [activeCheckId, setActiveCheckId] = useState<string | null>(null);
  const [coachOpen, setCoachOpen] = useState(false);
  const [cursorJumpNotice, setCursorJumpNotice] = useState<{
    label: string;
    start: number;
    end: number;
    sentenceStart: number;
    sentenceEnd: number;
  } | null>(null);
  const [printFeedback, setPrintFeedback] = useState<string | null>(null);
  const paperCharsInputId = useId();
  const paperOcrTextareaId = useId();
  const keyboardTextareaId = useId();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const charCount = useMemo(() => countNonSpaceChars(answerText), [answerText]);
  const capacity = wordLimitMax ?? 1200;

  // 单次计算布局结果同时供给物理占格统计与 25 格答题纸渲染
  const gridLayout = useMemo(
    () => layoutShenlunText(answerText, capacity),
    [answerText, capacity],
  );
  const gridCells = gridLayout.physicalCellCount;

  const focusAndSelectRange = useCallback(
    (start: number, end: number, label?: string) => {
      const safeStart = Math.max(0, Math.min(answerText.length, start));
      const safeEnd = Math.max(safeStart, Math.min(answerText.length, end));
      const sent = findSentenceBoundsAtOffset(answerText, safeStart);
      const wasGrid = viewMode === "grid";

      if (inputMedium !== "keyboard") onChangeMedium("keyboard");
      if (wasGrid) setViewMode("text");

      if (label) {
        setCursorJumpNotice({
          label,
          start: safeStart,
          end: safeEnd,
          sentenceStart: sent.start,
          sentenceEnd: sent.end,
        });
      }

      const applySelection = () => {
        const el = textareaRef.current;
        if (!el) return;
        el.focus();
        el.setSelectionRange(safeStart, safeEnd);
        if (el.value.length > 0 && el.scrollHeight > el.clientHeight) {
          const ratio = safeStart / el.value.length;
          el.scrollTop = Math.max(
            0,
            Math.round((el.scrollHeight - el.clientHeight) * ratio),
          );
        }
      };

      if (wasGrid) {
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(applySelection);
        });
      } else {
        window.requestAnimationFrame(applySelection);
      }
    },
    [answerText, inputMedium, onChangeMedium, setViewMode, viewMode],
  );

  useImperativeHandle(
    editorRef,
    () => ({
      selectRange: focusAndSelectRange,
      insertAtCursor(snippet, mode = "cursor") {
        const trimmed = snippet.trim();
        if (!trimmed) return;
        let next = answerText;
        let nextCaretPos: number | null = null;

        if (mode === "replace") {
          next = trimmed;
          nextCaretPos = trimmed.length;
        } else if (
          mode === "cursor" &&
          inputMedium === "keyboard" &&
          viewMode === "text" &&
          textareaRef.current
        ) {
          const el = textareaRef.current;
          const start = el.selectionStart ?? answerText.length;
          const end = el.selectionEnd ?? answerText.length;
          const before = answerText.slice(0, start);
          const after = answerText.slice(end);
          const needSep =
            before.trim().length > 0 &&
            !/[，。；：、\n\s（(“「]$/u.test(before) &&
            !/^[，。；：、\n\s）)”」]/u.test(trimmed);
          const insertion = `${needSep ? "；" : ""}${trimmed}`;
          next = `${before}${insertion}${after}`;
          nextCaretPos = before.length + insertion.length;
        } else {
          const sep = answerText.trim().length > 0 ? "\n" : "";
          next = `${answerText}${sep}${trimmed}`;
          nextCaretPos = next.length;
        }

        const c = countNonSpaceChars(next);
        const g = layoutShenlunText(next, capacity).physicalCellCount;
        onChangeText(next, c, g);
        if (nextCaretPos !== null) {
          window.requestAnimationFrame(() => {
            if (textareaRef.current) {
              textareaRef.current.focus();
              textareaRef.current.setSelectionRange(nextCaretPos, nextCaretPos);
            }
          });
        }
      },
    }),
    [answerText, capacity, focusAndSelectRange, inputMedium, onChangeText, viewMode],
  );

  const limit = wordLimitMax ?? 0;
  const ratio = limit > 0 ? gridCells / limit : 0;
  const isOverflow = limit > 0 && gridCells > limit;
  const isSweetSpot = limit > 0 && ratio >= 0.85 && ratio <= 1.0;

  const firstOverflow = useMemo(
    () =>
      isOverflow && limit > 0
        ? findFirstOverflowRange(answerText, gridLayout.rows, limit, GRID_COLUMNS)
        : null,
    [answerText, gridLayout.rows, isOverflow, limit],
  );

  const showCoachTrigger = Boolean(
    inputMedium === "keyboard" &&
      answerText.trim().length >= 16 &&
      liveChecks?.some(
        (c) =>
          c.id === "water-words" ||
          c.id === "material-copy-heavy" ||
          c.id === "word-limit-over" ||
          c.id === "long-sentence",
      ),
  );

  const handleApplyCoachReplacement = (
    start: number,
    end: number,
    replacement: string,
  ) => {
    const next = `${answerText.slice(0, start)}${replacement}${answerText.slice(end)}`;
    const c = countNonSpaceChars(next);
    const g = layoutShenlunText(next, capacity).physicalCellCount;
    onChangeText(next, c, g);
    focusAndSelectRange(
      start,
      start + replacement.length,
      replacement ? `已替换为「${replacement}」` : "已一键删去低效水词",
    );
  };

  // 仅渲染已占行 + 2 行缓冲（大作文 1200 字也保持流畅）
  const visibleRows = useMemo(() => {
    const lastNonEmpty = gridLayout.rows.reduce(
      (last, row, idx) =>
        row.cells.some((c) => !c.empty) ? idx : last,
      -1,
    );
    const count = Math.max(8, Math.min(gridLayout.rows.length, lastNonEmpty + 3));
    return gridLayout.rows.slice(0, count);
  }, [gridLayout]);

  const saveStatusText =
    saveState === "saving"
      ? "草稿保存中…"
      : saveState === "error"
        ? `保存失败：${saveError ?? "请重试"}`
        : saveState === "saved"
          ? "已自动保存至本机"
          : "自动保存草稿至本机 learning.db";

  const parsedPaperChars = Number(paperChars);
  const paperSubmitDisabled =
    submitting ||
    (charCount === 0 &&
      (!Number.isFinite(parsedPaperChars) || parsedPaperChars <= 0));

  const handlePrintGridSheet = (blankSheet: boolean) => {
    setPrintFeedback(null);
    const result = printShenlunGridSheet({
      title: printTitle,
      wordLimitMax,
      wordLimitLabel,
      blankSheet,
      text: blankSheet ? undefined : answerText,
      paragraphs: blankSheet ? undefined : detectShenlunParagraphMetas(answerText),
    });
    if (!result.ok) {
      setPrintFeedback("浏览器拦截了打印窗口，请允许本机站点弹窗或直接按 Cmd/Ctrl + P 打印。");
    }
  };

  return (
    <div data-shenlun-editor className="flex flex-1 flex-col space-y-2.5">
      {/* 媒介切换 + 打印格纸 + 字数红线指示 */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-2xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-control border border-line bg-surface-2 p-0.5">
            <button
              type="button"
              onClick={() => onChangeMedium("keyboard")}
              className={cn(
                "inline-flex items-center gap-1 rounded-control px-2 py-1 font-medium transition-colors motion-reduce:transition-none",
                inputMedium === "keyboard"
                  ? "bg-riso-butter font-bold text-riso-ink"
                  : "text-muted hover:text-ink",
              )}
            >
              <Keyboard className="size-3" />
              电脑作答
            </button>
            <button
              type="button"
              data-shenlun-paper-medium-btn
              onClick={() => onChangeMedium("paper")}
              className={cn(
                "inline-flex items-center gap-1 rounded-control px-2 py-1 font-medium transition-colors motion-reduce:transition-none",
                inputMedium === "paper"
                  ? "bg-riso-butter font-bold text-riso-ink"
                  : "text-muted hover:text-ink",
              )}
            >
              <PenTool className="size-3" />
              纸笔手写
            </button>
          </div>

          <button
            type="button"
            data-shenlun-print-grid-btn
            onClick={() =>
              handlePrintGridSheet(
                inputMedium === "paper" || answerText.trim().length === 0,
              )
            }
            title={
              inputMedium === "paper"
                ? "打印带题号与红线的 A4 25 格空白手写答题纸"
                : "打印标准 A4 25 格申论答题纸（有字则打印作答复核稿，空稿则打印空白手写纸）"
            }
            className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-control border border-line bg-surface px-2 py-1 text-muted hover:border-line-strong hover:text-ink"
          >
            <Printer className="size-3 shrink-0" aria-hidden />
            {inputMedium === "paper" ? "打印空白格纸" : "打印格纸"}
          </button>
        </div>

        {inputMedium === "keyboard" && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-shenlun-grid-toggle
              onClick={() =>
                setViewMode((v) => (v === "text" ? "grid" : "text"))
              }
              className={cn(
                "inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-control border px-2 py-1 transition-colors motion-reduce:transition-none",
                viewMode === "grid"
                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              <Grid3X3 className="size-3 shrink-0" />
              {viewMode === "grid" ? "返回编辑" : "25格答题纸"}
            </button>
            <span
              className={cn(
                "num font-medium",
                isOverflow
                  ? "text-negative"
                  : isSweetSpot
                    ? "text-positive"
                    : "text-muted",
              )}
            >
              {charCount} 字 · 纸面占 {gridCells}
              {limit > 0 ? ` / ${limit}` : ""} 格
              {wordLimitLabel ? `（${wordLimitLabel}）` : ""}
            </span>
          </div>
        )}
      </div>

      {printFeedback && (
        <p
          role="status"
          className="rounded-control border border-warning/45 bg-warning-soft px-2.5 py-1.5 text-2xs text-warning"
        >
          {printFeedback}
        </p>
      )}

      {/* 字数进度条 */}
      {inputMedium === "keyboard" && limit > 0 && (
        <div className="h-1 w-full overflow-hidden rounded-full bg-surface-2">
          <div
            className={cn(
              "h-full transition-[width] motion-reduce:transition-none",
              isOverflow
                ? "bg-negative"
                : isSweetSpot
                  ? "bg-positive"
                  : "bg-accent",
            )}
            style={{ width: `${Math.min(100, Math.round(ratio * 100))}%` }}
          />
        </div>
      )}

      {/* 实时体检条（小题 & 大作文确定性规则，仅提醒不判分） */}
      {inputMedium === "keyboard" && liveChecks && liveChecks.length > 0 && (
        <div
          data-shenlun-live-checks
          className="space-y-1.5 rounded-card border border-line bg-surface-2 px-2.5 py-2"
        >
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="font-medium text-subtle">实时体检</span>
            {liveChecks.map((item) => {
              const expanded = activeCheckId === item.id;
              const Icon =
                item.level === "warn"
                  ? AlertTriangle
                  : item.level === "ok"
                    ? CheckCircle2
                    : Info;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (
                      item.id === "water-words" ||
                      item.id === "material-copy-heavy"
                    ) {
                      setCoachOpen(true);
                    }
                    setActiveCheckId(expanded ? null : item.id);
                  }}
                  className={cn(
                    "tap-compact inline-flex min-h-7 items-center gap-1 rounded-control border px-2 py-0.5 transition-colors motion-reduce:transition-none",
                    item.level === "warn"
                      ? "border-warning/50 bg-warning/15 text-warning"
                      : item.level === "ok"
                        ? "border-positive/40 bg-positive/10 text-positive"
                        : "border-line bg-surface text-muted hover:text-ink",
                    expanded && "ring-1 ring-mark/60",
                  )}
                >
                  <Icon className="size-3 shrink-0" />
                  {item.label}
                </button>
              );
            })}
            {showCoachTrigger ? (
              <button
                type="button"
                data-shenlun-coach-toggle
                aria-expanded={coachOpen}
                onClick={() => setCoachOpen((v) => !v)}
                className={cn(
                  "tap-compact ml-auto inline-flex min-h-7 items-center gap-1 rounded-control border px-2 py-0.5 font-semibold transition-colors motion-reduce:transition-none",
                  coachOpen
                    ? "border-line-strong bg-riso-butter text-riso-ink"
                    : "border-mark/40 bg-mark/10 text-mark hover:bg-mark/15",
                )}
              >
                <Scissors className="size-3 shrink-0" aria-hidden />
                {coachOpen ? "收起压字教练" : "四刀压字教练"}
              </button>
            ) : null}
          </div>
          {(() => {
            const activeItem = liveChecks.find((c) => c.id === activeCheckId);
            if (!activeItem) return null;
            return (
              <p className="border-t border-line pt-1.5 text-[11px] leading-5 text-muted">
                {activeItem.detail}
              </p>
            );
          })()}
        </div>
      )}

      {inputMedium === "keyboard" && coachOpen ? (
        <DynamicCompressionCoachPanel
          answerText={answerText}
          materialCorpus={materialCorpus}
          wordLimitMax={wordLimitMax}
          customWaterWords={customWaterWords}
          onLocateRange={(start, end, label) =>
            focusAndSelectRange(start, end, `压字定位：${label}`)
          }
          onApplyReplacement={handleApplyCoachReplacement}
          onClose={() => setCoachOpen(false)}
        />
      ) : null}

      {/* 主书写区 */}
      {inputMedium === "paper" ? (
        <div
          data-shenlun-paper-panel
          className="flex flex-1 flex-col justify-between gap-4 rounded-card border-2 border-dashed border-line-strong bg-surface-2 p-5"
        >
          <div className="space-y-2">
            <p className="text-sm font-medium text-ink">
              纸笔手写模式（在纸质方格纸上独立作答）
            </p>
            <p className="text-xs leading-6 text-muted">
              左侧材料与顶部计时器正常运转。写完后填一下手写估算字数或粘贴拍照 OCR 文本，点下方交卷即可逐点对照参考答案、标记错因与导入外部 AI 精批。
            </p>
            <div className="pt-2">
              <label
                htmlFor={paperCharsInputId}
                className="block text-2xs text-subtle"
              >
                手写估算字数（请据实填写，未填 OCR 文本时必填）
              </label>
              <input
                id={paperCharsInputId}
                type="number"
                min={1}
                value={paperChars}
                onChange={(e) => setPaperChars(e.target.value)}
                placeholder={
                  wordLimitMax ? `例如 ${Math.round(wordLimitMax * 0.9)}` : "例如 240"
                }
                className="mt-1 w-40 rounded-control border border-line bg-surface px-2.5 py-1.5 text-xs text-ink num"
              />
            </div>
            <div className="pt-1">
              <label
                htmlFor={paperOcrTextareaId}
                className="block text-2xs text-subtle"
              >
                可选：粘贴 OCR 识别文本（用于二稿 Diff 或 AI 精批）
              </label>
              <textarea
                id={paperOcrTextareaId}
                aria-label="粘贴纸笔手写 OCR 识别文本"
                value={answerText}
                onChange={(e) => {
                  const val = e.target.value;
                  const c = countNonSpaceChars(val);
                  const g = layoutShenlunText(val, capacity).physicalCellCount;
                  onChangeText(val, c, g);
                }}
                rows={4}
                placeholder="如无电子稿可留空，填写上方字数后交卷…"
                className="mt-1 w-full rounded-control border-2 border-line-strong bg-surface p-2.5 text-xs leading-6 text-ink focus:border-accent"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={cn("text-2xs", saveState === "error" ? "text-negative" : "text-subtle")}>
              {saveStatusText}
            </span>
            <button
              type="button"
              disabled={paperSubmitDisabled}
              data-shenlun-submit
              onClick={() =>
                onSubmit(
                  Number.isFinite(parsedPaperChars) && parsedPaperChars > 0
                    ? parsedPaperChars
                    : charCount,
                )
              }
              className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-riso-butter px-4 text-xs font-bold text-riso-ink hover:bg-riso-coral disabled:opacity-40"
            >
              <Send className="size-3.5" />
              {submitting ? "提交中…" : submitLabel}
            </button>
          </div>
        </div>
      ) : viewMode === "grid" ? (
        <div className="flex flex-1 flex-col justify-between gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-surface px-2.5 py-1.5 text-2xs">
            <span className="inline-flex items-center gap-1 text-muted">
              <Crosshair className="size-3 text-mark" aria-hidden />
              点击任意格子或超红线句，一键切回编辑框定位选中
            </span>
            {firstOverflow ? (
              <button
                type="button"
                data-shenlun-jump-overflow-sentence
                onClick={() =>
                  focusAndSelectRange(
                    firstOverflow.start,
                    firstOverflow.end,
                    `已定位超红线句（始于第 ${firstOverflow.cellPos} 格）`,
                  )
                }
                className="riso-pill tap-control inline-flex min-h-8 items-center gap-1 bg-riso-coral px-2.5 py-0.5 text-2xs font-bold text-riso-ink hover:bg-riso-butter"
              >
                <Crosshair className="size-3" aria-hidden />
                定位超红线句 (+{gridCells - limit} 格)
              </button>
            ) : null}
          </div>
          <div
            data-shenlun-grid-view
            className="max-h-[460px] flex-1 overflow-auto rounded-card border-2 border-line-strong bg-surface-2 p-2 shadow-card-sm"
          >
            <p className="mb-1.5 text-[11px] text-subtle xl:hidden">
              提示：左右滑动查看完整 {GRID_COLUMNS} 格方格纸
            </p>
            <div className="min-w-[520px] space-y-0.5">
              {visibleRows.map((row) => {
                const endCell = (row.index + 1) * GRID_COLUMNS;
                const isRuler = endCell % 100 === 0;
                const isLimitRow =
                  limit > 0 &&
                  row.index * GRID_COLUMNS < limit &&
                  endCell >= limit;
                return (
                  <div key={row.index} className="space-y-0.5">
                    <div
                      className="grid gap-px"
                      style={{
                        gridTemplateColumns: `repeat(${GRID_COLUMNS}, minmax(0, 1fr))`,
                      }}
                    >
                      {row.cells.map((cell) => {
                        const absCellPos = row.index * GRID_COLUMNS + cell.column + 1;
                        const isCellOverLimit = limit > 0 && absCellPos > limit;
                        const isOverflowCell = !cell.empty && (isCellOverLimit || cell.overflow);
                        return (
                          <button
                            key={`${row.index}-${cell.column}`}
                            type="button"
                            data-inline-trigger
                            data-grid-cell-pos={absCellPos}
                            data-grid-cell-overflow={isOverflowCell ? "1" : undefined}
                            aria-label={
                              cell.empty
                                ? `第 ${absCellPos} 格（空格）`
                                : isOverflowCell
                                  ? `第 ${absCellPos} 格「${cell.display}」超红线，点击回编辑框选中整句`
                                  : `第 ${absCellPos} 格「${cell.display}」，点击回编辑框定位`
                            }
                            onClick={() => {
                              const sel = resolveGridCellSelection(
                                answerText,
                                cell,
                                isOverflowCell,
                              );
                              focusAndSelectRange(
                                sel.start,
                                sel.end,
                                isOverflowCell
                                  ? `第 ${absCellPos} 格超红线 · 已选中所属整句`
                                  : cell.empty
                                    ? `已跳至第 ${absCellPos} 格对应位置`
                                    : `已定位第 ${absCellPos} 格「${cell.display}」`,
                              );
                            }}
                            className={cn(
                              "flex aspect-square items-center justify-center border p-0 text-[11px] leading-none transition-colors hover:border-line-strong motion-reduce:transition-none",
                              cell.empty
                                ? "border-line text-transparent hover:bg-surface/60"
                                : isOverflowCell
                                  ? "border-negative bg-negative/15 font-semibold text-negative hover:bg-negative/25"
                                  : "border-line bg-surface text-ink hover:bg-riso-butter/60 hover:text-riso-ink",
                            )}
                          >
                            {cell.empty ? "·" : cell.display}
                          </button>
                        );
                      })}
                    </div>
                    {(isRuler || isLimitRow) && (
                      <div className="flex justify-end pr-0.5 font-mono text-2xs num text-subtle">
                        {isLimitRow
                          ? `▲ 第 ${endCell} 格（红线 ${limit} 格）`
                          : `${endCell} 格`}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-2xs text-subtle">
            <span>
              {GRID_COLUMNS} 格/行 · 含缩进/换行/标题落款共占 {gridCells} 物理格（净字 {charCount}）
            </span>
            <button
              type="button"
              disabled={submitting || answerText.trim().length === 0}
              data-shenlun-submit
              onClick={() => onSubmit()}
              className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-riso-butter px-4 text-xs font-bold text-riso-ink hover:bg-riso-coral disabled:opacity-40"
            >
              <Send className="size-3.5" />
              {submitting ? "提交中…" : submitLabel}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col gap-2">
          {cursorJumpNotice ? (
            <div
              role="status"
              data-shenlun-cursor-jump-notice
              className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-mark/40 bg-riso-butter/40 px-2.5 py-1.5 text-2xs text-riso-ink"
            >
              <span className="inline-flex items-center gap-1 font-semibold">
                <Crosshair className="size-3 shrink-0" aria-hidden />
                {cursorJumpNotice.label}
              </span>
              <div className="flex items-center gap-2">
                {cursorJumpNotice.sentenceEnd > cursorJumpNotice.sentenceStart &&
                (cursorJumpNotice.start !== cursorJumpNotice.sentenceStart ||
                  cursorJumpNotice.end !== cursorJumpNotice.sentenceEnd) ? (
                  <button
                    type="button"
                    onClick={() =>
                      focusAndSelectRange(
                        cursorJumpNotice.sentenceStart,
                        cursorJumpNotice.sentenceEnd,
                        "已选中所属整句",
                      )
                    }
                    className="font-semibold underline"
                  >
                    选中整句
                  </button>
                ) : null}
                <button
                  type="button"
                  aria-label="关闭定位提示"
                  onClick={() => setCursorJumpNotice(null)}
                  className="text-riso-ink/80 hover:text-riso-ink"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              </div>
            </div>
          ) : null}
          <label htmlFor={keyboardTextareaId} className="sr-only">
            申论作答编辑框
          </label>
          <textarea
            ref={textareaRef}
            id={keyboardTextareaId}
            aria-label="申论作答编辑框"
            data-shenlun-textarea
            value={answerText}
            onChange={(e) => {
              const val = e.target.value;
              const c = countNonSpaceChars(val);
              const g = layoutShenlunText(val, capacity).physicalCellCount;
              onChangeText(val, c, g);
            }}
            placeholder={placeholder}
            className="riso-sheet min-h-[280px] flex-1 resize-none p-3.5 text-[14.5px] leading-[1.85] text-ink focus:border-accent"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-2xs">
              <span
                className={cn(
                  saveState === "error"
                    ? "font-medium text-negative"
                    : "text-subtle",
                )}
              >
                {saveStatusText}
              </span>
              {isOverflow ? (
                <span className="font-medium text-negative">
                  {charCount <= limit
                    ? `· 换行缩进吃格超红线 +${gridCells - limit} 格（净字 ${charCount}≤${limit}，合并碎段可回线内）`
                    : `· 净字超限 +${charCount - limit} 字（共超红线 ${gridCells - limit} 格）`}
                </span>
              ) : isSweetSpot ? (
                <span className="text-positive">
                  · 已进入理想字数带 ({gridCells}/{limit})
                </span>
              ) : null}
            </div>
            <button
              type="button"
              disabled={submitting || answerText.trim().length === 0}
              data-shenlun-submit
              onClick={() => onSubmit()}
              className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-riso-butter px-4 text-xs font-bold text-riso-ink hover:bg-riso-coral disabled:opacity-40"
            >
              <Send className="size-3.5" />
              {submitting ? "提交中…" : submitLabel}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
