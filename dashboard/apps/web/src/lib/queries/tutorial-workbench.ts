import "server-only";

import {
  getAllCourseSummaries,
  getCourseLearningSnapshot,
  getDueReviewQueue,
  getSuansuanStateJson,
  getSuansuanSummary,
  getTopRoi,
  getTutorialContext,
  loadActiveBlueprint,
  resolveExamPresetByName,
  type CourseLearningSummary,
  type DueReviewItem,
  type SuansuanSummary,
} from "@kg/db";
import {
  SUANSUAN_TYPE_LABELS,
  medianOfPositive,
  suansuanTutorialLinkForType,
  typeFromQuestionId,
  type SuansuanType,
} from "@kg/suansuan";
import { resolveKeypointTutorialLink } from "@kg/tutorial";
import { withReader } from "@/lib/db";
import { withLearningReader } from "@/lib/learning-db";
import {
  getAllXingceCourseManifestsIR,
  getCourseManifestIR,
  getLessonIR,
} from "@/lib/tutorial-ir";
import {
  COURSE_DIAGNOSTIC_MAP,
  XINGCE_NON_EXAM_COURSES_BY_PRESET,
  buildTodayPrescription,
  emptyCourseSnapshot,
  emptyCourseSummary,
  type ActiveExamPresetSummary,
  type CourseCardWorkbenchModel,
  type CourseSuansuanEcho,
  type CourseSuansuanSlowestType,
  type CourseWorkbenchData,
  type FenbiDiagnosticMetric,
  type LessonWorkbenchData,
  type WeakRecommendation,
  type WorkbenchHomeData,
} from "@/lib/queries/tutorial-workbench-core";

function readFenbiHomeFacts(): {
  hasFenbiDb: boolean;
  activePreset: ActiveExamPresetSummary;
  metricsByPath: Record<string, FenbiDiagnosticMetric>;
  activeWrongByModule: Record<string, number>;
  weakCandidates: WeakRecommendation[];
} {
  const specs = Object.values(COURSE_DIAGNOSTIC_MAP);
  const paths = [...new Set(specs.map((s) => s.primaryPath))];
  const modules = [...new Set(specs.map((s) => s.moduleName))];
  const defaultPreset = resolveExamPresetByName(null);
  const fallbackPreset: ActiveExamPresetSummary = {
    id: defaultPreset.id,
    name: defaultPreset.name,
    shortLabel: defaultPreset.shortLabel,
    nonExamCourseKeys: XINGCE_NON_EXAM_COURSES_BY_PRESET[defaultPreset.id],
  };

  try {
    return withReader((db) => {
      const bp = loadActiveBlueprint(db);
      const preset = resolveExamPresetByName(bp.name);
      const activePreset: ActiveExamPresetSummary = {
        id: preset.id,
        name: preset.name,
        shortLabel: preset.shortLabel,
        nonExamCourseKeys: XINGCE_NON_EXAM_COURSES_BY_PRESET[preset.id],
      };

      const ctx = getTutorialContext(db, paths);
      const metricsByPath: Record<string, FenbiDiagnosticMetric> = {};
      for (const spec of specs) {
        const hit = ctx.byPath[spec.primaryPath];
        if (!hit) continue;
        metricsByPath[spec.primaryPath] = {
          path: hit.path,
          label: spec.pathLabel,
          n: hit.n,
          correct: hit.correct,
          accuracyPct: hit.accuracy,
          targetPct: hit.target,
          gapPt: hit.gap,
        };
      }

      const activeWrongByModule: Record<string, number> = {};
      for (const mod of modules) activeWrongByModule[mod] = 0;
      const wrongRows = db
        .prepare(
          `SELECT module, COUNT(*) AS c FROM wrong_questions WHERE cleared_at IS NULL GROUP BY module`,
        )
        .all() as Array<{ module: string; c: number }>;
      for (const row of wrongRows) {
        activeWrongByModule[row.module] = row.c ?? 0;
      }

      const topRoi = getTopRoi(db, 20);
      const nonExamSet = new Set(activePreset.nonExamCourseKeys);
      const seenLessons = new Set<string>();
      const weakCandidates: WeakRecommendation[] = [];
      for (const row of topRoi) {
        if (row.gap <= 0) continue;
        const target = resolveKeypointTutorialLink(row.path);
        if (!target || !target.pageId || nonExamSet.has(target.courseKey)) continue;
        const dedupeKey = `${target.courseKey}/${target.pageId}`;
        if (seenLessons.has(dedupeKey)) continue;
        seenLessons.add(dedupeKey);
        weakCandidates.push({
          title: row.name,
          keypointPath: row.path,
          gapPt: Number((row.gap * 100).toFixed(1)),
          n: row.n,
          accuracyPct:
            row.rawAccuracy !== null ? Number((row.rawAccuracy * 100).toFixed(1)) : null,
          courseKey: target.courseKey,
          courseTitle: target.courseTitle,
          lessonId: target.pageId,
          href: target.href,
        });
      }

      return {
        hasFenbiDb: true,
        activePreset,
        metricsByPath,
        activeWrongByModule,
        weakCandidates,
      };
    });
  } catch {
    return {
      hasFenbiDb: false,
      activePreset: fallbackPreset,
      metricsByPath: {},
      activeWrongByModule: {},
      weakCandidates: [],
    };
  }
}

