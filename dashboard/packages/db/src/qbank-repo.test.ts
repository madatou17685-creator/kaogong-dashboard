import assert from "node:assert/strict";
import { mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import {
  LEARNING_SCHEMA_VERSION,
  createQbankSession,
  exportAllLearningData,
  getAllCourseSummaries,
  getCourseSpeedBudgetSec,
  getDueReviewQueue,
  getNotebookSnapshot,
  getPracticeLedgerSnapshot,
  getQbankBankStats,
  importAllLearningData,
  listQbankSessions,
  openLearningWriter,
  recordQuestionAttempt,
  saveQbankSessionProgress,
  submitQbankMockSession,
} from "./index.ts";

function makeTempDbPath(tag: string): string {
  const dir = path.join("/tmp", `kaogong-qbank-db-${process.pid}-${tag}`);
  mkdirSync(dir, { recursive: true });
  return path.join(dir, "learning.db");
}

test("qbank-repo: Schema v11 建表与 v10 向后兼容升级", () => {
  const file = makeTempDbPath("v11");
  try {
    const legacy = new DatabaseSync(file);
    legacy.exec(`
      CREATE TABLE schema_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      INSERT INTO schema_meta VALUES ('schema_version', '10');
      CREATE TABLE question_states (
        course_key TEXT NOT NULL, question_id TEXT NOT NULL, lesson_id TEXT,
        current_choice TEXT, current_correct INTEGER, current_at INTEGER,
        draft_choice TEXT, draft_excluded_json TEXT, draft_payload TEXT, draft_updated_at INTEGER,
        favorite INTEGER NOT NULL DEFAULT 0, error_tags_json TEXT, error_tags_updated_at INTEGER,
        due_at INTEGER, streak INTEGER NOT NULL DEFAULT 0, first_attempt_untraceable INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (course_key, question_id)
      );
    `);
    legacy.close();

    const db = openLearningWriter(file);
    const meta = db
      .prepare("SELECT value FROM schema_meta WHERE key = 'schema_version'")
      .get() as { value: string };
    assert.equal(meta.value, String(LEARNING_SCHEMA_VERSION));
    assert.equal(LEARNING_SCHEMA_VERSION, 11);

    const hasTbl = db
      .prepare(
        "SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name='qbank_sessions'",
      )
      .get() as { ok: number } | undefined;
    assert.equal(hasTbl?.ok, 1);
    db.close();
  } finally {
    rmSync(path.dirname(file), { recursive: true, force: true });
  }
});

test("qbank-repo: 模考断点续做、多次重刷保留历史且绝不洗白首答口径", () => {
  const file = makeTempDbPath("mock-retake");
  try {
    const db = openLearningWriter(file);
    const t0 = 1_760_000_000_000;

    // 1. 创建首次模考并保存断点进度
    const s1 = createQbankSession(db, {
      bankKey: "ziliaofenxi-600",
      setNo: 1,
      mode: "mock",
      timeLimitSec: 1500,
      totalQuestions: 2,
      at: t0,
    });
    const saved = saveQbankSessionProgress(db, {
      sessionId: s1.id,
      elapsedSec: 120,
      currentIndex: 1,
      answers: { "zlx600-s01-q01": "A" },
      materialDurationsSec: { "1": 120 },
      at: t0 + 120_000,
    });
    assert.equal(saved?.answeredCount, 1);
    assert.equal(saved?.elapsedSec, 120);

    // 恢复同套进行中会话
    const resumed = createQbankSession(db, {
      bankKey: "ziliaofenxi-600",
      setNo: 1,
      mode: "mock",
      resumeIfActive: true,
    });
    assert.equal(resumed.id, s1.id);

    // 2. 首次交卷：1 对 1 错
    submitQbankMockSession(db, {
      sessionId: s1.id,
      bankKey: "ziliaofenxi-600",
      setNo: 1,
      gradedQuestions: [
        { questionId: "zlx600-s01-q01", choice: "C", correct: true, durationMs: 40_000 },
        { questionId: "zlx600-s01-q02", choice: "A", correct: false, durationMs: 60_000 },
      ],
      elapsedSec: 180,
      materialDurationsSec: { "1": 180 },
      questionDurationsMs: { "zlx600-s01-q01": 40_000, "zlx600-s01-q02": 60_000 },
      speedBudgetSec: 75,
      at: t0 + 180_000,
    });

    // 3. 重刷第二套模考（forceNew: true）：全部答对 2/2
    const s2 = createQbankSession(db, {
      bankKey: "ziliaofenxi-600",
      setNo: 1,
      mode: "mock",
      timeLimitSec: 1500,
      totalQuestions: 2,
      forceNew: true,
      at: t0 + 300_000,
    });
    assert.notEqual(s2.id, s1.id);

    submitQbankMockSession(db, {
      sessionId: s2.id,
      bankKey: "ziliaofenxi-600",
      setNo: 1,
      gradedQuestions: [
        { questionId: "zlx600-s01-q01", choice: "C", correct: true, durationMs: 30_000 },
        { questionId: "zlx600-s01-q02", choice: "B", correct: true, durationMs: 35_000 },
      ],
      elapsedSec: 90,
      materialDurationsSec: { "1": 90 },
      questionDurationsMs: { "zlx600-s01-q01": 30_000, "zlx600-s01-q02": 35_000 },
      speedBudgetSec: 75,
      at: t0 + 390_000,
    });

    // 历史记录保留两次模考，首答口径仍为 1/2（不被重刷洗白）
    const sessions = listQbankSessions(db, { bankKey: "ziliaofenxi-600", setNo: 1 });
    assert.equal(sessions.length, 2);

    const stats = getQbankBankStats(db, "ziliaofenxi-600", t0 + 400_000);
    assert.equal(stats.completedMockSessions, 2);
    assert.equal(stats.firstAttemptSamples, 2);
    assert.equal(stats.firstAttemptCorrect, 1);
    assert.equal(stats.latestCorrect, 2);
    assert.equal(stats.bySet[1]?.bestMockCorrect, 2);
    assert.equal(stats.bySet[1]?.latestMockCorrect, 2);
    assert.equal(stats.bySet[1]?.completedMockCount, 2);

    // 4. 备份导出 / 导入往返包含 qbankSessions
    const exported = exportAllLearningData(db);
    assert.equal(
      Array.isArray(exported.qbankSessions) && exported.qbankSessions.length,
      2,
    );
    const db2 = openLearningWriter(":memory:");
    const res = importAllLearningData(db2, exported);
    assert.equal(res.imported.qbankSessions, 2);
    db2.close();
    db.close();
  } finally {
    rmSync(path.dirname(file), { recursive: true, force: true });
  }
});

test("qbank-repo: 命名空间 qbank:* 与现有行测教程严格隔离 + 配速预算映射", () => {
  const file = makeTempDbPath("isolation");
  try {
    const db = openLearningWriter(file);
    const now = 1_760_000_000_000;
    recordQuestionAttempt(db, {
      courseKey: "qbank:ziliaofenxi-600",
      questionId: "zlx600-s01-q01",
      lessonId: "set-01",
      source: "practice",
      choice: "A",
      correct: false,
      at: now,
    });
    recordQuestionAttempt(db, {
      courseKey: "ziliaofenxi",
      questionId: "zlx-q1",
      lessonId: "c1-p1",
      source: "lesson",
      choice: "B",
      correct: true,
      at: now,
    });

    const summaries = getAllCourseSummaries(db, {
      now: now + 86_400_000,
      excludeCoursePrefixes: ["qbank:"],
    });
    assert.equal(summaries["qbank:ziliaofenxi-600"], undefined);
    assert.equal(summaries.ziliaofenxi?.answeredQuestions, 1);

    const due = getDueReviewQueue(db, {
      now: now + 2 * 86_400_000,
      excludeCoursePrefixes: ["qbank:"],
    });
    assert.equal(due.length, 0);

    const ledger = getPracticeLedgerSnapshot(db, {
      now: now + 86_400_000,
      excludeCoursePrefixes: ["qbank:"],
    });
    assert.equal(ledger.questions.length, 1);
    assert.equal(ledger.questions[0]?.courseKey, "ziliaofenxi");

    const notebook = getNotebookSnapshot(db, {
      now: now + 86_400_000,
      excludeCoursePrefixes: ["qbank:"],
    });
    assert.equal(notebook.wrongQuestions.length, 0);

    // FSRS 配速预算沿用资料分析默认预设
    assert.equal(
      getCourseSpeedBudgetSec("qbank:ziliaofenxi-600"),
      getCourseSpeedBudgetSec("ziliaofenxi"),
    );
    db.close();
  } finally {
    rmSync(path.dirname(file), { recursive: true, force: true });
  }
});

test("qbank-repo: 解除 200 条会话聚合上限（250 条会话下保留最早最高分）且空库容错", () => {
  const file = makeTempDbPath("over200");
  try {
    // 1. 缺表空库不崩
    const emptyDb = new DatabaseSync(file);
    const emptyStats = getQbankBankStats(emptyDb, "ziliaofenxi-600");
    assert.equal(emptyStats.completedMockSessions, 0);
    emptyDb.close();

    // 2. 插入 250 条已完成模考，其中最早的第 1 条为满分 20/20，其余为 10/20
    const db = openLearningWriter(file);
    const t0 = 1_760_000_000_000;
    const insertStmt = db.prepare(
      `INSERT INTO qbank_sessions (
         id, bank_key, set_no, mode, status, material_no,
         time_limit_sec, elapsed_sec, current_index,
         answers_json, excluded_json, material_durations_json, question_durations_json,
         total_questions, answered_count, correct_count,
         started_at, updated_at, completed_at
       ) VALUES (?, 'ziliaofenxi-600', ?, 'mock', 'completed', NULL, 1500, 1200, 19, '{}', '{}', '{}', '{}', 20, 20, ?, ?, ?, ?)`,
    );
    db.exec("BEGIN");
    for (let i = 0; i < 250; i += 1) {
      const setNo = i === 0 ? 1 : (i % 30) + 1;
      const score = i === 0 ? 20 : 10;
      const ts = t0 + i * 1000;
      insertStmt.run(`qbs-bulk-${i}`, setNo, score, ts, ts, ts);
    }
    db.exec("COMMIT");

    const stats = getQbankBankStats(db, "ziliaofenxi-600");
    assert.equal(stats.completedMockSessions, 250);
    assert.equal(
      stats.bySet[1]?.bestMockCorrect,
      20,
      "第 1 条满分记录不得被 limit:200 截断",
    );
    assert.equal(stats.recentSessions.length, 20);
    db.close();
  } finally {
    rmSync(path.dirname(file), { recursive: true, force: true });
  }
});
