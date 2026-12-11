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

function extractBlockSearchParts(block: ShenlunMethodLesson["blocks"][number]): string[] {
  switch (block.type) {
    case "prose":
      return [block.title, block.lead ?? "", ...block.paragraphs];
    case "table":
      return [
        block.title,
        block.caption ?? "",
        ...block.columns,
        ...block.rows.flatMap((r) => [...r]),
      ];
    case "rule-cards":
      return [
        block.title,
        block.subtitle ?? "",
        ...block.items.flatMap((i) => [i.label, i.title, i.detail, i.example ?? ""]),
      ];
    case "steps":
      return [
        block.title,
        block.subtitle ?? "",
        ...block.steps.flatMap((s) => [s.title, s.action, s.tip ?? ""]),
      ];
    case "compare":
      return [
        block.title,
        block.subtitle ?? "",
        block.leftTitle,
        block.rightTitle,
        ...block.pairs.flatMap((p) => [p.label ?? "", p.left, p.right, p.why ?? ""]),
      ];
    case "callout":
      return [block.title, ...block.points];
    case "material-anatomy":
      return [
        block.title,
        block.sourceLabel,
        block.promptSummary,
        block.takeaway,
        ...block.segments.flatMap((s) => [s.text, s.tag ?? "", s.note ?? ""]),
      ];
    case "draft-diff":
      return [
        block.title,
        block.subtitle ?? "",
        block.wordLimitNote,
        block.beforeText,
        block.afterText,
        ...block.cuts.flatMap((c) => [c.step, c.detail]),
      ];
    case "gongwen-matrix":
      return [
        block.title,
        block.subtitle ?? "",
        ...block.genres.flatMap((g) => [
          g.name,
          g.category,
          g.frequencyNote,
          g.tone,
          g.pitfall,
          g.exampleTitle,
          ...g.structure,
        ]),
      ];
    case "essay-anatomy":
      return [
        block.title,
        block.essayTitle,
        block.themeTypeLabel,
        ...Object.values(block.dimensionSummaries),
        ...block.paragraphs.flatMap((p) => [
          p.roleLabel,
          ...p.sentences.flatMap((s) => [s.text, s.note ?? ""]),
        ]),
      ];
    case "micro-practice":
      return [
        block.badge,
        block.title,
        block.context ?? "",
        block.stem,
        block.takeaway,
        ...block.options.flatMap((o) => [o.text, o.explanation]),
      ];
  }
}

export function searchShenlunMethod(query: string): ShenlunMethodSearchHit[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const hits: ShenlunMethodSearchHit[] = [];
  for (const lesson of SHENLUN_METHOD_LESSONS) {
    const parts = [
      lesson.title,
      lesson.shortTitle,
      lesson.summary,
      ...lesson.keyTakeaways,
      ...lesson.blocks.flatMap((b) => extractBlockSearchParts(b)),
    ].filter((s) => s.length > 0);
    const matchedSegment = parts.find((p) => p.toLowerCase().includes(q));
    if (matchedSegment) {
      hits.push({
        slug: lesson.slug,
        code: lesson.code,
        title: lesson.title,
        snippet:
          matchedSegment === lesson.title || matchedSegment === lesson.shortTitle
            ? lesson.summary
            : matchedSegment.slice(0, 96),
      });
    }
  }
  return hits;
}