export function loadTutorialWorkbenchHomeData(): WorkbenchHomeData {
  const manifests = getAllXingceCourseManifestsIR();
  const fenbi = readFenbiHomeFacts();
  const excludeShenlun = ["shenlun-method", "shenlun-fangfa"];

  const { summaries, dueItems } = withLearningReader<{
    summaries: Record<string, CourseLearningSummary>;
    dueItems: DueReviewItem[];
  }>(
    (db) => ({
      summaries: getAllCourseSummaries(db, {
        excludeCourseKeys: excludeShenlun,
        excludeCoursePrefixes: ["qbank:"],
      }),
      dueItems: getDueReviewQueue(db, {
        excludeCourseKeys: excludeShenlun,
        excludeCoursePrefixes: ["qbank:"],
      }),
    }),
    { summaries: {}, dueItems: [] },
  );

  const courses: CourseCardWorkbenchModel[] = manifests.map((manifest) => {
    const spec = COURSE_DIAGNOSTIC_MAP[manifest.courseKey];
    const diagnostic = spec
      ? (fenbi.metricsByPath[spec.primaryPath] ?? null)
      : null;
    const moduleActiveWrong = spec
      ? (fenbi.activeWrongByModule[spec.moduleName] ?? null)
      : null;
    const learning =
      summaries[manifest.courseKey] ?? emptyCourseSummary(manifest.courseKey);

    // 起点分流：「开始第 1 讲」固定指向本课第 1 讲；续学指向 validLast；薄弱考点单独透出供用户按需直达
    const weakMatch =
      fenbi.weakCandidates.find((w) => w.courseKey === manifest.courseKey) ??
      null;
    const firstLessonId = manifest.lessons[0]?.lessonId ?? "";
    const firstLessonHref = firstLessonId
      ? `${manifest.basePath}/${firstLessonId}`
      : manifest.basePath;
    const validLast =
      learning.lastLessonId &&
      manifest.lessons.some((l) => l.lessonId === learning.lastLessonId)
        ? learning.lastLessonId
        : null;
    const recommendedLessonId = validLast ?? firstLessonId;
    const recommendedHref = recommendedLessonId
      ? `${manifest.basePath}/${recommendedLessonId}`
      : manifest.basePath;

    return {
      manifest,
      diagnostic,
      moduleActiveWrong,
      learning,
      recommendedLessonId,
      recommendedHref,
      firstLessonHref,
      weakTarget: weakMatch,
    };
  });

  // 按当前蓝图核心/跨省分组后再按报告缺口大小自然排序
  const nonExamSet = new Set(fenbi.activePreset.nonExamCourseKeys);
  const orderedCourses = [...courses].sort((a, b) => {
    const nonA = nonExamSet.has(a.manifest.courseKey) ? 1 : 0;
    const nonB = nonExamSet.has(b.manifest.courseKey) ? 1 : 0;
    if (nonA !== nonB) return nonA - nonB;
    const gapA = a.diagnostic?.gapPt ?? -1;
    const gapB = b.diagnostic?.gapPt ?? -1;
    if (gapB !== gapA) return gapB - gapA;
    return 0;
  });

  const prescription = buildTodayPrescription({
    dueItems,
    weakCandidates: fenbi.weakCandidates,
    courses: orderedCourses,
  });

  const totalMasteredLessons = orderedCourses.reduce(
    (sum, c) => sum + c.learning.masteredLessons,
    0,
  );
  const totalLessons = orderedCourses.reduce(
    (sum, c) => sum + c.manifest.totals.lessons,
    0,
  );
  const totalQuestions = orderedCourses.reduce(
    (sum, c) => sum + c.manifest.totals.practiceQuestions,
    0,
  );

  return {
    courses: orderedCourses,
    prescription,
    activePreset: fenbi.activePreset,
    hasFenbiDb: fenbi.hasFenbiDb,
    totalDueReviews: prescription.dueReviewCount,
    totalMasteredLessons,
    totalLessons,
    totalQuestions,
  };
}

