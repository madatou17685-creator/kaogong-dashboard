/**
 * 本地快照读取器（只读）
 *
 * 目录：dashboard/content/ziliaofenxi/（gitignored）
 *  - outline.json 决定页序
 *  - pages/{pageId}.json 决定哪些页**实际存在**
 * 缺失页从目录中过滤掉，不产生 404；不伪造空页。
 */
import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readJsonCached, readValidatedJsonCached } from "./json-cache.ts";
import type {
  RawOutline,
  RawOutlinePage,
  RawPage,
  RawTocNode,
  RawTutorialMeta,
  TutorialManifest,
} from "./raw-types.ts";
import { KNOWN_BLOCK_TYPES } from "./stats.ts";
import { SECTION_NAV_OVERRIDES } from "./section-nav-overrides.ts";
import { getTutorialDefinition, tutorialContentDir } from "./registry.ts";

/**
 * dashboard/：本文件位于 packages/tutorial/src/loader.ts → 向上三级。
 * 站点部署（standalone）打包后 import.meta.url 会指向 .next/server，
 * 因此允许 KG_DASHBOARD_ROOT 显式覆盖；本地不设置时行为不变。
 */
export const DASHBOARD_ROOT = process.env.KG_DASHBOARD_ROOT
  ? path.resolve(process.env.KG_DASHBOARD_ROOT)
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

export const DEFAULT_CONTENT_DIR = path.join(
  DASHBOARD_ROOT,
  "content",
  "ziliaofenxi",
);

export interface TutorialIndexPage {
  id: string;
  title: string;
  nodeId: string;
  accessLevel: string;
  accessible: boolean;
}

export interface TutorialIndex {
  tutorial: RawTutorialMeta;
  defaultPageId: string;
  /** 只有页面文件存在的页；顺序沿用 outline */
  pages: TutorialIndexPage[];
  outlinePages: RawOutlinePage[];
  /** 站方目录树；用于按「箭 / 章」分组，缺失页由调用方过滤 */
  toc: RawTocNode[];
  totalOutlinePages: number;
  importedPageCount: number;
  manifest: TutorialManifest | null;
  fetchedAt: string | null;
}

function readJsonFile(filePath: string): unknown {
  return readJsonCached(filePath);
}

interface TutorialIndexCacheEntry {
  outlineMtimeMs: number;
  outlineSize: number;
  manifestMtimeMs: number;
  manifestSize: number;
  pagesDirMtimeMs: number;
  value: TutorialIndex;
}

const tutorialIndexCache = new Map<string, TutorialIndexCacheEntry>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function readOutline(contentDir = DEFAULT_CONTENT_DIR): RawOutline | null {
  const raw = readJsonFile(path.join(contentDir, "outline.json"));
  if (!isRecord(raw)) return null;
  if (!isRecord(raw.tutorial) || !Array.isArray(raw.pages)) return null;
  return raw as unknown as RawOutline;
}

export function readManifest(
  contentDir = DEFAULT_CONTENT_DIR,
): TutorialManifest | null {
  const raw = readJsonFile(path.join(contentDir, "manifest.json"));
  if (!isRecord(raw) || !isRecord(raw.counts)) return null;
  return raw as unknown as TutorialManifest;
}

export function listAvailablePageIds(
  contentDir = DEFAULT_CONTENT_DIR,
): string[] {
  const dir = path.join(contentDir, "pages");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .map((name) => name.slice(0, -".json".length))
    .sort();
}

/**
 * 读目录并过滤：只有 `pages/{id}.json` 存在的页才进入 `pages`。
 * 没有 outline 时返回 null（页面显示空态与抓取引导）。
 */
