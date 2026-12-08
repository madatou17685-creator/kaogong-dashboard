import "server-only";

import type { DatabaseSync } from "node:sqlite";
import {
  getAllCourseSummaries,
  getDueReviewQueue,
  getShenlunOverviewSnapshot,
} from "@kg/db";
import { readShenlunBankManifest } from "@kg/tutorial/shenlun-bank-io";
import { withLearningReader } from "@/lib/learning-db";

export interface OverviewLearningSummary {
  hasData: boolean;
  tutorial: {
    masteredLessons: number;
    startedLessons: number;
    answeredQuestions: number;
    dueReviews: number;
    lastCourseKey: string | null;
    lastLessonId: string | null;
  };
  shenlun: {
    answeredQuestions: number;
    reviewedQuestions: number;
    pendingDiagnosis: number;
    totalAttempts: number;
  };
  suansuan: {
    totalRuns: number;
    last7dRuns: number;
    last7dQuestions: number;
    last7dCorrect: number;
    lastRunAt: number | null;
  };
}

const EMPTY_LEARNING_SUMMARY: OverviewLearningSummary = {
  hasData: false,
  tutorial: {
    masteredLessons: 0,
    startedLessons: 0,
    answeredQuestions: 0,
    dueReviews: 0,
    lastCourseKey: null,
    lastLessonId: null,
  },
  shenlun: {
    answeredQuestions: 0,
    reviewedQuestions: 0,
    pendingDiagnosis: 0,
    totalAttempts: 0,
  },
  suansuan: {
    totalRuns: 0,
    last7dRuns: 0,
    last7dQuestions: 0,
    last7dCorrect: 0,
    lastRunAt: null,
  },
};

function readSuansuanSummarySafe(
  db: DatabaseSync,
  nowMs: number,
): OverviewLearningSummary["suansuan"] {
  const exists = db
    .prepare(
      "SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name='suansuan_runs'",
    )
    .get() as { ok: number } | undefined;
  if (!exists) {
    return EMPTY_LEARNING_SUMMARY.suansuan;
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
  };
}

export function readOverviewLearningSummary(
  nowMs: number = Date.now(),
): OverviewLearningSummary {
  return withLearningReader((db) => {
    const excludeShenlun = ["shenlun-method", "shenlun-fangfa"];
    const courseSummaries = getAllCourseSummaries(db, {
      now: nowMs,
      excludeCourseKeys: excludeShenlun,
    });
    const dueQueue = getDueReviewQueue(db, {
      now: nowMs,
      excludeCourseKeys: excludeShenlun,
    });

    let masteredLessons = 0;
    let startedLessons = 0;
    let answeredQuestions = 0;
    let lastCourseKey: string | null = null;
    let lastLessonId: string | null = null;
    let latestVisitedAt = -1;

    for (const [courseKey, summary] of Object.entries(courseSummaries)) {
      masteredLessons += summary.masteredLessons;
      startedLessons += summary.methodsReadLessons + summary.masteredLessons;
      answeredQuestions += summary.answeredQuestions;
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

    const expectedItemCounts: Record<string, number> = {};
    try {
      const manifest = readShenlunBankManifest().data;
      if (manifest) {
        for (const q of manifest.questions) {
          expectedItemCounts[q.questionKey] =
            q.questionType === "综合写作"
              ? Math.max(5, q.criterionIds.length)
              : q.pointIds.length;
        }
      }
    } catch {
      // 题库未构建时回退空映射
    }

    const shenlunSnap = getShenlunOverviewSnapshot(db, { expectedItemCounts });
    const shenlunList = Object.values(shenlunSnap.questions);
    const shenlunAnswered = shenlunList.filter((q) => q.submittedCount > 0).length;
    const shenlunPending = shenlunList.filter(
      (q) => q.submittedCount > 0 && q.stage === "reviewing",
    ).length;
    const shenlunReviewed = Math.max(0, shenlunAnswered - shenlunPending);
    const shenlunTotalAttempts = shenlunList.reduce(
      (sum, q) => sum + q.submittedCount,
      0,
    );
    const suansuan = readSuansuanSummarySafe(db, nowMs);

    const hasData =
      startedLessons > 0 ||
      answeredQuestions > 0 ||
      dueQueue.length > 0 ||
      shenlunTotalAttempts > 0 ||
      suansuan.totalRuns > 0;

    return {
      hasData,
      tutorial: {
        masteredLessons,
        startedLessons,
        answeredQuestions,
        dueReviews: dueQueue.length,
        lastCourseKey,
        lastLessonId,
      },
      shenlun: {
        answeredQuestions: shenlunAnswered,
        reviewedQuestions: shenlunReviewed,
        pendingDiagnosis: shenlunPending,
        totalAttempts: shenlunTotalAttempts,
      },
      suansuan,
    };
  }, EMPTY_LEARNING_SUMMARY);
}
