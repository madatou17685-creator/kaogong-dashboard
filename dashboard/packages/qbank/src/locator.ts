/**
 * 独立题库材料定位匹配纯函数（零 React / Node 依赖，前后端与校验器共享）
 *
 * 覆盖四类材料块：paragraph（原文精准/跨段/分句高亮）、note（注释放大高亮）、
 * table（单元格关键词高亮 + 块级高亮）、figure（统计图块级高亮）。
 */
import type { RawTableCell, RawTableData, RawTableHeader } from "@kg/tutorial";
import type { QbankMaterialBlock, QbankMaterialLocator } from "./types.ts";

export type LocatorMatchKind = "text" | "block" | "none";

export interface MaterialLocatorMatchSummary {
  kind: LocatorMatchKind;
  paragraphQuotes: Map<number, string[]>;
  noteQuotes: string[];
  tableQuotes: Map<number, string[]>;
  highlightedTableBlocks: Map<number, string[]>;
  highlightedFigureBlocks: Map<number, string[]>;
  textHitCount: number;
  blockHitCount: number;
}

function extractTableCellText(cell: RawTableCell | RawTableHeader): string {
  if (typeof cell === "string") return cell;
  if (Array.isArray(cell)) return cell.map((t) => t.text ?? "").join("");
  if (cell && typeof cell === "object" && "content" in cell) {
    const c = cell.content;
    if (typeof c === "string") return c;
    if (Array.isArray(c)) return c.map((t) => t.text ?? "").join("");
  }
  return "";
}

function flattenTableText(table: RawTableData): string {
  const parts: string[] = [];
  if (typeof table.title === "string") parts.push(table.title);
  if (typeof table.caption === "string") parts.push(table.caption);
  for (const col of table.columns ?? []) parts.push(col);
  for (const row of table.headerRows ?? []) {
    for (const cell of row) parts.push(extractTableCellText(cell));
  }
  for (const row of table.rows ?? []) {
    for (const cell of row) parts.push(extractTableCellText(cell));
  }
  return parts.join(" ");
}

function extractQuoteFragments(rawQuote: string): string[] {
  const trimmed = rawQuote.trim();
  if (!trimmed) return [];
  const out = new Set<string>();
  if (trimmed.length >= 4) out.add(trimmed);
  for (const part of trimmed.split(/[……；;\n]+/u)) {
    const clean = part.trim();
    if (clean.length >= 4) out.add(clean);
  }
  return [...out].sort((a, b) => b.length - a.length);
}

