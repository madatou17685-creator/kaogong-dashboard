import { P1_FOUNDATION_LESSONS } from "./tracks/p1-foundation.ts";
import { P2_SUMMARY_LESSONS } from "./tracks/p2-summary.ts";
import { P3_COUNTERMEASURE_LESSONS } from "./tracks/p3-countermeasure.ts";
import { P4_ANALYSIS_LESSONS } from "./tracks/p4-analysis.ts";
import { P5_GONGWEN_LESSONS } from "./tracks/p5-gongwen.ts";
import { P6_ESSAY_LESSONS } from "./tracks/p6-essay.ts";
import type {
  ShenlunExamBlueprint,
  ShenlunLesson,
  ShenlunMethodErrorCause,
  ShenlunTrack,
  ShenlunTrackId,
} from "./types.ts";

export * from "./types.ts";
export {
  SHENLUN_CHEATSHEET_TABS,
  getCheatsheetTabForQuestionType,
} from "./cheatsheet.ts";
export {
  SHENLUN_DRAFT_DIFF_BLOCKS,
  SHENLUN_REFERENCE_BLOCKS,
} from "./reference-blocks.ts";
export { pickMethodDiffBlock, pickReferenceBlock } from "./helpers.ts";

/** 与 learning.db 既有申论方法课程命名空间保持一致，零迁移无损继承历史进度 */
export const SHENLUN_CURRICULUM_COURSE_KEY = "shenlun-method";

/**
 * 重构后「申论工坊」6 大题型模块 · 15 讲实战课表
 * （原篇 07 考情配速与复盘说明分别迁入「真题考场·整卷前导卡」与「精修复盘」页）
 */
export const SHENLUN_TRACKS: readonly ShenlunTrack[] = [
  {
    id: "foundation",
    ordinal: "篇 01",
    shortLabel: "小题底层",
    title: "小题底层硬功",
    subtitle: "审题定界与信号词找点 · 规范转化、就近合并与四刀压字",
    practiceTypeFilter: "all",
    cheatsheetTabId: "audit-reading",
  },
  {
    id: "summary",
    ordinal: "篇 02",
    shortLabel: "归纳概括",
    title: "归纳概括题",
    subtitle: "单一要素防串台 · 复合要素与「一段话」高密概括",
    practiceTypeFilter: "归纳概括",
    cheatsheetTabId: "compress-expr",
  },
  {
    id: "countermeasure",
    ordinal: "篇 03",
    shortLabel: "提出对策",
    title: "提出对策题",
    subtitle: "问题篇幅开关 + 材料直抄与围点打援反推实策全流程",
    practiceTypeFilter: "提出对策",
    cheatsheetTabId: "audit-reading",
  },
  {
    id: "analysis",
    ordinal: "篇 04",
    shortLabel: "综合分析",
    title: "综合分析题",
    subtitle: "词句理解拆词 3W · 现象观点辩证评析 · 双对象同维度立体对比",
    practiceTypeFilter: "综合分析",
    cheatsheetTabId: "audit-reading",
  },
  {
    id: "gongwen",
    ordinal: "篇 05",
    shortLabel: "公文应用文",
    title: "公文与应用文写作",
    subtitle: "5 档 25 格视觉格式 · 简讯方案与局部调研汇报 · 新闻短评与微评论",
    practiceTypeFilter: "公文写作",
    cheatsheetTabId: "gongwen-format",
  },
  {
    id: "essay",
    ordinal: "篇 06",
    shortLabel: "申论大作文",
    title: "申论大作文",
    subtitle: "审题立意与分论点骨架 · 克制开头 · 深度论证 · 收束结尾与病文升格",
    practiceTypeFilter: "综合写作",
    cheatsheetTabId: "essay-skeleton",
  },
];

export const SHENLUN_LESSONS: readonly ShenlunLesson[] = [
  ...P1_FOUNDATION_LESSONS,
  ...P2_SUMMARY_LESSONS,
  ...P3_COUNTERMEASURE_LESSONS,
  ...P4_ANALYSIS_LESSONS,
  ...P5_GONGWEN_LESSONS,
  ...P6_ESSAY_LESSONS,
];

const TRACK_BY_ID = new Map(SHENLUN_TRACKS.map((t) => [t.id, t]));
const LESSON_BY_SLUG = new Map(SHENLUN_LESSONS.map((l) => [l.slug, l]));

/**
 * 完整兼容前三代历史 slug（v4 23 讲 + c01–c12 双师课表 + 01–15 方法手册 + slm-01..18）
 * 映射到新版 15 讲，确保旧链接零 404 且历史学习状态无损继承。
 */