function computeSlowestSuansuanType(
  rawStateJson: string | null,
): CourseSuansuanSlowestType | null {
  if (!rawStateJson) return null;
  try {
    const parsed = JSON.parse(rawStateJson) as {
      attempts?: Record<
        string,
        Array<{ correct?: boolean; elapsedMs?: number }>
      >;
    };
    const attemptsMap = parsed.attempts;
    if (!attemptsMap || typeof attemptsMap !== "object") return null;

    const buckets = new Map<
      SuansuanType,
      { total: number; correct: number; elapsed: number[] }
    >();
    for (const [qid, list] of Object.entries(attemptsMap)) {
      const t = typeFromQuestionId(qid);
      if (!t || !Array.isArray(list)) continue;
      const b = buckets.get(t) ?? { total: 0, correct: 0, elapsed: [] };
      for (const item of list) {
        b.total += 1;
        if (item.correct) b.correct += 1;
        if (typeof item.elapsedMs === "number" && item.elapsedMs > 0) {
          b.elapsed.push(item.elapsedMs);
        }
      }
      buckets.set(t, b);
    }

    let picked: CourseSuansuanSlowestType | null = null;
    for (const [type, b] of buckets.entries()) {
      if (b.total < 3) continue;
      const medianMs = medianOfPositive(b.elapsed) ?? 0;
      const accuracyPct = b.total > 0 ? (b.correct / b.total) * 100 : null;
      const tutorialLink = suansuanTutorialLinkForType(type);
      const candidate: CourseSuansuanSlowestType = {
        type,
        label: SUANSUAN_TYPE_LABELS[type],
        medianMs,
        accuracyPct,
        sampleCount: b.total,
        drillHref: `/suansuan/drill?mode=type&type=${type}&count=15`,
        tutorialHref: tutorialLink.href,
        tutorialLabel: tutorialLink.label,
      };
      if (!picked) {
        picked = candidate;
        continue;
      }
      // 正确率低于 80% 优先；否则取中位用时最慢题型
      const candWeak = (candidate.accuracyPct ?? 100) < 80;
      const pickWeak = (picked.accuracyPct ?? 100) < 80;
      if (candWeak !== pickWeak) {
        if (candWeak) picked = candidate;
      } else if (candWeak && pickWeak) {
        if ((candidate.accuracyPct ?? 100) < (picked.accuracyPct ?? 100)) {
          picked = candidate;
        }
      } else if (candidate.medianMs > picked.medianMs) {
        picked = candidate;
      }
    }
    return picked;
  } catch {
    return null;
  }
}

