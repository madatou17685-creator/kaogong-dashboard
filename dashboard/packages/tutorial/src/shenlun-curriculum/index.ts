import type { ShenlunMethodErrorCause } from "../shenlun-method/types.ts";
import { P1_FOUNDATION_LESSONS } from "./tracks/p1-foundation.ts";
import { P2_SUMMARY_LESSONS } from "./tracks/p2-summary.ts";
import { P3_COUNTERMEASURE_LESSONS } from "./tracks/p3-countermeasure.ts";
import { P4_ANALYSIS_LESSONS } from "./tracks/p4-analysis.ts";
import { P5_GONGWEN_LESSONS } from "./tracks/p5-gongwen.ts";
import { P6_ESSAY_LESSONS } from "./tracks/p6-essay.ts";
import { P7_EXAM_LESSONS } from "./tracks/p7-exam.ts";
import type {
  ShenlunExamBlueprint,
  ShenlunLesson,
  ShenlunTrack,
  ShenlunTrackId,
} from "./types.ts";

export * from "./types.ts";
export { getLessonMicroPractices } from "./helpers.ts";

/** 与 learning.db 既有申论方法课程命名空间保持一致，实现零迁移平滑衔接 */
export const SHENLUN_CURRICULUM_COURSE_KEY = "shenlun-method";

/**
 * 新版「申论工坊」7 大模块（1 套通用底层 + 5 大题型专修 + 1 篇考场整卷）
 */
export const SHENLUN_TRACKS: readonly ShenlunTrack[] = [
  {
    id: "foundation",
    ordinal: "篇 01",
    shortLabel: "通用底层",
    title: "通用底层硬功",
    subtitle: "3 讲打通审题定界、信号词速读、规范转化与四刀压字",
    practiceTypeFilter: "all",
    drillTab: "audit-speed",
    cheatsheetTabId: "audit-reading",
  },
  {
    id: "summary",
    ordinal: "篇 02",
    shortLabel: "归纳概括",
    title: "归纳概括题",
    subtitle: "单一要素防串台 · 复合要素与一段话高密概括 · 启示类经验中观化",
    practiceTypeFilter: "归纳概括",
    drillTab: "point-hunt",
    cheatsheetTabId: "compress-expr",
  },
  {
    id: "countermeasure",
    ordinal: "篇 03",
    shortLabel: "提出对策",
    title: "提出对策题",
    subtitle: "何时先写问题与 1:2 篇幅铁律 · 直接摘抄与围点打援反推实策",
    practiceTypeFilter: "提出对策",
    drillTab: "audit-speed",
    cheatsheetTabId: "audit-reading",
  },
  {
    id: "analysis",
    ordinal: "篇 04",
    shortLabel: "综合分析",
    title: "综合分析题",
    subtitle: "词句理解 3W「中好坏策」· 现象观点辩证评析 · 双对象立体对比",
    practiceTypeFilter: "综合分析",
    drillTab: "point-hunt",
    cheatsheetTabId: "audit-reading",
  },
  {
    id: "gongwen",
    ordinal: "篇 05",
    shortLabel: "公文写作",
    title: "公文与应用文写作",
    subtitle: "格式红线 · 分段五把钥匙 · 9 大高频文种图谱 · 浙江新闻短评专项",
    practiceTypeFilter: "公文写作",
    drillTab: "gongwen-format",
    cheatsheetTabId: "gongwen-format",
  },
  {
    id: "essay",
    ordinal: "篇 06",
    shortLabel: "申论大作文",
    title: "申论大作文",
    subtitle: "审题立意 · 标题开头 · 分论点润色 · 主体深度论证 · 结尾纵式 · 病文透视",
    practiceTypeFilter: "综合写作",
    drillTab: "essay-outline",
    cheatsheetTabId: "essay-skeleton",
  },
  {
    id: "exam",
    ordinal: "篇 07",
    shortLabel: "整卷冲刺",
    title: "整卷配速与复盘闭环",
    subtitle: "国考与江浙粤考情配速 · 10 秒快评、AI 精批与红笔二稿提分",
    practiceTypeFilter: "all",
    drillTab: "compress",
    cheatsheetTabId: "exam-pace",
  },
];

