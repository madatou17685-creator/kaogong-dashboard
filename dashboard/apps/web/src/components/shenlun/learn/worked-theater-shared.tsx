"use client";

import { useEffect, useMemo, useRef } from "react";
import { Maximize2, Scissors, X } from "lucide-react";
import type { MethodDraftDiffBlock } from "@kg/tutorial/shenlun-curriculum";
import { layoutShenlunText } from "@/components/shenlun/workspace/writing-editor";
import { scrollIntoViewSafe } from "@/lib/motion";
import { cn } from "@/lib/cn";

export type Step2Filter = "all" | "points" | "traps";
export type NarrowViewMode = "stacked" | "steps" | "material";

export const GRID_COLUMNS = 25;

export const ROLE_ZH: Record<string, string> = {
  measure: "做法举措",
  effect: "成效结果",
  problem: "核心问题",
  cause: "原因症结",
  countermeasure: "对策建议",
  meaning: "本质内涵",
  background: "背景铺垫",
};

export const FORM_ZH: Record<string, string> = {
  "one-paragraph": "一段话（不分条、不加序号）",
  bullets: "分条列点（前置提炼词）",
  "official-doc": "公文/应用文规范排版",
  free: "自然段落成文",
};

export function scrollToDomId(id: string): void {
  const el = document.getElementById(id);
  if (el) scrollIntoViewSafe(el, { block: "center" });
}

export function formatScopeMaterialIds(ids: readonly string[]): string {
  if (ids.length === 0) return "全部给定资料";
  return ids
    .map((id) => {
      const m = /^m(\d+)$/i.exec(id);
      return m ? `材料 ${m[1]}` : id;
    })
    .join("、");
}

