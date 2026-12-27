"use client";

import { useEffect, useMemo, useRef, type ReactNode } from "react";
import type { RawRichToken } from "@kg/tutorial";
import {
  analyzeMaterialLocatorMatches,
  type LocatorMatchKind,
  type MaterialLocatorMatchSummary,
} from "@kg/qbank/client";
import type { QbankMaterialBlock, QbankMaterialLocator } from "@kg/qbank/types";
import { DataTable } from "@/components/tutorial/blocks/data-table";
import { Figure } from "@/components/tutorial/figure";
import { RichText } from "@/components/tutorial/rich-text";
import { scrollIntoViewSafe } from "@/lib/motion";
import { toQbankRawMedia } from "@/lib/qbank-adapter";
import { cn } from "@/lib/cn";

export {
  analyzeMaterialLocatorMatches,
  type LocatorMatchKind,
  type MaterialLocatorMatchSummary,
};

function highlightTextSegments(
  text: string,
  quotes: readonly (string | undefined | null)[],
  minLen = 4,
): ReactNode {
  if (quotes.length === 0) return text;
  const active = quotes
    .filter((q): q is string => typeof q === "string")
    .map((q) => q.trim())
    .filter((q) => q.length >= minLen && text.includes(q))
    .sort((a, b) => b.length - a.length);
  if (active.length === 0) return text;

  const ranges: Array<{ start: number; end: number }> = [];
  for (const quote of active) {
    let from = 0;
    while (from < text.length) {
      const idx = text.indexOf(quote, from);
      if (idx === -1) break;
      const end = idx + quote.length;
      const overlaps = ranges.some((r) => idx < r.end && end > r.start);
      if (!overlaps) {
        ranges.push({ start: idx, end });
      }
      from = end;
    }
  }
  if (ranges.length === 0) return text;
  ranges.sort((a, b) => a.start - b.start);

  const nodes: ReactNode[] = [];
  let cursor = 0;
  ranges.forEach((range, i) => {
    if (range.start > cursor) {
      nodes.push(text.slice(cursor, range.start));
    }
    nodes.push(
      <mark
        key={`loc-${i}`}
        data-qbank-locator-hit="true"
        className="rounded-[4px] bg-riso-butter/85 px-0.5 text-riso-ink"
      >
        {text.slice(range.start, range.end)}
      </mark>,
    );
    cursor = range.end;
  });
  if (cursor < text.length) {
    nodes.push(text.slice(cursor));
  }
  return nodes;
}

/**
 * 独立题库材料正文渲染器：
 * - 按原卷阅读顺序渲染 paragraph / table / figure / note；
 * - 统计表复用 DataTable 并注入 renderText 高亮匹配单元格 + 块级高亮外框；
 * - 统计图走 Figure 并支持块级高亮外框与定位徽章；
 * - 仅提交后传入 locators 且 highlightEnabled=true 时高亮，并自动平滑/无动效滚动至首个命中位置。
 */
export function QbankMaterialBlocks({
  bankKey,
  blocks,
  locators,
  highlightEnabled = false,
  className,
}: {
  bankKey: string;
  blocks: readonly QbankMaterialBlock[];
  locators?: readonly QbankMaterialLocator[];
  highlightEnabled?: boolean;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const matchSummary = useMemo(
    () =>
      highlightEnabled
        ? analyzeMaterialLocatorMatches(blocks, locators)
        : null,
    [blocks, highlightEnabled, locators],
  );

  // 高亮开启时自动滚动至首个命中的原文或图表/表格块（遵循 prefersReducedMotion）
  useEffect(() => {
    if (!highlightEnabled || !matchSummary || matchSummary.kind === "none") {
      return;
    }
    const root = containerRef.current;
    if (!root) return;
    const hit = root.querySelector('[data-qbank-locator-hit="true"]');
    if (hit) {
      scrollIntoViewSafe(hit, { block: "center" });
    }
  }, [highlightEnabled, matchSummary]);

  const indexedBlocks = useMemo(
    () =>
      blocks.reduce<
        Array<{ block: QbankMaterialBlock; paragraphIdx: number | null }>
      >((acc, block) => {
        const prevCount = acc.filter((item) => item.paragraphIdx !== null).length;
        acc.push({
          block,
          paragraphIdx: block.type === "paragraph" ? prevCount : null,
        });
        return acc;
      }, []),
    [blocks],
  );

  return (
    <div ref={containerRef} className={cn("space-y-3.5", className)}>
      {indexedBlocks.map(({ block, paragraphIdx }, index) => {
        if (block.type === "paragraph") {
          const quotes =
            matchSummary && paragraphIdx !== null
              ? (matchSummary.paragraphQuotes.get(paragraphIdx) ?? [])
              : [];
          return (
            <p
              key={`p-${index}`}
              className="indent-8 whitespace-pre-wrap text-[length:calc(14px*var(--wb-scale,1))] leading-[1.85] text-ink"
            >
              {highlightTextSegments(block.text, quotes, 4)}
            </p>
          );
        }

        if (block.type === "table") {
          const tableHitLabels = matchSummary?.highlightedTableBlocks.get(index);
          const cellQuotes = matchSummary?.tableQuotes.get(index) ?? [];
          const renderTableText =
            cellQuotes.length > 0
              ? (tokens: RawRichToken[]) => {
                  const full = tokens.map((t) => t.text ?? "").join("");
                  if (cellQuotes.some((q) => full.includes(q))) {
                    return highlightTextSegments(full, cellQuotes, 3);
                  }
                  return <RichText tokens={tokens} />;
                }
              : undefined;

          return (
            <div
              key={`t-${index}`}
              data-qbank-locator-hit={tableHitLabels ? "true" : undefined}
              className={cn(
                "min-w-0",
                tableHitLabels &&
                  "rounded-card border-2 border-accent bg-riso-butter/15 p-2",
              )}
            >
              {tableHitLabels ? (
                <p className="mb-1.5 inline-flex items-center gap-1 rounded-full border border-line-strong bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
                  定位至本表：{tableHitLabels[0]}
                </p>
              ) : null}
              <DataTable table={block.table} renderText={renderTableText} />
            </div>
          );
        }

        if (block.type === "figure") {
          const figHitLabels = matchSummary?.highlightedFigureBlocks.get(index);
          return (
            <div
              key={`f-${index}`}
              data-qbank-locator-hit={figHitLabels ? "true" : undefined}
              className={cn(
                "min-w-0",
                figHitLabels &&
                  "rounded-card border-2 border-accent bg-riso-butter/15 p-2",
              )}
            >
              {figHitLabels ? (
                <p className="mb-1.5 inline-flex items-center gap-1 rounded-full border border-line-strong bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
                  定位至本图：{figHitLabels[0]}
                </p>
              ) : null}
              <Figure
                media={toQbankRawMedia(bankKey, block.media)}
                zoomable
              />
            </div>
          );
        }

        const noteQuotes = matchSummary?.noteQuotes ?? [];
        return (
          <p
            key={`n-${index}`}
            className="rounded-control border border-line bg-surface-2 px-3 py-2 text-xs leading-6 text-muted"
          >
            {highlightTextSegments(block.text, noteQuotes, 4)}
          </p>
        );
      })}
    </div>
  );
}
