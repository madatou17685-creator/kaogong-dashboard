import "server-only";

import {
  LEARNING_ERROR_TAGS,
  getAllCourseSummaries,
  getPracticeLedgerSnapshot,
  getTopRoi,
  getTutorialContext,
  listUserNotesByCourse,
  loadActiveBlueprint,
  resolveExamPresetByName,
  type ExamPresetId,
  type LearningDrillRunRecord,
  type PracticeLedgerSnapshot,
  type PracticeQuestionLedgerItem,
} from "@kg/db";
import { resolveKeypointTutorialLink } from "@kg/tutorial";
import type { CourseManifestIR } from "@kg/tutorial/ir-types";
import { withReader } from "@/lib/db";
import { withLearningReader } from "@/lib/learning-db";
import {
  selectPracticeQueue,
  type PracticeCandidate,
  type PracticeQueueFilter,
  type PracticeQueueItem,
  type QuestionProgressMeta,
} from "@/lib/practice-engine";
import {
  COURSE_DIAGNOSTIC_MAP,
  type WeakRecommendation,
} from "@/lib/queries/tutorial-workbench-core";
import {
  getAllXingceCourseManifestsIR,
  getCourseManifestIR,
  getLessonIR,
} from "@/lib/tutorial-ir";

export interface PracticeExamTagMeta {
  tag: string;
  label: string;
  questionCount: number;
  years: number[];
}

export interface PracticeCourseMeta {
  courseKey: string;
  title: string;
  moduleName: string;
  questionCount: number;
  fiveOptionCount: number;
  hasVisualOptions: boolean;
  dueCount: number;
  scheduledCount: number;
  favoritesCount: number;
  chapters: Array<{ title: string; questionCount: number }>;
  examTags?: PracticeExamTagMeta[];
}

export interface PracticeHomeData {
  activePresetId: ExamPresetId;
  courses: PracticeCourseMeta[];
  totalQuestions: number;
  totalDue: number;
  totalScheduled: number;
  totalFavorites: number;
  totalWrongPool: number;
  errorTagCounts: Record<string, number>;
  weakTargets: WeakRecommendation[];
  recentRuns: LearningDrillRunRecord[];
  hasFenbiDb: boolean;
}

const EMPTY_LEDGER: PracticeLedgerSnapshot = {
  questions: [],
  recentRuns: [],
};

function readFenbiWeakTargets(): {
  hasFenbiDb: boolean;
  weakTargets: WeakRecommendation[];
  activePresetId: ExamPresetId;
} {
  try {
    return withReader((db) => {
      const bp = loadActiveBlueprint(db);
      const activePresetId = resolveExamPresetByName(bp.name).id;
      const topRoi = getTopRoi(db, 24);
      const seen = new Set<string>();
      const weakTargets: WeakRecommendation[] = [];
      for (const row of topRoi) {
        if (row.gap <= 0) continue;
        const target = resolveKeypointTutorialLink(row.path);
        if (!target || !target.pageId) continue;
        const key = `${target.courseKey}/${target.pageId}`;
        if (seen.has(key)) continue;
        seen.add(key);
        weakTargets.push({
          title: row.name,
          keypointPath: row.path,
          gapPt: Number((row.gap * 100).toFixed(1)),
          n: row.n,
          accuracyPct:
            row.rawAccuracy !== null
              ? Number((row.rawAccuracy * 100).toFixed(1))
              : null,
          courseKey: target.courseKey,
          courseTitle: target.courseTitle,
          lessonId: target.pageId,
          href: target.href,
        });
        if (weakTargets.length >= 6) break;
      }
      return { hasFenbiDb: true, weakTargets, activePresetId };
    });
  } catch {
    return {
      hasFenbiDb: false,
      weakTargets: [],
      activePresetId: resolveExamPresetByName(null).id,
    };
  }
}

/**
 * 加载 `/tutorials/practice` 首屏轻量汇总数据（绝不透传全站 1,425 道题目正文）。
 */
