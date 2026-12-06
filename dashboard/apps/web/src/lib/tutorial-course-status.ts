/**
 * 教程首页课程卡的状态与分组（M35.1 纯函数）
 *
 * 口径按任务书 §4.1 / 附录 A：
 *   未导入 → 未开始 → 待复习 → 已学完 → 进行中
 *
 * 状态只做展示，不改变任何学习统计公式。
 */

/** 课程目录编号：稳定、短、只用于识别；不承担业务含义。 */
const TUTORIAL_COURSE_CODES: Record<string, string> = {
  ziliaofenxi: "ZLFX",
  yanyu: "YY",
  xingshi: "XS",
  lunzheng: "LZ",
  tuxing: "TX",
  shuliang: "SL",
  dingyi: "DY",
  yituowu: "YTW",
  leibi: "LB",
  ketui: "KT",
  shutui: "ST",
};

export function tutorialCourseCode(tutorialKey: string): string {
  return (
    TUTORIAL_COURSE_CODES[tutorialKey] ??
    tutorialKey.slice(0, 4).toUpperCase()
  );
}

export type TutorialCourseStatus =
  | "unimported"
  | "not-started"
  | "in-progress"
  | "review-due"
  | "completed";

export const TUTORIAL_COURSE_STATUS_LABEL: Record<
  TutorialCourseStatus,
  string
> = {
  unimported: "未导入",
  "not-started": "未开始",
  "in-progress": "进行中",
  "review-due": "待复习",
  completed: "已学完",
};

export interface TutorialCourseStatusInput {
  available: boolean;
  importedPages: number;
  exampleCount: number;
  readPages: number;
  answeredExamples: number;
  /** stats.reviewCount：dueAt ≤ now 的互动块数 */
  dueReviews: number;
}

export function resolveTutorialCourseStatus(
  input: TutorialCourseStatusInput,
): TutorialCourseStatus {
  if (!input.available) return "unimported";
  if (input.readPages === 0 && input.answeredExamples === 0) {
    return "not-started";
  }
  // 到期复习优先于「进行中/已学完」：它是最需要行动的状态。
  if (input.dueReviews > 0) return "review-due";
  if (
    input.readPages >= input.importedPages &&
    input.answeredExamples >= input.exampleCount
  ) {
    return "completed";
  }
  return "in-progress";
}

/** 教程首页固定分组顺序；未知模块排在最后。 */
export const TUTORIAL_MODULE_ORDER = [
  "资料分析",
  "言语理解与表达",
  "判断推理",
  "数量关系",
] as const;

export interface TutorialModuleGroup<T> {
  moduleName: string;
  tutorials: T[];
}

/**
 * 按 moduleName 分组。moduleName 为 null 的教程（申论）不进入首页；
 * 未知模块不丢弃，按首次出现顺序追加在已知模块之后。
 */
export function groupTutorialsByModule<
  T extends { moduleName?: string | null },
>(tutorials: readonly T[]): TutorialModuleGroup<T>[] {
  const byModule = new Map<string, T[]>();
  for (const tutorial of tutorials) {
    const moduleName = tutorial.moduleName?.trim();
    if (!moduleName) continue;
    const list = byModule.get(moduleName);
    if (list) list.push(tutorial);
    else byModule.set(moduleName, [tutorial]);
  }

  const ordered: TutorialModuleGroup<T>[] = [];
  const seen = new Set<string>();
  for (const moduleName of TUTORIAL_MODULE_ORDER) {
    const list = byModule.get(moduleName);
    if (!list || list.length === 0) continue;
    seen.add(moduleName);
    ordered.push({ moduleName, tutorials: list });
  }
  for (const [moduleName, list] of byModule) {
    if (seen.has(moduleName)) continue;
    ordered.push({ moduleName, tutorials: list });
  }
  return ordered;
}

/**
 * 预计学习时长：只展示真实数据，null/非正数一律不显示。
 * 禁止按页数或题量推算——没有来源就留空。
 */
export function formatEstimatedMinutes(
  value: number | null | undefined,
): string | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return null;
  }
  return `约 ${Math.round(value)} 分钟`;
}

export interface VisibleReviewCounts {
  due: number;
  scheduled: number;
  favorites: number;
  notes: number;
  bookmarks: number;
}

/**
 * 首页 footer 只统计当前可见的 6 门行测。
 * fullReview 仍可读全量 catalog（兼容旧断言），上屏数字必须走这里过滤，
 * 申论的待复习/收藏/笔记/书签一律不计入。
 */
export function countReviewItemsForKeys(
  review: {
    due: readonly { tutorialKey: string }[];
    scheduled: readonly { tutorialKey: string }[];
    favorites: readonly { tutorialKey: string }[];
    notes: readonly { tutorialKey: string }[];
    bookmarks: readonly { tutorialKey: string }[];
  },
  visibleKeys: ReadonlySet<string>,
): VisibleReviewCounts {
  const keep = (items: readonly { tutorialKey: string }[]) =>
    items.filter((item) => visibleKeys.has(item.tutorialKey)).length;
  return {
    due: keep(review.due),
    scheduled: keep(review.scheduled),
    favorites: keep(review.favorites),
    notes: keep(review.notes),
    bookmarks: keep(review.bookmarks),
  };
}

