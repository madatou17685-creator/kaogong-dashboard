import "server-only";

import type { DatabaseSync } from "node:sqlite";
import {
  getAllCourseSummaries,
  getCourseLearningSnapshot,
  getDueReviewQueue,
  getQbankBankStats,
  getShenlunEssayStudioSnapshot,
  getShenlunOverviewSnapshot,
  listShenlunErrorArchive,
} from "@kg/db";
import {
  formatPeanutDelta,
  listActiveQbankDefinitions,
  loadQbankManifest,
  padSetNo,
} from "@kg/qbank";
import {
  SHENLUN_ARSENAL_CARDS,
  isShenlunArsenalCardSrsEligible,
} from "@kg/tutorial/shenlun-arsenal";
import { readShenlunBankManifest } from "@kg/tutorial/shenlun-bank-io";
import {
  SHENLUN_CURRICULUM_COURSE_KEY,
  SHENLUN_LESSONS,
  resolveCurriculumLessonStatus,
} from "@kg/tutorial/shenlun-curriculum";
import { withCachedLearningReader } from "@/lib/learning-db";
import {
  isArsenalCardDue,
  type ArsenalSrsEntry,
} from "@/lib/shenlun-arsenal-srs";
import { buildShenlunExpectedItemCounts } from "@/lib/shenlun2-types";

export interface QbankBankMiniSummary {
  bankKey: string;
  title: string;
  subjectLabel: string;
  totalQuestions: number;
  answeredQuestions: number;
  dueReviews: number;
  wrongCount: number;
  activeMockSetNo: number | null;
}

export interface OverviewLearningSummary {
  hasData: boolean;
  tutorial: {
    masteredLessons: number;
    startedLessons: number;
    answeredQuestions: number;
    dueReviews: number;
    wrongCount: number;
    lastCourseKey: string | null;
    lastLessonId: string | null;
  };
  shenlun: {
    answeredQuestions: number;
    reviewedQuestions: number;
    pendingDiagnosis: number;
    pendingRevision: number;
    totalAttempts: number;
    masteredLessons: number;
    totalLessons: number;
    arsenalSrsDue: number;
    arsenalReviewedCount: number;
    weakItemCount: number;
    daysSinceLastShenlun: number | null;
    weeklyRhythm: {
      smallSubmissions: number;
      essayOrOutline: number;
      revisions: number;
    };
  };
  suansuan: {
    totalRuns: number;
    last7dRuns: number;
    last7dQuestions: number;
    last7dCorrect: number;
    lastRunAt: number | null;
    wrongCount: number;
  };
  qbank: {
    activeBankCount: number;
    bankKey: string;
    title: string;
    totalQuestions: number;
    answeredQuestions: number;
    firstAttemptPct: number | null;
    dueReviews: number;
    wrongCount: number;
    completedMockSessions: number;
    latestDeltaLabel: string | null;
    latestDeltaTone: "positive" | "negative" | "neutral" | null;
    activeMockBankKey: string | null;
    activeMockSetNo: number | null;
    dueBankKey: string | null;
    nextSetNo: number;
    banks: QbankBankMiniSummary[];
  };
}

const EMPTY_LEARNING_SUMMARY: OverviewLearningSummary = {
  hasData: false,
  tutorial: {
    masteredLessons: 0,
    startedLessons: 0,
    answeredQuestions: 0,
    dueReviews: 0,
    wrongCount: 0,
    lastCourseKey: null,
    lastLessonId: null,
  },
  shenlun: {
    answeredQuestions: 0,
    reviewedQuestions: 0,
    pendingDiagnosis: 0,
    pendingRevision: 0,
    totalAttempts: 0,
    masteredLessons: 0,
    totalLessons: SHENLUN_LESSONS.length,
    arsenalSrsDue: 0,
    arsenalReviewedCount: 0,
    weakItemCount: 0,
    daysSinceLastShenlun: null,
    weeklyRhythm: {
      smallSubmissions: 0,
      essayOrOutline: 0,
      revisions: 0,
    },
  },
  suansuan: {
    totalRuns: 0,
    last7dRuns: 0,
    last7dQuestions: 0,
    last7dCorrect: 0,
    lastRunAt: null,
    wrongCount: 0,
  },
  qbank: {
    activeBankCount: 0,
    bankKey: "ziliaofenxi-600",
    title: "独立题库",
    totalQuestions: 0,
    answeredQuestions: 0,
    firstAttemptPct: null,
    dueReviews: 0,
    wrongCount: 0,
    completedMockSessions: 0,
    latestDeltaLabel: null,
    latestDeltaTone: null,
    activeMockBankKey: null,
    activeMockSetNo: null,
    dueBankKey: null,
    nextSetNo: 1,
    banks: [],
  },
};

