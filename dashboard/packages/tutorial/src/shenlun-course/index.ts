import { STAGE1_2_BAILU_LESSONS } from "./stage1-2-bailu.ts";
import { STAGE3_4_YUANDONG_LESSONS } from "./stage3-4-yuandong.ts";
import type {
  ShenlunCourseLesson,
  ShenlunCourseStage,
} from "./types.ts";

export * from "./types.ts";
export * from "./micro-drills-data.ts";

/** 复用 learning.db shenlun-method 命名空间（与行测教程严格隔离，且新节 slug c01–c12 与旧节无冲突） */
export const SHENLUN_COURSE_KEY = "shenlun-method";

export const SHENLUN_COURSE_STAGES: readonly ShenlunCourseStage[] = [
  {
    id: "stage-1-summary",
    ordinal: "阶段 01",
    title: "白鹭小题筑基",
    subtitle: "审题四要素 · 行数句数预判 · 信号词与逻辑阅读 · 就近合并与前置提炼",
    master: "白鹭",
    daySpan: "DAY 1–22",
  },
  {
    id: "stage-2-variants",
    ordinal: "阶段 02",
    title: "白鹭小题三大变式",
    subtitle: "对策四句口诀 · 综合分析 3W 中好坏策 · 应用文分段五把钥匙与浙江短评",
    master: "白鹭",
    daySpan: "DAY 23–50",
  },
  {
    id: "stage-3-essay",
    ordinal: "阶段 03",
    title: "袁东大作文建模 + 白鹭理证融合",
    subtitle: "单双多主题立意 · 开头四步 · 分论点润色 · 论证三法+10哲理10效应 · 纵式与病文",
    master: "双师融合",
    daySpan: "专项 17 节 + DAY 51–60",
  },
  {
    id: "stage-4-exam",
    ordinal: "阶段 04",
    title: "整卷配速与红笔精修冲刺",
    subtitle: "150/180 分钟考场配速 · 江浙粤与国考考情差异 · 10 秒快评与二稿闭环",
    master: "双师融合",
    daySpan: "全真模考冲刺",
  },
];

export const SHENLUN_COURSE_LESSONS: readonly ShenlunCourseLesson[] = [
  ...STAGE1_2_BAILU_LESSONS,
  ...STAGE3_4_YUANDONG_LESSONS,
];

const LESSON_BY_SLUG = new Map(
  SHENLUN_COURSE_LESSONS.map((l) => [l.slug, l]),
);

/** 兼容旧 /shenlun/method/[pageId] 链接与历史 learning.db 记录映射到新 12 节 */
const LEGACY_METHOD_REDIRECT: Record<string, string> = {
  "01-audit-and-scoring": "c01-audit-and-line-predict",
  "02-material-reading": "c02-keyword-logic-reading",
  "02-reading-and-signals": "c02-keyword-logic-reading",
  "03-normative-translation": "c03-grouping-and-frontload",
  "03-expression-refinement": "c03-grouping-and-frontload",
  "04-grouping-and-compression": "c03-grouping-and-frontload",
  "05-summary-questions": "c03-grouping-and-frontload",
  "06-comprehensive-analysis": "c05-comprehensive-3w",
  "07-gongwen-blueprint": "c06-gongwen-five-keys",
  "08-zhejiang-short-review": "c06-gongwen-five-keys",
  "09-countermeasure-extraction": "c04-countermeasure-four-lines",
  "09-countermeasures-craft": "c04-countermeasure-four-lines",
  "10-essay-thesis-and-types": "c07-essay-title-thesis",
  "11-essay-title-opening": "c08-essay-opening",
  "11-essay-title-and-opening": "c08-essay-opening",
  "12-essay-deep-argument": "c10-essay-argument-depth",
  "12-essay-subpoints-and-argument": "c10-essay-argument-depth",
  "13-essay-anatomy": "c11-essay-ending-diagnosis",
  "14-jiangzhe-exam-strategy": "c12-exam-pacing-and-revision",
  "15-revision-and-error-loop": "c12-exam-pacing-and-revision",
};

const LEGACY_SLUGS_BY_NEW_SLUG: Record<string, string[]> = {};
for (const [legacy, target] of Object.entries(LEGACY_METHOD_REDIRECT)) {
  const arr = LEGACY_SLUGS_BY_NEW_SLUG[target] ?? [];
  arr.push(legacy);
  LEGACY_SLUGS_BY_NEW_SLUG[target] = arr;
}

const STATUS_RANK: Record<string, number> = {
  unstarted: 0,
  visited: 1,
  methods_read: 2,
  mastered: 3,
};

/**
 * 兼容旧版 15 节 learning_progress 记录：
 * 若新 slug 尚未学过，但对应旧版节次已有 methods_read/mastered，自动继承其阅读状态（不覆盖 mastered 升级）。
 */
export function resolveShenlunLessonStatus<
  TStatus extends string = "unstarted" | "visited" | "methods_read" | "mastered",
>(
  lessons: Readonly<Record<string, { status: TStatus } | undefined>>,
  slug: string,
): TStatus {
  const direct = lessons[slug]?.status;
  let best: TStatus = direct ?? ("unstarted" as TStatus);
  let bestRank = STATUS_RANK[best] ?? 0;

  const legacyList = LEGACY_SLUGS_BY_NEW_SLUG[slug] ?? [];
  for (const legacySlug of legacyList) {
    const legacyStatus = lessons[legacySlug]?.status;
    if (!legacyStatus) continue;
    // 历史已读最多继承到 methods_read（确保新课表仍鼓励点「已掌握」）
    const capped = (
      legacyStatus === "mastered" ? "methods_read" : legacyStatus
    ) as TStatus;
    const rank = STATUS_RANK[capped] ?? 0;
    if (rank > bestRank) {
      best = capped;
      bestRank = rank;
    }
  }
  return best;
}

export function getShenlunCourseLesson(
  slug: string,
): ShenlunCourseLesson | null {
  const direct = LESSON_BY_SLUG.get(slug);
  if (direct) return direct;
  const mapped = LEGACY_METHOD_REDIRECT[slug];
  return mapped ? (LESSON_BY_SLUG.get(mapped) ?? null) : null;
}

export function getLessonsForStage(
  stageId: ShenlunCourseStage["id"],
): ShenlunCourseLesson[] {
  return SHENLUN_COURSE_LESSONS.filter((l) => l.stageId === stageId);
}

export function getAdjacentCourseLessons(slug: string): {
  prev: ShenlunCourseLesson | null;
  next: ShenlunCourseLesson | null;
} {
  const idx = SHENLUN_COURSE_LESSONS.findIndex((l) => l.slug === slug);
  if (idx < 0) return { prev: null, next: null };
  return {
    prev: idx > 0 ? SHENLUN_COURSE_LESSONS[idx - 1]! : null,
    next:
      idx < SHENLUN_COURSE_LESSONS.length - 1
        ? SHENLUN_COURSE_LESSONS[idx + 1]!
        : null,
  };
}
