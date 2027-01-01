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
import {
  extractRevealedQuestion,
  listActiveQbankDefinitions,
  loadQbankSet,
  padSetNo,
  qbankCourseKey,
  stripQuestionSpoilers,
  type QbankMaterial,
  type QbankQuestion,
} from "@kg/qbank";
import { resolveKeypointTutorialLink } from "@kg/tutorial";
import type { CourseManifestIR, PracticeQuestionIR } from "@kg/tutorial/ir-types";
import { withReader } from "@/lib/db";
import {
  filterExamRelevantKeypoints,
  getNonExamCourseKeys,
} from "@/lib/exam-course-filter";
import { withLearningReader } from "@/lib/learning-db";
import {
  selectPracticeQueueWithMeta,
  type PracticeCandidate,
  type PracticeQueueFilter,
  type PracticeQueueItem,
  type QuestionProgressMeta,
} from "@/lib/practice-engine";
import { qbankQuestionToIR } from "@/lib/qbank-adapter";
import {
  COURSE_DIAGNOSTIC_MAP,
  type WeakRecommendation,
} from "@/lib/queries/tutorial-workbench-core";
import { readEffectiveExamPrefs } from "@/lib/queries/user-exam-prefs";
import {
  getAllXingceCourseManifestsIR,
  getCourseManifestIR,
  getLessonIR,
} from "@/lib/tutorial-ir";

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
}

export interface PracticeHomeData {
  activePresetId: ExamPresetId;
  activePresetName: string;
  activePresetShortLabel: string;
  nonExamCourseKeys: readonly string[];
  courses: PracticeCourseMeta[];
  totalQuestions: number;
  totalDue: number;
  totalScheduled: number;
  totalLeeches: number;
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

function readActivePresetInfo(): {
  id: ExamPresetId;
  name: string;
  shortLabel: string;
  nonExamCourseKeys: readonly string[];
} {
  const effective = readEffectiveExamPrefs();
  return {
    id: effective.preset.id,
    name: effective.preset.name,
    shortLabel: effective.preset.shortLabel,
    nonExamCourseKeys: getNonExamCourseKeys(effective.preset.id),
  };
}

function readFenbiWeakTargets(): {
  hasFenbiDb: boolean;
  weakTargets: WeakRecommendation[];
  activePresetId: ExamPresetId;
  activePresetName: string;
  activePresetShortLabel: string;
  nonExamCourseKeys: readonly string[];
} {
  const effective = readEffectiveExamPrefs();
  if (!effective.hasFenbiDb) {
    return {
      hasFenbiDb: false,
      weakTargets: [],
      activePresetId: effective.preset.id,
      activePresetName: effective.preset.name,
      activePresetShortLabel: effective.preset.shortLabel,
      nonExamCourseKeys: getNonExamCourseKeys(effective.preset.id),
    };
  }
  try {
    return withReader((db) => {
      const bp = loadActiveBlueprint(db);
      const preset =
        effective.source === "learning"
          ? effective.preset
          : resolveExamPresetByName(bp.name);
      const activePresetId = preset.id;
      const nonExamCourseKeys = getNonExamCourseKeys(activePresetId);
      const excluded = new Set(nonExamCourseKeys);
      const topRoi = filterExamRelevantKeypoints(
        getTopRoi(db, 30),
        nonExamCourseKeys,
      );
      const seen = new Set<string>();
      const weakTargets: WeakRecommendation[] = [];
      for (const row of topRoi) {
        if (row.gap <= 0) continue;
        const target = resolveKeypointTutorialLink(row.path);
        if (!target || !target.pageId) continue;
        if (excluded.has(target.courseKey)) continue;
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
      return {
        hasFenbiDb: true,
        weakTargets,
        activePresetId,
        activePresetName: preset.name,
        activePresetShortLabel: preset.shortLabel,
        nonExamCourseKeys,
      };
    });
  } catch {
    return {
      hasFenbiDb: false,
      weakTargets: [],
      activePresetId: effective.preset.id,
      activePresetName: effective.preset.name,
      activePresetShortLabel: effective.preset.shortLabel,
      nonExamCourseKeys: getNonExamCourseKeys(effective.preset.id),
    };
  }
}

/**
 * 加载 `/tutorials/practice` 首屏轻量汇总数据（绝不透传全站 1,425 道题目正文）。
 * B2 统一复习合流：totalDue / totalScheduled / totalWrongPool 纳入已交卷的 qbank:*（自动排除 in_progress 模考）。
 */
export function loadPracticeHomeData(): PracticeHomeData {
  const manifests = getAllXingceCourseManifestsIR();
  const { summaries, ledger } = withLearningReader(
    (db) => ({
      summaries: getAllCourseSummaries(db, { excludeCoursePrefixes: ["qbank:"] }),
      ledger: getPracticeLedgerSnapshot(db, {
        excludeCourseKeys: ["shenlun-method", "shenlun-fangfa"],
        excludeActiveQbankMocks: true,
      }),
    }),
    { summaries: {}, ledger: EMPTY_LEDGER },
  );
  const fenbi = readFenbiWeakTargets();

  const errorTagCounts: Record<string, number> = {};
  for (const tag of LEARNING_ERROR_TAGS) errorTagCounts[tag] = 0;

  let totalDue = 0;
  let totalScheduled = 0;
  let totalLeeches = 0;
  let totalFavorites = 0;
  let totalWrongPool = 0;

  for (const q of ledger.questions) {
    if (q.isDue) totalDue += 1;
    else if (q.dueAt !== null) totalScheduled += 1;
    if (q.leech) totalLeeches += 1;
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
    };
  });