export const LEGACY_SHENLUN_SLUG_MAP: Readonly<Record<string, string>> = {
  // v4 旧 23 讲 slug → 新 15 讲
  "sl-01-audit-elements": "sl-01-audit-reading",
  "sl-02-reading-signals": "sl-01-audit-reading",
  "sl-03-refine-compress": "sl-02-refine-compress",
  "sl-04-summary-single": "sl-03-summary-single",
  "sl-05-summary-compound": "sl-04-summary-compound",
  "sl-06-summary-inspiration": "sl-03-summary-single",
  "sl-07-countermeasure-audit": "sl-05-countermeasure",
  "sl-08-countermeasure-craft": "sl-05-countermeasure",
  "sl-09-analysis-interpret": "sl-06-analysis-interpret",
  "sl-10-analysis-evaluate": "sl-07-analysis-evaluate",
  "sl-11-analysis-compare": "sl-08-analysis-compare",
  "sl-12-gongwen-format": "sl-09-gongwen-format-structure",
  "sl-13-gongwen-structure": "sl-09-gongwen-format-structure",
  "sl-14-gongwen-matrix": "sl-10-gongwen-practical",
  "sl-15-zhejiang-short-review": "sl-11-zhejiang-short-review",
  "sl-16-essay-thesis": "sl-12-essay-thesis-subpoints",
  "sl-17-essay-opening": "sl-13-essay-opening",
  "sl-18-essay-subpoints": "sl-12-essay-thesis-subpoints",
  "sl-19-essay-argument": "sl-14-essay-argument",
  "sl-20-essay-ending-vertical": "sl-15-essay-ending-diagnosis",
  "sl-21-essay-diagnosis": "sl-15-essay-ending-diagnosis",
  "sl-22-exam-pacing": "sl-01-audit-reading",
  "sl-23-revision-loop": "sl-02-refine-compress",
  // 旧 12 节双师课表 c01–c12
  "c01-audit-and-line-predict": "sl-01-audit-reading",
  "c02-keyword-logic-reading": "sl-01-audit-reading",
  "c03-grouping-and-frontload": "sl-02-refine-compress",
  "c04-countermeasure-four-lines": "sl-05-countermeasure",
  "c05-comprehensive-3w": "sl-06-analysis-interpret",
  "c06-gongwen-five-keys": "sl-09-gongwen-format-structure",
  "c07-essay-title-thesis": "sl-12-essay-thesis-subpoints",
  "c08-essay-opening": "sl-13-essay-opening",
  "c09-essay-subpoints": "sl-12-essay-thesis-subpoints",
  "c10-essay-argument-depth": "sl-14-essay-argument",
  "c11-essay-ending-diagnosis": "sl-15-essay-ending-diagnosis",
  "c12-exam-pacing-and-revision": "sl-01-audit-reading",
  // 旧 15 节方法手册 01–15
  "01-audit-and-scoring": "sl-01-audit-reading",
  "02-material-reading": "sl-01-audit-reading",
  "02-reading-and-signals": "sl-01-audit-reading",
  "03-normative-translation": "sl-02-refine-compress",
  "03-expression-refinement": "sl-02-refine-compress",
  "04-grouping-and-compression": "sl-02-refine-compress",
  "05-summary-questions": "sl-03-summary-single",
  "06-comprehensive-analysis": "sl-06-analysis-interpret",
  "07-gongwen-blueprint": "sl-10-gongwen-practical",
  "08-zhejiang-short-review": "sl-11-zhejiang-short-review",
  "09-countermeasure-extraction": "sl-05-countermeasure",
  "09-countermeasures-craft": "sl-05-countermeasure",
  "10-essay-thesis-and-types": "sl-12-essay-thesis-subpoints",
  "11-essay-title-opening": "sl-13-essay-opening",
  "11-essay-title-and-opening": "sl-13-essay-opening",
  "12-essay-deep-argument": "sl-14-essay-argument",
  "12-essay-subpoints-and-argument": "sl-12-essay-thesis-subpoints",
  "13-essay-anatomy": "sl-15-essay-ending-diagnosis",
  "13-essay-anatomy-and-drills": "sl-15-essay-ending-diagnosis",
  "14-jiangzhe-exam-strategy": "sl-01-audit-reading",
  "15-guangdong-exam-strategy": "sl-05-countermeasure",
  "15-revision-and-error-loop": "sl-02-refine-compress",
  // 更早期 slm-01..18
  "slm-01": "sl-01-audit-reading",
  "slm-02": "sl-01-audit-reading",
  "slm-03": "sl-01-audit-reading",
  "slm-04": "sl-01-audit-reading",
  "slm-05": "sl-02-refine-compress",
  "slm-06": "sl-03-summary-single",
  "slm-07": "sl-06-analysis-interpret",
  "slm-08": "sl-05-countermeasure",
  "slm-09": "sl-10-gongwen-practical",
  "slm-10": "sl-02-refine-compress",
  "slm-11": "sl-12-essay-thesis-subpoints",
  "slm-12": "sl-12-essay-thesis-subpoints",
  "slm-13": "sl-13-essay-opening",
  "slm-14": "sl-12-essay-thesis-subpoints",
  "slm-15": "sl-15-essay-ending-diagnosis",
  "slm-16": "sl-11-zhejiang-short-review",
  "slm-17": "sl-01-audit-reading",
  "slm-18": "sl-05-countermeasure",
};

