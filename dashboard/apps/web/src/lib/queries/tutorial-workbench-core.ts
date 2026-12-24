import type {
  CourseLearningSnapshot,
  CourseLearningSummary,
  DueReviewItem,
  SuansuanSummary,
} from "@kg/db";
import type { ExamPresetId } from "@kg/db/exam-presets";
import type { CourseManifestIR, LessonIR } from "@kg/tutorial/ir-types";

export const XINGCE_NON_EXAM_COURSES_BY_PRESET: Record<
  ExamPresetId,
  readonly string[]
> = {
  guangdong: [],
  "jiangsu-a": ["ketui"],
  "zhejiang-a": ["ketui", "shutui"],
  guokao: ["ketui", "shutui"],
};

export interface ActiveExamPresetSummary {
  id: ExamPresetId;
  name: string;
  shortLabel: string;
  nonExamCourseKeys: readonly string[];
}

export interface CourseDiagnosticSpec {
  moduleName: string;
  primaryPath: string;
  pathLabel: string;
}

export const COURSE_DIAGNOSTIC_MAP: Record<string, CourseDiagnosticSpec> = {
  shuliang: {
    moduleName: "数量关系",
    primaryPath: "数量关系 > 数学运算",
    pathLabel: "报告·数学运算",
  },
  ziliaofenxi: {
    moduleName: "资料分析",
    primaryPath: "资料分析",
    pathLabel: "报告·资料分析",
  },
  yanyu: {
    moduleName: "言语理解与表达",
    primaryPath: "言语理解与表达",
    pathLabel: "报告·言语理解",
  },
  panduan: {
    moduleName: "判断推理",
    primaryPath: "判断推理 > 逻辑判断",
    pathLabel: "报告·逻辑判断",
  },
  tuxing: {
    moduleName: "判断推理",
    primaryPath: "判断推理 > 图形推理",
    pathLabel: "报告·图形推理",
  },
  ketui: {
    moduleName: "判断推理",
    primaryPath: "判断推理 > 科学推理",
    pathLabel: "报告·科学推理",
  },
  shutui: {
    moduleName: "数量关系",
    primaryPath: "数量关系 > 数字推理",
    pathLabel: "报告·数字推理",
  },
};

/** 百分比均为 0..100 口径，gapPt 为百分点（>=0） */
export interface FenbiDiagnosticMetric {
  path: string;
  label: string;
  n: number | null;
  correct: number | null;
  accuracyPct: number | null;
  targetPct: number | null;
  gapPt: number | null;
}

export interface WeakRecommendation {
  title: string;
  keypointPath: string;
  gapPt: number;
  n: number;
  accuracyPct: number | null;
  courseKey: string;
  courseTitle: string;
  lessonId: string;
  href: string;
}

export interface ContinueLearningTarget {
  courseKey: string;
  courseTitle: string;
  lessonId: string;
  lessonTitle: string;
  lastVisitedAt: number;
  href: string;
}

export interface CourseCardWorkbenchModel {
  manifest: CourseManifestIR;
  diagnostic: FenbiDiagnosticMetric | null;
  moduleActiveWrong: number | null;
  learning: CourseLearningSummary;
  recommendedLessonId: string;
  recommendedHref: string;
  firstLessonHref: string;
  weakTarget: WeakRecommendation | null;
}

export interface TodayPrescription {
  dueReviewCount: number;
  dueReviewHref: string;
  primaryWeak: WeakRecommendation | null;
  secondaryWeaks: WeakRecommendation[];
  continueTarget: ContinueLearningTarget | null;
}

export interface WorkbenchHomeData {
  courses: CourseCardWorkbenchModel[];
  prescription: TodayPrescription;
  activePreset: ActiveExamPresetSummary;
  hasFenbiDb: boolean;
  totalDueReviews: number;
  totalMasteredLessons: number;
  totalLessons: number;
  totalQuestions: number;
}

export interface CourseSuansuanSlowestType {
  type: string;
  label: string;
  medianMs: number;
  accuracyPct: number | null;
  sampleCount: number;
  drillHref: string;
  tutorialHref: string;
  tutorialLabel: string;
}

export interface CourseSuansuanEcho {
  summary: SuansuanSummary;
  infiniteDrill7dRuns: number;
  infiniteDrill7dQuestions: number;
  infiniteDrill7dCorrect: number;
  slowestType: CourseSuansuanSlowestType | null;
}