export const SHENLUN_LESSONS: readonly ShenlunLesson[] = [
  ...P1_FOUNDATION_LESSONS,
  ...P2_SUMMARY_LESSONS,
  ...P3_COUNTERMEASURE_LESSONS,
  ...P4_ANALYSIS_LESSONS,
  ...P5_GONGWEN_LESSONS,
  ...P6_ESSAY_LESSONS,
  ...P7_EXAM_LESSONS,
];

const TRACK_BY_ID = new Map(SHENLUN_TRACKS.map((t) => [t.id, t]));
const LESSON_BY_SLUG = new Map(SHENLUN_LESSONS.map((l) => [l.slug, l]));

/**
 * 兼容历史两代 slug（c01–c12 双师课表 + 01–15 方法手册 + slm-01..18）
 * 映射到新版 23 讲 sl-01..sl-23，确保旧链接零 404 且历史阅读状态无损继承。
 */
export const LEGACY_SHENLUN_SLUG_MAP: Readonly<Record<string, string>> = {
  // 旧 12 节双师课表 c01–c12
  "c01-audit-and-line-predict": "sl-01-audit-elements",
  "c02-keyword-logic-reading": "sl-02-reading-signals",
  "c03-grouping-and-frontload": "sl-03-refine-compress",
  "c04-countermeasure-four-lines": "sl-08-countermeasure-craft",
  "c05-comprehensive-3w": "sl-09-analysis-interpret",
  "c06-gongwen-five-keys": "sl-13-gongwen-structure",
  "c07-essay-title-thesis": "sl-16-essay-thesis",
  "c08-essay-opening": "sl-17-essay-opening",
  "c09-essay-subpoints": "sl-18-essay-subpoints",
  "c10-essay-argument-depth": "sl-19-essay-argument",
  "c11-essay-ending-diagnosis": "sl-20-essay-ending-vertical",
  "c12-exam-pacing-and-revision": "sl-22-exam-pacing",
  // 旧 15 节方法手册 01–15
  "01-audit-and-scoring": "sl-01-audit-elements",
  "02-material-reading": "sl-02-reading-signals",
  "02-reading-and-signals": "sl-02-reading-signals",
  "03-normative-translation": "sl-03-refine-compress",
  "03-expression-refinement": "sl-03-refine-compress",
  "04-grouping-and-compression": "sl-03-refine-compress",
  "05-summary-questions": "sl-04-summary-single",
  "06-comprehensive-analysis": "sl-09-analysis-interpret",
  "07-gongwen-blueprint": "sl-14-gongwen-matrix",
  "08-zhejiang-short-review": "sl-15-zhejiang-short-review",
  "09-countermeasure-extraction": "sl-08-countermeasure-craft",
  "09-countermeasures-craft": "sl-08-countermeasure-craft",
  "10-essay-thesis-and-types": "sl-16-essay-thesis",
  "11-essay-title-opening": "sl-17-essay-opening",
  "11-essay-title-and-opening": "sl-17-essay-opening",
  "12-essay-deep-argument": "sl-19-essay-argument",
  "12-essay-subpoints-and-argument": "sl-18-essay-subpoints",
  "13-essay-anatomy": "sl-21-essay-diagnosis",
  "13-essay-anatomy-and-drills": "sl-21-essay-diagnosis",
  "14-jiangzhe-exam-strategy": "sl-22-exam-pacing",
  "15-guangdong-exam-strategy": "sl-22-exam-pacing",
  "15-revision-and-error-loop": "sl-23-revision-loop",
  // 更早期 slm-01..18
  "slm-01": "sl-01-audit-elements",
  "slm-02": "sl-01-audit-elements",
  "slm-03": "sl-01-audit-elements",
  "slm-04": "sl-02-reading-signals",
  "slm-05": "sl-03-refine-compress",
  "slm-06": "sl-04-summary-single",
  "slm-07": "sl-09-analysis-interpret",
  "slm-08": "sl-08-countermeasure-craft",
  "slm-09": "sl-14-gongwen-matrix",
  "slm-10": "sl-03-refine-compress",
  "slm-11": "sl-16-essay-thesis",
  "slm-12": "sl-16-essay-thesis",
  "slm-13": "sl-17-essay-opening",
  "slm-14": "sl-18-essay-subpoints",
  "slm-15": "sl-21-essay-diagnosis",
  "slm-16": "sl-15-zhejiang-short-review",
  "slm-17": "sl-22-exam-pacing",
  "slm-18": "sl-22-exam-pacing",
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
 * 解析新版 23 讲的当前学习状态：
 * - 优先使用新版 slug 的真实状态；
 * - 若新版 slug 尚未开始，自动继承旧版对应课节的阅读状态（最高继承到 methods_read，鼓励完成完整例题带练自动升级 mastered）。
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

/** 判断某讲在当前激活考区蓝图下是「本省高频」还是「跨省拓展」 */
export function getLessonBlueprintPriority(
  lesson: ShenlunLesson,
  blueprint: ShenlunExamBlueprint | null,
): "core" | "high-freq" | "extended" {
  if (!blueprint) return "core";
  if (lesson.highFreqFor.length === 4) return "core";
  return lesson.highFreqFor.includes(blueprint) ? "high-freq" : "extended";
}

/** 按真题题型映射推荐回看的方法课节 */
export function getPrimaryLessonForQuestionType(
  questionType: string,
  isShortReview = false,
): ShenlunLesson {
  if (isShortReview) return LESSON_BY_SLUG.get("sl-15-zhejiang-short-review")!;
  if (questionType.includes("归纳")) return LESSON_BY_SLUG.get("sl-04-summary-single")!;
  if (questionType.includes("对策")) return LESSON_BY_SLUG.get("sl-07-countermeasure-audit")!;
  if (questionType.includes("分析")) return LESSON_BY_SLUG.get("sl-09-analysis-interpret")!;
  if (questionType.includes("公文")) return LESSON_BY_SLUG.get("sl-12-gongwen-format")!;
  if (questionType.includes("写作") || questionType.includes("作文")) {
    return LESSON_BY_SLUG.get("sl-16-essay-thesis")!;
  }
  return SHENLUN_LESSONS[0]!;
}

/** 6 类经典小题错因补课映射（保持兼容；完整 12 类请用 getShenlunErrorCausePrescription） */
export const CURRICULUM_ERROR_CAUSE_PRESCRIPTIONS: Readonly<
  Record<ShenlunMethodErrorCause, { label: string; slug: string; href: string }>
> = {
  "audit-drift": {
    label: "复训第 01 讲 · 审题四要素与字数句数预判",
    slug: "sl-01-audit-elements",
    href: "/shenlun/learn/sl-01-audit-elements",
  },
  "material-miss": {
    label: "复训第 02 讲 · 信号词与逻辑速读（采点不漏）",
    slug: "sl-02-reading-signals",
    href: "/shenlun/learn/sl-02-reading-signals",
  },
  "process-as-result": {
    label: "复训第 04 讲 · 单一要素概括（防做法充成效）",
    slug: "sl-04-summary-single",
    href: "/shenlun/learn/sl-04-summary-single",
  },
  "grouping-weak": {
    label: "复训第 03 讲 · 规范词转化、就近合并与四刀压字",
    slug: "sl-03-refine-compress",
    href: "/shenlun/learn/sl-03-refine-compress",
  },
  "word-overflow": {
    label: "复训第 03 讲 · 规范词转化与四刀压字",
    slug: "sl-03-refine-compress",
    href: "/shenlun/learn/sl-03-refine-compress",
  },
  "format-defect": {
    label: "复训第 12 讲 · 公文标题三法与四点格式红线",
    slug: "sl-12-gongwen-format",
    href: "/shenlun/learn/sl-12-gongwen-format",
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
    label: "复训第 01 讲 · 审题四要素与字数预判",
    slug: "sl-01-audit-elements",
    href: "/shenlun/learn/sl-01-audit-elements",
    practiceLabel: "去审题秒判微训",
    practiceHref: "/shenlun/drills?tab=audit-speed",
  },
  "material-miss": {
    label: "复训第 02 讲 · 信号词与逻辑速读",
    slug: "sl-02-reading-signals",
    href: "/shenlun/learn/sl-02-reading-signals",
    practiceLabel: "去语境找点剔噪",
    practiceHref: "/shenlun/drills?tab=point-hunt",
  },
  "process-as-result": {
    label: "复训第 04 讲 · 单一要素防串台",
    slug: "sl-04-summary-single",
    href: "/shenlun/learn/sl-04-summary-single",
    practiceLabel: "去归纳概括真题",
    practiceHref: "/shenlun/practice?view=questions&type=%E5%BD%92%E7%BA%B3%E6%A6%82%E6%8B%AC",
  },
  "grouping-weak": {
    label: "复训第 03 讲 · 就近合并与前置提炼",
    slug: "sl-03-refine-compress",
    href: "/shenlun/learn/sl-03-refine-compress",
    practiceLabel: "去规范词压字微训",
    practiceHref: "/shenlun/drills?tab=compress",
  },
  "word-overflow": {
    label: "复训第 03 讲 · 规范词转化与四刀压字",
    slug: "sl-03-refine-compress",
    href: "/shenlun/learn/sl-03-refine-compress",
    practiceLabel: "去做极限压字微训",
    practiceHref: "/shenlun/drills?tab=compress",
  },
  "format-defect": {
    label: "复训第 12 讲 · 公文格式与头尾红线",
    slug: "sl-12-gongwen-format",
    href: "/shenlun/learn/sl-12-gongwen-format",
    practiceLabel: "去公文格式排雷",
    practiceHref: "/shenlun/drills?tab=gongwen-format",
  },
  "thesis-drift": {
    label: "复训第 16 讲 · 大作文审题立意与双主题兜底",
    slug: "sl-16-essay-thesis",
    href: "/shenlun/learn/sl-16-essay-thesis",
    practiceLabel: "去 10 分钟立意微训",
    practiceHref: "/shenlun/drills?tab=essay-outline",
  },
  "hollow-argument": {
    label: "复训第 19 讲 · 深度论证（案例转理证）",
    slug: "sl-19-essay-argument",
    href: "/shenlun/learn/sl-19-essay-argument",
    practiceLabel: "去病文诊改微训",
    practiceHref: "/shenlun/drills?tab=bad-essay",
  },
  "logic-overlap": {
    label: "复训第 18 讲 · 分论点并列不交叉与同层拆解",
    slug: "sl-18-essay-subpoints",
    href: "/shenlun/learn/sl-18-essay-subpoints",
    practiceLabel: "去 10 分钟立意微训",
    practiceHref: "/shenlun/drills?tab=essay-outline",
  },
  "material-copy": {
    label: "复训第 19 讲 · 材料概括转化与拓展论证",
    slug: "sl-19-essay-argument",
    href: "/shenlun/learn/sl-19-essay-argument",
    practiceLabel: "去做规范词压字微训",
    practiceHref: "/shenlun/drills?tab=compress",
  },
  "word-shortfall": {
    label: "复训第 20 讲 · 五段配重与结尾升华",
    slug: "sl-20-essay-ending-vertical",
    href: "/shenlun/learn/sl-20-essay-ending-vertical",
    practiceLabel: "去大作文真题演练",
    practiceHref: "/shenlun/practice?view=questions&type=%E7%BB%BC%E5%90%88%E5%86%99%E4%BD%9C",
  },
  "tone-mismatch": {
    label: "复训第 14 讲 · 公文受众语境与文体口吻",
    slug: "sl-14-gongwen-matrix",
    href: "/shenlun/learn/sl-14-gongwen-matrix",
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
        label: "复训第 16 讲 · 议论文/策论文文体识别",
        slug: "sl-16-essay-thesis",
        href: "/shenlun/learn/sl-16-essay-thesis",
        practiceLabel: "去病文诊改微训",
        practiceHref: "/shenlun/drills?tab=bad-essay",
      };
    }
  } else if (cause === "material-copy") {
    return ALL_ERROR_CAUSE_PRESCRIPTIONS["word-overflow"]!;
  }
  return (
    ALL_ERROR_CAUSE_PRESCRIPTIONS[cause] ?? {
      label: "去专项微训场强化",
      slug: "sl-01-audit-elements",
      href: "/shenlun/drills",
      practiceLabel: "去专项微训",
      practiceHref: "/shenlun/drills",
    }
  );
}

/** 申论每讲例题带练持久化 questionId 生成器（复用 question_states） */
export function guidedExampleQuestionId(slug: string): string {
  return `guided:${slug}`;
}
