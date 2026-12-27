"use client";

import type { ReactNode } from "react";
import type { QbankMaterialBlock, QbankMaterialLocator } from "@kg/qbank/types";
import { DataTable } from "@/components/tutorial/blocks/data-table";
import { Figure } from "@/components/tutorial/figure";
import { toQbankRawMedia } from "@/lib/qbank-adapter";
import { cn } from "@/lib/cn";

function highlightParagraph(
  text: string,
  quotes: readonly (string | undefined | null)[],
): ReactNode {
  if (quotes.length === 0) return text;
  // 按最长匹配优先查找并高亮定位摘句（仅提交后传入；防御缺 quote 运行时崩溃）
  const active = quotes
    .filter((q): q is string => typeof q === "string")
    .map((q) => q.trim())
    .filter((q) => q.length >= 4 && text.includes(q))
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
        className="rounded-[4px] bg-riso-butter/75 px-0.5 text-riso-ink"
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
 * - 统计表直接复用 DataTable（原生支持 2 级合并表头与多行大表横向滚动）；
 * - 统计图走 Figure（bg-media-paper 护眼纸底，深色 Midnight 主题自动调暗不刺眼，支持点击放大）；
 * - 仅在提交后传入 locators 时才高亮定位句（提交前绝不泄露定位信息）。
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
  const quotesByParagraph = new Map<number, string[]>();
  const globalQuotes: string[] = [];

  if (highlightEnabled && locators && locators.length > 0) {
    for (const loc of locators) {
      if (!loc || typeof loc.quote !== "string") continue;
      if (loc.paragraphIndex !== undefined) {
        const list = quotesByParagraph.get(loc.paragraphIndex) ?? [];
        list.push(loc.quote);
        quotesByParagraph.set(loc.paragraphIndex, list);
      } else {
        globalQuotes.push(loc.quote);
      }
    }
  }

  const indexedBlocks = blocks.reduce<
    Array<{ block: QbankMaterialBlock; paragraphIdx: number | null }>
  >((acc, block) => {
    const prevCount = acc.filter((item) => item.paragraphIdx !== null).length;
    acc.push({
      block,
      paragraphIdx: block.type === "paragraph" ? prevCount : null,
    });
    return acc;
  }, []);

  return (
    <div className={cn("space-y-3.5", className)}>
      {indexedBlocks.map(({ block, paragraphIdx }, index) => {
        if (block.type === "paragraph") {
          const quotes =
            highlightEnabled && paragraphIdx !== null
              ? [...(quotesByParagraph.get(paragraphIdx) ?? []), ...globalQuotes]
              : [];
          return (
            <p
              key={`p-${index}`}
              className="indent-8 whitespace-pre-wrap text-[length:calc(14px*var(--wb-scale,1))] leading-[1.85] text-ink"
            >
              {highlightParagraph(block.text, quotes)}
            </p>
          );
        }

        if (block.type === "table") {
          return (
            <div key={`t-${index}`} className="min-w-0">
              <DataTable table={block.table} />
            </div>
          );
        }

        if (block.type === "figure") {
          return (
            <Figure
              key={`f-${index}`}
              media={toQbankRawMedia(bankKey, block.media)}
              zoomable
            />
          );
        }

        return (
          <p
            key={`n-${index}`}
            className="rounded-control border border-line bg-surface-2 px-3 py-2 text-xs leading-6 text-muted"
          >
            {block.text}
          </p>
        );
      })}
    </div>
  );
}
