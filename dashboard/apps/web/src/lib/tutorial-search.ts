import "server-only";

import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import {
  DEFAULT_CONTENT_DIR,
  loadTutorialIndex,
  loadTutorialPage,
  readManifest,
} from "@kg/tutorial";
import type { RawBlock, RawPage } from "@kg/tutorial";
import { buildSearchSignature } from "@/lib/search-signature";

/**
 * 教程全文搜索（T9.10）
 *
 * 扫描 42 页标题 + 正文；中文用 String.includes。
 * 服务端内存缓存，content 目录 mtime 变化时重建。
 */

export interface TutorialSearchResult {
  pageId: string;
  pageTitle: string;
  blockId: string;
  snippet: string;
}

interface SearchDoc {
  pageId: string;
  pageTitle: string;
  blockId: string;
  text: string;
}

const EXCLUDED_KEYS = new Set([
  "id",
  "type",
  "src",
  "style",
  "tone",
  "variant",
  "key",
  "href",
  "markerId",
  "markerTone",
  "mediaType",
  "layout",
  "gridLines",
  "maxWidth",
  "ratio",
  "columnWidths",
  "centerColumns",
  "noWrapColumns",
  "targetBlockId",
  "targetPageId",
  "accessLevel",
  "nodeId",
  "productCode",
  "currency",
  "accessMode",
  "variant",
]);

function collectText(value: unknown, out: string[], key?: string): void {
  if (typeof value === "string") {
    if (!key || !EXCLUDED_KEYS.has(key)) out.push(value);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectText(item, out, key);
    return;
  }
  if (typeof value !== "object" || value === null) return;
  for (const [childKey, child] of Object.entries(value)) {
    collectText(child, out, childKey);
  }
}

function blockText(block: RawBlock): string {
  const parts: string[] = [];
  collectText(block, parts);
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

function pageText(page: RawPage): string {
  return [
    page.title,
    page.subtitle ?? "",
    ...(page.intro ? [page.intro.map((token) => token.text).join("")] : []),
  ]
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

function contentSignature(contentDir: string): string {
  try {
    const outline = statSync(path.join(contentDir, "outline.json")).mtimeMs;
    const pagesDir = path.join(contentDir, "pages");
    const pagesMtime = statSync(pagesDir).mtimeMs;
    const fileCount = readdirSync(pagesDir).filter((name) =>
      name.endsWith(".json"),
    ).length;
    const manifest = readManifest(contentDir);

    return buildSearchSignature({
      manifestFetchedAt: manifest?.fetchedAt ?? null,
      pageCount: manifest?.counts.pages ?? 0,
      fileCount,
      outlineMtimeMs: outline,
      pagesDirMtimeMs: pagesMtime,
    });
  } catch {
    return "missing";
  }
}

let cache: { signature: string; docs: SearchDoc[] } | null = null;

export function getSearchIndex(
  contentDir = DEFAULT_CONTENT_DIR,
): SearchDoc[] {
  const signature = contentSignature(contentDir);
  if (cache?.signature === signature) return cache.docs;

  const index = loadTutorialIndex(contentDir);
  if (!index) {
    cache = { signature, docs: [] };
    return [];
  }

  const docs: SearchDoc[] = [];

  for (const pageMeta of index.pages) {
    const page = loadTutorialPage(pageMeta.id, contentDir);
    if (!page) continue;

    docs.push({
      pageId: page.id,
      pageTitle: page.title,
      blockId: page.blocks[0]?.id ?? "",
      text: pageText(page),
    });

    for (const block of page.blocks) {
      const text = blockText(block);
      if (text.length === 0) continue;
      docs.push({
        pageId: page.id,
        pageTitle: page.title,
        blockId: block.id,
        text,
      });
    }
  }

  cache = { signature, docs };
  return docs;
}

function makeSnippet(text: string, index: number, queryLength: number): string {
  const start = Math.max(0, index - 40);
  const end = Math.min(text.length, index + queryLength + 40);
  const prefix = start > 0 ? "…" : "";
  const suffix = end < text.length ? "…" : "";
  return `${prefix}${text.slice(start, end).trim()}${suffix}`;
}

export function searchTutorial(
  query: string,
  contentDir = DEFAULT_CONTENT_DIR,
  limit = 20,
): TutorialSearchResult[] {
  const needle = query.trim().toLocaleLowerCase();
  if (needle.length === 0) return [];

  const results: TutorialSearchResult[] = [];
  const seen = new Set<string>();

  for (const doc of getSearchIndex(contentDir)) {
    const haystack = doc.text.toLocaleLowerCase();
    const index = haystack.indexOf(needle);
    if (index === -1) continue;

    const key = `${doc.pageId}#${doc.blockId}`;
    if (seen.has(key)) continue;
    seen.add(key);

    results.push({
      pageId: doc.pageId,
      pageTitle: doc.pageTitle,
      blockId: doc.blockId,
      snippet: makeSnippet(doc.text, index, needle.length),
    });

    if (results.length >= limit) break;
  }

  return results;
}