const LEGACY_SLUGS_BY_NEW: Record<string, string[]> = {};
for (const [legacy, target] of Object.entries(LEGACY_SHENLUN_SLUG_MAP)) {
  const arr = LEGACY_SLUGS_BY_NEW[target] ?? [];
  arr.push(legacy);
  LEGACY_SLUGS_BY_NEW[target] = arr;
}

const STATUS_RANK: Record<string, number> = {
  unstarted: 0,
  visited: 1,
  methods_read: 2,
  mastered: 3,
};

export function getShenlunTrack(trackId: ShenlunTrackId): ShenlunTrack {
  return TRACK_BY_ID.get(trackId) ?? SHENLUN_TRACKS[0]!;
}

export function getLessonsForTrack(trackId: ShenlunTrackId): ShenlunLesson[] {
  return SHENLUN_LESSONS.filter((l) => l.trackId === trackId);
}

export function resolveShenlunCurriculumSlug(slugOrLegacy: string): string | null {
  if (LESSON_BY_SLUG.has(slugOrLegacy)) return slugOrLegacy;
  const mapped = LEGACY_SHENLUN_SLUG_MAP[slugOrLegacy];
  return mapped && LESSON_BY_SLUG.has(mapped) ? mapped : null;
}

export function getShenlunLesson(slugOrLegacy: string): ShenlunLesson | null {
  const canonical = resolveShenlunCurriculumSlug(slugOrLegacy);
  return canonical ? (LESSON_BY_SLUG.get(canonical) ?? null) : null;
}

export function getAdjacentShenlunLessons(slug: string): {
  prev: ShenlunLesson | null;
  next: ShenlunLesson | null;
} {
  const idx = SHENLUN_LESSONS.findIndex((l) => l.slug === slug);
  if (idx < 0) return { prev: null, next: null };
  return {
    prev: idx > 0 ? SHENLUN_LESSONS[idx - 1]! : null,
    next: idx < SHENLUN_LESSONS.length - 1 ? SHENLUN_LESSONS[idx + 1]! : null,
  };
}

/**
 * 解析新版 15 讲当前学习状态（无损继承旧版 slug 进度，旧课 mastered 封顶继承为 methods_read，鼓励完成新题带练升级 mastered）
 */
export function resolveCurriculumLessonStatus<
  TStatus extends string = "unstarted" | "visited" | "methods_read" | "mastered",
