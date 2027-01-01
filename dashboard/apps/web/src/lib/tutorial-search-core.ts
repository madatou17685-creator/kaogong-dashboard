/**
 * 教程搜索的纯逻辑（M34.4）
 *
 * 与 server-only 的 `tutorial-search.ts` 分开：本文件不读文件、不 import
 * server-only，可直接被 node --test 与客户端组件引用。
 *
 * 排序约定（任务书 §4.6）：
 *   标题命中 > 正文命中 > 解析命中 > 扫描件命中；同档保持传入顺序
 *   （教程注册表顺序 → 页序 → 块序），保证结果稳定。
 * 同页同 block 只保留第一条（标题命中优先于正文命中）。
 */

export type TutorialSearchMatch = "title" | "stem" | "analysis" | "scan";
export type TutorialSearchSource = "note" | "scan";

export interface TutorialSearchHit {
  tutorialKey: string;
  tutorialTitle: string;
  /** /tutorials/{key}，跨教程结果直接生成链接 */
  basePath: string;
  pageId: string;
  pageTitle: string;
  blockId: string;
  blockType: string | null;
  snippet: string;
  source: TutorialSearchSource;
  match: TutorialSearchMatch;
  /** 优先跳转锚点（IR 块 #ir-block-* 或练习 tab ?tab=practice&q=*） */
  href?: string;
}

const MATCH_RANK: Record<TutorialSearchMatch, number> = {
  title: 0,
  stem: 1,
  analysis: 2,
  scan: 3,
};

const MAX_HITS_PER_PAGE = 2;

/** 允许进入全文检索索引的白名单展示文本字段 */
const ALLOWED_TEXT_KEYS = new Set([
  "title",
  "subtitle",
  "rootTitle",
  "leftTitle",
  "rightTitle",
  "summary",
  "text",
  "content",
  "body",
  "caption",
  "alt",
  "markedAlt",
  "stem",
  "materialStem",
  "materialTitle",
  "prompt",
  "description",
  "formula",
  "expr",
  "label",
  "detail",
  "name",
  "badge",
  "ruleTag",
  "entryPoint",
  "teachingFocus",
  "takeaway",
  "verdict",
  "criteria",
  "capacity",
  "sourceLabel",
  "variantLabel",
  "columns",
  "headers",
  "rows",
  "cells",
  "symbols",
  "items",
  "points",
  "signals",
  "redLines",
  "note",
]);