export interface CourseWorkbenchData {
  manifest: CourseManifestIR;
  snapshot: CourseLearningSnapshot;
  diagnosticOverall: FenbiDiagnosticMetric | null;
  diagnosticsByPath: Record<string, FenbiDiagnosticMetric>;
  dueCount: number;
  hasFenbiDb: boolean;
  renderedAt: number;
  suansuanSummary?: SuansuanSummary | null;
  suansuanEcho?: CourseSuansuanEcho | null;
}

export interface LessonWorkbenchData {
  manifest: CourseManifestIR;
  lesson: LessonIR;
  prevLesson: { lessonId: string; title: string } | null;
  nextLesson: { lessonId: string; title: string } | null;
  snapshot: CourseLearningSnapshot;
  lessonDiagnostics: FenbiDiagnosticMetric[];
  courseDiagnostic: FenbiDiagnosticMetric | null;
}

export function emptyCourseSummary(courseKey: string): CourseLearningSummary {
  return {
    courseKey,
    lastLessonId: null,
    lastVisitedAt: null,
    methodsReadLessons: 0,
    masteredLessons: 0,
    answeredQuestions: 0,
    firstAttemptSamples: 0,
    firstAttemptCorrect: 0,
    latestCorrect: 0,
    dueReviews: 0,
    scheduledReviews: 0,
    leechCount: 0,
    favoritesCount: 0,
    notesCount: 0,
    bookmarksCount: 0,
  };
}

export function emptyCourseSnapshot(courseKey: string): CourseLearningSnapshot {
  return {
    courseKey,
    lastLessonId: null,
    lastVisitedAt: null,
    lessons: {},
    questions: {},
    notes: {},
    annotations: {},
    drillRuns: [],
    interactiveBlocks: {},
  };
}

export function buildTodayPrescription(input: {
  dueItems: readonly DueReviewItem[];
  weakCandidates: readonly WeakRecommendation[];
  courses: readonly CourseCardWorkbenchModel[];
}): TodayPrescription {
  const dueReviewCount = input.dueItems.filter((item) => item.isDue).length;

  // 若某个叶子弱项还没匹配上或只有模块缺口，从课程卡补足缺口最高的一门课程首讲
  const candidates = [...input.weakCandidates];
  if (candidates.length === 0) {
    const fallbackCourse = [...input.courses]
      .filter((c) => c.diagnostic?.gapPt !== null && (c.diagnostic?.gapPt ?? 0) > 0)
      .sort(
        (a, b) => (b.diagnostic?.gapPt ?? 0) - (a.diagnostic?.gapPt ?? 0),
      )[0];
    if (fallbackCourse && fallbackCourse.diagnostic) {
      const firstLesson = fallbackCourse.manifest.lessons[0];
      if (firstLesson) {
        candidates.push({
          title: fallbackCourse.diagnostic.label,
          keypointPath: fallbackCourse.diagnostic.path,
          gapPt: fallbackCourse.diagnostic.gapPt ?? 0,
          n: fallbackCourse.diagnostic.n ?? 0,
          accuracyPct: fallbackCourse.diagnostic.accuracyPct,
          courseKey: fallbackCourse.manifest.courseKey,
          courseTitle: fallbackCourse.manifest.title,
          lessonId: firstLesson.lessonId,
          href: `${fallbackCourse.manifest.basePath}/${firstLesson.lessonId}`,
        });
      }
    }
  }

  let continueTarget: ContinueLearningTarget | null = null;
  let latestTs = -1;
  for (const card of input.courses) {
    const ts = card.learning.lastVisitedAt;
    const lid = card.learning.lastLessonId;
    if (typeof ts !== "number" || !lid || ts <= latestTs) continue;
    const lessonMeta = card.manifest.lessons.find((l) => l.lessonId === lid);
    if (!lessonMeta) continue;
    latestTs = ts;
    continueTarget = {
      courseKey: card.manifest.courseKey,
      courseTitle: card.manifest.title,
      lessonId: lid,
      lessonTitle: lessonMeta.title,
      lastVisitedAt: ts,
      href: `${card.manifest.basePath}/${lid}`,
    };
  }

  return {
    dueReviewCount,
    dueReviewHref: "/tutorials/practice?mode=due",
    primaryWeak: candidates[0] ?? null,
    secondaryWeaks: candidates.slice(1, 4),
    continueTarget,
  };
}