function extractTableKeywords(rawText: string): string[] {
  const clean = rawText.trim();
  if (!clean) return [];
  const out = new Set<string>();
  if (clean.length >= 3 && clean.length <= 28) out.add(clean);
  for (const m of clean.matchAll(/[“"「]([^”"」]{2,20})[”"」]/gu)) {
    if (m[1]) out.add(m[1].trim());
  }
  for (const m of clean.matchAll(/\d+(?:\.\d+)?%?/gu)) {
    if (m[0].length >= 3) out.add(m[0]);
  }
  return [...out].sort((a, b) => b.length - a.length);
}

export function analyzeMaterialLocatorMatches(
  blocks: readonly QbankMaterialBlock[],
  locators?: readonly QbankMaterialLocator[],
): MaterialLocatorMatchSummary {
  const paragraphQuotes = new Map<number, string[]>();
  const noteQuotes: string[] = [];
  const tableQuotes = new Map<number, string[]>();
  const highlightedTableBlocks = new Map<number, string[]>();
  const highlightedFigureBlocks = new Map<number, string[]>();

  if (!locators || locators.length === 0) {
    return {
      kind: "none",
      paragraphQuotes,
      noteQuotes,
      tableQuotes,
      highlightedTableBlocks,
      highlightedFigureBlocks,
      textHitCount: 0,
      blockHitCount: 0,
    };
  }

  const paragraphs: Array<{ blockIdx: number; paraIdx: number; text: string }> =
    [];
  const notes: Array<{ blockIdx: number; text: string }> = [];
  const tables: Array<{ blockIdx: number; corpus: string }> = [];
  const figures: Array<{ blockIdx: number; corpus: string }> = [];

  blocks.forEach((block, blockIdx) => {
    if (block.type === "paragraph") {
      paragraphs.push({ blockIdx, paraIdx: paragraphs.length, text: block.text });
    } else if (block.type === "note") {
      notes.push({ blockIdx, text: block.text });
    } else if (block.type === "table") {
      tables.push({ blockIdx, corpus: flattenTableText(block.table) });
    } else if (block.type === "figure") {
      figures.push({
        blockIdx,
        corpus: `${block.media.alt ?? ""} ${block.media.caption ?? ""}`,
      });
    }
  });

  let textHitCount = 0;
  let blockHitCount = 0;

  const pushMapList = (map: Map<number, string[]>, key: number, val: string) => {
    const list = map.get(key) ?? [];
    if (!list.includes(val)) list.push(val);
    map.set(key, list);
  };

  for (const loc of locators) {
    if (!loc) continue;
    const rawQuote = typeof loc.quote === "string" ? loc.quote.trim() : "";
    const rawLabel = typeof loc.label === "string" ? loc.label.trim() : "";
    const displayLabel = rawLabel || rawQuote || "定位数据";
    const fragments = extractQuoteFragments(rawQuote);

    let matchedThisLocator = false;

    if (fragments.length > 0 && paragraphs.length > 0) {
      const targetPara =
        loc.paragraphIndex !== undefined
          ? paragraphs.find((p) => p.paraIdx === loc.paragraphIndex)
          : undefined;
      if (targetPara) {
        const hits = fragments.filter((f) => targetPara.text.includes(f));
        if (hits.length > 0) {
          for (const h of hits) pushMapList(paragraphQuotes, targetPara.paraIdx, h);
          textHitCount += hits.length;
          matchedThisLocator = true;
        }
      }
      if (!matchedThisLocator) {
        for (const p of paragraphs) {
          const hits = fragments.filter((f) => p.text.includes(f));
          if (hits.length > 0) {
            for (const h of hits) pushMapList(paragraphQuotes, p.paraIdx, h);
            textHitCount += hits.length;
            matchedThisLocator = true;
            break;
          }
        }
      }
    }

    if (!matchedThisLocator && fragments.length > 0 && notes.length > 0) {
      for (const n of notes) {
        const hits = fragments.filter((f) => n.text.includes(f));
        if (hits.length > 0) {
          for (const h of hits) {
            if (!noteQuotes.includes(h)) noteQuotes.push(h);
          }
          textHitCount += hits.length;
          matchedThisLocator = true;
          break;
        }
      }
    }

    const combinedHint = `${rawQuote} ${rawLabel}`;
    const mentionsTable = /表|统计表|表格|两列|各列|行\)|行）/u.test(combinedHint);
    const mentionsFigure = /图|统计图|柱状|折线|饼图|曲线|柱值/u.test(combinedHint);

    if (!matchedThisLocator && tables.length > 0) {
      const keywords = extractTableKeywords(combinedHint);
      for (const tb of tables) {
        const cellHits = [
          ...fragments.filter((f) => tb.corpus.includes(f)),
          ...keywords.filter((k) => tb.corpus.includes(k)),
        ];
        if (cellHits.length > 0) {
          for (const h of cellHits) pushMapList(tableQuotes, tb.blockIdx, h);
          pushMapList(highlightedTableBlocks, tb.blockIdx, displayLabel);
          textHitCount += cellHits.length;
          blockHitCount += 1;
          matchedThisLocator = true;
        }
      }
      if (!matchedThisLocator && mentionsTable) {
        for (const tb of tables) {
          pushMapList(highlightedTableBlocks, tb.blockIdx, displayLabel);
          blockHitCount += 1;
        }
        matchedThisLocator = true;
      }
    }

    if (figures.length > 0 && (!matchedThisLocator || mentionsFigure)) {
      if (mentionsFigure || !matchedThisLocator) {
        for (const fig of figures) {
          pushMapList(highlightedFigureBlocks, fig.blockIdx, displayLabel);
          blockHitCount += 1;
        }
        matchedThisLocator = true;
      }
    }

    if (!matchedThisLocator) {
      if (tables.length > 0) {
        for (const tb of tables) {
          pushMapList(highlightedTableBlocks, tb.blockIdx, displayLabel);
          blockHitCount += 1;
        }
      } else if (figures.length > 0) {
        for (const fig of figures) {
          pushMapList(highlightedFigureBlocks, fig.blockIdx, displayLabel);
          blockHitCount += 1;
        }
      } else if (paragraphs.length > 0) {
        const fallbackPara =
          (loc.paragraphIndex !== undefined
            ? paragraphs.find((p) => p.paraIdx === loc.paragraphIndex)
            : undefined) ?? paragraphs[0]!;
        const sample = fallbackPara.text.slice(0, Math.min(40, fallbackPara.text.length));
        if (sample.length >= 4) {
          pushMapList(paragraphQuotes, fallbackPara.paraIdx, sample);
          blockHitCount += 1;
        }
      }
    }
  }

  const kind: LocatorMatchKind =
    textHitCount > 0 ? "text" : blockHitCount > 0 ? "block" : "none";

  return {
    kind,
    paragraphQuotes,
    noteQuotes,
    tableQuotes,
    highlightedTableBlocks,
    highlightedFigureBlocks,
    textHitCount,
    blockHitCount,
  };
}