export function chunkPreview(text: string): string {
  const clean = text.trim().replace(/[，。、；：！？（）()“”"《》]/gu, "");
  return clean.length > 8 ? `${clean.slice(0, 8)}…` : clean;
}

export function EmbeddedDiffCard({ block }: { block: MethodDraftDiffBlock }) {
  const beforeLen = block.beforeText.replace(/\s+/gu, "").length;
  const afterLen = block.afterText.replace(/\s+/gu, "").length;
  const delta = beforeLen - afterLen;

  return (
    <div
      data-embedded-diff
      className="space-y-3 rounded-control border-2 border-line-strong/80 bg-surface p-3.5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5 text-2xs">
            <span className="inline-flex items-center gap-1 rounded-full border border-line-strong/40 bg-riso-coral/35 px-2 py-0.5 font-bold text-riso-ink">
              <Scissors className="size-3" aria-hidden />
              红笔升格对照
            </span>
            <span className="text-subtle">{block.wordLimitNote}</span>
          </div>
          <h4 className="font-display text-sm font-bold text-ink">
            {block.title}
          </h4>
        </div>
        {delta > 0 ? (
          <span className="num rounded-full border border-positive/40 bg-positive/12 px-2 py-0.5 font-mono text-2xs font-bold text-positive">
            净挤水分 -{delta} 字
          </span>
        ) : null}
      </div>

      <div className="grid gap-2.5 lg:grid-cols-2">
        <div className="space-y-1.5 rounded-control border border-negative/30 bg-negative/5 p-3">
          <div className="flex items-center justify-between text-2xs">
            <span className="font-bold text-negative">{block.beforeLabel}</span>
            <span className="num font-mono text-subtle">{beforeLen} 字</span>
          </div>
          <p className="whitespace-pre-line text-xs leading-6 text-muted">
            {block.beforeText}
          </p>
        </div>

        <div className="space-y-1.5 rounded-control border border-positive/40 bg-positive/6 p-3">
          <div className="flex items-center justify-between text-2xs">
            <span className="font-bold text-positive">{block.afterLabel}</span>
            <span className="num font-mono text-ink">{afterLen} 字</span>
          </div>
          <p className="whitespace-pre-line text-xs leading-6 text-ink">
            {block.afterText}
          </p>
        </div>
      </div>

      {block.cuts.length > 0 ? (
        <ul className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-2xs leading-5 text-muted">
          {block.cuts.map((cut, idx) => (
            <li key={idx}>
              <strong className="text-mark">{cut.step}：</strong>
              {cut.detail}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function ReferenceAnswer25Grid({
  text,
  wordLimitMax,
}: {
  text: string;
  wordLimitMax: number;
}) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const capacity = Math.max(wordLimitMax, 200);
  const layout = useMemo(
    () => layoutShenlunText(text, capacity),
    [capacity, text],
  );
  const visibleRows = useMemo(() => {
    const lastNonEmpty = layout.rows.reduce(
      (last, row, idx) => (row.cells.some((c) => !c.empty) ? idx : last),
      -1,
    );
    const count = Math.max(5, Math.min(layout.rows.length, lastNonEmpty + 2));
    return layout.rows.slice(0, count);
  }, [layout.rows]);

  // Safari 等暂未支持 closedby 属性的浏览器回退：点击 backdrop 时关闭
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;
    const onBackdropClick = (event: MouseEvent) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) dialog.close();
    };
    dialog.addEventListener("click", onBackdropClick);
    return () => dialog.removeEventListener("click", onBackdropClick);
  }, []);

  const renderGridRows = (large: boolean) => (
    <div className="w-full space-y-0.5">
      {visibleRows.map((row) => {
        const endCell = (row.index + 1) * GRID_COLUMNS;
        const isRuler = endCell % 100 === 0;
        const isLimitRow =
          wordLimitMax > 0 &&
          row.index * GRID_COLUMNS < wordLimitMax &&
          endCell >= wordLimitMax;
        return (
          <div key={row.index} className="space-y-0.5">
            <div
              className="grid w-full gap-px"
              style={{
                gridTemplateColumns: `repeat(${GRID_COLUMNS}, minmax(0, 1fr))`,
              }}
            >
              {row.cells.map((cell) => (
                <span
                  key={`${row.index}-${cell.column}`}
                  className={cn(
                    "flex aspect-square items-center justify-center border leading-none",
                    large
                      ? "text-xs sm:text-sm"
                      : "text-[clamp(9px,1.05vw,12px)]",
                    cell.empty
                      ? "border-line/65 bg-surface/40 text-transparent"
                      : row.kind === "title"
                        ? "border-mark/30 bg-mark/10 font-bold text-ink"
                        : row.align === "right"
                          ? "border-accent/30 bg-accent/10 font-medium text-ink"
                          : "border-line bg-surface text-ink",
                  )}
                >
                  {cell.empty ? "·" : cell.display}
                </span>
              ))}
            </div>
            {isRuler || isLimitRow ? (
              <div className="flex justify-end pr-0.5 font-mono text-2xs num text-subtle">
                {isLimitRow
                  ? `▲ 第 ${endCell} 格（上限约 ${wordLimitMax} 格）`
                  : `${endCell} 格`}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-2">
      <div
        data-worked-25-grid
        className="rounded-control border border-line-sheet bg-surface-2/80 p-2"
      >
        {renderGridRows(false)}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span className="num font-mono">
          净字 <strong className="text-ink">{layout.logicalCharCount}</strong> ·
          占格 <strong className="text-ink">{layout.physicalCellCount}</strong>{" "}
          格
        </span>
        <button
          type="button"
          onClick={() => dialogRef.current?.showModal()}
          className="riso-tool tap-compact inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-ink hover:bg-riso-butter hover:text-riso-ink"
        >
          <Maximize2 className="size-3" aria-hidden />
          全宽放大查看
        </button>
      </div>

      <dialog
        ref={dialogRef}
        aria-label="25 格答题纸全宽预览"
        {...({ closedby: "any" } as Record<string, string>)}
        className="shenlun-grid-dialog riso-card m-auto max-h-[90dvh] w-[min(96vw,960px)] overflow-hidden p-0 text-ink"
      >
        <div className="flex items-center justify-between gap-3 border-b border-line bg-surface-2 px-4 py-3">
          <div>
            <h4 className="font-display text-sm font-bold text-ink">
              25 格标准答题纸预览
            </h4>
            <p className="num font-mono text-2xs text-muted">
              净字 {layout.logicalCharCount} · 纸面占 {layout.physicalCellCount}{" "}
              格（Esc 或点击空白关闭）
            </p>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="关闭全宽预览"
            className="riso-tool tap-expand inline-flex size-8 items-center justify-center text-ink hover:bg-riso-coral/40"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
        <div className="shenlun-pane-scroll max-h-[calc(90dvh-64px)] bg-surface-2/65 p-4">
          {renderGridRows(true)}
        </div>
      </dialog>
    </div>
  );
}