>(
  lessons: Readonly<Record<string, { status: TStatus } | undefined>>,
  slug: string,
): TStatus {
  const direct = lessons[slug]?.status;
  let best: TStatus = direct ?? ("unstarted" as TStatus);
  let bestRank = STATUS_RANK[best] ?? 0;

  const legacyList = LEGACY_SLUGS_BY_NEW[slug] ?? [];
  for (const legacySlug of legacyList) {
    const legacyStatus = lessons[legacySlug]?.status;
    if (!legacyStatus) continue;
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

/** 按当前主考省份（江/浙/粤）返回优先级标签 */
export function getLessonBlueprintPriority(
  lesson: ShenlunLesson,
  blueprint: ShenlunExamBlueprint | null,
): "core" | "high-freq" | "extended" {
  if (!blueprint) return "core";
  if (lesson.highFreqFor.length === 3) return "core";
  return lesson.highFreqFor.includes(blueprint) ? "high-freq" : "extended";
}

/** 根据用户主考省份自动挑选最贴合的默认示范例题下标 */
export function getPrimaryWorkedExampleIndex(
  lesson: ShenlunLesson,
  blueprint: ShenlunExamBlueprint | null,
): number {
  if (!blueprint || lesson.workedExamples.length <= 1) return 0;
  const idx = lesson.workedExamples.findIndex(
    (ex) => ex.provinceHint === blueprint,
  );
  return idx >= 0 ? idx : 0;
}

/** 按真题题型映射推荐回看的方法课节 */
export function getPrimaryLessonForQuestionType(
  questionType: string,
  isShortReview = false,
): ShenlunLesson {
  if (isShortReview) return LESSON_BY_SLUG.get("sl-11-zhejiang-short-review")!;
  if (questionType.includes("归纳")) return LESSON_BY_SLUG.get("sl-03-summary-single")!;
  if (questionType.includes("对策")) return LESSON_BY_SLUG.get("sl-05-countermeasure")!;
  if (questionType.includes("分析")) return LESSON_BY_SLUG.get("sl-06-analysis-interpret")!;
  if (questionType.includes("公文")) {
    return LESSON_BY_SLUG.get("sl-09-gongwen-format-structure")!;
  }
  if (questionType.includes("写作") || questionType.includes("作文")) {
    return LESSON_BY_SLUG.get("sl-12-essay-thesis-subpoints")!;
  }
  return SHENLUN_LESSONS[0]!;
}

/** 6 类经典小题错因补课映射 */
export const CURRICULUM_ERROR_CAUSE_PRESCRIPTIONS: Readonly<
  Record<ShenlunMethodErrorCause, { label: string; slug: string; href: string }>
> = {
  "audit-drift": {
    label: "复训第 01 讲 · 审题定界与材料精准找点",
    slug: "sl-01-audit-reading",
    href: "/shenlun/learn/sl-01-audit-reading",
  },
  "material-miss": {
    label: "复训第 01 讲 · 审题定界与材料精准找点",
    slug: "sl-01-audit-reading",
    href: "/shenlun/learn/sl-01-audit-reading",
  },
  "process-as-result": {
    label: "复训第 03 讲 · 单一要素概括（防做法充成效）",
    slug: "sl-03-summary-single",
    href: "/shenlun/learn/sl-03-summary-single",
  },
  "grouping-weak": {
    label: "复训第 02 讲 · 规范词转化、归并分类与四刀压字",
    slug: "sl-02-refine-compress",
    href: "/shenlun/learn/sl-02-refine-compress",
  },
  "word-overflow": {
    label: "复训第 02 讲 · 规范词转化与四刀压字",
    slug: "sl-02-refine-compress",
    href: "/shenlun/learn/sl-02-refine-compress",
  },
  "format-defect": {
    label: "复训第 09 讲 · 公文五档 25 格格式与正文分层",
    slug: "sl-09-gongwen-format-structure",
    href: "/shenlun/learn/sl-09-gongwen-format-structure",
  },
};

export interface ShenlunErrorCausePrescription {
  label: string;
  slug: string;
  href: string;
  practiceLabel: string;
  practiceHref: string;
}

const ALL_ERROR_CAUSE_PRESCRIPTIONS: Readonly<
  Record<string, ShenlunErrorCausePrescription>
> = {
  "audit-drift": {
    label: "复训第 01 讲 · 审题定界与精准找点",
    slug: "sl-01-audit-reading",
    href: "/shenlun/learn/sl-01-audit-reading",
    practiceLabel: "去第 01 讲划线带练",
    practiceHref: "/shenlun/learn/sl-01-audit-reading?tab=practice",
  },
  "material-miss": {
    label: "复训第 01 讲 · 信号词与找点砍噪",
    slug: "sl-01-audit-reading",
    href: "/shenlun/learn/sl-01-audit-reading",
    practiceLabel: "去第 01 讲划线带练",
    practiceHref: "/shenlun/learn/sl-01-audit-reading?tab=practice",
  },
  "process-as-result": {
    label: "复训第 03 讲 · 单一要素防串台",
    slug: "sl-03-summary-single",
    href: "/shenlun/learn/sl-03-summary-single",
    practiceLabel: "去归纳概括真题",
    practiceHref: "/shenlun/practice?view=questions&type=%E5%BD%92%E7%BA%B3%E6%A6%82%E6%8B%AC",
  },
  "grouping-weak": {
    label: "复训第 02 讲 · 就近合并与前置提炼",
    slug: "sl-02-refine-compress",
    href: "/shenlun/learn/sl-02-refine-compress",
    practiceLabel: "去规范词/段落压字默写",
    practiceHref: "/shenlun/arsenal?mode=flashcard&cat=paragraph-compress",
  },
  "word-overflow": {
    label: "复训第 02 讲 · 规范词转化与四刀压字",
    slug: "sl-02-refine-compress",
    href: "/shenlun/learn/sl-02-refine-compress",
    practiceLabel: "去规范词主动默写",
    practiceHref: "/shenlun/arsenal?mode=flashcard&cat=phrase-convert",
  },
  "format-defect": {
    label: "复训第 09 讲 · 公文五档 25 格格式",
    slug: "sl-09-gongwen-format-structure",
    href: "/shenlun/learn/sl-09-gongwen-format-structure",
    practiceLabel: "看 5 档 25 格格式图鉴",
    practiceHref: "/shenlun/arsenal?view=gongwen",
  },
  "thesis-drift": {
    label: "复训第 12 讲 · 大作文审题立意与分论点",
    slug: "sl-12-essay-thesis-subpoints",
    href: "/shenlun/learn/sl-12-essay-thesis-subpoints",
    practiceLabel: "去 10 分钟大作文写提纲",
    practiceHref: "/shenlun/practice?view=outline",
  },
  "hollow-argument": {
    label: "复训第 14 讲 · 主体段深度论证",
    slug: "sl-14-essay-argument",
    href: "/shenlun/learn/sl-14-essay-argument",
    practiceLabel: "去第 14 讲主体段带练",
    practiceHref: "/shenlun/learn/sl-14-essay-argument?tab=practice",
  },
  "logic-overlap": {
    label: "复训第 12 讲 · 分论点正交不交叉",
    slug: "sl-12-essay-thesis-subpoints",
    href: "/shenlun/learn/sl-12-essay-thesis-subpoints",
    practiceLabel: "去 10 分钟大作文写提纲",
    practiceHref: "/shenlun/practice?view=outline",
  },
  "material-copy": {
    label: "复训第 14 讲 · 事例压缩≤3行与理证",
    slug: "sl-14-essay-argument",
    href: "/shenlun/learn/sl-14-essay-argument",
    practiceLabel: "去段落极限压字默写",
    practiceHref: "/shenlun/arsenal?mode=flashcard&cat=paragraph-compress",
  },
  "word-shortfall": {
    label: "复训第 15 讲 · 收束结尾与病文升格",
    slug: "sl-15-essay-ending-diagnosis",
    href: "/shenlun/learn/sl-15-essay-ending-diagnosis",
    practiceLabel: "去大作文真题演练",
    practiceHref: "/shenlun/practice?view=questions&type=%E7%BB%BC%E5%90%88%E5%86%99%E4%BD%9C",
  },
  "tone-mismatch": {
    label: "复训第 10 讲 · 事务公文受众与口吻",
    slug: "sl-10-gongwen-practical",
    href: "/shenlun/learn/sl-10-gongwen-practical",
    practiceLabel: "去公文真题专项",
    practiceHref: "/shenlun/practice?view=questions&type=%E5%85%AC%E6%96%87%E5%86%99%E4%BD%9C",
  },
};

/** 唯一权威的申论错因处方路由（区分小题 vs 大作文语境） */
export function getShenlunErrorCausePrescription(
  cause: string,
  options?: { isEssay?: boolean },
): ShenlunErrorCausePrescription {
  if (options?.isEssay) {
    if (cause === "audit-drift") {
      return ALL_ERROR_CAUSE_PRESCRIPTIONS["thesis-drift"]!;
    }
    if (cause === "format-defect") {
      return ALL_ERROR_CAUSE_PRESCRIPTIONS["logic-overlap"]!;
    }
    if (cause === "tone-mismatch") {
      return {
        label: "复训第 15 讲 · 病文诊改与克制政论语体",
        slug: "sl-15-essay-ending-diagnosis",
        href: "/shenlun/learn/sl-15-essay-ending-diagnosis",
        practiceLabel: "去第 15 讲病段升格带练",
        practiceHref: "/shenlun/learn/sl-15-essay-ending-diagnosis?tab=practice",
      };
    }
  } else if (cause === "material-copy") {
    return ALL_ERROR_CAUSE_PRESCRIPTIONS["word-overflow"]!;
  }
  return (
    ALL_ERROR_CAUSE_PRESCRIPTIONS[cause] ?? {
      label: "回看第 01 讲 · 审题定界与找点",
      slug: "sl-01-audit-reading",
      href: "/shenlun/learn/sl-01-audit-reading",
      practiceLabel: "去真题考场",
      practiceHref: "/shenlun/practice",
    }
  );
}

/** 申论每讲例题带练持久化 questionId 生成器（复用 question_states） */
export function guidedExampleQuestionId(slug: string): string {
  return `guided:${slug}`;
}
