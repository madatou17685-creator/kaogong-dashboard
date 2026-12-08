"use client";

import { useId, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Grid3X3, Info, Keyboard, PenTool, Send } from "lucide-react";
import { createDefaultProfile, layoutBlock, withProfile } from "@kg/tutorial/shenlun-layout";
import type { ShenlunInputMedium } from "@kg/db";
import type { SmallCheckItem } from "@/lib/shenlun-small-checks";
import { cn } from "@/lib/cn";

const GRID_COLUMNS = 25;
const GRID_PROFILE = withProfile(createDefaultProfile(), {
  columns: GRID_COLUMNS,
});

export function layoutShenlunText(text: string, capacity: number) {
  return layoutBlock(
    { blockId: "shenlun-answer", blockTitle: "作答", text, capacity },
    GRID_PROFILE,
  );
}

export function countNonSpaceChars(text: string): number {
  return text.replace(/\s+/g, "").length;
}

export function WritingEditor({
  answerText,
  inputMedium,
  wordLimitMax,
  wordLimitLabel,
  placeholder,
  submitLabel,
  submitting,
  liveChecks,
  onChangeText,
  onChangeMedium,
  onSubmit,
}: {
  answerText: string;
  inputMedium: ShenlunInputMedium;
  wordLimitMax: number | null;
  wordLimitLabel: string | null;
  placeholder: string;
  submitLabel: string;
  submitting: boolean;
  liveChecks?: readonly SmallCheckItem[];
  onChangeText: (text: string, charCount: number, gridCells: number) => void;
  onChangeMedium: (medium: ShenlunInputMedium) => void;
  onSubmit: (paperEstimatedChars?: number) => void;
}) {
  const [viewMode, setViewMode] = useState<"text" | "grid">("text");
  const [paperChars, setPaperChars] = useState(
    wordLimitMax ? String(Math.round(wordLimitMax * 0.9)) : "",
  );
  const [activeCheckId, setActiveCheckId] = useState<string | null>(null);
  const paperCharsInputId = useId();
  const paperOcrTextareaId = useId();
  const keyboardTextareaId = useId();

  const charCount = useMemo(() => countNonSpaceChars(answerText), [answerText]);
  const capacity = wordLimitMax ?? 1200;
  const lastCellCalcRef = useRef<{
    text: string;
    capacity: number;
    cells: number;
  }>({ text: "", capacity: 0, cells: 0 });

  const gridLayout = useMemo(() => {
    if (viewMode !== "grid") return null;
    const layout = layoutShenlunText(answerText, capacity);
    lastCellCalcRef.current = {
      text: answerText,
      capacity,
      cells: layout.occupiedCellCount,
    };
    return layout;
  }, [answerText, capacity, viewMode]);

  const gridCells = useMemo(() => {
    if (gridLayout) return gridLayout.occupiedCellCount;
    if (
      lastCellCalcRef.current.text === answerText &&
      lastCellCalcRef.current.capacity === capacity
    ) {
      return lastCellCalcRef.current.cells;
    }
    const cells = layoutShenlunText(answerText, capacity).occupiedCellCount;
    lastCellCalcRef.current = { text: answerText, capacity, cells };
    return cells;
  }, [answerText, capacity, gridLayout]);

  const limit = wordLimitMax ?? 0;
  const ratio = limit > 0 ? gridCells / limit : 0;
  const isOverflow = limit > 0 && gridCells > limit;
  const isSweetSpot = limit > 0 && ratio >= 0.85 && ratio <= 1.0;

  // 仅渲染已占行 + 2 行缓冲（大作文 1200 字也保持流畅）
  const visibleRows = useMemo(() => {
    if (!gridLayout) return [];
    const lastNonEmpty = gridLayout.rows.reduce(
      (last, row, idx) =>
        row.cells.some((c) => !c.empty) ? idx : last,
      -1,
    );
    const count = Math.max(8, Math.min(gridLayout.rows.length, lastNonEmpty + 3));
    return gridLayout.rows.slice(0, count);
  }, [gridLayout]);

  return (
    <div data-shenlun-editor className="flex flex-1 flex-col space-y-2.5">
      {/* 媒介切换 + 字数红线指示 */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-2xs">
        <div className="inline-flex rounded-control border border-line bg-surface-2 p-0.5">
          <button
            type="button"
            onClick={() => onChangeMedium("keyboard")}
            className={cn(
              "inline-flex items-center gap-1 rounded-[4px] px-2 py-1 font-medium transition-colors",
              inputMedium === "keyboard"
                ? "bg-surface text-ink"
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
              "inline-flex items-center gap-1 rounded-[4px] px-2 py-1 font-medium transition-colors",
              inputMedium === "paper"
                ? "bg-surface text-ink"
                : "text-muted hover:text-ink",
            )}
          >
            <PenTool className="size-3" />
            纸笔手写
          </button>
        </div>

        {inputMedium === "keyboard" && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setViewMode((v) => (v === "text" ? "grid" : "text"))
              }
              className={cn(
                "inline-flex items-center gap-1 rounded-control border px-2 py-1 transition-colors",
                viewMode === "grid"
                  ? "border-mark/50 bg-mark/15 text-mark"
                  : "border-line text-muted hover:text-ink",
              )}
            >
              <Grid3X3 className="size-3" />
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
              {charCount} 字 · 占 {gridCells}
              {limit > 0 ? ` / ${limit}` : ""} 格
              {wordLimitLabel ? `（${wordLimitLabel}）` : ""}
            </span>
          </div>
        )}
      </div>

      {/* 字数进度条 */}
      {inputMedium === "keyboard" && limit > 0 && (
        <div className="h-1 w-full overflow-hidden rounded-full bg-surface-2">
          <div
            className={cn(
              "h-full transition-[width]",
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

      {/* 小题实时体检条（确定性规则，仅提醒不判分） */}
      {inputMedium === "keyboard" && liveChecks && liveChecks.length > 0 && (
        <div
          data-shenlun-live-checks
          className="space-y-1.5 rounded-card border border-line bg-surface-2/40 px-2.5 py-2"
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
                  onClick={() =>
                    setActiveCheckId(expanded ? null : item.id)
                  }
                  className={cn(
                    "inline-flex items-center gap-1 rounded-[4px] border px-1.5 py-0.5 transition-colors",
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
          </div>
          {(() => {
            const activeItem = liveChecks.find((c) => c.id === activeCheckId);
            if (!activeItem) return null;
            return (
              <p className="border-t border-line/60 pt-1.5 text-[11px] leading-5 text-muted">
                {activeItem.detail}
              </p>
            );
          })()}
        </div>
      )}

      {/* 主书写区 */}
      {inputMedium === "paper" ? (
        <div
          data-shenlun-paper-panel
          className="flex flex-1 flex-col justify-between gap-4 rounded-card border border-dashed border-line bg-surface-2/40 p-5"
        >
          <div className="space-y-2">
            <p className="text-sm font-medium text-ink">
              纸笔手写模式（在纸质方格纸上独立作答）
            </p>
            <p className="text-xs leading-6 text-muted">
              左侧材料与顶部计时器正常运转。写完后无需重新敲字，直接点击下方「交卷并进入复盘」，即可逐点对照参考答案、标记统一错因，或复制外部
              AI 精批 Prompt 配合照片批改。
            </p>
            <div className="pt-2">
              <label
                htmlFor={paperCharsInputId}
                className="block text-2xs text-subtle"
              >
                估算手写字数（可选）
              </label>
              <input
                id={paperCharsInputId}
                type="number"
                min={0}
                value={paperChars}
                onChange={(e) => setPaperChars(e.target.value)}
                placeholder="例如 240"
                className="mt-1 w-36 rounded-control border border-line bg-surface px-2.5 py-1.5 text-xs text-ink num"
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
                  const g = layoutShenlunText(val, capacity).occupiedCellCount;
                  lastCellCalcRef.current = { text: val, capacity, cells: g };
                  onChangeText(val, c, g);
                }}
                rows={4}
                placeholder="留空也可以直接交卷进入复盘…"
                className="mt-1 w-full rounded-control border border-line bg-surface p-2.5 text-xs leading-6 text-ink focus:border-accent"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              disabled={submitting}
              data-shenlun-submit
              onClick={() => onSubmit(Number(paperChars) || charCount)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-control bg-accent px-4 text-xs font-medium text-accent-ink transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              <Send className="size-3.5" />
              {submitting ? "提交中…" : submitLabel}
            </button>
          </div>
        </div>
      ) : viewMode === "grid" ? (
        <div className="flex flex-1 flex-col justify-between gap-2">
          <div
            data-shenlun-grid-view
            className="max-h-[460px] flex-1 overflow-auto rounded-card border border-line bg-surface-2/60 p-2"
          >
            <p className="mb-1.5 text-[11px] text-subtle sm:hidden">
              提示：左右滑动查看完整 {GRID_COLUMNS} 格方格纸
            </p>
            <div className="min-w-[560px] space-y-0.5">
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
                      {row.cells.map((cell) => (
                        <span
                          key={`${row.index}-${cell.column}`}
                          className={cn(
                            "flex aspect-square items-center justify-center border text-[11px] leading-none",
                            cell.empty
                              ? "border-line/50 text-transparent"
                              : cell.overflow
                                ? "border-negative/50 bg-negative/15 text-negative"
                                : "border-line bg-surface text-ink",
                          )}
                        >
                          {cell.empty ? "·" : cell.display}
                        </span>
                      ))}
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
          <div className="flex items-center justify-between text-2xs text-subtle">
            <span>{GRID_COLUMNS} 格/行 · 标点挤格按常规申论答题纸排布</span>
            <button
              type="button"
              disabled={submitting || answerText.trim().length === 0}
              data-shenlun-submit
              onClick={() => onSubmit()}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-control bg-accent px-4 text-xs font-medium text-accent-ink disabled:opacity-40"
            >
              <Send className="size-3.5" />
              {submitting ? "提交中…" : submitLabel}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col gap-2">
          <label htmlFor={keyboardTextareaId} className="sr-only">
            申论作答编辑框
          </label>
          <textarea
            id={keyboardTextareaId}
            aria-label="申论作答编辑框"
            data-shenlun-textarea
            value={answerText}
            onChange={(e) => {
              const val = e.target.value;
              const c = countNonSpaceChars(val);
              const g = layoutShenlunText(val, capacity).occupiedCellCount;
              lastCellCalcRef.current = { text: val, capacity, cells: g };
              onChangeText(val, c, g);
            }}
            placeholder={placeholder}
            className="min-h-[280px] flex-1 resize-none rounded-card border border-line bg-surface p-3.5 text-[14.5px] leading-[1.85] text-ink focus:border-accent"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-2xs text-subtle">
              {isOverflow
                ? `占格已超红线 ${gridCells - limit} 格（${charCount} 字 / ${gridCells} 格），建议精简`
                : isSweetSpot
                  ? `占格已进入理想区（${gridCells} / ${limit} 格）`
                  : "自动保存草稿至本机 learning.db"}
            </span>
            <button
              type="button"
              disabled={submitting || answerText.trim().length === 0}
              data-shenlun-submit
              onClick={() => onSubmit()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-control bg-accent px-4 text-xs font-medium text-accent-ink transition-opacity hover:opacity-90 disabled:opacity-40"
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
