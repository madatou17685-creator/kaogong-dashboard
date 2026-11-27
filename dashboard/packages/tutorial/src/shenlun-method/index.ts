import { PART1_FOUNDATION_LESSONS } from "./chapters/part1-foundation.ts";
import { PART2_QUESTIONS_LESSONS } from "./chapters/part2-questions.ts";
import { PART3_ESSAY_LESSONS } from "./chapters/part3-essay.ts";
import { PART4_EXAM_LESSONS } from "./chapters/part4-exam.ts";
import {
  SHENLUN_CHEATSHEET_TABS,
  getCheatsheetTabForQuestionType,
} from "./cheatsheet.ts";
import type {
  MethodMicroPracticeBlock,
  ShenlunMethodErrorCause,
  ShenlunMethodLesson,
  ShenlunMethodPart,
} from "./types.ts";

export * from "./types.ts";
export { SHENLUN_CHEATSHEET_TABS, getCheatsheetTabForQuestionType };

/** 存入 learning.db 的课程命名空间（与旧 17 节 shenlun-fangfa 隔离，零脏数据） */
export const SHENLUN_METHOD_COURSE_KEY = "shenlun-method";

export const SHENLUN_METHOD_PARTS: readonly ShenlunMethodPart[] = [
  {
    id: "foundation",
    ordinal: "第 01 篇",
    title: "底层硬功",
    subtitle: "审题破译 · 速读剥离 · 规范转化 · 归并压字",
  },
  {
    id: "questions",
    ordinal: "第 02 篇",
    title: "小题与公文实战",
    subtitle: "归纳概括 · 综合分析 · 公文图谱 · 浙江短评 · 对策提炼",
  },
  {
    id: "essay",
    ordinal: "第 03 篇",
    title: "大作文系统",
    subtitle: "立意判型 · 去八股标题开头 · 深度论证 · 五维范文透视",
  },
  {
    id: "exam",
    ordinal: "第 04 篇",
    title: "整卷作战",
    subtitle: "江浙粤考情差异 · 150 分钟配速 · 广东分卷专项 · 二稿闭环",
  },
];

export const SHENLUN_METHOD_LESSONS: readonly ShenlunMethodLesson[] = [
  ...PART1_FOUNDATION_LESSONS,
  ...PART2_QUESTIONS_LESSONS,
  ...PART3_ESSAY_LESSONS,
  ...PART4_EXAM_LESSONS,
];

const LESSON_BY_SLUG = new Map(
  SHENLUN_METHOD_LESSONS.map((lesson) => [lesson.slug, lesson]),
);

/** 兼容旧 slm-01..17 URL，确保历史书签与外部引用全部无损跳转至新节 */
export const LEGACY_SLM_REDIRECT_MAP: Readonly<Record<string, string>> = {
  "slm-01": "01-audit-and-scoring",
  "slm-02": "01-audit-and-scoring",
  "slm-03": "01-audit-and-scoring",
  "slm-04": "02-reading-and-signals",
  "slm-05": "03-expression-refinement",
  "slm-06": "05-summary-questions",
  "slm-07": "06-comprehensive-analysis",
  "slm-08": "09-countermeasures-craft",
  "slm-09": "07-gongwen-blueprint",
  "slm-10": "04-grouping-and-compression",
  "slm-11": "10-essay-thesis-and-types",
  "slm-12": "10-essay-thesis-and-types",
  "slm-13": "11-essay-title-and-opening",
  "slm-14": "12-essay-subpoints-and-argument",
  "slm-15": "13-essay-anatomy-and-drills",
  "slm-16": "08-zhejiang-short-review",
  "slm-17": "14-jiangzhe-exam-strategy",
  "slm-18": "15-guangdong-exam-strategy",
};

export function resolveShenlunMethodSlug(slugOrLegacy: string): string | null {
  if (LESSON_BY_SLUG.has(slugOrLegacy)) return slugOrLegacy;
  const mapped = LEGACY_SLM_REDIRECT_MAP[slugOrLegacy];
  return mapped && LESSON_BY_SLUG.has(mapped) ? mapped : null;
}

export function getShenlunMethodLesson(slug: string): ShenlunMethodLesson | null {
  return LESSON_BY_SLUG.get(slug) ?? null;
}

export function getShenlunMethodNeighbors(slug: string): {
  prev: ShenlunMethodLesson | null;
  next: ShenlunMethodLesson | null;
  index: number;
} {
  const index = SHENLUN_METHOD_LESSONS.findIndex((l) => l.slug === slug);
  if (index === -1) return { prev: null, next: null, index: -1 };
  return {
    prev: index > 0 ? (SHENLUN_METHOD_LESSONS[index - 1] ?? null) : null,
    next:
      index < SHENLUN_METHOD_LESSONS.length - 1
        ? (SHENLUN_METHOD_LESSONS[index + 1] ?? null)
        : null,
    index,
  };
}

export function getLessonsForErrorCause(
  cause: ShenlunMethodErrorCause,
): readonly ShenlunMethodLesson[] {
  return SHENLUN_METHOD_LESSONS.filter((lesson) =>
    lesson.errorCauses.includes(cause),
  );
}

/** 每类错因的首推补药节（供诊断面板 / 复盘中心一键跳转） */
export const PRIMARY_LESSON_FOR_ERROR_CAUSE: Readonly<
  Record<ShenlunMethodErrorCause, string>
> = {
  "audit-drift": "01-audit-and-scoring",
  "material-miss": "02-reading-and-signals",
  "process-as-result": "03-expression-refinement",
  "grouping-weak": "04-grouping-and-compression",
  "word-overflow": "04-grouping-and-compression",
  "format-defect": "07-gongwen-blueprint",
};

export function getMicroPracticeBlocks(
  lesson: ShenlunMethodLesson,
): readonly MethodMicroPracticeBlock[] {
  return lesson.blocks.filter(
    (b): b is MethodMicroPracticeBlock => b.type === "micro-practice",
  );
}

export interface ShenlunMethodSearchHit {
  slug: string;
  code: string;
  title: string;
  snippet: string;
}

export function searchShenlunMethod(query: string): ShenlunMethodSearchHit[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const hits: ShenlunMethodSearchHit[] = [];
  for (const lesson of SHENLUN_METHOD_LESSONS) {
    const haystack = [
      lesson.title,
      lesson.shortTitle,
      lesson.summary,
      ...lesson.keyTakeaways,
      ...lesson.blocks.map((b) => ("title" in b ? b.title : "")),
    ].join(" ");
    if (haystack.toLowerCase().includes(q)) {
      hits.push({
        slug: lesson.slug,
        code: lesson.code,
        title: lesson.title,
        snippet: lesson.summary,
      });
    }
  }
  return hits;
}
