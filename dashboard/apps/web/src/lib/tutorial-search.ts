import "server-only";

import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import {
  getTutorialDefinition,
  loadTutorialIndex,
  loadTutorialPage,
  readManifest,
  tutorialContentDir,
} from "@kg/tutorial";
import type { RawBlock, RawPage } from "@kg/tutorial";
import { buildSearchSignature } from "@/lib/search-signature";

/**
 * 教程全文搜索（T9.10 / T10.1）
 *
 * 按 tutorialKey 独立扫描标题 + 正文；中文用 String.includes。
 * 服务端内存缓存按 tutorialKey 分 Map，content 目录 mtime 变化时重建。
 * T10.2 起 `pdf-page.ocrText` 也会进索引，source = "scan"。
 */

export interface TutorialSearchResult {
  tutorialKey: string;
  pageId: string;
  pageTitle: string;
  blockId: string;
  snippet: string;
  source: "note" | "scan";
}

interface SearchDoc {
  pageId: string;
  pageTitle: string;
  blockId: string;
  text: string;
  source: "note" | "scan";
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
  // 申论：提交前不通过全文搜索旁路返回参考答案、评分点或复盘依据
  "references",
  "rubric",
  "answerText",
  "essayCriteria",
  "materialEvidence",
  "referenceIds",
]);

function collectText(value: unknown, out: string[], key?: string): void {
  if (key && EXCLUDED_KEYS.has(key)) return;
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
    const ocrDir = path.join(contentDir, "ocr");
    let ocrMtime = 0;
    try {
      ocrMtime = statSync(ocrDir).mtimeMs;
    } catch {
      // 没有 ocr/ 的教程（资料分析）按 0 处理
    }
    const manifest = readManifest(contentDir);

    return buildSearchSignature({
      manifestFetchedAt: manifest?.fetchedAt ?? null,
      pageCount: manifest?.counts.pages ?? 0,
      fileCount,
      outlineMtimeMs: outline,
      pagesDirMtimeMs: pagesMtime + ocrMtime,
    });
  } catch {
    return "missing";
  }
}

const caches = new Map<string, { signature: string; docs: SearchDoc[] }>();

export function getSearchIndex(contentDir: string): SearchDoc[] {
  const signature = contentSignature(contentDir);
  const cached = caches.get(contentDir);
  if (cached?.signature === signature) return cached.docs;

  const index = loadTutorialIndex(contentDir);
  if (!index) {
    caches.set(contentDir, { signature, docs: [] });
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
      source: "note",
    });

    for (const block of page.blocks) {
      // 全卷复盘块的 questions[].points 是评分点标签；提交前不进入搜索索引。
      if (block.type === "shenlun-review") continue;
      if (block.type === "pdf-page") {
        const ocrText =
          typeof (block as { ocrText?: unknown }).ocrText === "string"
            ? String((block as { ocrText?: string }).ocrText)
            : "";
        if (ocrText.trim().length > 0) {
          docs.push({
            pageId: page.id,
            pageTitle: page.title,
            blockId: block.id,
            text: ocrText,
            source: "scan",
          });
        }
        continue;
      }

      const text = blockText(block);
      if (text.length === 0) continue;
      docs.push({
        pageId: page.id,
        pageTitle: page.title,
        blockId: block.id,
        text,
        source: "note",
      });
    }
  }

  caches.set(contentDir, { signature, docs });
  return docs;
}

function makeSnippet(text: string, index: number, queryLength: number): string {
  const start = Math.max(0, index - 40);
  const end = Math.min(text.length, index + queryLength + 40);
  const prefix = start > 0 ? "…" : "";
  const suffix = end < text.length ? "…" : "";
  return `${prefix}${text.slice(start, end).trim()}${suffix}`;
}

export function searchTutorial({
  tutorialKey = "ziliaofenxi",
  query,
  limit = 20,
}: {
  tutorialKey?: string;
  query: string;
  limit?: number;
}): TutorialSearchResult[] {
  const needle = query.trim().toLocaleLowerCase();
  if (needle.length === 0) return [];

  const definition = getTutorialDefinition(tutorialKey);
  if (!definition) return [];
  const contentDir = tutorialContentDir(definition);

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
      tutorialKey,
      pageId: doc.pageId,
      pageTitle: doc.pageTitle,
      blockId: doc.blockId,
      snippet: makeSnippet(doc.text, index, needle.length),
      source: doc.source,
    });

    if (results.length >= limit) break;
  }

  return results;
}