function readSuansuanWrongCountSafe(db: DatabaseSync): number {
  const exists = db
    .prepare(
      "SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name='suansuan_state'",
    )
    .get() as { ok: number } | undefined;
  if (!exists) return 0;

  let wrongCount = 0;
  const rows = db
    .prepare(`SELECT value_json FROM suansuan_state`)
    .all() as Array<{ value_json: string }>;
  for (const row of rows) {
    try {
      const parsed: unknown = JSON.parse(row.value_json);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const wrong = (parsed as { wrong?: unknown }).wrong;
        if (wrong && typeof wrong === "object" && !Array.isArray(wrong)) {
          wrongCount += Object.keys(wrong as Record<string, unknown>).length;
        }
      }
    } catch {
      // 忽略损坏 JSON
    }
  }
  return wrongCount;
}

function readSuansuanSummarySafe(
  db: DatabaseSync,
  nowMs: number,
): OverviewLearningSummary["suansuan"] {
  const wrongCount = readSuansuanWrongCountSafe(db);
  const exists = db
    .prepare(
      "SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name='suansuan_runs'",
    )
    .get() as { ok: number } | undefined;
  if (!exists) {
    return { ...EMPTY_LEARNING_SUMMARY.suansuan, wrongCount };
  }

  const sinceMs = nowMs - 7 * 86_400_000;
  const row = db
    .prepare(
      `SELECT COUNT(*) AS totalRuns,
              COALESCE(SUM(CASE WHEN at >= ? THEN 1 ELSE 0 END), 0) AS last7dRuns,
              COALESCE(SUM(CASE WHEN at >= ? THEN answered_count ELSE 0 END), 0) AS last7dQuestions,
              COALESCE(SUM(CASE WHEN at >= ? THEN correct_count ELSE 0 END), 0) AS last7dCorrect,
              MAX(at) AS lastRunAt
         FROM suansuan_runs`,
    )
    .get(sinceMs, sinceMs, sinceMs) as
    | {
        totalRuns: number;
        last7dRuns: number;
        last7dQuestions: number;
        last7dCorrect: number;
        lastRunAt: number | null;
      }
    | undefined;

  return {
    totalRuns: Number(row?.totalRuns ?? 0),
    last7dRuns: Number(row?.last7dRuns ?? 0),
    last7dQuestions: Number(row?.last7dQuestions ?? 0),
    last7dCorrect: Number(row?.last7dCorrect ?? 0),
    lastRunAt: row?.lastRunAt ?? null,
    wrongCount,
  };
}

function readShenlunWeeklyActivitySafe(
  db: DatabaseSync,
  nowMs: number,
  essayKeySet: ReadonlySet<string>,
  rawOutlineDrafts: unknown,
): {
  smallSubmissions: number;
  essayOrOutline: number;
  revisions: number;
  lastActivityAt: number | null;
} {
  const sinceMs = nowMs - 7 * 86_400_000;
  let smallSubmissions = 0;
  let essayOrOutline = 0;
  let revisions = 0;
  let lastActivityAt: number | null = null;

  const hasAttempts = db
    .prepare(
      "SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name='shenlun_attempts'",
    )
    .get() as { ok: number } | undefined;

  if (hasAttempts) {
    const recentRows = db
      .prepare(
        `SELECT question_key, mode, COALESCE(submitted_at, updated_at) AS ts
         FROM shenlun_attempts
         WHERE mode != 'draft' AND COALESCE(submitted_at, updated_at) >= ?`,
      )
      .all(sinceMs) as Array<{
      question_key: string;
      mode: string;
      ts: number;
    }>;
    for (const r of recentRows) {
      if (r.mode === "revision") {
        revisions += 1;
      }
      if (essayKeySet.has(r.question_key)) {
        essayOrOutline += 1;
      } else {
        smallSubmissions += 1;
      }
    }

    const latestRow = db
      .prepare(
        `SELECT MAX(COALESCE(submitted_at, updated_at)) AS lastTs
         FROM shenlun_attempts
         WHERE mode != 'draft'`,
      )
      .get() as { lastTs: number | null } | undefined;
    if (typeof latestRow?.lastTs === "number" && latestRow.lastTs > 0) {
      lastActivityAt = latestRow.lastTs;
    }
  }

  const hasDrills = db
    .prepare(
      "SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name='shenlun_micro_drills'",
    )
    .get() as { ok: number } | undefined;
  if (hasDrills) {
    const latestDrill = db
      .prepare(`SELECT MAX(created_at) AS lastTs FROM shenlun_micro_drills`)
      .get() as { lastTs: number | null } | undefined;
    if (
      typeof latestDrill?.lastTs === "number" &&
      latestDrill.lastTs > (lastActivityAt ?? 0)
    ) {
      lastActivityAt = latestDrill.lastTs;
    }
  }

  if (
    rawOutlineDrafts &&
    typeof rawOutlineDrafts === "object" &&
    !Array.isArray(rawOutlineDrafts)
  ) {
    for (const val of Object.values(
      rawOutlineDrafts as Record<string, { updatedAt?: unknown }>,
    )) {
      if (typeof val?.updatedAt === "number") {
        if (val.updatedAt >= sinceMs) {
          essayOrOutline += 1;
        }
        if (val.updatedAt > (lastActivityAt ?? 0)) {
          lastActivityAt = val.updatedAt;
        }
      }
    }
  }

  return { smallSubmissions, essayOrOutline, revisions, lastActivityAt };
}

