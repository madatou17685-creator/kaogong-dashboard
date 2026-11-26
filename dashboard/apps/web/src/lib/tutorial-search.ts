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
import { loadCourseManifestIR, loadLessonIR } from "@kg/tutorial/ir";
import type { RawBlock, RawPage } from "@kg/tutorial";
import { getDashboardRoot } from "@/lib/db";
import { buildSearchSignature } from "@/lib/search-signature";
import {
  dedupeAndRankSearchHits,
  type TutorialSearchHit,
  type TutorialSearchMatch,
} from "@/lib/tutorial-search-core";

/**
 * 教程全文搜索（T9.10 / T10.1）
 *
 * 按 tutorialKey 独立扫描标题 + 正文；中文用 String.includes。
 * 服务端内存缓存按 tutorialKey 分 Map，content 目录 mtime 变化时重建。
 * T10.2 起 `pdf-page.ocrText` 也会进索引，source = "scan"。
 */

export type TutorialSearchResult = TutorialSearchHit;

interface SearchDoc {
  pageId: string;
  pageTitle: string;
  blockId: string;
  blockType: string | null;
  text: string;
  textLower: string;
  source: "note" | "scan";
  match: TutorialSearchMatch;
  href?: string;
}

function makeSearchDoc(doc: Omit<SearchDoc, "textLower">): SearchDoc {
  return {
    ...doc,
    textLower: doc.text.toLocaleLowerCase(),
  };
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

const ANALYSIS_KEYS = new Set(["analysis", "analysisSupplements"]);

/** 互动块的答案/解析不进入全文索引，避免搜索旁路提前看到答案 */
const INTERACTIVE_SKIP_KEYS = new Set([
  "answer",
  "explanation",
  "answerValue",
  "tolerance",
]);

function collectText(
  value: unknown,
  out: string[],
  key?: string,
  skip?: ReadonlySet<string>,
): void {
  if (key && (EXCLUDED_KEYS.has(key) || skip?.has(key))) return;
  if (typeof value === "string") {
    if (!key || (!EXCLUDED_KEYS.has(key) && !skip?.has(key))) out.push(value);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectText(item, out, key, skip);
    return;
  }
  if (typeof value !== "object" || value === null) return;
  for (const [childKey, child] of Object.entries(value)) {
    collectText(child, out, childKey, skip);
  }
}

function collectBlockText(
  block: RawBlock,
  skip?: ReadonlySet<string>,
): string {
  const parts: string[] = [];
  collectText(block, parts, undefined, skip);
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

function analysisText(block: RawBlock): string {
  if (block.type !== "example-reveal") return "";
  const parts: string[] = [];
  collectText(block.analysis, parts);
  collectText(block.analysisSupplements, parts);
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

function irSearchDocs(
  tutorialKey: string,
  basePath: string,
): SearchDoc[] | null {
  const root = getDashboardRoot();
  const manifest = loadCourseManifestIR(tutorialKey, root);
  if (!manifest || manifest.lessons.length === 0) return null;

  const docs: SearchDoc[] = [];
  for (const lessonMeta of manifest.lessons) {
    const lesson = loadLessonIR(tutorialKey, lessonMeta.lessonId, root);
    if (!lesson) continue;

    const titleParts = [
      lesson.title,
      lesson.subtitle ?? "",
      lesson.triggerCard?.summary ?? "",
      ...(lesson.triggerCard?.signals ?? []),
    ]
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();

    docs.push(
      makeSearchDoc({
        pageId: lesson.lessonId,
        pageTitle: lesson.title,
        blockId: lesson.teachBlocks[0]?.id ?? "top",
        blockType: null,
        text: titleParts,
        source: "note",
        match: "title",
        href: `${basePath}/${lesson.lessonId}`,
      }),
    );

    for (const block of lesson.teachBlocks) {
      const parts: string[] = [];
      collectText(block, parts, undefined, INTERACTIVE_SKIP_KEYS);
      const text = parts.join(" ").replace(/\s+/g, " ").trim();
      if (text.length > 0) {
        docs.push(
          makeSearchDoc({
            pageId: lesson.lessonId,
            pageTitle: lesson.title,
            blockId: block.id,
            blockType: block.type,
            text,
            source: "note",
            match: "stem",
            href: `${basePath}/${lesson.lessonId}#ir-block-${block.id}`,
          }),
        );
      }
    }

    for (const q of lesson.practiceQuestions) {
      const stemParts: string[] = [];
      collectText(
        {
          stem: q.stem,
          stemTable: q.stemTable,
          options: q.options.map((opt) => ({
            key: opt.key,
            text: opt.text,
          })),
        },
        stemParts,
      );
      const stemText = stemParts.join(" ").replace(/\s+/g, " ").trim();
      if (stemText.length > 0) {
        docs.push(
          makeSearchDoc({
            pageId: lesson.lessonId,
            pageTitle: lesson.title,
            blockId: q.id,
            blockType: "example-reveal",
            text: stemText,
            source: "note",
            match: "stem",
            href: `${basePath}/${lesson.lessonId}?tab=practice&q=${encodeURIComponent(q.id)}`,
          }),
        );
      }

      const analysisParts: string[] = [];
      collectText(q.analysis, analysisParts);
      collectText(q.analysisSupplements, analysisParts);
      const analysisStr = analysisParts.join(" ").replace(/\s+/g, " ").trim();
      if (analysisStr.length > 0) {
        docs.push(
          makeSearchDoc({
            pageId: lesson.lessonId,
            pageTitle: lesson.title,
            blockId: q.id,
            blockType: "example-reveal",
            text: analysisStr,
            source: "note",
            match: "analysis",
            href: `${basePath}/${lesson.lessonId}?tab=practice&q=${encodeURIComponent(q.id)}`,
          }),
        );
      }
    }

    for (const page of lesson.sourcePages) {
      if (page.ocrText.trim().length > 0) {
        docs.push(
          makeSearchDoc({
            pageId: lesson.lessonId,
            pageTitle: lesson.title,
            blockId: page.id,
            blockType: "pdf-page",
            text: page.ocrText,
            source: "scan",
            match: "scan",
            href: `${basePath}/${lesson.lessonId}`,
          }),
        );
      }
    }
  }

  return docs;
}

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

    docs.push(
      makeSearchDoc({
        pageId: page.id,
        pageTitle: page.title,
        blockId: page.blocks[0]?.id ?? "",
        blockType: null,
        text: pageText(page),
        source: "note",
        match: "title",
      }),
    );

    for (const block of page.blocks) {
      // 全卷复盘块的 questions[].points 是评分点标签；提交前不进入搜索索引。
      if (block.type === "shenlun-review") continue;
      if (block.type === "pdf-page") {
        const ocrText =
          typeof (block as { ocrText?: unknown }).ocrText === "string"
            ? String((block as { ocrText?: string }).ocrText)
            : "";
        if (ocrText.trim().length > 0) {
          docs.push(
            makeSearchDoc({
              pageId: page.id,
              pageTitle: page.title,
              blockId: block.id,
              blockType: block.type,
              text: ocrText,
              source: "scan",
              match: "scan",
            }),
          );
        }
        continue;
      }

      // 题干/选项与解析分开建 doc：题目命中优先于“解析里碰巧出现关键词”。
      const skipKeys =
        block.type === "step-drill" || block.type === "calc-input"
          ? INTERACTIVE_SKIP_KEYS
          : ANALYSIS_KEYS;
      const text = collectBlockText(block, skipKeys);
      if (text.length > 0) {
        docs.push(
          makeSearchDoc({
            pageId: page.id,
            pageTitle: page.title,
            blockId: block.id,
            blockType: block.type,
            text,
            source: "note",
            match: "stem",
          }),
        );
      }
      const analysis = analysisText(block);
      if (analysis.length > 0) {
        docs.push(
          makeSearchDoc({
            pageId: page.id,
            pageTitle: page.title,
            blockId: block.id,
            blockType: block.type,
            text: analysis,
            source: "note",
            match: "analysis",
          }),
        );
      }
    }
  }

  caches.set(contentDir, { signature, docs });
  return docs;
}

function getDocsForTutorial(
  tutorialKey: string,
  basePath: string,
  contentDir: string,
): SearchDoc[] {
  const irKey = `ir:${tutorialKey}`;
  const signature = contentSignature(contentDir);
  const cached = caches.get(irKey);
  if (cached?.signature === signature) return cached.docs;

  const irDocs = irSearchDocs(tutorialKey, basePath);
  if (irDocs && irDocs.length > 0) {
    caches.set(irKey, { signature, docs: irDocs });
    return irDocs;
  }

  return getSearchIndex(contentDir);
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

  for (const doc of getDocsForTutorial(
    definition.key,
    definition.basePath,
    contentDir,
  )) {
    const index = doc.textLower.indexOf(needle);
    if (index === -1) continue;

    const key = `${doc.pageId}#${doc.blockId}`;
    if (seen.has(key)) continue;
    seen.add(key);

    results.push({
      tutorialKey,
      tutorialTitle: definition.title,
      basePath: definition.basePath,
      pageId: doc.pageId,
      pageTitle: doc.pageTitle,
      blockId: doc.blockId,
      blockType: doc.blockType,
      snippet: makeSnippet(doc.text, index, needle.length),
      source: doc.source,
      match: doc.match,
      ...(doc.href ? { href: doc.href } : {}),
    });
  }

  return dedupeAndRankSearchHits(results, limit);
}

/**
 * 跨教程搜索（M34.4）。
 *
 * - 每个教程复用 searchTutorial 的按目录缓存；
 * - 结果去重（同教程同页同 block）后按“标题 > 正文 > 解析 > 扫描”稳定排序；
 * - 只搜传入的 tutorialKeys；`scope=all` 的 6 个行测 key 由调用方决定。
 */
export function searchTutorials({
  tutorialKeys,
  query,
  limit = 30,
}: {
  tutorialKeys: readonly string[];
  query: string;
  limit?: number;
}): TutorialSearchResult[] {
  if (query.trim().length === 0 || tutorialKeys.length === 0) return [];
  const hits: TutorialSearchResult[] = [];
  for (const tutorialKey of tutorialKeys) {
    hits.push(...searchTutorial({ tutorialKey, query, limit }));
  }
  return dedupeAndRankSearchHits(hits, limit);
}
