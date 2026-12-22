import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { openLearningReadonly, openLearningWriter } from "./learning-db.ts";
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
  toggleLessonBookmark,
  toggleQuestionFavorite,
} from "./learning-repo.ts";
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

test("learning-repo: 作答、错题次日到期、首答对不入队、连对 3/7/14 天后毕业与重做保留历史", () => {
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
    assert.equal(r1.streak, 0);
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

    // 答对一次 -> +3 天
    const r2 = recordQuestionAttempt(db, {
      courseKey: "yanyu",
      questionId: "yanyu-c1-p1-q01",
      source: "practice",
      choice: "D",
      correct: true,
      durationMs: 18_000,
      at: t0 + 5000 + DAY,
    });
    assert.equal(r2.streak, 1);
    assert.equal(r2.dueAt, t0 + 5000 + 4 * DAY);

    // 连续答对二次 -> +7 天
    const r3 = recordQuestionAttempt(db, {
      courseKey: "yanyu",
      questionId: "yanyu-c1-p1-q01",
      source: "practice",
      choice: "D",
      correct: true,
      at: t0 + 5 * DAY,
    });
    assert.equal(r3.streak, 2);
    assert.equal(r3.dueAt, t0 + 12 * DAY);

    // 连续答对三次 -> +14 天，第四次正式毕业出队
    const r4 = recordQuestionAttempt(db, {
      courseKey: "yanyu",
      questionId: "yanyu-c1-p1-q01",
      source: "practice",
      choice: "D",
      correct: true,
      at: t0 + 13 * DAY,
    });
    assert.equal(r4.streak, 3);
    assert.equal(r4.dueAt, t0 + 27 * DAY);

    const r5 = recordQuestionAttempt(db, {
      courseKey: "yanyu",
      questionId: "yanyu-c1-p1-q01",
      source: "practice",
      choice: "D",
      correct: true,
      at: t0 + 28 * DAY,
    });
    assert.equal(r5.streak, 4);
    assert.equal(r5.dueAt, null);

    // 首答做对不入队列
    const rFresh = recordQuestionAttempt(db, {
      courseKey: "yanyu",
      questionId: "yanyu-c1-p1-q02",
      lessonId: "yanyu-c1-p1",
      choice: "B",
      correct: true,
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
    assert.equal(snap.questions["shuliang-c2-p1-q01"]?.streak, 1);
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

    // 题目 2：首次答错，重做答对已排期到 +3 天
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
      at: t0 + 1000,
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

test("learning-repo: SRS 完整时钟演进（T+0 错题 → T+1 到期 → +3 → +7 → +14 毕业，及中途答错重置）", () => {
  withTempDb((file) => {
    const db = openLearningWriter(file);
    const DAY = 24 * 60 * 60 * 1000;
    const t0 = 1_800_000_000_000;

    // T+0：首次答错 → streak=0, dueAt=T0+1d（当天不进到期队，但 currentCorrect=false 可立即错因清零）
    const r0 = recordQuestionAttempt(db, {
      courseKey: "ziliaofenxi",
      questionId: "zlx-srs-q1",
      lessonId: "zlx-c3-p1",
      choice: "B",
      correct: false,
      at: t0,
    });
    assert.equal(r0.streak, 0);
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

    // T+1d：到期，答对 → streak=1, dueAt=T1+3d
    const t1 = t0 + DAY;
    const qDay1 = getDueReviewQueue(db, { courseKey: "ziliaofenxi", now: t1 });
    assert.equal(qDay1[0]?.isDue, true);
    const r1 = recordQuestionAttempt(db, {
      courseKey: "ziliaofenxi",
      questionId: "zlx-srs-q1",
      lessonId: "zlx-c3-p1",
      source: "practice",
      choice: "A",
      correct: true,
      at: t1,
    });
    assert.equal(r1.streak, 1);
    assert.equal(r1.dueAt, t1 + 3 * DAY);

    // T+4d（T1+3d）：再次到期，答对 → streak=2, dueAt=T4+7d
    const t4 = t1 + 3 * DAY;
    assert.equal(
      getDueReviewQueue(db, { courseKey: "ziliaofenxi", now: t4 - 1 }).length,
      0,
    );
    assert.equal(
      getDueReviewQueue(db, {
        courseKey: "ziliaofenxi",
        now: t4 - 1,
        includeScheduled: true,
      })[0]?.isDue,
      false,
    );
    assert.equal(
      getDueReviewQueue(db, { courseKey: "ziliaofenxi", now: t4 })[0]?.isDue,
      true,
    );
    const r2 = recordQuestionAttempt(db, {
      courseKey: "ziliaofenxi",
      questionId: "zlx-srs-q1",
      lessonId: "zlx-c3-p1",
      source: "practice",
      choice: "A",
      correct: true,
      at: t4,
    });
    assert.equal(r2.streak, 2);
    assert.equal(r2.dueAt, t4 + 7 * DAY);

    // T+11d（T4+7d）：再次到期，答对 → streak=3, dueAt=T11+14d
    const t11 = t4 + 7 * DAY;
    assert.equal(
      getDueReviewQueue(db, { courseKey: "ziliaofenxi", now: t11 })[0]?.isDue,
      true,
    );
    const r3 = recordQuestionAttempt(db, {
      courseKey: "ziliaofenxi",
      questionId: "zlx-srs-q1",
      lessonId: "zlx-c3-p1",
      source: "practice",
      choice: "A",
      correct: true,
      at: t11,
    });
    assert.equal(r3.streak, 3);
    assert.equal(r3.dueAt, t11 + 14 * DAY);

    // T+25d（T11+14d）：终审答对 → streak=4, dueAt=null（毕业移出排期队列）
    const t25 = t11 + 14 * DAY;
    const r4 = recordQuestionAttempt(db, {
      courseKey: "ziliaofenxi",
      questionId: "zlx-srs-q1",
      lessonId: "zlx-c3-p1",
      source: "practice",
      choice: "A",
      correct: true,
      at: t25,
    });
    assert.equal(r4.streak, 4);
    assert.equal(r4.dueAt, null);
    assert.equal(
      getDueReviewQueue(db, { courseKey: "ziliaofenxi", now: t25 + 100 * DAY }).length,
      0,
    );

    // 复发检验：若在第 2 轮复习（streak=1）时答错，立刻重置 streak=0 且 dueAt=T+1d
    recordQuestionAttempt(db, {
      courseKey: "ziliaofenxi",
      questionId: "zlx-srs-q2",
      lessonId: "zlx-c3-p1",
      choice: "C",
      correct: false,
      at: t0,
    });
    recordQuestionAttempt(db, {
      courseKey: "ziliaofenxi",
      questionId: "zlx-srs-q2",
      lessonId: "zlx-c3-p1",
      choice: "A",
      correct: true,
      at: t1,
    });
    const relapse = recordQuestionAttempt(db, {
      courseKey: "ziliaofenxi",
      questionId: "zlx-srs-q2",
      lessonId: "zlx-c3-p1",
      choice: "D",
      correct: false,
      at: t4,
    });
    assert.equal(relapse.streak, 0);
    assert.equal(relapse.dueAt, t4 + DAY);

    db.close();
  });
});

