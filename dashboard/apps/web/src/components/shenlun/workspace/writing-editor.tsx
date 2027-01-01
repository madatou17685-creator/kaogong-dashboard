"use client";

import dynamic from "next/dynamic";
import {
  useCallback,
  useEffect,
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
  type BlockLayoutResult,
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
const GRID_PROFILE_INDENTED = withProfile(createDefaultProfile(), {
  columns: GRID_COLUMNS,
  autoIndentFirstLine: true,
  collapseBlankLines: true,
});
const GRID_PROFILE_COMPACT = withProfile(createDefaultProfile(), {
  columns: GRID_COLUMNS,
  autoIndentFirstLine: false,
  collapseBlankLines: true,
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

export interface ShenlunLayoutOptions {
  autoIndentFirstLine?: boolean;
}

export function layoutShenlunText(
  text: string,
  capacity: number,
  options?: ShenlunLayoutOptions,
): BlockLayoutResult {
  const autoIndent = options?.autoIndentFirstLine ?? true;
  return layoutBlock(
    {
      blockId: "shenlun-answer",
      blockTitle: "作答",
      text,
      capacity,
      paragraphs: detectShenlunParagraphMetas(text),
    },
    autoIndent ? GRID_PROFILE_INDENTED : GRID_PROFILE_COMPACT,
  );
}

export function countNonSpaceChars(text: string): number {
  return text.replace(/\s+/g, "").length;
}

function resolveActiveCellPos(
  rows: BlockLayoutResult["rows"],
  caretOffset: number,
  columns: number,
): number | null {
  let fallbackPos: number | null = null;
  for (const row of rows) {
    for (const cell of row.cells) {
      const absPos = row.index * columns + cell.column + 1;
      if (!cell.empty && caretOffset >= cell.sourceStart && caretOffset < cell.sourceEnd) {
        return absPos;
      }
      if (!cell.empty && cell.sourceEnd === caretOffset) {
        fallbackPos = absPos;
      }
    }
  }
  if (fallbackPos !== null) return fallbackPos;
  // 光标在空行或文末空格时，落到第一个 sourceStart >= caretOffset 的格子
  for (const row of rows) {
    for (const cell of row.cells) {
      if (cell.sourceStart >= caretOffset) {
        return row.index * columns + cell.column + 1;
      }
    }
  }
  return null;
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
  isEssay = false,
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
  toolbarExtra,
  checksOpen: controlledChecksOpen,
  onToggleChecksOpen,
  coachOpen: controlledCoachOpen,
  onToggleCoachOpen,
}: {
  answerText: string;
  inputMedium: ShenlunInputMedium;
  wordLimitMax: number | null;
  wordLimitLabel: string | null;
  printTitle?: string;
  isEssay?: boolean;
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
  /** 外部（例如 WorkspaceWritePane）注入到精简工具行里的轻量助手开关 */
  toolbarExtra?: React.ReactNode;
  /** 受控：实时体检详情抽屉展开态（用于与其他辅助抽屉互斥） */
  checksOpen?: boolean;
  onToggleChecksOpen?: (next: boolean) => void;
  /** 受控：四刀压字教练抽屉展开态（用于与其他辅助抽屉互斥） */
  coachOpen?: boolean;
  onToggleCoachOpen?: (next: boolean) => void;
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

  // 小题条目式作答支持「顶格紧凑 / 首行空2格」一键切换，默认保留首行缩进（大作文固定首行空2格）
  const [autoIndentFirstLine, setAutoIndentFirstLine] = useState(true);
  const effectiveAutoIndent = isEssay ? true : autoIndentFirstLine;

  const [paperChars, setPaperChars] = useState("");
  const [internalChecksOpen, setInternalChecksOpen] = useState(false);
  const [activeCheckId, setActiveCheckId] = useState<string | null>(null);
  const [internalCoachOpen, setInternalCoachOpen] = useState(false);
  const [selectionRange, setSelectionRange] = useState<{
    start: number;
    end: number;
  }>({ start: answerText.length, end: answerText.length });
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

  const checksOpen = controlledChecksOpen ?? internalChecksOpen;
  const setChecksOpen = useCallback(
    (next: boolean) => {
      if (onToggleChecksOpen) onToggleChecksOpen(next);
      else setInternalChecksOpen(next);
    },
    [onToggleChecksOpen],
  );

  const coachOpen = controlledCoachOpen ?? internalCoachOpen;
  const setCoachOpen = useCallback(
    (next: boolean) => {
      if (onToggleCoachOpen) onToggleCoachOpen(next);
      else setInternalCoachOpen(next);
    },
    [onToggleCoachOpen],
  );

  const charCount = useMemo(() => countNonSpaceChars(answerText), [answerText]);
  const capacity = wordLimitMax ?? 1200;

  // 单次计算布局结果同时供给物理占格统计与 25 格答题纸渲染
  const gridLayout = useMemo(
    () =>
      layoutShenlunText(answerText, capacity, {
        autoIndentFirstLine: effectiveAutoIndent,
      }),
    [answerText, capacity, effectiveAutoIndent],
  );
  const gridCells = gridLayout.physicalCellCount;
  const collapsedBlankLines = gridLayout.collapsedBlankLineCount ?? 0;

  const activeCellPos = useMemo(
    () =>
      viewMode === "grid"
        ? resolveActiveCellPos(gridLayout.rows, selectionRange.start, GRID_COLUMNS)
        : null,
    [gridLayout.rows, selectionRange.start, viewMode],
  );

  const syncTextareaSelection = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    setSelectionRange({
      start: el.selectionStart ?? 0,
      end: el.selectionEnd ?? 0,
    });
  }, []);

  const focusAndSelectRange = useCallback(
    (start: number, end: number, label?: string) => {
      const safeStart = Math.max(0, Math.min(answerText.length, start));
      const safeEnd = Math.max(safeStart, Math.min(answerText.length, end));
      const sent = findSentenceBoundsAtOffset(answerText, safeStart);

      if (inputMedium !== "keyboard") onChangeMedium("keyboard");
      setSelectionRange({ start: safeStart, end: safeEnd });

      if (label) {
        setCursorJumpNotice({
          label,
          start: safeStart,
          end: safeEnd,
          sentenceStart: sent.start,
          sentenceEnd: sent.end,
        });
      }

      // 无论纯文本态还是 25 格同屏编辑态，textarea 常驻可编辑，绝不强行弹回纯文本反复横跳
      window.requestAnimationFrame(() => {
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
      });
    },
    [answerText, inputMedium, onChangeMedium],
  );

  // 切入 25 格模式后保持输入框就绪聚焦，便于直接边敲字边看红线
  useEffect(() => {
    if (viewMode === "grid" && inputMedium === "keyboard") {
      window.requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (el) {
          setSelectionRange({
            start: el.selectionStart ?? answerText.length,
            end: el.selectionEnd ?? answerText.length,
          });
        }
      });
    }
  }, [answerText.length, inputMedium, viewMode]);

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
        const g = layoutShenlunText(next, capacity, {
          autoIndentFirstLine: effectiveAutoIndent,
        }).physicalCellCount;
        onChangeText(next, c, g);
        if (nextCaretPos !== null) {
          setSelectionRange({ start: nextCaretPos, end: nextCaretPos });
          window.requestAnimationFrame(() => {
            if (textareaRef.current) {
              textareaRef.current.focus();
              textareaRef.current.setSelectionRange(nextCaretPos, nextCaretPos);
            }
          });
        }
      },
    }),
    [
      answerText,
      capacity,
      effectiveAutoIndent,
      focusAndSelectRange,
      inputMedium,
      onChangeText,
    ],
  );

  const handleToggleIndentMode = () => {
    const nextAutoIndent = !autoIndentFirstLine;
    setAutoIndentFirstLine(nextAutoIndent);
    const g = layoutShenlunText(answerText, capacity, {
      autoIndentFirstLine: nextAutoIndent,
    }).physicalCellCount;
    onChangeText(answerText, charCount, g);
  };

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

  const warnCheckCount = useMemo(
    () => (liveChecks ?? []).filter((c) => c.level === "warn").length,
    [liveChecks],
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
    const g = layoutShenlunText(next, capacity, {
      autoIndentFirstLine: effectiveAutoIndent,
    }).physicalCellCount;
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
        : "草稿已自动保存至本机";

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

  const handleTextareaChange = (val: string) => {
    const c = countNonSpaceChars(val);
    const g = layoutShenlunText(val, capacity, {
      autoIndentFirstLine: effectiveAutoIndent,
    }).physicalCellCount;
    onChangeText(val, c, g);
  };

  return (
    <div data-shenlun-editor className="flex min-h-0 flex-1 flex-col gap-2">
      {/* 单排精简工具条：媒介切换 + 25 格同屏开关 + 体检/压字触发器 + 外部写作助手 + 字数红线 */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 text-2xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex rounded-control border border-line bg-surface-2 p-0.5">
            <button
              type="button"
              onClick={() => onChangeMedium("keyboard")}
              className={cn(
                "tap-control inline-flex items-center justify-center gap-1 rounded-control px-2 py-1 font-medium transition-colors motion-reduce:transition-none",
                inputMedium === "keyboard"
                  ? "bg-riso-butter font-bold text-riso-ink"
                  : "text-muted hover:text-ink",
              )}
            >
              <Keyboard className="size-3" aria-hidden />
              电脑
            </button>
            <button
              type="button"
              data-shenlun-paper-medium-btn
              onClick={() => onChangeMedium("paper")}
              className={cn(
                "tap-control inline-flex items-center justify-center gap-1 rounded-control px-2 py-1 font-medium transition-colors motion-reduce:transition-none",
                inputMedium === "paper"
                  ? "bg-riso-butter font-bold text-riso-ink"
                  : "text-muted hover:text-ink",
              )}
            >
              <PenTool className="size-3" aria-hidden />
              纸笔
            </button>
          </div>

          {inputMedium === "keyboard" && (
            <button
              type="button"
              data-shenlun-grid-toggle
              aria-pressed={viewMode === "grid"}
              onClick={() =>
                setViewMode((v) => (v === "text" ? "grid" : "text"))
              }
              className={cn(
                "tap-control inline-flex shrink-0 whitespace-nowrap items-center justify-center gap-1 rounded-control border px-2 py-1 transition-colors motion-reduce:transition-none",
                viewMode === "grid"
                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              <Grid3X3 className="size-3 shrink-0" aria-hidden />
              {viewMode === "grid" ? "退出25格" : "25格同屏"}
            </button>
          )}

          {inputMedium === "keyboard" && !isEssay && (
            <button
              type="button"
              data-shenlun-indent-toggle
              aria-pressed={!autoIndentFirstLine}
              onClick={handleToggleIndentMode}
              title={
                autoIndentFirstLine
                  ? "当前：每段首行空 2 格。点击切换为「顶格紧凑」（适合 1. 2. 3. 条目作答控格）"
                  : "当前：顶格紧凑（首行不空 2 格）。点击切换回标准首行缩进 2 格"
              }
              className={cn(
                "tap-control inline-flex shrink-0 whitespace-nowrap items-center justify-center rounded-control border px-2 py-1 transition-colors motion-reduce:transition-none",
                !autoIndentFirstLine
                  ? "border-mark/45 bg-mark/10 font-semibold text-mark"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              {autoIndentFirstLine ? "首行空2格" : "顶格紧凑"}
            </button>
          )}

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
            className="tap-control inline-flex shrink-0 whitespace-nowrap items-center justify-center gap-1 rounded-control border border-line bg-surface px-2 py-1 text-muted hover:border-line-strong hover:text-ink"
          >
            <Printer className="size-3 shrink-0" aria-hidden />
            {inputMedium === "paper" ? "打印空白纸" : "打印"}
          </button>

          {inputMedium === "keyboard" && liveChecks && liveChecks.length > 0 && (
            <button
              type="button"
              data-shenlun-live-checks-toggle
              aria-expanded={checksOpen}
              onClick={() => setChecksOpen(!checksOpen)}
              className={cn(
                "tap-control inline-flex shrink-0 whitespace-nowrap items-center justify-center gap-1 rounded-control border px-2 py-1 font-medium transition-colors motion-reduce:transition-none",
                checksOpen
                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                  : warnCheckCount > 0
                    ? "border-warning/50 bg-warning/15 text-warning"
                    : "border-positive/40 bg-positive/10 text-positive",
              )}
            >
              {warnCheckCount > 0 ? (
                <AlertTriangle className="size-3 shrink-0" aria-hidden />
              ) : (
                <CheckCircle2 className="size-3 shrink-0" aria-hidden />
              )}
              体检{warnCheckCount > 0 ? `(${warnCheckCount}提醒)` : "正常"}
            </button>
          )}

          {showCoachTrigger ? (
            <button
              type="button"
              data-shenlun-coach-toggle
              aria-expanded={coachOpen}
              onClick={() => setCoachOpen(!coachOpen)}
              className={cn(
                "tap-control inline-flex shrink-0 whitespace-nowrap items-center justify-center gap-1 rounded-control border px-2 py-1 font-semibold transition-colors motion-reduce:transition-none",
                coachOpen
                  ? "border-line-strong bg-riso-butter text-riso-ink"
                  : "border-mark/40 bg-mark/10 text-mark hover:bg-mark/15",
              )}
            >
              <Scissors className="size-3 shrink-0" aria-hidden />
              四刀压字
            </button>
          ) : null}

          {toolbarExtra}
        </div>

        {inputMedium === "keyboard" && (
          <div className="flex flex-wrap items-center gap-1.5">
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
              {charCount} 字 · 占 {gridCells}
              {limit > 0 ? `/${limit}` : ""} 格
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
        <div className="h-1 w-full shrink-0 overflow-hidden rounded-full bg-surface-2">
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

      {/* 实时体检弹出面板（默认折叠，不占写稿高度） */}
      {inputMedium === "keyboard" &&
        checksOpen &&
        liveChecks &&
        liveChecks.length > 0 && (
          <div
            data-shenlun-live-checks
            className="shrink-0 space-y-1.5 rounded-card border border-line bg-surface-2 px-2.5 py-2"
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
                      "tap-control inline-flex items-center justify-center gap-1 rounded-control border px-2 py-0.5 transition-colors motion-reduce:transition-none",
                      item.level === "warn"
                        ? "border-warning/50 bg-warning/15 text-warning"
                        : item.level === "ok"
                          ? "border-positive/40 bg-positive/10 text-positive"
                          : "border-line bg-surface text-muted hover:text-ink",
                      expanded && "ring-1 ring-mark/60",
                    )}
                  >
                    <Icon className="size-3 shrink-0" aria-hidden />
                    {item.label}
                  </button>
                );
              })}
              <button
                type="button"
                aria-label="收起实时体检"
                onClick={() => setChecksOpen(false)}
                className="ml-auto rounded-control p-1 text-subtle hover:text-ink"
              >
                <X className="size-3.5" aria-hidden />
              </button>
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
                onChange={(e) => handleTextareaChange(e.target.value)}
                rows={4}
                placeholder="如无电子稿可留空，填写上方字数后交卷…"
                className="mt-1 w-full rounded-control border-2 border-line-strong bg-surface p-2.5 text-xs leading-6 text-ink focus:border-accent"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={cn(
                "text-2xs",
                saveState === "error" ? "text-negative" : "text-subtle",
              )}
            >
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
              <Send className="size-3.5" aria-hidden />
              {submitting ? "提交中…" : submitLabel}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-2">
          {cursorJumpNotice ? (
            <div
              role="status"
              data-shenlun-cursor-jump-notice
              className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-control border border-mark/40 bg-riso-butter/40 px-2.5 py-1.5 text-2xs text-riso-ink"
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

          {viewMode === "grid" && (
            <div className="flex min-h-0 flex-1 flex-col gap-1.5">
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 rounded-control border border-line bg-surface px-2.5 py-1 text-[11px]">
                <span className="inline-flex items-center gap-1 text-muted">
                  <Crosshair className="size-3 shrink-0 text-mark" aria-hidden />
                  同屏 25 格实时预览 · 点任意格定位下方光标（无需切回）
                  {collapsedBlankLines > 0 ? (
                    <span className="rounded bg-surface-2 px-1.5 py-0.5 text-ink">
                      已自动收拢 {collapsedBlankLines} 处段间空行，不白占 25 格
                    </span>
                  ) : null}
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
                    className="riso-pill tap-control inline-flex items-center justify-center gap-1 bg-riso-coral px-2 py-0.5 text-[11px] font-bold text-riso-ink hover:bg-riso-butter"
                  >
                    <Crosshair className="size-3" aria-hidden />
                    定位超红线句 (+{gridCells - limit} 格)
                  </button>
                ) : null}
              </div>

              <div
                data-shenlun-grid-view
                className="min-h-[160px] max-h-[38vh] flex-1 overflow-auto rounded-card border-2 border-line-strong bg-surface-2 p-2 shadow-card-sm sm:max-h-[44vh]"
              >
                <p className="mb-1 text-[11px] text-subtle xl:hidden">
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
                            const absCellPos =
                              row.index * GRID_COLUMNS + cell.column + 1;
                            const isCellOverLimit =
                              limit > 0 && absCellPos > limit;
                            const isOverflowCell =
                              !cell.empty && (isCellOverLimit || cell.overflow);
                            const isActiveCell = activeCellPos === absCellPos;
                            return (
                              <button
                                key={`${row.index}-${cell.column}`}
                                type="button"
                                data-inline-trigger
                                data-grid-cell-pos={absCellPos}
                                data-grid-cell-overflow={
                                  isOverflowCell ? "1" : undefined
                                }
                                data-grid-cell-active={
                                  isActiveCell ? "1" : undefined
                                }
                                aria-label={
                                  cell.empty
                                    ? `第 ${absCellPos} 格（空格）`
                                    : isOverflowCell
                                      ? `第 ${absCellPos} 格「${cell.display}」超红线，点击选中整句`
                                      : `第 ${absCellPos} 格「${cell.display}」，点击定位光标`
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
                                        ? `光标已移至第 ${absCellPos} 格`
                                        : `光标已定位第 ${absCellPos} 格「${cell.display}」`,
                                  );
                                }}
                                className={cn(
                                  "flex aspect-square items-center justify-center border p-0 text-[11px] leading-none transition-colors hover:border-line-strong motion-reduce:transition-none",
                                  cell.empty
                                    ? "border-line text-transparent hover:bg-surface/60"
                                    : isOverflowCell
                                      ? "border-negative bg-negative/15 font-semibold text-negative hover:bg-negative/25"
                                      : "border-line bg-surface text-ink hover:bg-riso-butter/60 hover:text-riso-ink",
                                  isActiveCell &&
                                    "ring-2 ring-inset ring-accent",
                                )}
                              >
                                {cell.empty ? "·" : cell.display}
                              </button>
                            );
                          })}
                        </div>
                        {(isRuler || isLimitRow) && (
                          <div className="flex justify-end pr-0.5 text-2xs num text-subtle">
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
            </div>
          )}

          {/* 常驻可编辑输入框：纯文本态独占剩余视口（≥65% 高度），25 格同屏态位于格纸下方实时直输 */}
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
              handleTextareaChange(e.target.value);
              setSelectionRange({
                start: e.target.selectionStart ?? e.target.value.length,
                end: e.target.selectionEnd ?? e.target.value.length,
              });
            }}
            onClick={syncTextareaSelection}
            onKeyUp={syncTextareaSelection}
            onSelect={syncTextareaSelection}
            placeholder={
              viewMode === "grid"
                ? "在此直接打字或删改，上方 25 格红线纸实时同步排布与光标…"
                : placeholder
            }
            className={cn(
              "riso-sheet resize-none text-[14.5px] leading-[1.85] text-ink focus:border-accent",
              viewMode === "grid"
                ? "min-h-[120px] max-h-[26vh] shrink-0 p-2.5 sm:min-h-[140px]"
                : "min-h-[320px] flex-1 p-3.5",
            )}
          />

          {/* 底部状态与主提交栏（移动端 390px 保持完整可见不截断） */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 pb-1">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-2xs">
              <span
                className={cn(
                  saveState === "error"
                    ? "font-medium text-negative"
                    : "text-subtle",
                )}
              >
                {saveStatusText}
              </span>
              {collapsedBlankLines > 0 && viewMode !== "grid" ? (
                <span className="text-subtle">
                  · 已自动收拢 {collapsedBlankLines} 处段间空行
                </span>
              ) : null}
              {isOverflow ? (
                <span className="font-medium text-negative">
                  {charCount <= limit
                    ? `· 换行缩进吃格超红线 +${gridCells - limit} 格（净字 ${charCount}≤${limit}${!isEssay && autoIndentFirstLine ? "，可切「顶格紧凑」或合并碎段" : "，合并碎段可回线内"}）`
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
              className="riso-pill tap-control inline-flex min-h-10 shrink-0 items-center gap-1.5 bg-riso-butter px-4 text-xs font-bold text-riso-ink hover:bg-riso-coral disabled:opacity-40"
            >
              <Send className="size-3.5" aria-hidden />
              {submitting ? "提交中…" : submitLabel}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
