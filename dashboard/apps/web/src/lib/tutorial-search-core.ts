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

/** 去重（同教程同页同 block）后按命中类型稳定排序 */
export function dedupeAndRankSearchHits(
  hits: readonly TutorialSearchHit[],
  limit: number,
): TutorialSearchHit[] {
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
  return unique.slice(0, Math.max(0, limit));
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
