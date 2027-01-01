import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { openLearningReadonly, openLearningWriter } from "./learning-db.ts";
import { LEARNING_SCHEMA_VERSION } from "./learning-schema.ts";
import {
  clearInteractiveBlockStates,
  exportAllLearningData,
  getAllCourseSummaries,
  getCourseLearningSnapshot,
  getDueReviewQueue,
  getNotebookSnapshot,
  getPracticeLedgerSnapshot,
  getSuansuanStateJson,
  getSuansuanSummary,
  getUserExamPrefs,
  importAllLearningData,
  importLegacyLocalStorage,
  listMigratedStorageKeys,
  recordDrillRun,
  recordLessonVisit,
  recordQuestionAttempt,
  recordRecognitionAttempt,
  recordSuansuanRun,
  redoQuestions,
  saveInteractiveBlockState,
  saveQuestionDraft,
  saveSuansuanStateJson,
  saveUserAnnotation,
  saveUserNote,
  setLessonStatus,
  setQuestionErrorTags,
  setQuestionErrorTagsWithSchedule,
  toggleLessonBookmark,
  toggleQuestionFavorite,
  upsertUserExamPrefs,
} from "./learning-repo.ts";
import {
  createQbankSession,
  submitQbankMockSession,
} from "./qbank-repo.ts";
import {
  getShenlunEssayStudioSnapshot,
  getShenlunOverviewSnapshot,
  getShenlunSmallStudioSnapshot,
  recordShenlunMicroDrill,
  saveShenlunEssayWork,
  saveShenlunSmallWork,
  setShenlunPref,
  startShenlunPaperSession,
  submitShenlunAttempt,
  upsertShenlunAiFeedback,
  upsertShenlunAnnotation,
  upsertShenlunEssayAsset,
  upsertShenlunReview,
} from "./shenlun-repo.ts";