export function loadCourseWorkbenchData(
  courseKey: string,
): CourseWorkbenchData | null {
  const manifest = getCourseManifestIR(courseKey);
  if (!manifest) return null;

  const renderedAt = Date.now();
  const emptySuansuanSummary: SuansuanSummary = {
    totalRuns: 0,
    totalQuestions: 0,
    totalCorrect: 0,
    last7dRuns: 0,
    last7dQuestions: 0,
    last7dCorrect: 0,
    lastRunAt: null,
  };
  const { snapshot, dueCount, suansuanSummary, suansuanEcho } = withLearningReader<{
    snapshot: ReturnType<typeof emptyCourseSnapshot>;
    dueCount: number;
    suansuanSummary: SuansuanSummary | null;
    suansuanEcho: CourseSuansuanEcho | null;
  }>(
    (db) => {
      const snap = getCourseLearningSnapshot(db, courseKey);
      let suansuan: SuansuanSummary | null = null;
      let echo: CourseSuansuanEcho | null = null;
      if (courseKey === "ziliaofenxi") {
        suansuan = getSuansuanSummary(db, renderedAt);
        const stateRow = getSuansuanStateJson(db);
        // 兼容仅写入 suansuan_state JSON 而未落入 suansuan_runs 的历史会话
        if (suansuan.totalRuns === 0 && stateRow) {
          try {
            const parsed = JSON.parse(stateRow.valueJson) as {
              sessions?: Array<{
                answeredCount?: number;
                correctCount?: number;
                at?: number;
              }>;
            };
            const sessions = Array.isArray(parsed.sessions) ? parsed.sessions : [];
            const sinceMs = renderedAt - 7 * 24 * 60 * 60 * 1000;
            let totalQuestions = 0;
            let totalCorrect = 0;
            let last7dRuns = 0;
            let last7dQuestions = 0;
            let last7dCorrect = 0;
            let lastRunAt: number | null = null;
            for (const s of sessions) {
              const ans = Number(s.answeredCount ?? 0);
              const cor = Number(s.correctCount ?? 0);
              const at = Number(s.at ?? 0);
              totalQuestions += ans;
              totalCorrect += cor;
              if (at >= sinceMs) {
                last7dRuns += 1;
                last7dQuestions += ans;
                last7dCorrect += cor;
              }
              if (at > 0 && (lastRunAt === null || at > lastRunAt)) {
                lastRunAt = at;
              }
            }
            suansuan = {
              totalRuns: sessions.length,
              totalQuestions,
              totalCorrect,
              last7dRuns,
              last7dQuestions,
              last7dCorrect,
              lastRunAt,
            };
          } catch {
            // ignore malformed state JSON
          }
        }
        const since7d = renderedAt - 7 * 24 * 60 * 60 * 1000;
        let infiniteDrill7dRuns = 0;
        let infiniteDrill7dQuestions = 0;
        let infiniteDrill7dCorrect = 0;
        for (const run of snap.drillRuns) {
          if (run.at >= since7d) {
            infiniteDrill7dRuns += 1;
            infiniteDrill7dQuestions += run.size;
            infiniteDrill7dCorrect += run.correct;
          }
        }
        echo = {
          summary: suansuan,
          infiniteDrill7dRuns,
          infiniteDrill7dQuestions,
          infiniteDrill7dCorrect,
          slowestType: computeSlowestSuansuanType(stateRow?.valueJson ?? null),
        };
      }
      return {
        snapshot: snap,
        dueCount: getDueReviewQueue(db, { courseKey }).filter((i) => i.isDue).length,
        suansuanSummary: suansuan,
        suansuanEcho: echo,
      };
    },
    {
      snapshot: emptyCourseSnapshot(courseKey),
      dueCount: 0,
      suansuanSummary: courseKey === "ziliaofenxi" ? emptySuansuanSummary : null,
      suansuanEcho:
        courseKey === "ziliaofenxi"
          ? {
              summary: emptySuansuanSummary,
              infiniteDrill7dRuns: 0,
              infiniteDrill7dQuestions: 0,
              infiniteDrill7dCorrect: 0,
              slowestType: null,
            }
          : null,
    },
  );

  const spec = COURSE_DIAGNOSTIC_MAP[courseKey];
  const allPaths = [
    ...(spec ? [spec.primaryPath] : []),
    ...new Set(manifest.lessons.flatMap((l) => l.keypoints)),
  ];

  let hasFenbiDb = false;
  let diagnosticOverall: FenbiDiagnosticMetric | null = null;
  const diagnosticsByPath: Record<string, FenbiDiagnosticMetric> = {};

  if (allPaths.length > 0) {
    try {
      withReader((db) => {
        hasFenbiDb = true;
        const ctx = getTutorialContext(
          db,
          allPaths,
          spec?.moduleName ?? manifest.moduleName,
        );
        const primaryTargetRaw =
          (spec ? ctx.byPath[spec.primaryPath]?.target : null) ??
          ctx.overall?.target ??
          null;
        const fallbackTargetPct =
          primaryTargetRaw !== null && primaryTargetRaw > 0
            ? primaryTargetRaw
            : null;
        for (const [k, row] of Object.entries(ctx.byPath)) {
          const targetPct =
            row.target !== null && row.target > 0
              ? row.target
              : fallbackTargetPct;
          const gapPt =
            row.accuracy !== null && targetPct !== null
              ? Math.max(0, Number((targetPct - row.accuracy).toFixed(1)))
              : row.gap;
          diagnosticsByPath[k] = {
            path: row.path,
            label: row.name,
            n: row.n,
            correct: row.correct,
            accuracyPct: row.accuracy,
            targetPct,
            gapPt,
          };
        }
        if (spec && diagnosticsByPath[spec.primaryPath]) {
          diagnosticOverall = {
            ...diagnosticsByPath[spec.primaryPath]!,
            label: spec.pathLabel,
          };
        }
      });
    } catch {
      hasFenbiDb = false;
    }
  }

  return {
    manifest,
    snapshot,
    diagnosticOverall,
    diagnosticsByPath,
    dueCount,
    hasFenbiDb,
    renderedAt,
    suansuanSummary,
    suansuanEcho,
  };
}