  const totalQuestions = courses.reduce((sum, c) => sum + c.questionCount, 0);

  return {
    activePresetId: fenbi.activePresetId,
    activePresetName: fenbi.activePresetName,
    activePresetShortLabel: fenbi.activePresetShortLabel,
    nonExamCourseKeys: fenbi.nonExamCourseKeys,
    courses,
    totalQuestions,
    totalDue,
    totalScheduled,
    totalLeeches,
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
    lapses: item.lapses,
    leech: item.leech,
    fsrsStabilityDays: item.fsrsStabilityDays,
    favorite: item.favorite,
    errorTags: item.errorTags,
    attemptCount: item.attemptCount,
    firstAttemptCorrect: item.firstAttemptCorrect,
    latestAttemptCorrect: item.latestAttemptCorrect,
    latestAttemptAt: item.latestAttemptAt,
  };
}

function parseQbankSetNoFromLedger(item: PracticeQuestionLedgerItem): number | null {
  if (item.lessonId) {
    const m = /^set-(\d+)$/.exec(item.lessonId);
    if (m) {
      const n = Number(m[1]);
      if (Number.isInteger(n) && n > 0) return n;
    }
  }
  const m2 = /-s(\d+)-q\d+$/i.exec(item.questionId);
  if (m2) {
    const n = Number(m2[1]);
    if (Number.isInteger(n) && n > 0) return n;
  }
  return null;
}

function buildQbankPracticeQuestionIR(
  bankTitle: string,
  q: QbankQuestion,
  mat: QbankMaterial,
): PracticeQuestionIR {
  const pubQ = stripQuestionSpoilers(q);
  const revealed = extractRevealedQuestion(q, mat);
  const paragraphs: string[] = [];
  let materialTable = undefined as PracticeQuestionIR["stemTable"];
  for (const blk of mat.blocks) {
    if (blk.type === "paragraph") paragraphs.push(blk.text);
    else if (blk.type === "note") paragraphs.push(blk.text);
    else if (blk.type === "table" && !materialTable) materialTable = blk.table;
  }
  const hasMaterialText = paragraphs.length > 0 || Boolean(materialTable);
  const base = qbankQuestionToIR(pubQ, revealed, {
    materialGroup: hasMaterialText
      ? {
          id: mat.id,
          title: `${bankTitle} · 第 ${padSetNo(q.setNo)} 套 · ${mat.title}`,
          stem: paragraphs.join("\n\n"),
          ...(materialTable ? { stemTable: materialTable } : {}),
          questionIndex: q.questionNo,
          totalInGroup: mat.questions.length,
          targetSeconds: mat.questions.length * 75,
        }
      : undefined,
  });

  const analysisParagraphs: string[] = [...revealed.analysis];
  for (const note of revealed.peanutNotes) {
    analysisParagraphs.push(
      `【${note.title}】${note.body}${note.diagramText ? `\n${note.diagramText}` : ""}`,
    );
  }
  if (revealed.materialHints.length > 0) {
    analysisParagraphs.push(`材料定位：${revealed.materialHints.join("；")}`);
  }

  return {
    ...base,
    sourceLabel: `题库 · ${bankTitle} · 第 ${padSetNo(q.setNo)} 套 第 ${q.questionNo} 题`,
    methodHintTitle: revealed.questionType || revealed.category || null,
    analysis: analysisParagraphs.map((text) => [{ text }]),
  };
}