function withTempDb(fn: (dbFile: string) => void): void {
  const dir = mkdtempSync(path.join(tmpdir(), "kg-learning-test-"));
  const file = path.join(dir, "learning.db");
  try {
    fn(file);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("learning-db: readonly 在库不存在时返回 null，写入后可读", () => {
  withTempDb((file) => {
    assert.equal(openLearningReadonly(file), null);
    const writer = openLearningWriter(file);
    recordLessonVisit(writer, {
      courseKey: "ziliaofenxi",
      lessonId: "ziliaofenxi-c7-p1",
      at: 1_700_000_000_000,
    });
    writer.close();

    const reader = openLearningReadonly(file);
    assert.ok(reader);
    const snap = getCourseLearningSnapshot(reader, "ziliaofenxi");
    assert.equal(snap.lastLessonId, "ziliaofenxi-c7-p1");
    assert.equal(snap.lastVisitedAt, 1_700_000_000_000);
    reader.close();
  });
});

test("learning-repo: 作答、错题次日到期、首答对不入队、FSRS 连对递增毕业与重做保留历史", () => {
  withTempDb((file) => {
    const db = openLearningWriter(file);
    const t0 = 1_700_000_000_000;
    const DAY = 24 * 60 * 60 * 1000;

    saveQuestionDraft(db, {
      courseKey: "yanyu",
      questionId: "yanyu-c1-p1-q01",
      lessonId: "yanyu-c1-p1",
      choice: "A",
      excludedKeys: ["B"],
      at: t0,
    });

    const r1 = recordQuestionAttempt(db, {
      courseKey: "yanyu",
      questionId: "yanyu-c1-p1-q01",
      lessonId: "yanyu-c1-p1",
      choice: "A",
      correct: false,
      durationMs: 25_000,
      at: t0 + 1000,
    });
    assert.equal(r1.rating, "again");
    assert.equal(r1.streak, 0);
    assert.equal(r1.lapses, 1);
    assert.equal(r1.dueAt, t0 + 1000 + DAY);

    // 错题立即进排期但尚未到期（+1 天）
    const scheduled = getDueReviewQueue(db, {
      now: t0 + 2000,
      includeScheduled: true,
    });
    assert.equal(scheduled.length, 1);
    assert.equal(scheduled[0]?.isDue, false);

    // 次日到期
    const due1 = getDueReviewQueue(db, { now: t0 + 2000 + DAY });
    assert.equal(due1.length, 1);
    assert.equal(due1[0]?.isDue, true);

    // 按期连对 4 次，FSRS 间隔与记忆稳定度严格递增并毕业出队
    const r2 = recordQuestionAttempt(db, {
      courseKey: "yanyu",
      questionId: "yanyu-c1-p1-q01",
      source: "practice",
      choice: "D",
      correct: true,
      durationMs: 42_000,
      at: r1.dueAt!,
    });
    assert.equal(r2.streak, 1);
    assert.ok(r2.dueAt !== null && (r2.intervalDays ?? 0) >= 2);

    const r3 = recordQuestionAttempt(db, {
      courseKey: "yanyu",
      questionId: "yanyu-c1-p1-q01",
      source: "practice",
      choice: "D",
      correct: true,
      durationMs: 42_000,
      at: r2.dueAt!,
    });
    assert.equal(r3.streak, 2);
    assert.ok(r3.dueAt !== null && (r3.intervalDays ?? 0) > (r2.intervalDays ?? 0));
    assert.ok((r3.stabilityDays ?? 0) > (r2.stabilityDays ?? 0));

    const r4 = recordQuestionAttempt(db, {
      courseKey: "yanyu",
      questionId: "yanyu-c1-p1-q01",
      source: "practice",
      choice: "D",
      correct: true,
      durationMs: 42_000,
      at: r3.dueAt!,
    });
    assert.equal(r4.streak, 3);
    assert.ok(r4.dueAt !== null && (r4.intervalDays ?? 0) > (r3.intervalDays ?? 0));
    assert.ok((r4.stabilityDays ?? 0) > (r3.stabilityDays ?? 0));

    const r5 = recordQuestionAttempt(db, {
      courseKey: "yanyu",
      questionId: "yanyu-c1-p1-q01",
      source: "practice",
      choice: "D",
      correct: true,
      durationMs: 42_000,
      at: r4.dueAt!,
    });
    assert.equal(r5.streak, 4);
    assert.equal(r5.graduated, true);
    assert.equal(r5.dueAt, null);

    // 首答做对不入队列
    const rFresh = recordQuestionAttempt(db, {
      courseKey: "yanyu",
      questionId: "yanyu-c1-p1-q02",
      lessonId: "yanyu-c1-p1",
      choice: "B",
      correct: true,
      durationMs: 30_000,
      at: t0 + 1000,
    });
    assert.equal(rFresh.streak, 0);
    assert.equal(rFresh.dueAt, null);

    // 重做清空当前作答，但保留首答正确率、历史尝试与排期
    redoQuestions(db, {
      courseKey: "yanyu",
      questionIds: ["yanyu-c1-p1-q01"],
    });
    const snap = getCourseLearningSnapshot(db, "yanyu");
    const q = snap.questions["yanyu-c1-p1-q01"];
    assert.equal(q?.currentChoice, null);
    assert.equal(q?.attemptCount, 5);
    assert.equal(q?.firstAttemptCorrect, false);
    assert.equal(q?.latestAttemptCorrect, true);

    db.close();
  });
});

test("learning-repo: 课节状态、笔记、收藏、书签、批注与训练记录", () => {
  withTempDb((file) => {
    const db = openLearningWriter(file);
    setLessonStatus(db, {
      courseKey: "dingyi",
      lessonId: "dingyi-c1-p1",
      status: "methods_read",
      at: 1000,
    });
    // 不允许降级回退
    setLessonStatus(db, {
      courseKey: "dingyi",
      lessonId: "dingyi-c1-p1",
      status: "unstarted",
      at: 2000,
    });
    setLessonStatus(db, {
      courseKey: "dingyi",
      lessonId: "dingyi-c1-p1",
      status: "mastered",
      at: 3000,
    });
    assert.equal(toggleLessonBookmark(db, { courseKey: "dingyi", lessonId: "dingyi-c1-p1" }), true);
    assert.equal(toggleQuestionFavorite(db, { courseKey: "dingyi", questionId: "dingyi-q1" }), true);
    assert.deepEqual(
      setQuestionErrorTags(db, {
        courseKey: "dingyi",
        questionId: "dingyi-q1",
        tags: ["审题", "无效标签", "审题", "计算"],
      }),
      ["审题", "计算"],
    );
    saveUserNote(db, {
      courseKey: "dingyi",
      targetId: "dingyi-q1",
      lessonId: "dingyi-c1-p1",
      text: "注意主体与客体对应",
    });
    saveUserAnnotation(db, {
      courseKey: "dingyi",
      targetId: "dingyi-q1",
      strokesJson: JSON.stringify([{ points: [[0.1, 0.1], [0.2, 0.2]] }]),
      aspect: 1.5,
    });
    recordDrillRun(db, {
      id: "run-1",
      courseKey: "dingyi",
      kind: "recognize",
      chapter: null,
      size: 10,
      correct: 8,
      durationMs: 42_000,
      at: 4000,
    });

    const summaries = getAllCourseSummaries(db);
    assert.equal(summaries.dingyi?.masteredLessons, 1);
    assert.equal(summaries.dingyi?.bookmarksCount, 1);
    assert.equal(summaries.dingyi?.favoritesCount, 1);
    assert.equal(summaries.dingyi?.notesCount, 1);

    const exported = exportAllLearningData(db);
    assert.equal(exported.schemaVersion, 3);
    db.close();
  });
});

test("learning-repo: 旧 localStorage 数据幂等无损迁移", () => {
  withTempDb((file) => {
    const db = openLearningWriter(file);
    const legacyPayload = {
      schemaVersion: 3,
      lastPageId: "shuliang-c2-p1",
      lastVisitedAt: 1_700_000_010_000,
      pages: {
        "shuliang-c2-p1": { readAt: 1_700_000_010_000, percent: 100 },
      },
      answers: {
        "shuliang-c2-p1-q01": {
          choice: "B",
          correct: true,
          at: 1_700_000_020_000,
        },
      },
      attempts: {
        "shuliang-c2-p1-q01": [
          {
            choice: "A",
            correct: false,
            at: 1_700_000_015_000,
            attempt: 1,
            durationMs: 31_000,
          },
          {
            choice: "B",
            correct: true,
            at: 1_700_000_020_000,
            attempt: 2,
            durationMs: 12_000,
          },
        ],
      },
      bookmarks: ["shuliang-c2-p1"],
      favorites: ["shuliang-c2-p1-q01"],
      notes: {
        "shuliang-c2-p1-q01": { text: "先找差值", updatedAt: 1_700_000_025_000 },
      },
      errorTags: {
        "shuliang-c2-p1-q01": { tags: ["审题"], updatedAt: 1_700_000_016_000 },
      },
    };

    const first = importLegacyLocalStorage(db, [
      {
        storageKey: "kg:tutorial:v1:shuliang",
        rawJson: JSON.stringify(legacyPayload),
      },
      {
        storageKey: "kg:tutorial:v1:shuliang:ui",
        rawJson: JSON.stringify({ fontScale: 1.1 }),
      },
    ]);
    assert.deepEqual(first.migratedKeys, ["kg:tutorial:v1:shuliang"]);
    assert.deepEqual(first.skippedKeys, ["kg:tutorial:v1:shuliang:ui"]);
    assert.ok(first.importedItems >= 4);

    // 重复导入必须幂等跳过
    const second = importLegacyLocalStorage(db, [
      {
        storageKey: "kg:tutorial:v1:shuliang",
        rawJson: JSON.stringify(legacyPayload),
      },
    ]);
    assert.deepEqual(second.migratedKeys, []);
    assert.deepEqual(second.skippedKeys, ["kg:tutorial:v1:shuliang"]);
    assert.deepEqual(listMigratedStorageKeys(db), ["kg:tutorial:v1:shuliang"]);

    const snap = getCourseLearningSnapshot(db, "shuliang");
    assert.equal(snap.lastLessonId, "shuliang-c2-p1");
    assert.equal(snap.questions["shuliang-c2-p1-q01"]?.attemptCount, 2);
    assert.equal(snap.questions["shuliang-c2-p1-q01"]?.firstAttemptCorrect, false);
    assert.equal(snap.questions["shuliang-c2-p1-q01"]?.latestAttemptCorrect, true);
    // 5 秒内当场重做答对不推进 streak，仍需次日间隔复测
    assert.equal(snap.questions["shuliang-c2-p1-q01"]?.streak, 0);
    assert.equal(snap.notes["shuliang-c2-p1-q01"]?.noteText, "先找差值");

    db.close();
  });
});

test("learning-repo: getPracticeLedgerSnapshot 与 getNotebookSnapshot 跨课聚合", () => {
  withTempDb((file) => {
    const db = openLearningWriter(file);
    const t0 = 1_700_000_000_000;
    const DAY = 24 * 60 * 60 * 1000;

    // 题目 1：做错后立即到期 + 贴错因 + 收藏 + 笔记
    recordQuestionAttempt(db, {
      courseKey: "dingyi",
      questionId: "dingyi-c1-p1-q01",
      lessonId: "dingyi-c1-p1",
      choice: "B",
      correct: false,
      at: t0,
    });
    setQuestionErrorTags(db, {
      courseKey: "dingyi",
      questionId: "dingyi-c1-p1-q01",
      tags: ["审题"],
      at: t0 + 100,
    });
    toggleQuestionFavorite(db, {
      courseKey: "dingyi",
      questionId: "dingyi-c1-p1-q01",
      lessonId: "dingyi-c1-p1",
    });
    saveUserNote(db, {
      courseKey: "dingyi",
      targetId: "dingyi-c1-p1-q01",
      lessonId: "dingyi-c1-p1",
      text: "主客体限定看第一句",
      at: t0 + 200,
    });

    // 题目 2：首次答错，次日复习答对后排期推进到 > +2 天
    recordQuestionAttempt(db, {
      courseKey: "shuliang",
      questionId: "shuliang-c2-p1-q01",
      lessonId: "shuliang-c2-p1",
      choice: "C",
      correct: false,
      at: t0,
    });
    recordQuestionAttempt(db, {
      courseKey: "shuliang",
      questionId: "shuliang-c2-p1-q01",
      lessonId: "shuliang-c2-p1",
      source: "practice",
      choice: "A",
      correct: true,
      at: t0 + DAY,
    });

    // 题目 3：一次做对且无错因（不进错题档案）
    recordQuestionAttempt(db, {
      courseKey: "yanyu",
      questionId: "yanyu-c1-p1-q01",
      lessonId: "yanyu-c1-p1",
      choice: "D",
      correct: true,
      at: t0 + 2000,
    });

    toggleLessonBookmark(db, { courseKey: "yanyu", lessonId: "yanyu-c1-p1" });
    recordDrillRun(db, {
      id: "pr-1",
      courseKey: "dingyi",
      kind: "recognize",
      chapter: null,
      size: 6,
      correct: 5,
      durationMs: 38_000,
      at: t0 + 3000,
    });

    const ledger = getPracticeLedgerSnapshot(db, t0 + 5000);
    assert.equal(ledger.questions.length, 3);
    assert.equal(ledger.recentRuns.length, 1);
    assert.equal(ledger.recentRuns[0]?.id, "pr-1");

    const notebook = getNotebookSnapshot(db, t0 + DAY + 5000);
    assert.equal(notebook.wrongQuestions.length, 2);
    // 到期题应排在已排期题之前
    assert.equal(notebook.wrongQuestions[0]?.questionId, "dingyi-c1-p1-q01");
    assert.equal(notebook.wrongQuestions[0]?.isDue, true);
    assert.equal(notebook.wrongQuestions[1]?.questionId, "shuliang-c2-p1-q01");
    assert.equal(notebook.wrongQuestions[1]?.isDue, false);
    assert.ok((notebook.wrongQuestions[1]?.dueAt ?? 0) > t0 + 2 * DAY);
    assert.equal(notebook.favorites.length, 1);
    assert.equal(notebook.notes.length, 1);
    assert.equal(notebook.bookmarks.length, 1);

    db.close();
  });
});

test("learning-repo: suansuan_runs 写入汇总与 JSON v2 备份导出/恢复往返", () => {
  withTempDb((fileA) => {
    const dbA = openLearningWriter(fileA);
    const now = 1_750_000_000_000;

    setLessonStatus(dbA, {
      courseKey: "yanyu",
      lessonId: "yanyu-c1-p1",
      status: "mastered",
      readPercent: 100,
      at: now - 1000,
    });
    recordQuestionAttempt(dbA, {
      courseKey: "yanyu",
      questionId: "yanyu-c1-p1-q01",
      lessonId: "yanyu-c1-p1",
      choice: "B",
      correct: false,
      at: now - 500,
    });
    saveUserNote(dbA, {
      courseKey: "yanyu",
      targetId: "yanyu-c1-p1-q01",
      lessonId: "yanyu-c1-p1",
      text: "因果倒置排除",
      at: now - 400,
    });
    recordSuansuanRun(dbA, {
      id: "ss-test-1",
      mode: "infinite",
      practiceMode: "practice",
      label: "资料高频无限练 · 截位直除",
      itemCount: 10,
      answeredCount: 10,
      correctCount: 9,
      activeMs: 95_000,
      at: now - 1000,
    });

    const summaryA = getSuansuanSummary(dbA, now);
    assert.equal(summaryA.totalRuns, 1);
    assert.equal(summaryA.last7dRuns, 1);
    assert.equal(summaryA.last7dQuestions, 10);
    assert.equal(summaryA.last7dCorrect, 9);

    const exported = exportAllLearningData(dbA);
    dbA.close();

    withTempDb((fileB) => {
      const dbB = openLearningWriter(fileB);
      const res = importAllLearningData(dbB, exported);
      assert.equal(res.imported.lessonProgress, 1);
      assert.equal(res.imported.questionStates, 1);
      assert.equal(res.imported.questionAttempts, 1);
      assert.equal(res.imported.userNotes, 1);
      assert.equal(res.imported.suansuanRuns, 1);

      // 重复导入不重复追加 question_attempts
      const res2 = importAllLearningData(dbB, exported);
      assert.equal(res2.imported.questionAttempts, 0);

      const snapB = getCourseLearningSnapshot(dbB, "yanyu");
      assert.equal(snapB.notes["yanyu-c1-p1-q01"]?.noteText, "因果倒置排除");
      const summaryB = getSuansuanSummary(dbB, now);
      assert.equal(summaryB.totalRuns, 1);
      assert.equal(summaryB.totalCorrect, 9);
      dbB.close();
    });
  });
});

test("learning-repo: JSON v3 完整导出/恢复含申论 9 表（不触发 CASCADE 误删）与 suansuan_state", () => {
  withTempDb((fileA) => {
    const dbA = openLearningWriter(fileA);
    const now = 1_760_000_000_000;

    saveSuansuanStateJson(
      dbA,
      JSON.stringify({ schemaVersion: 1, sessions: [{ id: "s1" }] }),
      now,
    );
    const session = startShenlunPaperSession(dbA, {
      paperId: "jiangsu-a-2025",
      province: "jiangsu-a",
      examMode: true,
      durationLimitSec: 9000,
    });
    const att = submitShenlunAttempt(dbA, {
      questionKey: "jiangsu-a-2025/q1",
      paperId: "jiangsu-a-2025",
      paperSessionId: session.id,
      mode: "initial",
      inputMedium: "keyboard",
      answerText: "一稿作答正文",
      charCount: 6,
      gridCells: 6,
      elapsedSec: 120,
    });
    upsertShenlunReview(dbA, {
      attemptId: att.id,
      questionKey: "jiangsu-a-2025/q1",
      itemKind: "point",
      itemId: "p1",
      status: "missed",
      errorCauses: ["material-miss"],
      note: "漏掉第二段数据",
    });
    upsertShenlunAnnotation(dbA, {
      questionKey: "jiangsu-a-2025/q1",
      paperId: "jiangsu-a-2025",
      materialId: "m1",
      paragraphId: "m1-p1",
      startOffset: 0,
      endOffset: 4,
      quote: "关键做法",
      tag: "measure",
      starred: true,
    });
    setShenlunPref(dbA, "province", "jiangsu-a");
    saveShenlunEssayWork(dbA, {
      questionKey: "jiangsu-a-2025/q4",
      drillJson: JSON.stringify({ ok: true }),
      templateId: "t1",
      genre: "议论文",
      slotsJson: JSON.stringify({ title: "题" }),
    });
    upsertShenlunEssayAsset(dbA, {
      kind: "saved_template",
      title: "母版A",
      theme: "治理",
      payloadJson: "{}",
    });
    saveShenlunSmallWork(dbA, {
      questionKey: "jiangsu-a-2025/q1",
      auditJson: JSON.stringify({ done: true }),
    });
    recordShenlunMicroDrill(dbA, {
      skillKind: "trap-hunt",
      totalCount: 5,
      correctCount: 5,
      payloadJson: "{}",
    });

    const exported = exportAllLearningData(dbA);
    assert.equal(exported.schemaVersion, 3);
    dbA.close();

    withTempDb((fileB) => {
      const dbB = openLearningWriter(fileB);
      const res1 = importAllLearningData(dbB, exported);
      assert.equal(res1.imported.suansuanState, 1);
      assert.equal(res1.imported.shenlunAttempts, 1);
      assert.equal(res1.imported.shenlunReviews, 1);
      assert.equal(res1.imported.shenlunAnnotations, 1);
      assert.equal(res1.imported.shenlunPaperSessions, 1);
      assert.equal(res1.imported.shenlunPrefs, 1);
      assert.equal(res1.imported.shenlunEssayWork, 1);
      assert.equal(res1.imported.shenlunEssayAssets, 1);
      assert.equal(res1.imported.shenlunSmallWork, 1);
      assert.equal(res1.imported.shenlunMicroDrills, 1);

      // 二次重复导入不得因 CASCADE 抹掉 shenlun_reviews
      const res2 = importAllLearningData(dbB, exported);
      assert.equal(res2.imported.shenlunAttempts, 1);
      assert.equal(res2.imported.shenlunReviews, 1);

      const ov = getShenlunOverviewSnapshot(dbB);
      assert.equal(ov.questions["jiangsu-a-2025/q1"]?.weakItemCount, 1);
      assert.equal(ov.starredAnnotationsCount, 1);
      assert.equal(ov.prefs.province, "jiangsu-a");
      assert.equal(getShenlunEssayStudioSnapshot(dbB).assets.length, 1);
      assert.equal(getShenlunSmallStudioSnapshot(dbB).microDrills.length, 1);
      assert.ok(getSuansuanStateJson(dbB)?.valueJson.includes("s1"));

      // 兼容旧版 schemaVersion: 2 备份导入
      const legacyV2Res = importAllLearningData(dbB, {
        schemaVersion: 2,
        courseMeta: [],
        lessonProgress: [],
        questionStates: [],
        questionAttempts: [],
        userNotes: [],
        userAnnotations: [],
        drillRuns: [],
        suansuanRuns: [],
      });
      assert.equal(legacyV2Res.imported.shenlunAttempts, 0);
      dbB.close();
    });
  });
});

test("learning-repo: getCourseLearningSnapshot 支持按 annotationTargetIds 过滤且空数组返回空批注", () => {
  withTempDb((file) => {
    const db = openLearningWriter(file);
    const nonEmptyStrokes = JSON.stringify([
      { points: [[0.1, 0.1], [0.2, 0.2]], color: "#bd3c2f", width: 0.004 },
    ]);
    saveUserAnnotation(db, {
      courseKey: "shuliang",
      targetId: "q1",
      strokesJson: nonEmptyStrokes,
      aspect: 1.5,
      at: 1000,
    });
    saveUserAnnotation(db, {
      courseKey: "shuliang",
      targetId: "q2",
      strokesJson: nonEmptyStrokes,
      aspect: 1.5,
      at: 1001,
    });

    const filtered = getCourseLearningSnapshot(db, "shuliang", {
      annotationTargetIds: ["q1", "q1"],
    });
    assert.deepEqual(Object.keys(filtered.annotations), ["q1"]);

    const empty = getCourseLearningSnapshot(db, "shuliang", {
      annotationTargetIds: [],
    });
    assert.deepEqual(empty.annotations, {});

    const all = getCourseLearningSnapshot(db, "shuliang");
    assert.deepEqual(Object.keys(all.annotations).sort(), ["q1", "q2"]);
    db.close();
  });
});

test("learning-repo: interactive_block_states 隔离存储且不污染 question_states 与复习队列", () => {
  withTempDb((file) => {
    const db = openLearningWriter(file);
    saveInteractiveBlockState(db, {
      courseKey: "xingshi",
      blockId: "xingshi-c2-p2-sort01",
      lessonId: "xingshi-c2-p2",
      choice: '[["i1","forward"]]',
      correct: false,
      at: 1000,
    });

    const snap = getCourseLearningSnapshot(db, "xingshi");
    assert.equal(snap.interactiveBlocks["xingshi-c2-p2-sort01"]?.correct, false);
    assert.deepEqual(snap.questions, {});
    assert.deepEqual(getDueReviewQueue(db, { now: 1000 + 86_400_000 }), []);

    const summary = getAllCourseSummaries(db, {
      now: 1000 + 86_400_000,
      excludeCourseKeys: ["shenlun-method", "shenlun-fangfa"],
    });
    assert.equal(summary.xingshi?.dueReviews ?? 0, 0);
    assert.equal(summary.xingshi?.answeredQuestions ?? 0, 0);

    clearInteractiveBlockStates(db, {
      courseKey: "xingshi",
      blockIds: ["xingshi-c2-p2-sort01"],
    });
    const snapAfter = getCourseLearningSnapshot(db, "xingshi");
    assert.deepEqual(snapAfter.interactiveBlocks, {});

    // 题型秒判：判错入复习队列但不污染 current_choice
    const t0 = 1_700_000_000_000;
    const rec = recordRecognitionAttempt(db, {
      courseKey: "shuliang",
      questionId: "shuliang-c1-p1-q01",
      lessonId: "shuliang-c1-p1",
      choice: "sl-eq",
      correct: false,
      durationMs: 4200,
      at: t0,
    });
    assert.equal(rec.streak, 0);
    assert.equal(rec.dueAt, t0 + 86_400_000);
    const snapShuliang = getCourseLearningSnapshot(db, "shuliang");
    assert.equal(snapShuliang.questions["shuliang-c1-p1-q01"]?.currentChoice, null);
    assert.equal(snapShuliang.questions["shuliang-c1-p1-q01"]?.dueAt, t0 + 86_400_000);
    assert.equal(snapShuliang.questions["shuliang-c1-p1-q01"]?.attemptCount, 1);

    db.close();
  });
});

test("learning-repo: importAllLearningData 不得把 mastered 课程状态降级为 methods_read 或 unstarted", () => {
  withTempDb((file) => {
    const db = openLearningWriter(file);
    setLessonStatus(db, {
      courseKey: "yanyu",
      lessonId: "yanyu-c1-p1",
      status: "mastered",
      readPercent: 100,
      at: 2000,
    });
    importAllLearningData(db, {
      schemaVersion: 3,
      courseMeta: [],
      lessonProgress: [
        {
          course_key: "yanyu",
          lesson_id: "yanyu-c1-p1",
          status: "unstarted",
          read_percent: 20,
          bookmarked: 0,
          last_visited_at: 1000,
          methods_read_at: null,
          mastered_at: null,
        },
      ],
      questionStates: [],
      questionAttempts: [],
      userNotes: [],
      userAnnotations: [],
      drillRuns: [],
      suansuanRuns: [],
    });
    const snap = getCourseLearningSnapshot(db, "yanyu");
    assert.equal(snap.lessons["yanyu-c1-p1"]?.status, "mastered");
    assert.equal(snap.lessons["yanyu-c1-p1"]?.readPercent, 100);
    db.close();
  });
});

test("learning-repo: saveUserAnnotation 拒绝非法 JSON 或非数组 strokesJson", () => {
  withTempDb((file) => {
    const db = openLearningWriter(file);
    assert.throws(
      () =>
        saveUserAnnotation(db, {
          courseKey: "shuliang",
          targetId: "q-bad-json",
          strokesJson: "{not-json",
        }),
      /strokesJson/,
    );
    assert.throws(
      () =>
        saveUserAnnotation(db, {
          courseKey: "shuliang",
          targetId: "q-not-array",
          strokesJson: '{"a":1}',
        }),
      /strokesJson/,
    );
    db.close();
  });
});

test("learning-repo: setLessonStatus 默认防降级，allowDowngrade=true 时可撤销掌握并清零 masteredAt", () => {
  withTempDb((file) => {
    const db = openLearningWriter(file);
    setLessonStatus(db, {
      courseKey: "shenlun-method",
      lessonId: "c01-audit-and-line-predict",
      status: "mastered",
      readPercent: 100,
      at: 10_000,
    });

    // 默认调用不可降级
    setLessonStatus(db, {
      courseKey: "shenlun-method",
      lessonId: "c01-audit-and-line-predict",
      status: "methods_read",
      readPercent: 60,
      at: 11_000,
    });
    let snap = getCourseLearningSnapshot(db, "shenlun-method");
    assert.equal(snap.lessons["c01-audit-and-line-predict"]?.status, "mastered");
    assert.equal(snap.lessons["c01-audit-and-line-predict"]?.masteredAt, 10_000);

    // 显式 allowDowngrade=true 可撤销掌握
    setLessonStatus(db, {
      courseKey: "shenlun-method",
      lessonId: "c01-audit-and-line-predict",
      status: "methods_read",
      readPercent: 75,
      allowDowngrade: true,
      at: 12_000,
    });
    snap = getCourseLearningSnapshot(db, "shenlun-method");
    assert.equal(snap.lessons["c01-audit-and-line-predict"]?.status, "methods_read");
    assert.equal(snap.lessons["c01-audit-and-line-predict"]?.readPercent, 75);
    assert.equal(snap.lessons["c01-audit-and-line-predict"]?.masteredAt, null);
    assert.equal(snap.lessons["c01-audit-and-line-predict"]?.methodsReadAt, 10_000);

    db.close();
  });
});

test("learning-repo: FSRS 完整时钟演进（T+0 错题 → 4 次按期答对递增稳定度并毕业，及中途答错重置）", () => {
  withTempDb((file) => {
    const db = openLearningWriter(file);
    const DAY = 24 * 60 * 60 * 1000;
    const t0 = 1_800_000_000_000;

    // T+0：首次答错 → streak=0, lapses=1, dueAt=T0+1d
    const r0 = recordQuestionAttempt(db, {
      courseKey: "ziliaofenxi",
      questionId: "zlx-srs-q1",
      lessonId: "zlx-c3-p1",
      choice: "B",
      correct: false,
      at: t0,
    });
    assert.equal(r0.streak, 0);
    assert.equal(r0.lapses, 1);
    assert.equal(r0.dueAt, t0 + DAY);
    assert.equal(
      getDueReviewQueue(db, { courseKey: "ziliaofenxi", now: t0 + 1000 }).length,
      0,
    );
    const qDay0 = getDueReviewQueue(db, {
      courseKey: "ziliaofenxi",
      now: t0 + 1000,
      includeScheduled: true,
    });
    assert.equal(qDay0.length, 1);
    assert.equal(qDay0[0]?.isDue, false);

    // 4 轮按期 Good 复习：每次间隔与稳定度严格增长，第 4 次毕业出队
    let prev = r0;
    let prevInterval = 0;
    let prevStability = r0.stabilityDays ?? 0;
    for (let step = 1; step <= 4; step++) {
      const dueTs = prev.dueAt!;
      assert.equal(
        getDueReviewQueue(db, { courseKey: "ziliaofenxi", now: dueTs - 1 }).length,
        0,
      );
      assert.equal(
        getDueReviewQueue(db, { courseKey: "ziliaofenxi", now: dueTs })[0]?.isDue,
        true,
      );
      const next = recordQuestionAttempt(db, {
        courseKey: "ziliaofenxi",
        questionId: "zlx-srs-q1",
        lessonId: "zlx-c3-p1",
        source: "practice",
        choice: "A",
        correct: true,
        durationMs: 70_000,
        at: dueTs,
      });
      assert.equal(next.streak, step);
      assert.ok((next.stabilityDays ?? 0) > prevStability);
      prevStability = next.stabilityDays ?? 0;
      if (step < 4) {
        assert.ok(next.dueAt !== null);
        assert.ok((next.intervalDays ?? 0) > prevInterval);
        prevInterval = next.intervalDays ?? 0;
      } else {
        assert.equal(next.graduated, true);
        assert.equal(next.dueAt, null);
        assert.equal(
          getDueReviewQueue(db, {
            courseKey: "ziliaofenxi",
            now: dueTs + 100 * DAY,
          }).length,
          0,
        );
      }
      prev = next;
    }

    // 复发检验：在第 2 轮复习时答错，重置 streak=0、lapses+1 且 dueAt=T+1d
    const relapse0 = recordQuestionAttempt(db, {
      courseKey: "ziliaofenxi",
      questionId: "zlx-srs-q2",
      lessonId: "zlx-c3-p1",
      choice: "C",
      correct: false,
      at: t0,
    });
    const relapse1 = recordQuestionAttempt(db, {
      courseKey: "ziliaofenxi",
      questionId: "zlx-srs-q2",
      lessonId: "zlx-c3-p1",
      choice: "A",
      correct: true,
      durationMs: 70_000,
      at: relapse0.dueAt!,
    });
    const relapseAt = relapse1.dueAt!;
    const relapse = recordQuestionAttempt(db, {
      courseKey: "ziliaofenxi",
      questionId: "zlx-srs-q2",
      lessonId: "zlx-c3-p1",
      choice: "D",
      correct: false,
      at: relapseAt,
    });
    assert.equal(relapse.streak, 0);
    assert.equal(relapse.lapses, 2);
    assert.equal(relapse.dueAt, relapseAt + DAY);

    db.close();
  });
});

test("learning-repo: Schema v9 → v10 自动无损迁移、旧库只读兼容与存量排期平滑接管", () => {
  withTempDb((file) => {
    const DAY = 24 * 60 * 60 * 1000;
    const t0 = 1_780_000_000_000;

    // 构造不含 fsrs_state_json / lapses / leech 的真实 v9 表结构与存量数据
    const v9 = new DatabaseSync(file);
    v9.exec(`
      CREATE TABLE schema_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      INSERT INTO schema_meta (key, value) VALUES ('schema_version', '9');
      CREATE TABLE course_meta (course_key TEXT PRIMARY KEY, last_lesson_id TEXT, last_visited_at INTEGER);
      CREATE TABLE lesson_progress (
        course_key TEXT NOT NULL, lesson_id TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'unstarted', read_percent INTEGER NOT NULL DEFAULT 0,
        bookmarked INTEGER NOT NULL DEFAULT 0, last_visited_at INTEGER, methods_read_at INTEGER, mastered_at INTEGER,
        PRIMARY KEY (course_key, lesson_id)
      );
      CREATE TABLE question_states (
        course_key TEXT NOT NULL, question_id TEXT NOT NULL, lesson_id TEXT,
        current_choice TEXT, current_correct INTEGER, current_at INTEGER,
        draft_choice TEXT, draft_excluded_json TEXT, draft_payload TEXT, draft_updated_at INTEGER,
        favorite INTEGER NOT NULL DEFAULT 0, error_tags_json TEXT, error_tags_updated_at INTEGER,
        due_at INTEGER, streak INTEGER NOT NULL DEFAULT 0, first_attempt_untraceable INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (course_key, question_id)
      );
      CREATE TABLE question_attempts (
        id INTEGER PRIMARY KEY AUTOINCREMENT, course_key TEXT NOT NULL, question_id TEXT NOT NULL,
        lesson_id TEXT, source TEXT NOT NULL DEFAULT 'lesson', choice TEXT NOT NULL,
        correct INTEGER NOT NULL, duration_ms INTEGER, at INTEGER NOT NULL
      );
      CREATE TABLE user_notes (course_key TEXT NOT NULL, target_id TEXT NOT NULL, lesson_id TEXT, note_text TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY (course_key, target_id));
      CREATE TABLE user_annotations (course_key TEXT NOT NULL, target_id TEXT NOT NULL, strokes_json TEXT NOT NULL, aspect REAL, updated_at INTEGER NOT NULL, PRIMARY KEY (course_key, target_id));
      CREATE TABLE drill_runs (id TEXT PRIMARY KEY, course_key TEXT NOT NULL, kind TEXT NOT NULL, chapter INTEGER, size INTEGER NOT NULL, correct INTEGER NOT NULL, duration_ms INTEGER NOT NULL, at INTEGER NOT NULL);
      CREATE TABLE migration_log (storage_key TEXT PRIMARY KEY, migrated_at INTEGER NOT NULL, item_count INTEGER NOT NULL DEFAULT 0);
    `);
    v9.prepare(
      `INSERT INTO question_states (course_key, question_id, lesson_id, current_choice, current_correct, current_at, due_at, streak)
       VALUES (?, ?, ?, 'A', 1, ?, ?, 1), (?, ?, ?, 'B', 0, ?, ?, 0)`,
    ).run(
      "yanyu",
      "yanyu-legacy-1",
      "yanyu-c1-p1",
      t0,
      t0 + 3 * DAY,
      "yanyu",
      "yanyu-legacy-2",
      "yanyu-c1-p1",
      t0,
      t0 + DAY,
    );
    v9.close();

    // 1. 只读打开未迁移的 v9 库：全部查询必须安全通过且不丢 due_at、平滑估算稳定度
    const ro = openLearningReadonly(file);
    assert.ok(ro);
    const snapV9 = getCourseLearningSnapshot(ro, "yanyu");
    assert.equal(snapV9.questions["yanyu-legacy-1"]?.dueAt, t0 + 3 * DAY);
    assert.equal(snapV9.questions["yanyu-legacy-1"]?.fsrsStabilityDays, 3);
    assert.equal(snapV9.questions["yanyu-legacy-2"]?.dueAt, t0 + DAY);
    assert.equal(snapV9.questions["yanyu-legacy-2"]?.leech, false);
    assert.equal(
      getDueReviewQueue(ro, { now: t0 + 2 * DAY, includeScheduled: true }).length,
      2,
    );
    assert.equal(getPracticeLedgerSnapshot(ro, t0 + 2 * DAY).questions.length, 2);
    assert.equal(getNotebookSnapshot(ro, t0 + 2 * DAY).wrongQuestions.length, 1);
    assert.equal(getAllCourseSummaries(ro, t0 + 2 * DAY).yanyu?.leechCount, 0);
    ro.close();

    // 2. 写连接自动迁移 v9 → v10，存量 due_at 与 streak 完好无损
    const rw = openLearningWriter(file);
    const ver = rw
      .prepare(`SELECT value FROM schema_meta WHERE key = 'schema_version'`)
      .get() as { value: string };
    assert.equal(ver.value, String(LEARNING_SCHEMA_VERSION));

    const snapAfterMig = getCourseLearningSnapshot(rw, "yanyu");
    assert.equal(snapAfterMig.questions["yanyu-legacy-1"]?.dueAt, t0 + 3 * DAY);
    assert.equal(snapAfterMig.questions["yanyu-legacy-1"]?.streak, 1);

    // 3. 下次作答无缝写入 fsrs_state_json
    const next = recordQuestionAttempt(rw, {
      courseKey: "yanyu",
      questionId: "yanyu-legacy-1",
      lessonId: "yanyu-c1-p1",
      source: "practice",
      choice: "A",
      correct: true,
      durationMs: 40_000,
      at: t0 + 3 * DAY,
    });
    assert.equal(next.streak, 2);
    assert.ok((next.stabilityDays ?? 0) > 3);
    const rawRow = rw
      .prepare(
        `SELECT fsrs_state_json FROM question_states WHERE course_key = 'yanyu' AND question_id = 'yanyu-legacy-1'`,
      )
      .get() as { fsrs_state_json: string | null };
    assert.ok(rawRow.fsrs_state_json && rawRow.fsrs_state_json.includes("stability"));
    rw.close();
  });
});

test("learning-repo: Leech 顽固错题、超时/蒙对降档 Hard、考期钳制与 v9/v10 备份还原", () => {
  withTempDb((fileA) => {
    const dbA = openLearningWriter(fileA);
    const DAY = 24 * 60 * 60 * 1000;
    const t0 = Date.parse("2026-11-20T08:00:00+08:00");

    // 连续错 3 次（含点「不会」）→ 触发 Leech
    for (let i = 0; i < 3; i++) {
      recordQuestionAttempt(dbA, {
        courseKey: "panduan",
        questionId: "pd-leech-1",
        lessonId: "panduan-c1-p1",
        choice: i === 2 ? "__GIVE_UP__" : "B",
        correct: false,
        at: t0 + i * DAY,
      });
    }
    const due = getDueReviewQueue(dbA, { now: t0 + 5 * DAY });
    assert.equal(due[0]?.leech, true);
    assert.equal(due[0]?.lapses, 3);
    assert.equal(getAllCourseSummaries(dbA, t0 + 5 * DAY).panduan?.leechCount, 1);
    assert.equal(getNotebookSnapshot(dbA, t0 + 5 * DAY).wrongQuestions[0]?.leech, true);

    // 严重超时答对 → 降档 Hard
    const slow = recordQuestionAttempt(dbA, {
      courseKey: "yanyu",
      questionId: "yy-slow-1",
      lessonId: "yanyu-c1-p1",
      choice: "C",
      correct: true,
      durationMs: 95_000, // 言语预算 50s * 1.5 = 75s
      speedBudgetSec: 50,
      at: t0,
    });
    assert.equal(slow.rating, "hard");
    assert.equal(slow.streak, 0);
    assert.ok(slow.dueAt !== null && slow.dueAt <= t0 + 2 * DAY);

    // 首答做对后补点「蒙对」→ 即时降档入队
    const guessFresh = recordQuestionAttempt(dbA, {
      courseKey: "yanyu",
      questionId: "yy-guess-1",
      lessonId: "yanyu-c1-p1",
      choice: "A",
      correct: true,
      durationMs: 30_000,
      speedBudgetSec: 50,
      at: t0,
    });
    assert.equal(guessFresh.dueAt, null);
    const tagged = setQuestionErrorTagsWithSchedule(dbA, {
      courseKey: "yanyu",
      questionId: "yy-guess-1",
      tags: ["蒙对"],
      at: t0 + 15_000,
    });
    assert.deepEqual(tagged.tags, ["蒙对"]);
    assert.equal(tagged.schedule?.rating, "hard");
    assert.ok(tagged.schedule?.dueAt !== null);

    // 考期 ≤ 30 天钳制：距考期 10 天，绝不排到考后
    const examDate = "2026-11-30";
    const examMs = Date.parse(`${examDate}T00:00:00+08:00`);
    const e0 = recordQuestionAttempt(dbA, {
      courseKey: "shuliang",
      questionId: "sl-exam-1",
      lessonId: "shuliang-c1-p1",
      choice: "A",
      correct: false,
      examDate,
      at: t0,
    });
    const e1 = recordQuestionAttempt(dbA, {
      courseKey: "shuliang",
      questionId: "sl-exam-1",
      lessonId: "shuliang-c1-p1",
      choice: "B",
      correct: true,
      durationMs: 40_000,
      examDate,
      at: e0.dueAt!,
    });
    const e2 = recordQuestionAttempt(dbA, {
      courseKey: "shuliang",
      questionId: "sl-exam-1",
      lessonId: "shuliang-c1-p1",
      choice: "B",
      correct: true,
      durationMs: 30_000,
      examDate,
      at: e1.dueAt!,
    });
    assert.equal(e2.examClamped, true);
    assert.ok(e2.dueAt !== null && e2.dueAt < examMs);

    // 导出 v10 备份并还原到新库验证新三列无损往返
    const exported = exportAllLearningData(dbA);
    assert.equal(exported.dbSchemaVersion, LEARNING_SCHEMA_VERSION);
    dbA.close();

    withTempDb((fileB) => {
      const dbB = openLearningWriter(fileB);
      importAllLearningData(dbB, exported);
      const snapB = getCourseLearningSnapshot(dbB, "panduan");
      assert.equal(snapB.questions["pd-leech-1"]?.leech, true);
      assert.equal(snapB.questions["pd-leech-1"]?.lapses, 3);
      assert.ok((snapB.questions["pd-leech-1"]?.fsrsStabilityDays ?? 0) > 0);

      // 兼容导入缺 fsrs_state_json / lapses / leech 的旧版 v9 备份 JSON
      importAllLearningData(dbB, {
        schemaVersion: 3,
        questionStates: [
          {
            course_key: "yanyu",
            question_id: "yy-backup-v9",
            lesson_id: "yanyu-c1-p1",
            current_choice: "A",
            current_correct: 1,
            current_at: t0,
            draft_choice: null,
            draft_excluded_json: null,
            draft_payload: null,
            draft_updated_at: null,
            favorite: 0,
            error_tags_json: null,
            error_tags_updated_at: null,
            due_at: t0 + 7 * DAY,
            streak: 2,
            first_attempt_untraceable: 0,
          },
        ],
      });
      const v9Row = getCourseLearningSnapshot(dbB, "yanyu").questions[
        "yy-backup-v9"
      ];
      assert.equal(v9Row?.dueAt, t0 + 7 * DAY);
      assert.equal(v9Row?.streak, 2);
      assert.equal(v9Row?.lapses, 0);
      assert.equal(v9Row?.leech, false);
      assert.equal(v9Row?.fsrsStabilityDays, 7);
      dbB.close();
    });
  });
});

test("learning-repo: getDueReviewQueue LEFT JOIN 聚合准确返回 0 次与多次作答统计", () => {
  withTempDb((file) => {
    const db = openLearningWriter(file);
    const t0 = 1_750_000_000_000;
    const DAY = 24 * 60 * 60 * 1000;

    // 题目 1：多次作答（2 次），已到期
    recordQuestionAttempt(db, {
      courseKey: "tuxing",
      questionId: "tx-due-1",
      lessonId: "tuxing-c1-p1",
      choice: "A",
      correct: false,
      at: t0,
    });
    recordQuestionAttempt(db, {
      courseKey: "tuxing",
      questionId: "tx-due-1",
      lessonId: "tuxing-c1-p1",
      choice: "B",
      correct: false,
      at: t0 + 5000,
    });
    // 题目 2：未来排期（includeScheduled 时出现）
    recordQuestionAttempt(db, {
      courseKey: "yanyu",
      questionId: "yy-sched-1",
      lessonId: "yanyu-c1-p1",
      choice: "C",
      correct: true,
      at: t0 + 1000,
    });
    db.prepare(
      `UPDATE question_states SET due_at = ? WHERE course_key = 'yanyu' AND question_id = 'yy-sched-1'`,
    ).run(t0 + 5 * DAY);
    // 题目 3：仅有 question_states 无 question_attempts（模拟迁移/导入态）
    db.prepare(
      `INSERT INTO question_states (course_key, question_id, lesson_id, due_at, streak)
       VALUES ('tuxing', 'tx-zero-attempt', 'tuxing-c1-p2', ?, 0)`,
    ).run(t0 - 1000);

    const dueTuxing = getDueReviewQueue(db, {
      courseKey: "tuxing",
      now: t0 + 2 * DAY,
    });
    assert.equal(dueTuxing.length, 2);
    assert.equal(dueTuxing[0]?.questionId, "tx-zero-attempt");
    assert.equal(dueTuxing[0]?.attemptCount, 0);
    assert.equal(dueTuxing[0]?.latestAttemptAt, null);
    assert.equal(dueTuxing[1]?.questionId, "tx-due-1");
    assert.equal(dueTuxing[1]?.attemptCount, 2);
    assert.equal(dueTuxing[1]?.latestAttemptAt, t0 + 5000);

    const allScheduled = getDueReviewQueue(db, {
      now: t0 + 2 * DAY,
      includeScheduled: true,
    });
    assert.equal(allScheduled.length, 3);
    const yanyuItem = allScheduled.find((i) => i.questionId === "yy-sched-1");
    assert.equal(yanyuItem?.attemptCount, 1);
    assert.equal(yanyuItem?.isDue, false);

    db.close();
  });
});

test("learning-db: Schema v11 → v12 无缝自动迁移、零丢数据，且只读打开未迁移 v11 库不崩溃", () => {
  withTempDb((file) => {
    const t0 = 1_760_000_000_000;
    // 1. 构造真实 v11 库（无 user_exam_prefs 表，schema_version = 11）
    const legacy = new DatabaseSync(file);
    legacy.exec(`
      CREATE TABLE schema_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE course_meta (course_key TEXT PRIMARY KEY, last_lesson_id TEXT, last_visited_at INTEGER);
      CREATE TABLE lesson_progress (
        course_key TEXT NOT NULL, lesson_id TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'unstarted', read_percent INTEGER NOT NULL DEFAULT 0,
        bookmarked INTEGER NOT NULL DEFAULT 0, last_visited_at INTEGER,
        methods_read_at INTEGER, mastered_at INTEGER, PRIMARY KEY (course_key, lesson_id)
      );
      CREATE TABLE question_states (
        course_key TEXT NOT NULL, question_id TEXT NOT NULL, lesson_id TEXT,
        current_choice TEXT, current_correct INTEGER, current_at INTEGER,
        draft_choice TEXT, draft_excluded_json TEXT, draft_payload TEXT, draft_updated_at INTEGER,
        favorite INTEGER NOT NULL DEFAULT 0, error_tags_json TEXT, error_tags_updated_at INTEGER,
        due_at INTEGER, streak INTEGER NOT NULL DEFAULT 0,
        first_attempt_untraceable INTEGER NOT NULL DEFAULT 0,
        fsrs_state_json TEXT, lapses INTEGER NOT NULL DEFAULT 0, leech INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (course_key, question_id)
      );
      CREATE TABLE question_attempts (
        id INTEGER PRIMARY KEY AUTOINCREMENT, course_key TEXT NOT NULL,
        question_id TEXT NOT NULL, lesson_id TEXT, source TEXT NOT NULL DEFAULT 'lesson',
        choice TEXT NOT NULL, correct INTEGER NOT NULL, duration_ms INTEGER, at INTEGER NOT NULL
      );
      CREATE TABLE user_notes (
        course_key TEXT NOT NULL, target_id TEXT NOT NULL, lesson_id TEXT,
        note_text TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY (course_key, target_id)
      );
      CREATE TABLE user_annotations (
        course_key TEXT NOT NULL, target_id TEXT NOT NULL, strokes_json TEXT NOT NULL,
        aspect REAL, updated_at INTEGER NOT NULL, PRIMARY KEY (course_key, target_id)
      );
      CREATE TABLE drill_runs (
        id TEXT PRIMARY KEY, course_key TEXT NOT NULL, kind TEXT NOT NULL,
        chapter INTEGER, size INTEGER NOT NULL, correct INTEGER NOT NULL,
        duration_ms INTEGER NOT NULL, at INTEGER NOT NULL
      );
      CREATE TABLE migration_log (
        storage_key TEXT PRIMARY KEY, migrated_at INTEGER NOT NULL, item_count INTEGER NOT NULL DEFAULT 0
      );
      INSERT INTO schema_meta (key, value) VALUES ('schema_version', '11');
      INSERT INTO course_meta (course_key, last_lesson_id, last_visited_at) VALUES ('ziliaofenxi', 'zlx-c1-p1', ${t0});
      INSERT INTO lesson_progress (course_key, lesson_id, status, read_percent, mastered_at)
        VALUES ('ziliaofenxi', 'zlx-c1-p1', 'mastered', 100, ${t0});
      INSERT INTO question_states (course_key, question_id, lesson_id, current_choice, current_correct, current_at, due_at, streak)
        VALUES ('ziliaofenxi', 'zlx-q1', 'zlx-c1-p1', 'A', 0, ${t0}, ${t0 + 86_400_000}, 0);
      INSERT INTO question_attempts (course_key, question_id, lesson_id, source, choice, correct, at)
        VALUES ('ziliaofenxi', 'zlx-q1', 'zlx-c1-p1', 'lesson', 'A', 0, ${t0});
      INSERT INTO user_notes (course_key, target_id, lesson_id, note_text, updated_at)
        VALUES ('ziliaofenxi', 'zlx-q1', 'zlx-c1-p1', '老版本笔记必须保留', ${t0});
    `);
    legacy.close();

    // 未迁移 v11 库只读打开时 getUserExamPrefs 安全返回 null
    const roLegacy = openLearningReadonly(file);
    assert.ok(roLegacy);
    assert.equal(getUserExamPrefs(roLegacy), null);
    roLegacy.close();

    // 2. 执行 v12 自动迁移（openLearningWriter）
    const migrated = openLearningWriter(file);
    const ver = migrated
      .prepare(`SELECT value FROM schema_meta WHERE key = 'schema_version'`)
      .get() as { value: string };
    assert.equal(ver.value, String(LEARNING_SCHEMA_VERSION));
    assert.equal(LEARNING_SCHEMA_VERSION, 12);

    // 断言所有既有 v11 表数据完整无损
    const snap = getCourseLearningSnapshot(migrated, "ziliaofenxi");
    assert.equal(snap.lastLessonId, "zlx-c1-p1");
    assert.equal(snap.lessons["zlx-c1-p1"]?.status, "mastered");
    assert.equal(snap.questions["zlx-q1"]?.currentChoice, "A");
    assert.equal(snap.questions["zlx-q1"]?.firstAttemptCorrect, false);
    assert.equal(snap.notes["zlx-q1"]?.noteText, "老版本笔记必须保留");

    // 断言新表 user_exam_prefs 可读写、局部更新保留其他字段
    assert.equal(getUserExamPrefs(migrated), null);
    const saved1 = upsertUserExamPrefs(migrated, {
      presetKey: "guokao",
      examDate: "2026-11-29",
      targetScore: 76.5,
      at: t0 + 1000,
    });
    assert.equal(saved1.presetKey, "guokao");
    assert.equal(saved1.examDate, "2026-11-29");
    assert.equal(saved1.targetScore, 76.5);

    const saved2 = upsertUserExamPrefs(migrated, {
      presetKey: "zhejiang-a",
      at: t0 + 2000,
    });
    assert.equal(saved2.presetKey, "zhejiang-a");
    assert.equal(saved2.examDate, "2026-11-29");
    assert.equal(saved2.targetScore, 76.5);

    migrated.close();
  });
});

test("learning-backup: user_exam_prefs 与 shenlun_ai_feedback 全量导出/导入往返 + 向下兼容旧版备份", () => {
  withTempDb((fileA) => {
    const dbA = openLearningWriter(fileA);
    const t0 = 1_765_000_000_000;

    upsertUserExamPrefs(dbA, {
      presetKey: "guangdong",
      examDate: "2027-03-15",
      targetScore: 78,
      at: t0,
    });

    const attempt = submitShenlunAttempt(dbA, {
      questionKey: "gd-2025-q1",
      paperId: "gd-2025",
      mode: "initial",
      answerText: "作答内容示例",
      charCount: 6,
      gridCells: 6,
      elapsedSec: 600,
      now: t0,
    });
    upsertShenlunAiFeedback(dbA, {
      attemptId: attempt.id,
      questionKey: "gd-2025-q1",
      style: "standard",
      rawText: "AI 精批原文",
      estimatedScore: 15.5,
      tier: "二类上",
      summary: "要点较全",
      topActions: ["补齐总括句"],
      parsedJson: JSON.stringify({ score: 15.5 }),
      now: t0 + 500,
    });

    const exported = exportAllLearningData(dbA);
    assert.equal(Array.isArray(exported.userExamPrefs), true);
    assert.equal((exported.userExamPrefs as unknown[]).length, 1);
    assert.equal((exported.shenlunAiFeedback as unknown[]).length, 1);
    dbA.close();

    withTempDb((fileB) => {
      const dbB = openLearningWriter(fileB);
      const res = importAllLearningData(dbB, exported);
      assert.equal(res.imported.userExamPrefs, 1);
      assert.equal(res.imported.shenlunAiFeedback, 1);

      const restoredPrefs = getUserExamPrefs(dbB);
      assert.equal(restoredPrefs?.presetKey, "guangdong");
      assert.equal(restoredPrefs?.examDate, "2027-03-15");
      assert.equal(restoredPrefs?.targetScore, 78);

      const aiRow = dbB
        .prepare(`SELECT raw_text, estimated_score FROM shenlun_ai_feedback WHERE attempt_id = ?`)
        .get(attempt.id) as { raw_text: string; estimated_score: number } | undefined;
      assert.equal(aiRow?.raw_text, "AI 精批原文");
      assert.equal(aiRow?.estimated_score, 15.5);

      // 导入不含 userExamPrefs / shenlunAiFeedback 的旧版备份：不报错且不清空已有考情配置
      const legacyImport = importAllLearningData(dbB, {
        schemaVersion: 2,
        courseMeta: [{ course_key: "yanyu", last_lesson_id: "yy-1", last_visited_at: t0 }],
      });
      assert.equal(legacyImport.imported.courseMeta, 1);
      assert.equal(legacyImport.imported.userExamPrefs, 0);
      assert.equal(getUserExamPrefs(dbB)?.presetKey, "guangdong");
      dbB.close();
    });
  });
});

test("B2 防剧透: in_progress 模考会话中的 qbank:* 题目被统一复习队列严格过滤，交卷后才入队且不破坏首答口径", () => {
  withTempDb((file) => {
    const db = openLearningWriter(file);
    const DAY = 24 * 60 * 60 * 1000;
    const t0 = 1_760_000_000_000;

    // 1. Set 2 已有提交错题（无进行中模考）→ 应当进入统一复习队列
    recordQuestionAttempt(db, {
      courseKey: "qbank:ziliaofenxi-600",
      questionId: "zlx600-s02-q01",
      lessonId: "set-02",
      source: "drill",
      choice: "A",
      correct: false,
      at: t0,
    });

    // 2. Set 1 已有历史错题记录，但此刻开启了一场 status = 'in_progress' 的整套模考
    recordQuestionAttempt(db, {
      courseKey: "qbank:ziliaofenxi-600",
      questionId: "zlx600-s01-q01",
      lessonId: "set-01",
      source: "drill",
      choice: "B",
      correct: false,
      at: t0,
    });
    const mockSession = createQbankSession(db, {
      bankKey: "ziliaofenxi-600",
      setNo: 1,
      mode: "mock",
      totalQuestions: 20,
      at: t0 + 1000,
    });
    assert.equal(mockSession.status, "in_progress");

    // 3. 模考进行中：Set 1 必须被 getDueReviewQueue 与 getPracticeLedgerSnapshot 严格过滤，Set 2 正常可见
    const dueDuringMock = getDueReviewQueue(db, { now: t0 + 2 * DAY });
    assert.deepEqual(
      dueDuringMock.map((i) => i.questionId),
      ["zlx600-s02-q01"],
    );
    const ledgerDuringMock = getPracticeLedgerSnapshot(db, { now: t0 + 2 * DAY });
    assert.deepEqual(
      ledgerDuringMock.questions.map((q) => q.questionId),
      ["zlx600-s02-q01"],
    );

    // 4. 交卷后（status = 'completed'）：Set 1 错题正式进入统一复习队列，且首答错口径不受破坏
    submitQbankMockSession(db, {
      sessionId: mockSession.id,
      bankKey: "ziliaofenxi-600",
      setNo: 1,
      gradedQuestions: [
        { questionId: "zlx600-s01-q01", choice: "C", correct: true, durationMs: 45_000 },
        { questionId: "zlx600-s01-q02", choice: "D", correct: false, durationMs: 60_000 },
      ],
      elapsedSec: 120,
      materialDurationsSec: {},
      questionDurationsMs: {},
      at: t0 + 2 * DAY,
    });

    const dueAfterSubmit = getDueReviewQueue(db, { now: t0 + 5 * DAY });
    const dueIds = dueAfterSubmit.map((i) => i.questionId).sort();
    assert.ok(dueIds.includes("zlx600-s01-q02"), "交卷后的错题应进入统一复习队列");
    assert.ok(dueIds.includes("zlx600-s02-q01"));

    const ledgerAfterSubmit = getPracticeLedgerSnapshot(db, { now: t0 + 5 * DAY });
    const q01 = ledgerAfterSubmit.questions.find((q) => q.questionId === "zlx600-s01-q01");
    assert.equal(q01?.firstAttemptCorrect, false, "重刷模考答对绝不洗白历史首答错口径");
    assert.equal(q01?.latestAttemptCorrect, true);

    db.close();
  });
});


