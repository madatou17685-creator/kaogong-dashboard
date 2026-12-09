import "server-only";

import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { getTutorialDefinition } from "@kg/tutorial";
import { loadCourseManifestIR, loadLessonIR } from "@kg/tutorial/ir";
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

function irSignature(root: string, tutorialKey: string): string {
  try {
    const irDir = path.join(root, "content", ".ir", tutorialKey);
    const manifestPath = path.join(irDir, "manifest.json");
    const lessonsDir = path.join(irDir, "lessons");
    const manifestMtimeMs = statSync(manifestPath).mtimeMs;
    const lessonsDirMtimeMs = statSync(lessonsDir).mtimeMs;
    const fileCount = readdirSync(lessonsDir).filter((name) =>
      name.endsWith(".json"),
    ).length;
    const manifest = loadCourseManifestIR(tutorialKey, root);
    return buildSearchSignature({
      manifestFetchedAt: manifest?.generatedAt ?? null,
      pageCount: manifest?.lessons.length ?? 0,
      fileCount,
      outlineMtimeMs: manifestMtimeMs,
      pagesDirMtimeMs: lessonsDirMtimeMs,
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

      // 不将解析文本暴露在搜索摘要中，避免检索阶段剧透答案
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
            href: `${basePath}/${lesson.lessonId}?sourcePage=${page.pageNumber}`,
          }),
        );
      }
    }
  }

  return docs;
}

function getDocsForTutorial(
  tutorialKey: string,
  basePath: string,
): SearchDoc[] {
  const root = getDashboardRoot();
  const signature = irSignature(root, tutorialKey);
  const cached = caches.get(tutorialKey);
  if (cached?.signature === signature) return cached.docs;

  const docs = irSearchDocs(tutorialKey, basePath) ?? [];
  caches.set(tutorialKey, { signature, docs });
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

  const results: TutorialSearchResult[] = [];
  const seen = new Set<string>();

  for (const doc of getDocsForTutorial(
    definition.key,
    definition.basePath,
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