export function loadPracticeHomeData(): PracticeHomeData {
  const manifests = getAllXingceCourseManifestsIR();
  const { summaries, ledger } = withLearningReader(
    (db) => ({
      summaries: getAllCourseSummaries(db),
      ledger: getPracticeLedgerSnapshot(db),
    }),
    { summaries: {}, ledger: EMPTY_LEDGER },
  );
  const fenbi = readFenbiWeakTargets();

  const errorTagCounts: Record<string, number> = {};
  for (const tag of LEARNING_ERROR_TAGS) errorTagCounts[tag] = 0;

  let totalDue = 0;
  let totalScheduled = 0;
  let totalFavorites = 0;
  let totalWrongPool = 0;

  for (const q of ledger.questions) {
    if (q.isDue) totalDue += 1;
    else if (q.dueAt !== null) totalScheduled += 1;
    if (q.favorite) totalFavorites += 1;
    if (
      q.latestAttemptCorrect === false ||
      q.firstAttemptCorrect === false ||
      q.errorTags.length > 0 ||
      (q.dueAt !== null && q.streak === 0 && q.latestAttemptCorrect !== true)
    ) {
      totalWrongPool += 1;
    }
    for (const tag of q.errorTags) {
      errorTagCounts[tag] = (errorTagCounts[tag] ?? 0) + 1;
    }
  }

  const courses: PracticeCourseMeta[] = manifests.map((m) => {
    const chapMap = new Map<string, number>();
    for (const ls of m.lessons) {
      if (ls.questionCount <= 0) continue;
      const title = ls.chapterTitle ?? m.title;
      chapMap.set(title, (chapMap.get(title) ?? 0) + ls.questionCount);
    }
    const s = summaries[m.courseKey];
    const examTags: PracticeExamTagMeta[] = m.examTagCounts
      ? Object.entries(m.examTagCounts).map(([tag, info]) => ({
          tag,
          label: info.label,
          questionCount: info.questions,
          years: info.years,
        }))
      : [];
    return {
      courseKey: m.courseKey,
      title: m.title,
      moduleName: m.moduleName,
      questionCount: m.totals.practiceQuestions,
      fiveOptionCount: m.totals.fiveOptionQuestions,
      hasVisualOptions: m.capabilities.hasVisualOptions,
      dueCount: s?.dueReviews ?? 0,
      scheduledCount: s?.scheduledReviews ?? 0,
      favoritesCount: s?.favoritesCount ?? 0,
      chapters: [...chapMap.entries()].map(([title, questionCount]) => ({
        title,
        questionCount,
      })),
      ...(examTags.length > 0 ? { examTags } : {}),
    };
  });

  const totalQuestions = courses.reduce((sum, c) => sum + c.questionCount, 0);

  return {
    activePresetId: fenbi.activePresetId,
    courses,
    totalQuestions,
    totalDue,
    totalScheduled,
    totalFavorites,
    totalWrongPool,
    errorTagCounts,
    weakTargets: fenbi.weakTargets,
    recentRuns: ledger.recentRuns.slice(0, 15),
    hasFenbiDb: fenbi.hasFenbiDb,
  };
}

function readGapByPathMap(manifests: readonly CourseManifestIR[]): Map<string, number> {
  const allPaths = new Set<string>();
  for (const m of manifests) {
    const spec = COURSE_DIAGNOSTIC_MAP[m.courseKey];
    if (spec) allPaths.add(spec.primaryPath);
    for (const ls of m.lessons) {
      for (const kp of ls.keypoints) allPaths.add(kp);
    }
  }
  const gapMap = new Map<string, number>();
  if (allPaths.size === 0) return gapMap;
  try {
    withReader((db) => {
      const ctx = getTutorialContext(db, [...allPaths], "资料分析");
      for (const [kp, row] of Object.entries(ctx.byPath)) {
        if (typeof row.gap === "number" && Number.isFinite(row.gap)) {
          gapMap.set(kp, row.gap);
        }
      }
    });
  } catch {
    // 无 fenbi.db 时退化为 0 缺口，不阻断组卷
  }
  return gapMap;
}