export function loadLessonWorkbenchData(
  courseKey: string,
  lessonId: string,
): LessonWorkbenchData | null {
  const manifest = getCourseManifestIR(courseKey);
  const lesson = getLessonIR(courseKey, lessonId);
  if (!manifest || !lesson) return null;

  const idx = manifest.lessons.findIndex((l) => l.lessonId === lessonId);
  const prevMeta = idx > 0 ? manifest.lessons[idx - 1] : null;
  const nextMeta =
    idx >= 0 && idx < manifest.lessons.length - 1
      ? manifest.lessons[idx + 1]
      : null;

  const annotationTargetIds = [
    ...lesson.practiceQuestions.map((q) => q.id),
    ...lesson.practiceGroups
      .filter((g) => Boolean(g.materialGroupId))
      .map((g) => `mat:${g.materialGroupId}`),
    ...lesson.teachBlocks.map((b) => b.id),
  ];

  const snapshot = withLearningReader(
    (db) => getCourseLearningSnapshot(db, courseKey, { annotationTargetIds }),
    emptyCourseSnapshot(courseKey),
  );

  const spec = COURSE_DIAGNOSTIC_MAP[courseKey];
  const queryPaths = [
    ...(spec ? [spec.primaryPath] : []),
    ...lesson.keypoints,
  ];
  const lessonDiagnostics: FenbiDiagnosticMetric[] = [];
  let courseDiagnostic: FenbiDiagnosticMetric | null = null;

  if (queryPaths.length > 0) {
    try {
      withReader((db) => {
        const ctx = getTutorialContext(
          db,
          queryPaths,
          spec?.moduleName ?? manifest.moduleName,
        );
        const primaryTargetRaw =
          (spec ? ctx.byPath[spec.primaryPath]?.target : null) ??
          ctx.overall?.target ??
          null;
        const fallbackTargetPct =
          primaryTargetRaw !== null && primaryTargetRaw > 0
            ? primaryTargetRaw
            : null;
        if (spec && ctx.byPath[spec.primaryPath]) {
          const d = ctx.byPath[spec.primaryPath]!;
          const targetPct =
            d.target !== null && d.target > 0 ? d.target : fallbackTargetPct;
          courseDiagnostic = {
            path: d.path,
            label: spec.pathLabel,
            n: d.n,
            correct: d.correct,
            accuracyPct: d.accuracy,
            targetPct,
            gapPt:
              d.accuracy !== null && targetPct !== null
                ? Math.max(0, Number((targetPct - d.accuracy).toFixed(1)))
                : d.gap,
          };
        }
        for (const kp of lesson.keypoints) {
          const hit = ctx.byPath[kp];
          if (!hit) continue;
          const targetPct =
            hit.target !== null && hit.target > 0
              ? hit.target
              : fallbackTargetPct;
          lessonDiagnostics.push({
            path: hit.path,
            label: hit.name,
            n: hit.n,
            correct: hit.correct,
            accuracyPct: hit.accuracy,
            targetPct,
            gapPt:
              hit.accuracy !== null && targetPct !== null
                ? Math.max(0, Number((targetPct - hit.accuracy).toFixed(1)))
                : hit.gap,
          });
        }
      });
    } catch {
      // fenbi.db 不可用时不影响学习工作台打开
    }
  }

  return {
    manifest,
    lesson,
    prevLesson: prevMeta
      ? { lessonId: prevMeta.lessonId, title: prevMeta.title }
      : null,
    nextLesson: nextMeta
      ? { lessonId: nextMeta.lessonId, title: nextMeta.title }
      : null,
    snapshot,
    lessonDiagnostics,
    courseDiagnostic,
  };
}
