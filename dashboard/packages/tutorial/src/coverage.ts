/**
 * 教程来源覆盖（M56.1）
 *
 * `coverage.json` 由构建脚本从 question-inventory.json + 已构建页面生成，
 * 只记录「原稿这一页有几道例、导入了几道、没导入的原因」，不参与答题。
 *
 * 缺文件返回 null：没有覆盖数据的教程（例如只导入了部分内容的旧快照）
 * 阅读页不显示来源面板，不伪造 0。
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { getTutorialDefinition, tutorialContentDir } from "./registry.ts";

export type TutorialCoverageItemStatus =
  | "verified"
  | "catalogued"
  | "needs-review"
  | "duplicate";

export interface TutorialCoverageItem {
  label: string;
  title: string;
  status: TutorialCoverageItemStatus;
  /** 已导入题对应的教程 block id；未导入时缺省 */
  blockId?: string;
  /** 未导入 / 待复核 / 重复的原因 */
  reason?: string;
}

export interface TutorialCoveragePage {
  printedPage: number;
  chapter: number;
  topic: string;
  /** 这一印刷页归属的教程页面；映射不到时为 null */
  pageId: string | null;
  examples: number;
  imported: number;
  deferred: number;
  items: TutorialCoverageItem[];
}

export interface TutorialCoverageChapter {
  chapter: number;
  topic: string;
  fromPage: number;
  toPage: number;
  examples: number;
  imported: number;
  deferred: number;
}

export interface TutorialCoverageTotals {
  records: number;
  uniqueExamples: number;
  imported: number;
  deferred: number;
  needsReview: number;
  duplicate: number;
  /** 已导入 / 不同例，保留 1 位小数 */
  coveragePct: number;
}

export interface TutorialCoverage {
  tutorialKey: string;
  generatedAt: string;
  printedPages: number;
  totals: TutorialCoverageTotals;
  chapters: TutorialCoverageChapter[];
  pages: TutorialCoveragePage[];
}

interface CacheEntry {
  mtimeMs: number;
  value: TutorialCoverage | null;
}

const cache = new Map<string, CacheEntry>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCoverage(value: unknown): value is TutorialCoverage {
  if (!isRecord(value)) return false;
  if (!Array.isArray(value.pages) || !Array.isArray(value.chapters)) {
    return false;
  }
  if (!isRecord(value.totals)) return false;
  return value.pages.every(
    (page) =>
      isRecord(page) &&
      typeof page.printedPage === "number" &&
      Array.isArray(page.items),
  );
}

/** 读一个内容目录下的 coverage.json；文件缺失或结构不合法返回 null */
export function loadTutorialCoverage(
  contentDir: string,
): TutorialCoverage | null {
  const filePath = path.join(contentDir, "coverage.json");
  if (!existsSync(filePath)) return null;

  let mtimeMs: number;
  try {
    mtimeMs = statSync(filePath).mtimeMs;
  } catch {
    return null;
  }

  const cached = cache.get(filePath);
  if (cached && cached.mtimeMs === mtimeMs) return cached.value;

  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(filePath, "utf8")) as unknown;
  } catch {
    cache.set(filePath, { mtimeMs, value: null });
    return null;
  }
  const value = isCoverage(parsed) ? parsed : null;
  cache.set(filePath, { mtimeMs, value });
  return value;
}

/** 按 registry key 读取；未知教程或没有 coverage.json 返回 null */
export function getTutorialCoverage(
  tutorialKey: string,
): TutorialCoverage | null {
  const definition = getTutorialDefinition(tutorialKey);
  if (!definition) return null;
  return loadTutorialCoverage(tutorialContentDir(definition));
}