export function loadTutorialIndex(
  contentDir = DEFAULT_CONTENT_DIR,
): TutorialIndex | null {
  const outlinePath = path.join(contentDir, "outline.json");
  const manifestPath = path.join(contentDir, "manifest.json");
  const pagesDir = path.join(contentDir, "pages");
  const outlineStat = statSync(outlinePath, { throwIfNoEntry: false });
  if (!outlineStat) {
    tutorialIndexCache.delete(contentDir);
    return null;
  }
  const manifestStat = statSync(manifestPath, { throwIfNoEntry: false });
  const pagesDirStat = statSync(pagesDir, { throwIfNoEntry: false });

  const outlineMtimeMs = outlineStat.mtimeMs;
  const outlineSize = outlineStat.size;
  const manifestMtimeMs = manifestStat?.mtimeMs ?? -1;
  const manifestSize = manifestStat?.size ?? -1;
  const pagesDirMtimeMs = pagesDirStat?.mtimeMs ?? -1;

  const cached = tutorialIndexCache.get(contentDir);
  if (
    cached &&
    cached.outlineMtimeMs === outlineMtimeMs &&
    cached.outlineSize === outlineSize &&
    cached.manifestMtimeMs === manifestMtimeMs &&
    cached.manifestSize === manifestSize &&
    cached.pagesDirMtimeMs === pagesDirMtimeMs
  ) {
    return cached.value;
  }

  const outline = readOutline(contentDir);
  if (!outline) {
    tutorialIndexCache.delete(contentDir);
    return null;
  }

  const available = new Set(listAvailablePageIds(contentDir));
  const pages = outline.pages
    .filter((page) => page.accessible !== false)
    .filter((page) => available.has(page.id))
    .map((page) => ({
      id: page.id,
      title: page.title,
      nodeId: page.nodeId,
      accessLevel: page.accessLevel,
      accessible: page.accessible,
    }));

  const manifest = readManifest(contentDir);
  const defaultIsAvailable = pages.some(
    (page) => page.id === outline.defaultPageId,
  );
  const defaultPageId = defaultIsAvailable
    ? outline.defaultPageId
    : (pages[0]?.id ?? outline.defaultPageId);

  const index: TutorialIndex = {
    tutorial: outline.tutorial,
    defaultPageId,
    pages,
    outlinePages: outline.pages,
    toc: outline.toc ?? [],
    totalOutlinePages: outline.pages.length,
    importedPageCount: pages.length,
    manifest,
    fetchedAt: manifest?.fetchedAt ?? null,
  };
  tutorialIndexCache.set(contentDir, {
    outlineMtimeMs,
    outlineSize,
    manifestMtimeMs,
    manifestSize,
    pagesDirMtimeMs,
    value: index,
  });
  return index;
}

export function loadTutorialPage(
  pageId: string,
  contentDir = DEFAULT_CONTENT_DIR,
): RawPage | null {
  if (!/^[a-z0-9][a-z0-9-]*$/i.test(pageId)) return null;

  const filePath = path.join(contentDir, "pages", `${pageId}.json`);
  const res = readValidatedJsonCached<RawPage>(filePath, (raw) => {
    if (!isRecord(raw) || raw.id !== pageId || !Array.isArray(raw.blocks)) {
      return { ok: false, error: "invalid tutorial page" };
    }
    const page = raw as unknown as RawPage;
    const overrides = SECTION_NAV_OVERRIDES[pageId];
    if (!overrides || !page.sectionNav) {
      return { ok: true, value: page };
    }

    const blockIds = new Set(page.blocks.map((block) => block.id));
    const fallback =
      page.blocks.find((block) => block.type === "section-heading")?.id ??
      page.blocks[0]?.id ??
      page.sectionNav.items[0]?.targetBlockId;

    return {
      ok: true,
      value: {
        ...page,
        sectionNav: {
          ...page.sectionNav,
          items: page.sectionNav.items.map((item) => {
            const mapped = overrides[item.targetBlockId] ?? item.targetBlockId;
            const targetBlockId = blockIds.has(mapped)
              ? mapped
              : blockIds.has(item.targetBlockId)
                ? item.targetBlockId
                : (fallback ?? item.targetBlockId);
            return { ...item, targetBlockId };
          }),
        },
      },
    };
  });

  return res.kind === "ok" ? res.value : null;
}

/** 按注册表 key 读取；未知 key 返回 null（页面 notFound） */
export function loadTutorialIndexByKey(
  tutorialKey: string,
): TutorialIndex | null {
  const definition = getTutorialDefinition(tutorialKey);
  if (!definition) return null;
  return loadTutorialIndex(tutorialContentDir(definition));
}

export function loadTutorialPageByKey(
  tutorialKey: string,
  pageId: string,
): RawPage | null {
  const definition = getTutorialDefinition(tutorialKey);
  if (!definition) return null;
  return loadTutorialPage(pageId, tutorialContentDir(definition));
}

export interface PageNeighbours {  prev: TutorialIndexPage | null;
  next: TutorialIndexPage | null;
}

export function getPageNeighbours(
  index: TutorialIndex,
  pageId: string,
): PageNeighbours {
  const position = index.pages.findIndex((page) => page.id === pageId);
  if (position === -1) return { prev: null, next: null };
  return {
    prev: position > 0 ? (index.pages[position - 1] ?? null) : null,
    next:
      position < index.pages.length - 1
        ? (index.pages[position + 1] ?? null)
        : null,
  };
}

export function isKnownBlockType(type: string): boolean {
  return KNOWN_BLOCK_TYPES.has(type);
}

/** 页内块类型分布（真实数据，供阅读页占位与后续渲染器使用） */
export function summarizeBlockTypes(
  page: Pick<RawPage, "blocks">,
): Array<{ type: string; count: number }> {
  const counts = new Map<string, number>();
  for (const block of page.blocks) {
    counts.set(block.type, (counts.get(block.type) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count || a.type.localeCompare(b.type));
}

export function countQuestions(page: Pick<RawPage, "blocks">): number {
  return page.blocks.filter((block) => block.type === "example-reveal").length;
}
