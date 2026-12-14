/**
 * 内容计数：抓取器写 manifest、校验器复算都用这一份，避免两套口径漂移。
 *
 * 口径（任务书 §2 / §9.2）：
 *  - tables 只统计 `type: "table"` 的块，题干表 stemTable 单列
 *  - questions = example-reveal 数量
 *  - fractions = 任意层级出现 `fraction` 的 token 数
 *  - hintTerms = token.hintTerms 与 example-reveal.hintTerms 里的字符串总数
 *  - images = 页面 JSON 中 `assets/...` 的引用数（同一图片被多题复用计多次；
 *    磁盘上按 sha256 去重后的唯一文件数可能更少）
 */
import type {
  RawBlock,
  RawPage,
  TutorialCounts,
} from "./raw-types.ts";

export const KNOWN_BLOCK_TYPES: ReadonlySet<string> = new Set([
  "prose",
  "section-heading",
  "callout",
  "tip",
  "key-point",
  "table",
  "formula",
  "flow",
  "compare",
  "accordion",
  "checklist",
  "mind-map",
  "card-grid",
  "media",
  "cta-panel",
  "material-highlight",
  "pdf-page",
  "example-reveal",
  "argument-structure",
  "argument-sort",
  "source-compare",
  "step-drill",
  "calc-input",
  "worked-example",
  "visual-lab",
  "shenlun-material",
  "shenlun-practice",
  "shenlun-review",
  "shenlun-method-bridge",
  "shenlun-review-guide",
  "shenlun-error-checklist",
  "shenlun-plan-checklist",
  "shenlun-guided",
  "shenlun-workbench",
  "shenlun-question-links",
]);

export interface TutorialPageStats {
  blocks: number;
  questions: number;
  tables: number;
  stemTables: number;
  formulas: number;
  fractions: number;
  hintTerms: number;
  materialHighlights: number;
  pdfPages: number;
  shenlunMaterials: number;
  shenlunQuestions: number;
  shenlunReferences: number;
  shenlunRubricPoints: number;
  shenlunGuides: number;
  unknownBlocks: number;
  /** 页面内图片引用数（同一图片被两题复用时计 2 次） */
  imageRefs: number;
  /** 页面内图片唯一文件集合 */
  imageSrcs: Set<string>;
}

export function countHintTermsIn(value: unknown): number {
  if (Array.isArray(value)) {
    return value.reduce((sum, item) => sum + countHintTermsIn(item), 0);
  }
  if (typeof value !== "object" || value === null) return 0;

  let count = 0;
  for (const [key, child] of Object.entries(value)) {
    if (key === "hintTerms" && Array.isArray(child)) {
      count += child.filter((term) => typeof term === "string").length;
      continue;
    }
    count += countHintTermsIn(child);
  }
  return count;
}

export function countFractionsIn(value: unknown): number {
  if (Array.isArray(value)) {
    return value.reduce((sum, item) => sum + countFractionsIn(item), 0);
  }
  if (typeof value !== "object" || value === null) return 0;

  let count = 0;
  for (const [key, child] of Object.entries(value)) {
    if (key === "fraction" && typeof child === "object" && child !== null) {
      count += 1;
    }
    count += countFractionsIn(child);
  }
  return count;
}

export function collectImageRefs(value: unknown): string[] {
  const refs: string[] = [];

  const walk = (node: unknown): void => {
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    if (typeof node !== "object" || node === null) return;

    for (const [key, child] of Object.entries(node)) {
      if (key === "src" && typeof child === "string" && child.startsWith("assets/")) {
        refs.push(child);
      }
      walk(child);
    }
  };

  walk(value);
  return refs;
}

export function collectImageSources(value: unknown): Set<string> {
  return new Set(collectImageRefs(value));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function collectPageStats(page: Pick<RawPage, "blocks">): TutorialPageStats {
  const blocks = Array.isArray(page.blocks) ? page.blocks : [];
  const stats: TutorialPageStats = {
    blocks: blocks.length,
    questions: 0,
    tables: 0,
    stemTables: 0,
    formulas: 0,
    fractions: countFractionsIn(page),
    hintTerms: countHintTermsIn(page),
    materialHighlights: 0,
    pdfPages: 0,
    shenlunMaterials: 0,
    shenlunQuestions: 0,
    shenlunReferences: 0,
    shenlunRubricPoints: 0,
    shenlunGuides: 0,
    unknownBlocks: 0,
    imageRefs: collectImageRefs(page).length,
    imageSrcs: collectImageSources(page),
  };

  for (const block of blocks as RawBlock[]) {
    const type = block.type;

    if (!KNOWN_BLOCK_TYPES.has(type)) stats.unknownBlocks += 1;
    if (type === "example-reveal") stats.questions += 1;
    if (type === "table") stats.tables += 1;
    if (type === "formula") stats.formulas += 1;
    if (type === "material-highlight") stats.materialHighlights += 1;
    if (type === "pdf-page") stats.pdfPages += 1;
    if (type === "shenlun-material") stats.shenlunMaterials += 1;
    if (type === "shenlun-guided") stats.shenlunGuides += 1;
    if (type === "shenlun-practice") {
      stats.shenlunQuestions += 1;
      const record = block as Record<string, unknown>;
      if (Array.isArray(record.references)) {
        stats.shenlunReferences += record.references.length;
      }
      if (isRecord(record.rubric) && Array.isArray(record.rubric.points)) {
        stats.shenlunRubricPoints += record.rubric.points.length;
      }
    }

    if (
      type === "example-reveal" &&
      isRecord((block as Record<string, unknown>).stemTable)
    ) {
      stats.stemTables += 1;
    }
  }

  return stats;
}

export function aggregateTutorialCounts(
  pages: Array<Pick<RawPage, "blocks">>,
): TutorialCounts {
  const counts: TutorialCounts = {
    pages: pages.length,
    blocks: 0,
    questions: 0,
    tables: 0,
    stemTables: 0,
    formulas: 0,
    fractions: 0,
    hintTerms: 0,
    images: 0,
    materialHighlights: 0,
    pdfPages: 0,
    shenlunMaterials: 0,
    shenlunQuestions: 0,
    shenlunReferences: 0,
    shenlunRubricPoints: 0,
    shenlunGuides: 0,
    unknownBlocks: 0,
  };

  for (const page of pages) {
    const stats = collectPageStats(page);
    counts.blocks += stats.blocks;
    counts.questions += stats.questions;
    counts.tables += stats.tables;
    counts.stemTables += stats.stemTables;
    counts.formulas += stats.formulas;
    counts.fractions += stats.fractions;
    counts.hintTerms += stats.hintTerms;
    counts.materialHighlights += stats.materialHighlights;
    counts.pdfPages = (counts.pdfPages ?? 0) + stats.pdfPages;
    counts.shenlunMaterials = (counts.shenlunMaterials ?? 0) + stats.shenlunMaterials;
    counts.shenlunQuestions = (counts.shenlunQuestions ?? 0) + stats.shenlunQuestions;
    counts.shenlunReferences =
      (counts.shenlunReferences ?? 0) + stats.shenlunReferences;
    counts.shenlunRubricPoints =
      (counts.shenlunRubricPoints ?? 0) + stats.shenlunRubricPoints;
    counts.shenlunGuides = (counts.shenlunGuides ?? 0) + stats.shenlunGuides;
    counts.unknownBlocks += stats.unknownBlocks;
    counts.images += stats.imageRefs;
  }

  return counts;
}