export function readOverviewLearningSummary(
  nowMs: number = Date.now(),
): OverviewLearningSummary {
  const cacheBucket = Math.floor(nowMs / 60_000);
  return withCachedLearningReader(
    `overview:learning-summary:${cacheBucket}`,
    (db) => {
    const excludeShenlun = ["shenlun-method", "shenlun-fangfa"];
    const courseSummaries = getAllCourseSummaries(db, {
      now: nowMs,
      excludeCourseKeys: excludeShenlun,
      excludeCoursePrefixes: ["qbank:"],
    });
    const dueQueue = getDueReviewQueue(db, {
      now: nowMs,
      excludeCourseKeys: excludeShenlun,
      excludeCoursePrefixes: ["qbank:"],
    });

    let masteredLessons = 0;
    let startedLessons = 0;
    let answeredQuestions = 0;
    let tutorialWrongCount = 0;
    let lastCourseKey: string | null = null;
    let lastLessonId: string | null = null;
    let latestVisitedAt = -1;

    for (const [courseKey, summary] of Object.entries(courseSummaries)) {
      masteredLessons += summary.masteredLessons;
      startedLessons += summary.methodsReadLessons + summary.masteredLessons;
      answeredQuestions += summary.answeredQuestions;
      tutorialWrongCount += Math.max(
        0,
        summary.answeredQuestions - summary.latestCorrect,
      );
      if (
        summary.lastLessonId &&
        summary.lastVisitedAt !== null &&
        summary.lastVisitedAt > latestVisitedAt
      ) {
        latestVisitedAt = summary.lastVisitedAt;
        lastCourseKey = courseKey;
        lastLessonId = summary.lastLessonId;
      }
    }

    let expectedItemCounts: Record<string, number> = {};
    const essayKeySet = new Set<string>();
    try {
      const manifest = readShenlunBankManifest().data;
      if (manifest) {
        expectedItemCounts = buildShenlunExpectedItemCounts(manifest);
        for (const q of manifest.questions) {
          if (q.questionType === "综合写作") {
            essayKeySet.add(q.questionKey);
          }
        }
      }
    } catch {
      // 题库未构建时回退空映射
    }

    const shenlunSnap = getShenlunOverviewSnapshot(db, { expectedItemCounts });
    const shenlunList = Object.values(shenlunSnap.questions);
    const shenlunAnswered = shenlunList.filter(
      (q) => q.submittedCount > 0,
    ).length;
    const shenlunPending = shenlunList.filter(
      (q) => q.submittedCount > 0 && q.stage === "reviewing",
    ).length;
    const shenlunPendingRevision = shenlunList.filter(
      (q) => q.submittedCount > 0 && q.stage === "needs-revision",
    ).length;
    const shenlunReviewed = Math.max(0, shenlunAnswered - shenlunPending);
    const shenlunTotalAttempts = shenlunList.reduce(
      (sum, q) => sum + q.submittedCount,
      0,
    );

    // 申论 23 讲掌握进度
    const shenlunCourseState = getCourseLearningSnapshot(
      db,
      SHENLUN_CURRICULUM_COURSE_KEY,
    );
    let shenlunMasteredLessons = 0;
    for (const lesson of SHENLUN_LESSONS) {
      if (
        resolveCurriculumLessonStatus(shenlunCourseState.lessons, lesson.slug) ===
        "mastered"
      ) {
        shenlunMasteredLessons += 1;
      }
    }

    // 申论薄弱漏点 & 高 ROI 素材 SRS 到期卡数
    const errorArchive = listShenlunErrorArchive(db);
    const essaySnap = getShenlunEssayStudioSnapshot(db);
    const rawSrs = shenlunSnap.prefs.arsenal_srs;
    const srsMap: Record<string, ArsenalSrsEntry> =
      rawSrs && typeof rawSrs === "object" && !Array.isArray(rawSrs)
        ? (rawSrs as Record<string, ArsenalSrsEntry>)
        : {};
    const starredSet = new Set(
      Array.isArray(shenlunSnap.prefs.arsenal_stars)
        ? shenlunSnap.prefs.arsenal_stars.filter(
            (x): x is string => typeof x === "string",
          )
        : [],
    );
    const masteredSet = new Set(
      Array.isArray(shenlunSnap.prefs.arsenal_mastered)
        ? shenlunSnap.prefs.arsenal_mastered.filter(
            (x): x is string => typeof x === "string",
          )
        : [],
    );
    const highRoiIds: string[] = [
      ...errorArchive.slice(0, 40).map((e) => `mistake-${e.questionKey}-${e.itemId}`),
      ...essaySnap.starredAnnotations.slice(0, 30).map((a) => `anno-${a.id}`),
      ...essaySnap.assets.map((a) => `personal-${a.id}`),
      ...SHENLUN_ARSENAL_CARDS.filter((c) =>
        isShenlunArsenalCardSrsEligible(c, starredSet),
      ).map((c) => c.id),
    ];
    const arsenalSrsDue = highRoiIds.filter((id) =>
      isArsenalCardDue(id, srsMap, masteredSet, nowMs),
    ).length;
    const arsenalReviewedCount =
      Object.keys(srsMap).length + masteredSet.size;

    const weekly = readShenlunWeeklyActivitySafe(
      db,
      nowMs,
      essayKeySet,
      shenlunSnap.prefs.drills_essay_outlines,
    );
    const daysSinceLastShenlun =
      weekly.lastActivityAt !== null
        ? Math.max(0, Math.floor((nowMs - weekly.lastActivityAt) / 86_400_000))
        : null;

    const suansuan = readSuansuanSummarySafe(db, nowMs);

    const activeBanks = listActiveQbankDefinitions();
    let totalQuestions = 0;
    let totalAnswered = 0;
    let totalFirstSamples = 0;
    let totalFirstCorrect = 0;
    let totalDueReviews = 0;
    let totalWrongCount = 0;
    let totalCompletedMockSessions = 0;
    let activeMockBankKey: string | null = null;
    let activeMockSetNo: number | null = null;
    let dueBankKey: string | null = null;
    let maxDueCount = 0;
    let latestMockAt = -1;
    let latestDeltaLabel: string | null = null;
    let latestDeltaTone: "positive" | "negative" | "neutral" | null = null;
    let nextSetNo = 1;
    let primaryBankKey = activeBanks[0]?.bankKey ?? "ziliaofenxi-600";
    const banks: QbankBankMiniSummary[] = [];

    // 复用 getDueReviewQueue（内置 in_progress 模考防剧透过滤）统计每个题库的真实可复习到期数
    const safeQbankDueByBank = new Map<string, number>();
    const allSafeDue = getDueReviewQueue(db, { now: nowMs });
    for (const item of allSafeDue) {
      if (!item.courseKey.startsWith("qbank:")) continue;
      const bKey = item.courseKey.slice("qbank:".length);
      safeQbankDueByBank.set(bKey, (safeQbankDueByBank.get(bKey) ?? 0) + 1);
    }

    for (const def of activeBanks) {
      const qbManifest = loadQbankManifest(def.bankKey);
      const qbStats = getQbankBankStats(db, def.bankKey, nowMs);
      const safeDue = safeQbankDueByBank.get(def.bankKey) ?? 0;
      let bankActiveMockSetNo: number | null = null;

      totalQuestions += qbManifest?.readyQuestionCount ?? 0;
      totalAnswered += qbStats.totalAnswered;
      totalFirstSamples += qbStats.firstAttemptSamples;
      totalFirstCorrect += qbStats.firstAttemptCorrect;
      totalDueReviews += safeDue;
      totalWrongCount += qbStats.wrongCount;
      totalCompletedMockSessions += qbStats.completedMockSessions;

      if (safeDue > maxDueCount) {
        maxDueCount = safeDue;
        dueBankKey = def.bankKey;
      }

      if (qbManifest) {
        const readySets = qbManifest.sets.filter((s) => s.status === "ready");
        for (const s of readySets) {
          const st = qbStats.bySet[s.setNo];
          if (st?.activeMockSession) {
            if (bankActiveMockSetNo === null) bankActiveMockSetNo = s.setNo;
            if (activeMockSetNo === null) {
              activeMockBankKey = def.bankKey;
              activeMockSetNo = s.setNo;
            }
          }
          if (
            st &&
            st.latestMockCorrect !== null &&
            st.latestMockAt !== null &&
            st.latestMockAt > latestMockAt
          ) {
            latestMockAt = st.latestMockAt;
            if (s.benchmark) {
              const d = formatPeanutDelta(
                st.latestMockCorrect,
                s.benchmark.peanutAvgCorrect,
              );
              latestDeltaLabel = `第 ${padSetNo(s.setNo)} 套 ${d.label}`;
              latestDeltaTone = d.tone;
            } else {
              latestDeltaLabel = `${def.subjectLabel}第 ${padSetNo(s.setNo)} 套 ${st.latestMockCorrect}/${s.questionCount}`;
              latestDeltaTone = "neutral";
            }
          }
        }
        if (def.bankKey === primaryBankKey) {
          const unfinished = readySets.find((s) => {
            const st = qbStats.bySet[s.setNo];
            return !st || st.answeredQuestions < s.questionCount;
          });
          nextSetNo = activeMockSetNo ?? unfinished?.setNo ?? 1;
        }
      }

      banks.push({
        bankKey: def.bankKey,
        title: def.title,
        subjectLabel: def.subjectLabel,
        totalQuestions: qbManifest?.readyQuestionCount ?? 0,
        answeredQuestions: qbStats.totalAnswered,
        dueReviews: safeDue,
        wrongCount: qbStats.wrongCount,
        activeMockSetNo: bankActiveMockSetNo,
      });
    }

    if (activeMockBankKey) {
      primaryBankKey = activeMockBankKey;
    }

    const qbFirstAttemptPct =
      totalFirstSamples > 0
        ? Math.round((totalFirstCorrect / totalFirstSamples) * 100)
        : null;

    const qbank: OverviewLearningSummary["qbank"] = {
      activeBankCount: activeBanks.length,
      bankKey: primaryBankKey,
      title: activeBanks.length > 1 ? `独立题库（${activeBanks.length} 套）` : (activeBanks[0]?.title ?? "独立题库"),
      totalQuestions,
      answeredQuestions: totalAnswered,
      firstAttemptPct: qbFirstAttemptPct,
      dueReviews: totalDueReviews,
      wrongCount: totalWrongCount,
      completedMockSessions: totalCompletedMockSessions,
      latestDeltaLabel,
      latestDeltaTone,
      activeMockBankKey,
      activeMockSetNo,
      dueBankKey,
      nextSetNo,
      banks,
    };

    const hasData =
      startedLessons > 0 ||
      answeredQuestions > 0 ||
      dueQueue.length > 0 ||
      shenlunTotalAttempts > 0 ||
      shenlunMasteredLessons > 0 ||
      suansuan.totalRuns > 0 ||
      suansuan.wrongCount > 0 ||
      qbank.answeredQuestions > 0 ||
      qbank.completedMockSessions > 0;

    return {
      hasData,
      tutorial: {
        masteredLessons,
        startedLessons,
        answeredQuestions,
        dueReviews: dueQueue.length,
        wrongCount: tutorialWrongCount,
        lastCourseKey,
        lastLessonId,
      },
      shenlun: {
        answeredQuestions: shenlunAnswered,
        reviewedQuestions: shenlunReviewed,
        pendingDiagnosis: shenlunPending,
        pendingRevision: shenlunPendingRevision,
        totalAttempts: shenlunTotalAttempts,
        masteredLessons: shenlunMasteredLessons,
        totalLessons: SHENLUN_LESSONS.length,
        arsenalSrsDue,
        arsenalReviewedCount,
        weakItemCount: errorArchive.length,
        daysSinceLastShenlun,
        weeklyRhythm: {
          smallSubmissions: weekly.smallSubmissions,
          essayOrOutline: weekly.essayOrOutline,
          revisions: weekly.revisions,
        },
      },
      suansuan,
      qbank,
    };
  }, EMPTY_LEARNING_SUMMARY);
}