function toProgressMeta(item: PracticeQuestionLedgerItem): QuestionProgressMeta {
  return {
    courseKey: item.courseKey,
    questionId: item.questionId,
    lessonId: item.lessonId,
    dueAt: item.dueAt,
    isDue: item.isDue,
    streak: item.streak,
    favorite: item.favorite,
    errorTags: item.errorTags,
    attemptCount: item.attemptCount,
    firstAttemptCorrect: item.firstAttemptCorrect,
    latestAttemptCorrect: item.latestAttemptCorrect,
    latestAttemptAt: item.latestAttemptAt,
  };
}

/**
 * 按需组卷汇编器：根据过滤条件只加载所需课节 IR 并与只读 learning.db / fenbi.db 合并。
 */
export function buildPracticeQueue(
  filter: PracticeQueueFilter,
): {
  items: PracticeQueueItem[];
  poolTotal: number;
  notes: Record<string, string>;
} {
  const targetManifests: CourseManifestIR[] =
    filter.courseKey === "all"
      ? getAllXingceCourseManifestsIR()
      : (() => {
          const single = getCourseManifestIR(filter.courseKey);
          return single ? [single] : [];
        })();

  if (targetManifests.length === 0) {
    return { items: [], poolTotal: 0, notes: {} };
  }

  const ledger = withLearningReader(
    (db) => getPracticeLedgerSnapshot(db),
    EMPTY_LEDGER,
  );
  const progressMap = new Map<string, QuestionProgressMeta>();
  const relevantLessonIds = new Set<string>();
  const coursesMissingLessonId = new Set<string>();

  for (const q of ledger.questions) {
    const key = `${q.courseKey}::${q.questionId}`;
    progressMap.set(key, toProgressMeta(q));
    if (filter.mode === "due") {
      if (filter.includeScheduled ? q.dueAt !== null : q.isDue) {
        if (q.lessonId) relevantLessonIds.add(`${q.courseKey}::${q.lessonId}`);
        else coursesMissingLessonId.add(q.courseKey);
      }
    } else if (filter.mode === "error-tag") {
      if (
        q.errorTags.length > 0 ||
        q.latestAttemptCorrect === false ||
        q.firstAttemptCorrect === false
      ) {
        if (q.lessonId) relevantLessonIds.add(`${q.courseKey}::${q.lessonId}`);
        else coursesMissingLessonId.add(q.courseKey);
      }
    } else if (filter.favoritesOnly && q.favorite) {
      if (q.lessonId) relevantLessonIds.add(`${q.courseKey}::${q.lessonId}`);
      else coursesMissingLessonId.add(q.courseKey);
    }
  }

  // 若模式只涉及少量历史错题/收藏题，可按课程-lessonId 定向读取；仅对缺 lessonId 的课程回退全扫
  const filterUsesRelevantLessons =
    filter.mode === "due" ||
    filter.mode === "error-tag" ||
    filter.favoritesOnly;
  const gapByPath =
    filter.mode === "weak"
      ? readGapByPathMap(targetManifests)
      : new Map<string, number>();

  const candidates: PracticeCandidate[] = [];
  const keypointMatches: PracticeCandidate[] = [];
  const examScope = filter.examScope ?? "all";
  const examTag = filter.examTag ?? null;
  const examYear =
    typeof filter.examYear === "number" && Number.isFinite(filter.examYear)
      ? filter.examYear
      : null;
  const targetKeypoint = filter.keypointPath?.trim() || null;

  for (const manifest of targetManifests) {
    if (examScope === "only") {
      if (examTag) {
        if (!manifest.examTagCounts?.[examTag]) continue;
      } else if (
        !manifest.examTagCounts ||
        Object.keys(manifest.examTagCounts).length === 0
      ) {
        continue;
      }
    }
    const courseSpec = COURSE_DIAGNOSTIC_MAP[manifest.courseKey];
    const courseFallbackGap = courseSpec
      ? (gapByPath.get(courseSpec.primaryPath) ?? 0)
      : 0;
    const courseNeedsFullScan =
      !filterUsesRelevantLessons || coursesMissingLessonId.has(manifest.courseKey);

    for (const lsMeta of manifest.lessons) {
      if (lsMeta.questionCount <= 0) continue;
      if (filter.chapterTitle && lsMeta.chapterTitle !== filter.chapterTitle) {
        continue;
      }
      if (
        filter.examScope === "only" &&
        filter.examTag &&
        lsMeta.examTag &&
        lsMeta.examTag !== filter.examTag
      ) {
        continue;
      }
      if (
        filter.examScope === "exclude" &&
        filter.examTag &&
        lsMeta.examTag === filter.examTag
      ) {
        continue;
      }
      if (
        !courseNeedsFullScan &&
        !relevantLessonIds.has(`${manifest.courseKey}::${lsMeta.lessonId}`)
      ) {
        continue;
      }

      const lesson = getLessonIR(manifest.courseKey, lsMeta.lessonId);
      if (!lesson) continue;

      let lessonMaxGap = courseFallbackGap;
      if (filter.mode === "weak") {
        for (const kp of lesson.keypoints) {
          const g = gapByPath.get(kp);
          if (g !== undefined && g > lessonMaxGap) lessonMaxGap = g;
        }
      }

      const signals = lesson.triggerCard?.signals ?? [];
      for (const q of lesson.practiceQuestions) {
        if (examScope === "only") {
          if (examTag) {
            if (q.examTag !== examTag) continue;
          } else if (!q.examTag) {
            continue;
          }
        }
        if (examScope === "exclude" && examTag && q.examTag === examTag) {
          continue;
        }
        if (examYear !== null && q.examYear !== examYear) {
          continue;
        }
        let qGap = lessonMaxGap;
        if (filter.mode === "weak") {
          for (const kp of q.keypoints) {
            const g = gapByPath.get(kp);
            if (g !== undefined && g > qGap) qGap = g;
          }
        }
        const candidate: PracticeCandidate = {
          question: q,
          lessonTitle: lesson.title,
          chapterTitle: lesson.chapterTitle,
          maxGapPt: qGap,
          triggerSignals: signals,
          progress: progressMap.get(`${manifest.courseKey}::${q.id}`) ?? null,
        };
        candidates.push(candidate);
        if (targetKeypoint) {
          const kps = q.keypoints.length > 0 ? q.keypoints : lesson.keypoints;
          const matched = kps.some(
            (kp) =>
              kp === targetKeypoint ||
              kp.startsWith(`${targetKeypoint} > `) ||
              targetKeypoint.startsWith(`${kp} > `) ||
              kp.startsWith(`${targetKeypoint}/`) ||
              targetKeypoint.startsWith(`${kp}/`),
          );
          if (matched) {
            keypointMatches.push(candidate);
          }
        }
      }
    }
  }

  const effectivePool =
    targetKeypoint && keypointMatches.length > 0 ? keypointMatches : candidates;
  const items = selectPracticeQueue(effectivePool, filter);
  const courseKeysInQueue = [...new Set(items.map((item) => item.question.courseKey))];
  const notes: Record<string, string> = {};
  if (courseKeysInQueue.length > 0) {
    withLearningReader((db) => {
      const queuedIds = new Set(items.map((item) => item.question.id));
      for (const ck of courseKeysInQueue) {
        for (const n of listUserNotesByCourse(db, ck)) {
          if (queuedIds.has(n.targetId) && n.noteText.trim()) {
            notes[n.targetId] = n.noteText;
          }
        }
      }
    }, undefined);
  }
  return {
    items,
    poolTotal: effectivePool.length,
    notes,
  };
}