/** 永不递归进入的内部配置或防剧透子树字段 */
const SKIP_SUBTREE_KEYS = new Set([
  "id",
  "type",
  "src",
  "markedSrc",
  "href",
  "style",
  "tone",
  "rootTone",
  "labelTone",
  "headerTone",
  "badgeTone",
  "markerTone",
  "noteTone",
  "variant",
  "revealVariant",
  "keyPointRevealVariant",
  "sectionHeaderVariant",
  "layout",
  "mediaPlacement",
  "mediaVerticalAlign",
  "detailPlacement",
  "contentAlign",
  "labelAlign",
  "embeddedMediaItemsLayout",
  "stackedPairLayout",
  "stackedPairDivider",
  "columnWidths",
  "columnSpan",
  "centerColumns",
  "noWrapColumns",
  "maxWidth",
  "imageMaxWidth",
  "maxHeight",
  "ratio",
  "mediaType",
  "gridLines",
  "mode",
  "defaultMode",
  "kind",
  "labKind",
  "drillKind",
  "diagramKind",
  "direction",
  "display",
  "checks",
  "bucket",
  "status",
  "role",
  "roleSet",
  "key",
  "optionKey",
  "markerId",
  "targetBlockId",
  "targetPageId",
  "sourceQuestionId",
  "reviewTargetBlockId",
  "hintTerms",
  "analysisSupplements",
  "sudokuSpec",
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

/**
 * 白名单字段提取：仅收集真实面向读者的展示文本字段，
 * 彻底剔除 visual-lab / cube-net / after-first-label / orange / badgeTone 等 IR 内部配置键。
 */
export function collectSearchText(
  value: unknown,
  out: string[],
  key?: string,
  skip?: ReadonlySet<string>,
): void {
  if (key && (SKIP_SUBTREE_KEYS.has(key) || skip?.has(key))) return;
  if (typeof value === "string") {
    if (key && ALLOWED_TEXT_KEYS.has(key)) {
      const trimmed = value.trim();
      if (trimmed.length > 0) out.push(trimmed);
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      collectSearchText(item, out, key, skip);
    }
    return;
  }
  if (typeof value !== "object" || value === null) return;
  for (const [childKey, child] of Object.entries(value)) {
    collectSearchText(child, out, childKey, skip);
  }
}

/**
 * 去重（同教程同页同 block）、按命中类型稳定排序，并执行：
 * 1. 同页最多 2 条命中（防止单讲碎块霸占搜索上限）
 * 2. 讲义 / 题目分桶配额（保证题干真题不被讲义碎块挤占）
 */
export function dedupeAndRankSearchHits(
  hits: readonly TutorialSearchHit[],
  limit: number,
): TutorialSearchHit[] {
  const safeLimit = Math.max(0, limit);
  if (safeLimit === 0) return [];

  const seen = new Set<string>();
  const unique: TutorialSearchHit[] = [];
  for (const hit of hits) {
    const key = `${hit.tutorialKey}|${hit.pageId}|${hit.blockId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(hit);
  }
  // Array.prototype.sort 在现代 JS 是稳定排序：同档保持教程/页/块顺序。
  unique.sort((left, right) => MATCH_RANK[left.match] - MATCH_RANK[right.match]);

  if (safeLimit === 1) {
    return unique.slice(0, 1);
  }

  const indexed = unique.map((hit, order) => ({
    hit,
    order,
    pageKey: `${hit.tutorialKey}|${hit.pageId}`,
    bucket: classifySearchHit(hit),
  }));

  const noteEntries = indexed.filter((entry) => entry.bucket === "note");
  const questionEntries = indexed.filter(
    (entry) => entry.bucket === "question",
  );

  const noteQuota = Math.ceil(safeLimit * 0.55);
  const questionQuota =
    safeLimit >= 3 ? Math.max(1, Math.floor(safeLimit * 0.35)) : 1;

  const pickedOrder = new Set<number>();
  const perPageCount = new Map<string, number>();

  const tryPick = (
    entry: (typeof indexed)[number],
    maxPerPage: number,
  ): boolean => {
    if (pickedOrder.size >= safeLimit) return false;
    if (pickedOrder.has(entry.order)) return false;
    const count = perPageCount.get(entry.pageKey) ?? 0;
    if (count >= maxPerPage) return false;
    pickedOrder.add(entry.order);
    perPageCount.set(entry.pageKey, count + 1);
    return true;
  };

  // 第 1 轮（讲义首条铺开）：每页先最多占 1 条，避免单页霸屏
  let notePicked = 0;
  for (const entry of noteEntries) {
    if (notePicked >= noteQuota) break;
    if (tryPick(entry, 1)) notePicked += 1;
  }

  // 第 2 轮（题目配额保底）：先按每页 1 条铺开，再放宽至每页 2 条
  let questionPicked = 0;
  for (const entry of questionEntries) {
    if (questionPicked >= questionQuota) break;
    if (tryPick(entry, 1)) questionPicked += 1;
  }
  for (const entry of questionEntries) {
    if (questionPicked >= questionQuota) break;
    if (tryPick(entry, MAX_HITS_PER_PAGE)) questionPicked += 1;
  }

  // 第 3 轮（补足讲义配额）：允许同页第 2 条
  for (const entry of noteEntries) {
    if (notePicked >= noteQuota) break;
    if (tryPick(entry, MAX_HITS_PER_PAGE)) notePicked += 1;
  }

  // 第 4 轮（剩余名额按全局排序填充，仍严格遵守同页 ≤ 2）
  for (const entry of indexed) {
    if (pickedOrder.size >= safeLimit) break;
    tryPick(entry, MAX_HITS_PER_PAGE);
  }

  return indexed
    .filter((entry) => pickedOrder.has(entry.order))
    .map((entry) => entry.hit);
}

/** 全局搜索选出行测教程；申论（moduleName=null）不参与 */
export function selectGlobalTutorialKeys(
  definitions: readonly { key: string; moduleName: string | null }[],
): string[] {
  return definitions
    .filter((definition) => definition.moduleName !== null)
    .map((definition) => definition.key);
}

export type TutorialSearchFilter = "note" | "question" | "scan";

/** 结果筛选：讲义 / 题目 / 原稿（source + block 类型） */
export function classifySearchHit(
  hit: Pick<TutorialSearchHit, "source" | "blockType">,
): TutorialSearchFilter {
  if (hit.source === "scan") return "scan";
  if (
    hit.blockType === "example-reveal" ||
    hit.blockType === "argument-structure" ||
    hit.blockType === "argument-sort" ||
    hit.blockType === "step-drill" ||
    hit.blockType === "calc-input"
  ) {
    return "question";
  }
  return "note";
}