function loadQbankMergeCandidates(
  ledgerQuestions: readonly PracticeQuestionLedgerItem[],
  progressMap: ReadonlyMap<string, QuestionProgressMeta>,
  filter: PracticeQueueFilter,
  excludedCourses: ReadonlySet<string>,
): PracticeCandidate[] {
  const activeDefs = listActiveQbankDefinitions();
  if (activeDefs.length === 0) return [];
  const defByCourseKey = new Map(
    activeDefs.map((d) => [qbankCourseKey(d.bankKey), d]),
  );

  // 按 (bankKey, setNo) 分组只加载实际有待复习/错题的套卷 JSON
  const neededByBankSet = new Map<string, { bankKey: string; setNo: number; qIds: Set<string> }>();
  for (const q of ledgerQuestions) {
    if (!q.courseKey.startsWith("qbank:")) continue;
    const def = defByCourseKey.get(q.courseKey);
    if (!def) continue;

    // 若限定单科（如 ziliaofenxi / tuxing），仅合流同科题库；all / exam 排除非考区科目
    if (filter.courseKey === "all" || filter.courseKey === "exam") {
      if (excludedCourses.has(def.subject)) continue;
    } else if (
      filter.courseKey !== q.courseKey &&
      filter.courseKey !== def.subject
    ) {
      continue;
    }

    const matchMode =
      filter.mode === "due"
        ? filter.includeScheduled
          ? q.dueAt !== null
          : q.isDue
        : filter.mode === "error-tag"
          ? q.errorTags.length > 0 ||
            q.latestAttemptCorrect === false ||
            q.firstAttemptCorrect === false
          : false;
    if (!matchMode) continue;
    if (filter.favoritesOnly && !q.favorite) continue;

    const setNo = parseQbankSetNoFromLedger(q);
    if (!setNo) continue;
    const mapKey = `${def.bankKey}::${setNo}`;
    let entry = neededByBankSet.get(mapKey);
    if (!entry) {
      entry = { bankKey: def.bankKey, setNo, qIds: new Set<string>() };
      neededByBankSet.set(mapKey, entry);
    }
    entry.qIds.add(q.questionId);
  }

  const out: PracticeCandidate[] = [];
  for (const { bankKey, setNo, qIds } of neededByBankSet.values()) {
    const def = activeDefs.find((d) => d.bankKey === bankKey);
    if (!def) continue;
    const setData = loadQbankSet(bankKey, setNo);
    if (!setData) continue;
    const cKey = qbankCourseKey(bankKey);

    for (const mat of setData.materials) {
      for (const q of mat.questions) {
        if (!qIds.has(q.id)) continue;
        const progress = progressMap.get(`${cKey}::${q.id}`) ?? null;
        if (!progress) continue;
        out.push({
          question: buildQbankPracticeQuestionIR(def.title, q, mat),
          lessonTitle: `${def.title} · 第 ${padSetNo(setNo)} 套`,
          chapterTitle: q.category || def.subjectLabel,
          maxGapPt: 0,
          triggerSignals: [],
          progress,
        });
      }
    }
  }
  return out;
}

/**
 * 按需组卷汇编器：根据过滤条件只加载所需课节 IR 并与只读 learning.db / fenbi.db 合并。
 * B2 统一复习合流：mode=due / mode=error-tag 自动纳入已交卷的 qbank:* 到期/错题（严格过滤 in_progress 模考）。
 */
export function buildPracticeQueue(
  filter: PracticeQueueFilter,
): {
  items: PracticeQueueItem[];
  poolTotal: number;
  notes: Record<string, string>;
} {
  const effectiveExcludeCourseKeys =
    filter.excludeCourseKeys !== undefined
      ? filter.excludeCourseKeys
      : filter.courseKey === "exam"
        ? readActivePresetInfo().nonExamCourseKeys
        : [];
  const excludedSet = new Set(effectiveExcludeCourseKeys);
  const supportsQbankMerge =
    (filter.mode === "due" || filter.mode === "error-tag") &&
    !filter.chapterTitle;

  const targetManifests: CourseManifestIR[] =
    filter.courseKey === "all" || filter.courseKey === "exam"
      ? getAllXingceCourseManifestsIR().filter(
          (m) => !excludedSet.has(m.courseKey),
        )
      : filter.courseKey.startsWith("qbank:")
        ? []
        : (() => {
            const single = getCourseManifestIR(filter.courseKey);
            return single ? [single] : [];
          })();

  if (targetManifests.length === 0 && !supportsQbankMerge) {
    return { items: [], poolTotal: 0, notes: {} };
  }

  const ledger = withLearningReader(
    (db) =>
      getPracticeLedgerSnapshot(db, {
        excludeCourseKeys: ["shenlun-method", "shenlun-fangfa"],
        excludeCoursePrefixes: supportsQbankMerge ? [] : ["qbank:"],
        excludeActiveQbankMocks: true,
      }),
    EMPTY_LEDGER,
  );
  const progressMap = new Map<string, QuestionProgressMeta>();
  const relevantLessonIds = new Set<string>();
  const coursesMissingLessonId = new Set<string>();

  for (const q of ledger.questions) {
    const key = `${q.courseKey}::${q.questionId}`;
    progressMap.set(key, toProgressMeta(q));
    if (q.courseKey.startsWith("qbank:")) continue;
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
  const targetKeypoint = filter.keypointPath?.trim() || null;

  for (const manifest of targetManifests) {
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

  if (supportsQbankMerge && !targetKeypoint) {
    candidates.push(
      ...loadQbankMergeCandidates(
        ledger.questions,
        progressMap,
        filter,
        excludedSet,
      ),
    );
  }

  const effectivePool =
    targetKeypoint && keypointMatches.length > 0 ? keypointMatches : candidates;
  const { items, poolTotal } = selectPracticeQueueWithMeta(effectivePool, {
    ...filter,
    courseKey:
      supportsQbankMerge &&
      filter.courseKey !== "all" &&
      filter.courseKey !== "exam" &&
      !filter.courseKey.startsWith("qbank:")
        ? "all"
        : filter.courseKey,
    excludeCourseKeys: effectiveExcludeCourseKeys,
  });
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
    poolTotal,
    notes,
  };
}
