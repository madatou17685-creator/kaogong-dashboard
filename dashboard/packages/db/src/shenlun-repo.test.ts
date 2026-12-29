import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { openLearningWriter } from "./learning-db.ts";
import {
  batchUpsertShenlunReviews,
  deleteShenlunAiFeedback,
  deleteShenlunAnnotation,
  deleteShenlunAttempt,
  deleteShenlunEssayAsset,
  finishShenlunPaperSession,
  getShenlunEssayStudioSnapshot,
  getShenlunOverviewSnapshot,
  getShenlunPaperQuestionStages,
  getShenlunPaperSessionReport,
  getShenlunPref,
  getShenlunQuestionWorkspaceData,
  getShenlunSmallStudioSnapshot,
  listShenlunAnnotations,
  listShenlunErrorArchive,
  listShenlunSubmittedQuestionKeys,
  migrateLegacyShenlunLocalStorage,
  recordShenlunMicroDrill,
  saveShenlunDraft,
  saveShenlunEssayWork,
  saveShenlunSmallWork,
  setShenlunPref,
  startShenlunPaperSession,
  submitShenlunAttempt,
  upsertShenlunAiFeedback,
  upsertShenlunAnnotation,
  upsertShenlunArsenalSrsCard,
  upsertShenlunEssayAsset,
  upsertShenlunEssayOutline,
  upsertShenlunExamPause,
  upsertShenlunReview,
} from "./shenlun-repo.ts";

function makeTempDb(): { file: string; cleanup: () => void } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kg-shenlun-repo-"));
  const file = path.join(dir, "learning.db");
  return {
    file,
    cleanup: () => fs.rmSync(dir, { recursive: true, force: true }),
  };
}

test("v1 readonly database without shenlun tables safely returns empty state", () => {
  const { file, cleanup } = makeTempDb();
  try {
    const v1 = new DatabaseSync(file);
    v1.exec(`CREATE TABLE schema_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
    v1.close();

    const ro = new DatabaseSync(file, { readOnly: true });
    const overview = getShenlunOverviewSnapshot(ro);
    assert.deepEqual(overview.questions, {});
    assert.deepEqual(overview.sessions, []);
    const ws = getShenlunQuestionWorkspaceData(ro, "jiangsu-a-2025/q1", "jiangsu-a-2025");
    assert.equal(ws.draft, null);
    assert.deepEqual(ws.attempts, []);
    assert.deepEqual(listShenlunErrorArchive(ro), []);
    assert.equal(getShenlunPref(ro, "province"), undefined);
    ro.close();
  } finally {
    cleanup();
  }
});

test("draft → submit → review → revision lifecycle and unified error archive", () => {
  const { file, cleanup } = makeTempDb();
  try {
    const db = openLearningWriter(file);
    const qk = "jiangsu-a-2025/q1";

    const draft = saveShenlunDraft(db, {
      questionKey: qk,
      paperId: "jiangsu-a-2025",
      answerText: "南京沉浸体验；西安对诗活动。",
      charCount: 14,
      gridCells: 14,
      elapsedSec: 120,
      scaffoldJson: JSON.stringify({ scope: "资料1-4" }),
    });
    assert.equal(draft.mode, "draft");

    const updatedDraft = saveShenlunDraft(db, {
      questionKey: qk,
      paperId: "jiangsu-a-2025",
      answerText: "南京沉浸体验；西安对诗活动；山西悟空文旅。",
      charCount: 21,
      gridCells: 21,
      elapsedSec: 240,
    });
    assert.equal(updatedDraft.id, draft.id);

    const first = submitShenlunAttempt(db, {
      questionKey: qk,
      paperId: "jiangsu-a-2025",
      mode: "initial",
      inputMedium: "keyboard",
      answerText: updatedDraft.answerText,
      charCount: 21,
      gridCells: 21,
      elapsedSec: 300,
    });
    assert.equal(first.mode, "initial");

    // Draft should be cleared on submit
    const wsAfterSubmit = getShenlunQuestionWorkspaceData(db, qk, "jiangsu-a-2025");
    assert.equal(wsAfterSubmit.draft, null);
    assert.equal(wsAfterSubmit.attempts.length, 1);

    upsertShenlunReview(db, {
      attemptId: first.id,
      questionKey: qk,
      itemKind: "point",
      itemId: "q1-p1",
      status: "covered",
    });
    upsertShenlunReview(db, {
      attemptId: first.id,
      questionKey: qk,
      itemKind: "point",
      itemId: "q1-p4",
      status: "missed",
      errorCauses: ["material-miss", "process-as-result"],
      note: "漏了自贡恐龙IP",
    });

    const archive1 = listShenlunErrorArchive(db);
    assert.equal(archive1.length, 1);
    assert.deepEqual(archive1[0]?.errorCauses, ["material-miss", "process-as-result"]);

    const overview1 = getShenlunOverviewSnapshot(db);
    assert.equal(overview1.questions[qk]?.stage, "needs-revision");
    assert.equal(overview1.errorCauseCounts["material-miss"], 1);

    // Paper mode revision clears the error once reviewed as covered
    const rev = submitShenlunAttempt(db, {
      questionKey: qk,
      paperId: "jiangsu-a-2025",
      mode: "revision",
      inputMedium: "paper",
      answerText: "",
      charCount: 230,
      gridCells: 240,
      elapsedSec: 600,
      now: Date.now() + 1000,
    });
    assert.equal(rev.inputMedium, "paper");
    upsertShenlunReview(db, {
      attemptId: rev.id,
      questionKey: qk,
      itemKind: "point",
      itemId: "q1-p4",
      status: "covered",
    });

    const overview2 = getShenlunOverviewSnapshot(db);
    assert.equal(overview2.questions[qk]?.stage, "revised");
    assert.equal(listShenlunErrorArchive(db).length, 0);

    db.close();
  } finally {
    cleanup();
  }
});

test("annotations, paper sessions, prefs, and idempotent legacy migration", () => {
  const { file, cleanup } = makeTempDb();
  try {
    const db = openLearningWriter(file);

    const ann = upsertShenlunAnnotation(db, {
      questionKey: "zhejiang-a-2026/q2",
      paperId: "zhejiang-a-2026",
      materialId: "m3",
      paragraphId: "m3-p2",
      startOffset: 0,
      endOffset: 12,
      quote: "中国电力扬帆出海",
      tag: "quote",
      refinedPhrase: "电力装备出海提升国际竞争力",
      starred: true,
    });
    assert.equal(ann.starred, true);
    assert.equal(listShenlunAnnotations(db, { starredOnly: true }).length, 1);
    assert.equal(deleteShenlunAnnotation(db, ann.id), true);

    const ses = startShenlunPaperSession(db, {
      paperId: "zhejiang-a-2026",
      province: "zhejiang-a",
      examMode: true,
    });
    assert.equal(ses.completedAt, null);
    const done = finishShenlunPaperSession(db, ses.id, "complete");
    assert.ok(done?.completedAt);

    setShenlunPref(db, "province", "zhejiang-a");
    assert.equal(getShenlunOverviewSnapshot(db).prefs.province, "zhejiang-a");

    const legacyPayload: Record<string, string> = {
      "kg:shenlun:v1": JSON.stringify({
        schemaVersion: 1,
        questions: {
          "jiangsu-a-2024/q1": {
            attempts: [
              {
                id: "leg_1",
                mode: "initial",
                text: "旧系统作答文本",
                submittedAt: 1700000000000,
                pointReviews: {
                  "q1-p1": { status: "missed", cause: "missing-point" },
                },
              },
            ],
          },
        },
      }),
      "kg:tutorial:v1:shenlun-fangfa": JSON.stringify({
        pages: { "slm-01": { read: true, readPercent: 100 } },
      }),
    };

    const m1 = migrateLegacyShenlunLocalStorage(db, legacyPayload);
    assert.equal(m1.importedAttempts, 1);
    assert.equal(m1.importedReviews, 1);
    assert.equal(m1.importedMethodLessons, 1);

    // Second run is strictly idempotent
    const m2 = migrateLegacyShenlunLocalStorage(db, legacyPayload);
    assert.equal(m2.migratedKeys.length, 0);
    assert.equal(m2.importedAttempts, 0);

    db.close();
  } finally {
    cleanup();
  }
});

test("essay studio v3 work and custom assets CRUD", () => {
  const { file, cleanup } = makeTempDb();
  try {
    const db = openLearningWriter(file);

    const w1 = saveShenlunEssayWork(db, {
      questionKey: "zhejiang-a-2026/q3",
      drillJson: JSON.stringify({ themePassed: true, skeletonPassed: true }),
      templateId: "dual-ab",
      genre: "议论文",
    });
    assert.equal(w1.templateId, "dual-ab");

    // Partial update preserves drillJson
    const w2 = saveShenlunEssayWork(db, {
      questionKey: "zhejiang-a-2026/q3",
      slotsJson: JSON.stringify({ title: "以电力自由筑牢产业竞争优势" }),
    });
    assert.ok(w2.drillJson?.includes("themePassed"));
    assert.ok(w2.slotsJson?.includes("电力自由"));

    const asset = upsertShenlunEssayAsset(db, {
      kind: "custom_material",
      title: "浙江绿电微电网案例",
      theme: "生态绿色",
      payloadJson: JSON.stringify({ text: "绿色微电网降本降碳" }),
    });
    assert.equal(asset.kind, "custom_material");

    const snap = getShenlunEssayStudioSnapshot(db);
    assert.ok(snap.workByQuestion["zhejiang-a-2026/q3"]);
    assert.equal(snap.assets.length, 1);

    assert.equal(deleteShenlunEssayAsset(db, asset.id), true);
    assert.equal(getShenlunEssayStudioSnapshot(db).assets.length, 0);

    db.close();
  } finally {
    cleanup();
  }
});

test("small studio v5 work, micro drills, and expectedItemCounts stage guard", () => {
  const { file, cleanup } = makeTempDb();
  try {
    // v1 readonly safety for small studio
    const v1 = new DatabaseSync(file);
    v1.exec(`CREATE TABLE schema_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
    v1.close();
    const ro = new DatabaseSync(file, { readOnly: true });
    const emptySmall = getShenlunSmallStudioSnapshot(ro);
    assert.deepEqual(emptySmall.workByQuestion, {});
    assert.deepEqual(emptySmall.microDrills, []);
    ro.close();

    const db = openLearningWriter(file);
    const w1 = saveShenlunSmallWork(db, {
      questionKey: "jiangsu-a-2025/q1",
      auditJson: JSON.stringify({ checked: true }),
    });
    assert.ok(w1.auditJson?.includes("checked"));

    const w2 = saveShenlunSmallWork(db, {
      questionKey: "jiangsu-a-2025/q1",
      bucketsJson: JSON.stringify([{ id: "g1", label: "沉浸展陈" }]),
    });
    assert.ok(w2.auditJson?.includes("checked"));
    assert.ok(w2.bucketsJson?.includes("沉浸展陈"));

    const drill = recordShenlunMicroDrill(db, {
      skillKind: "trap-hunt",
      totalCount: 5,
      correctCount: 4,
      payloadJson: JSON.stringify({ elapsedSec: 95 }),
    });
    assert.equal(drill.correctCount, 4);

    const snap = getShenlunSmallStudioSnapshot(db);
    assert.ok(snap.workByQuestion["jiangsu-a-2025/q1"]);
    assert.equal(snap.microDrills.length, 1);

    // Partial review guard when expectedItemCounts is passed
    const att = submitShenlunAttempt(db, {
      questionKey: "jiangsu-a-2025/q1",
      paperId: "jiangsu-a-2025",
      mode: "initial",
      inputMedium: "keyboard",
      answerText: "南京沉浸展陈。",
      charCount: 7,
      gridCells: 7,
      elapsedSec: 60,
    });
    upsertShenlunReview(db, {
      attemptId: att.id,
      questionKey: "jiangsu-a-2025/q1",
      itemKind: "point",
      itemId: "q1-p1",
      status: "covered",
    });

    const ovWithExpect = getShenlunOverviewSnapshot(db, {
      expectedItemCounts: { "jiangsu-a-2025/q1": 5 },
    });
    assert.equal(ovWithExpect.questions["jiangsu-a-2025/q1"]?.stage, "reviewing");

    // 轻查询与显式列投影总览一致性
    saveShenlunDraft(db, {
      questionKey: "jiangsu-a-2025/q2",
      paperId: "jiangsu-a-2025",
      inputMedium: "keyboard",
      answerText: "草稿正文",
      charCount: 4,
      gridCells: 4,
      elapsedSec: 15,
    });
    assert.deepEqual(listShenlunSubmittedQuestionKeys(db), ["jiangsu-a-2025/q1"]);
    assert.deepEqual(getShenlunPaperQuestionStages(db, "jiangsu-a-2025"), {
      "jiangsu-a-2025/q1": "submitted",
      "jiangsu-a-2025/q2": "draft",
    });

    // 模考 session 隔离：历史自由练记录不污染新模考答题卡
    const examSession = startShenlunPaperSession(db, {
      paperId: "jiangsu-a-2025",
      province: "jiangsu-a",
      examMode: true,
    });
    assert.deepEqual(
      getShenlunPaperQuestionStages(db, "jiangsu-a-2025", {
        paperSessionId: examSession.id,
      }),
      {},
    );
    submitShenlunAttempt(db, {
      questionKey: "jiangsu-a-2025/q2",
      paperId: "jiangsu-a-2025",
      paperSessionId: examSession.id,
      mode: "initial",
      inputMedium: "keyboard",
      answerText: "模考作答",
      charCount: 4,
      gridCells: 4,
      elapsedSec: 90,
    });
    assert.deepEqual(
      getShenlunPaperQuestionStages(db, "jiangsu-a-2025", {
        paperSessionId: examSession.id,
      }),
      {
        "jiangsu-a-2025/q2": "submitted",
      },
    );

    const ovFinal = getShenlunOverviewSnapshot(db);
    assert.ok(ovFinal.pendingReviewQuestionKeys.includes("jiangsu-a-2025/q2"));
    assert.equal(ovFinal.microDrillsSummary.totalRuns, 1);
    assert.equal(ovFinal.microDrillsSummary.totalCorrect, 4);

    assert.throws(
      () =>
        upsertShenlunReview(db, {
          attemptId: att.id,
          questionKey: "jiangsu-a-2025/q1",
          itemKind: "point",
          itemId: "q1-p1",
          status: "invalid-status" as never,
        }),
      /无效的自评状态/,
    );
    assert.throws(
      () =>
        upsertShenlunAnnotation(db, {
          questionKey: "jiangsu-a-2025/q1",
          paperId: "jiangsu-a-2025",
          materialId: "m1",
          paragraphId: "p1",
          startOffset: 0,
          endOffset: 2,
          quote: "摘录",
          tag: "invalid-tag" as never,
        }),
      /不支持的批注标签/,
    );
    assert.throws(
      () =>
        recordShenlunMicroDrill(db, {
          skillKind: "invalid-skill" as never,
          totalCount: 3,
          correctCount: 2,
        }),
      /无效的微练技能类型/,
    );

    db.close();
  } finally {
    cleanup();
  }
});

test("schema v9 ai feedback, batch reviews, unreviewed revision preserves error archive, stage precedence, and draft isolation", () => {
  const { file, cleanup } = makeTempDb();
  try {
    const db = openLearningWriter(file);
    const qk = "zhejiang-a-2026/q1";
    const paperId = "zhejiang-a-2026";

    // Free-practice draft vs exam session draft isolation
    const freeDraft = saveShenlunDraft(db, {
      questionKey: qk,
      paperId,
      answerText: "自由练习草稿",
      charCount: 6,
      gridCells: 6,
      elapsedSec: 30,
      now: 1000,
    });
    const session = startShenlunPaperSession(db, {
      paperId,
      province: "zhejiang-a",
      examMode: true,
      now: 2000,
    });
    const examDraft = saveShenlunDraft(db, {
      questionKey: qk,
      paperId,
      paperSessionId: session.id,
      answerText: "考场模考草稿",
      charCount: 6,
      gridCells: 6,
      elapsedSec: 45,
      now: 3000,
    });
    assert.notEqual(freeDraft.id, examDraft.id);
    assert.equal(getShenlunQuestionWorkspaceData(db, qk, paperId).draft?.id, examDraft.id);

    // Submit exam attempt clears only exam draft
    const first = submitShenlunAttempt(db, {
      questionKey: qk,
      paperId,
      paperSessionId: session.id,
      mode: "initial",
      inputMedium: "keyboard",
      answerText: "一稿内容",
      charCount: 4,
      gridCells: 4,
      elapsedSec: 120,
      now: 4000,
    });
    finishShenlunPaperSession(db, session.id, "complete", 5000);
    // Free-practice draft remains intact
    assert.equal(getShenlunQuestionWorkspaceData(db, qk, paperId).draft?.id, freeDraft.id);

    // Partial review (1 of 3 points marked missed) keeps stage = reviewing
    upsertShenlunReview(db, {
      attemptId: first.id,
      questionKey: qk,
      itemKind: "point",
      itemId: "q1-p1",
      status: "missed",
      errorCauses: ["material-miss"],
      note: "漏掉核心对策",
      now: 6000,
    });
    const ovPartial = getShenlunOverviewSnapshot(db, {
      expectedItemCounts: { [qk]: 3 },
    });
    assert.equal(ovPartial.questions[qk]?.stage, "reviewing");
    assert.ok(ovPartial.pendingReviewQuestionKeys.includes(qk));

    // Batch upsert remaining points completes review -> needs-revision
    const batch = batchUpsertShenlunReviews(
      db,
      [
        {
          attemptId: first.id,
          questionKey: qk,
          itemKind: "point",
          itemId: "q1-p2",
          status: "covered",
        },
        {
          attemptId: first.id,
          questionKey: qk,
          itemKind: "point",
          itemId: "q1-p3",
          status: "covered",
        },
      ],
      7000,
    );
    assert.equal(batch.length, 2);

    // Save AI feedback
    const fb = upsertShenlunAiFeedback(db, {
      attemptId: first.id,
      questionKey: qk,
      style: "standard",
      rawText: "总评：要点漏掉第1条。",
      estimatedScore: 14.5,
      tier: "二类",
      summary: "要点较准但漏第一点",
      topActions: ["补齐第1点"],
      parsedJson: JSON.stringify({ estimatedScore: 14.5 }),
      now: 7500,
    });
    assert.equal(fb.estimatedScore, 14.5);
    assert.equal(
      getShenlunQuestionWorkspaceData(db, qk, paperId).aiFeedbackByAttempt[first.id]?.tier,
      "二类",
    );

    // Submitting unreviewed revision preserves prior error archive & counts
    const rev = submitShenlunAttempt(db, {
      questionKey: qk,
      paperId,
      mode: "revision",
      inputMedium: "keyboard",
      answerText: "二稿修改内容",
      charCount: 6,
      gridCells: 6,
      elapsedSec: 200,
      now: 8000,
    });
    assert.equal(listShenlunErrorArchive(db).length, 1);
    const ovDuringUnreviewedRev = getShenlunOverviewSnapshot(db, {
      expectedItemCounts: { [qk]: 3 },
    });
    assert.equal(ovDuringUnreviewedRev.questions[qk]?.stage, "reviewing");
    assert.equal(ovDuringUnreviewedRev.errorCauseCounts["material-miss"], 1);

    // Reviewing revision as all covered clears error archive & flips stage to revised
    batchUpsertShenlunReviews(
      db,
      [
        { attemptId: rev.id, questionKey: qk, itemKind: "point", itemId: "q1-p1", status: "covered" },
        { attemptId: rev.id, questionKey: qk, itemKind: "point", itemId: "q1-p2", status: "covered" },
        { attemptId: rev.id, questionKey: qk, itemKind: "point", itemId: "q1-p3", status: "covered" },
      ],
      9000,
    );
    assert.equal(listShenlunErrorArchive(db).length, 0);
    const ovFinal2 = getShenlunOverviewSnapshot(db, {
      expectedItemCounts: { [qk]: 3 },
    });
    assert.equal(ovFinal2.questions[qk]?.stage, "revised");

    // Cross-question paper annotations
    upsertShenlunAnnotation(db, {
      questionKey: `${paperId}/q2`,
      paperId,
      materialId: "m1",
      paragraphId: "m1-p1",
      startOffset: 0,
      endOffset: 4,
      quote: "共享划词",
      tag: "measure",
    });
    const wsQ1 = getShenlunQuestionWorkspaceData(db, qk, paperId);
    assert.equal(wsQ1.annotations.length, 0);
    assert.equal(wsQ1.paperAnnotations.length, 1);

    assert.equal(deleteShenlunAiFeedback(db, first.id), true);

    db.close();
  } finally {
    cleanup();
  }
});

test("finishShenlunPaperSession complete 自动提交同场模考的非空草稿，abandon 不转交且固定 id 素材幂等", () => {
  const { file, cleanup } = makeTempDb();
  try {
    const db = openLearningWriter(file);
    const paperId = "jiangsu-a-2026";
    const session = startShenlunPaperSession(db, {
      paperId,
      province: "jiangsu-a",
      examMode: true,
      now: 10_000,
    });

    // q1: 键盘有内容草稿（切题后未手动点提交）
    saveShenlunDraft(db, {
      questionKey: `${paperId}/q1`,
      paperId,
      paperSessionId: session.id,
      inputMedium: "keyboard",
      answerText: "第一题模考草稿正文",
      charCount: 9,
      gridCells: 9,
      elapsedSec: 420,
      now: 11_000,
    });
    // q2: 纸笔模式有估算字数草稿
    saveShenlunDraft(db, {
      questionKey: `${paperId}/q2`,
      paperId,
      paperSessionId: session.id,
      inputMedium: "paper",
      answerText: "",
      charCount: 250,
      gridCells: 250,
      elapsedSec: 600,
      now: 12_000,
    });
    // q3: 空白草稿（交卷后应清理，不得生成提交）
    saveShenlunDraft(db, {
      questionKey: `${paperId}/q3`,
      paperId,
      paperSessionId: session.id,
      inputMedium: "keyboard",
      answerText: "   ",
      charCount: 0,
      gridCells: 0,
      elapsedSec: 10,
      now: 13_000,
    });
    // q4: 已手动提交的题
    submitShenlunAttempt(db, {
      questionKey: `${paperId}/q4`,
      paperId,
      paperSessionId: session.id,
      mode: "initial",
      inputMedium: "keyboard",
      answerText: "大作文完整答卷",
      charCount: 7,
      gridCells: 7,
      elapsedSec: 2400,
      now: 14_000,
    });

    const finished = finishShenlunPaperSession(db, session.id, "complete", 15_000);
    assert.ok(finished?.completedAt === 15_000);

    const report = getShenlunPaperSessionReport(db, session.id);
    assert.ok(report !== null);
    assert.equal(report.items.length, 3);
    assert.equal(report.totalChars, 9 + 250 + 7);
    assert.equal(report.totalQuestionElapsedSec, 420 + 600 + 2400);
    assert.equal(report.wallElapsedSec, 5);

    const stages = getShenlunPaperQuestionStages(db, paperId, {
      paperSessionId: session.id,
    });
    assert.deepEqual(stages, {
      [`${paperId}/q1`]: "submitted",
      [`${paperId}/q2`]: "submitted",
      [`${paperId}/q4`]: "submitted",
    });

    const q1Ws = getShenlunQuestionWorkspaceData(db, `${paperId}/q1`, paperId);
    assert.equal(q1Ws.draft, null);
    assert.equal(q1Ws.attempts.length, 1);
    assert.equal(q1Ws.attempts[0]?.answerText, "第一题模考草稿正文");
    assert.equal(q1Ws.attempts[0]?.elapsedSec, 420);

    const q3Ws = getShenlunQuestionWorkspaceData(db, `${paperId}/q3`, paperId);
    assert.equal(q3Ws.draft, null);
    assert.equal(q3Ws.attempts.length, 0);

    // abandon 不得把草稿转成提交
    const session2 = startShenlunPaperSession(db, {
      paperId: "zhejiang-a-2026",
      province: "zhejiang-a",
      examMode: true,
      now: 20_000,
    });
    saveShenlunDraft(db, {
      questionKey: "zhejiang-a-2026/q1",
      paperId: "zhejiang-a-2026",
      paperSessionId: session2.id,
      inputMedium: "keyboard",
      answerText: "放弃前的草稿",
      charCount: 6,
      gridCells: 6,
      elapsedSec: 30,
      now: 21_000,
    });
    finishShenlunPaperSession(db, session2.id, "abandon", 22_000);
    const zjWs = getShenlunQuestionWorkspaceData(db, "zhejiang-a-2026/q1", "zhejiang-a-2026");
    assert.equal(zjWs.attempts.length, 0);

    // 固定 id 素材 upsert 幂等去重
    upsertShenlunEssayAsset(db, {
      id: "ann-slann-1",
      kind: "custom_material",
      title: "好句标题",
      theme: "做法/对策",
      payloadJson: JSON.stringify({ text: "规范表达 A" }),
      now: 30_000,
    });
    upsertShenlunEssayAsset(db, {
      id: "ann-slann-1",
      kind: "custom_material",
      title: "好句标题",
      theme: "做法/对策",
      payloadJson: JSON.stringify({ text: "规范表达 A" }),
      now: 31_000,
    });
    const assets = getShenlunEssayStudioSnapshot(db).assets;
    assert.equal(assets.filter((a) => a.id === "ann-slann-1").length, 1);

    db.close();
  } finally {
    cleanup();
  }
});

test("deleteShenlunAttempt 级联清理自评与 AI 批改并拒绝删除草稿", () => {
  const { file, cleanup } = makeTempDb();
  try {
    const db = openLearningWriter(file);
    const paperId = "jiangsu-a-2026";
    const qk = `${paperId}/q1`;

    const draft = saveShenlunDraft(db, {
      questionKey: qk,
      paperId,
      inputMedium: "keyboard",
      answerText: "草稿内容",
      charCount: 4,
      gridCells: 4,
      elapsedSec: 10,
    });
    assert.equal(deleteShenlunAttempt(db, draft.id), false);

    const att = submitShenlunAttempt(db, {
      questionKey: qk,
      paperId,
      mode: "initial",
      inputMedium: "keyboard",
      answerText: "1",
      charCount: 1,
      gridCells: 1,
      elapsedSec: 5,
    });
    upsertShenlunReview(db, {
      attemptId: att.id,
      questionKey: qk,
      itemKind: "point",
      itemId: "q1-p1",
      status: "missed",
      errorCauses: ["material-miss"],
    });
    upsertShenlunAiFeedback(db, {
      attemptId: att.id,
      questionKey: qk,
      style: "standard",
      rawText: "AI 评语",
      estimatedScore: 2,
      tier: "待提升",
      summary: "内容过短",
      topActions: ["补充要点"],
      parsedJson: null,
    });

    assert.equal(getShenlunOverviewSnapshot(db).questions[qk]?.submittedCount, 1);
    assert.equal(deleteShenlunAttempt(db, att.id), true);
    assert.equal(deleteShenlunAttempt(db, att.id), false);

    const wsAfter = getShenlunQuestionWorkspaceData(db, qk, paperId);
    assert.equal(wsAfter.attempts.length, 0);
    assert.deepEqual(wsAfter.reviewsByAttempt, {});
    assert.deepEqual(wsAfter.aiFeedbackByAttempt, {});
    assert.equal(getShenlunOverviewSnapshot(db).questions[qk], undefined);

    db.close();
  } finally {
    cleanup();
  }
});

test("P0-1: 整卷模考未交卷阶段修改同题二次保存原位更新且交卷合并草稿不产生重复脏记录", () => {
  const { file, cleanup } = makeTempDb();
  try {
    const db = openLearningWriter(file);
    const paperId = "jiangsu-a-2025";
    const q1 = `${paperId}/q1`;
    const q2 = `${paperId}/q2`;

    const session = startShenlunPaperSession(db, {
      paperId,
      province: "jiangsu-a",
      examMode: true,
      now: 10_000,
    });

    // Q1 首次保存
    const firstSave = submitShenlunAttempt(db, {
      questionKey: q1,
      paperId,
      paperSessionId: session.id,
      mode: "initial",
      inputMedium: "keyboard",
      answerText: "第一版 Q1 模考答卷，共八十字核心内容。",
      charCount: 19,
      gridCells: 21,
      elapsedSec: 300,
      now: 11_000,
    });

    // 切去 Q2 写草稿后再切回 Q1 修改并二次保存
    saveShenlunDraft(db, {
      questionKey: q2,
      paperId,
      paperSessionId: session.id,
      inputMedium: "keyboard",
      answerText: "Q2 模考草稿内容",
      charCount: 7,
      gridCells: 9,
      elapsedSec: 200,
      now: 12_000,
    });
    saveShenlunDraft(db, {
      questionKey: q1,
      paperId,
      paperSessionId: session.id,
      inputMedium: "keyboard",
      answerText: "第二版 Q1 模考修改后答卷，补充了基层治理与数字赋能。",
      charCount: 26,
      gridCells: 28,
      elapsedSec: 420,
      now: 13_000,
    });
    const secondSave = submitShenlunAttempt(db, {
      questionKey: q1,
      paperId,
      paperSessionId: session.id,
      mode: "initial",
      inputMedium: "keyboard",
      answerText: "第二版 Q1 模考修改后答卷，补充了基层治理与数字赋能。",
      charCount: 26,
      gridCells: 28,
      elapsedSec: 420,
      now: 14_000,
    });

    // 同场二次保存必须原位复用同一条 attempt id，绝不产生重复脏记录
    assert.equal(secondSave.id, firstSave.id);
    assert.equal(secondSave.answerText, "第二版 Q1 模考修改后答卷，补充了基层治理与数字赋能。");

    const wsQ1 = getShenlunQuestionWorkspaceData(db, q1, paperId);
    assert.equal(wsQ1.draft, null);
    assert.equal(
      wsQ1.attempts.filter((a) => a.paperSessionId === session.id).length,
      1,
    );

    // 若 Q1 又改了草稿未手动点保存、直接统一交卷，也应原位更新而不重复插入
    saveShenlunDraft(db, {
      questionKey: q1,
      paperId,
      paperSessionId: session.id,
      inputMedium: "keyboard",
      answerText: "第三版 Q1 交卷前最终定稿。",
      charCount: 13,
      gridCells: 15,
      elapsedSec: 480,
      now: 15_000,
    });
    finishShenlunPaperSession(db, session.id, "complete", 16_000);

    const wsQ1After = getShenlunQuestionWorkspaceData(db, q1, paperId);
    assert.equal(wsQ1After.draft, null);
    assert.equal(wsQ1After.attempts.length, 1);
    assert.equal(wsQ1After.attempts[0]?.id, firstSave.id);
    assert.equal(wsQ1After.attempts[0]?.answerText, "第三版 Q1 交卷前最终定稿。");

    const report = getShenlunPaperSessionReport(db, session.id);
    assert.ok(report);
    assert.equal(report.items.length, 2);
    assert.equal(
      report.items.find((i) => i.questionKey === q1)?.charCount,
      13,
    );
    assert.equal(
      report.items.find((i) => i.questionKey === q2)?.charCount,
      7,
    );

    db.close();
  } finally {
    cleanup();
  }
});

test("Batch 3: 原子单卡更新 upsertShenlunArsenalSrsCard / Outline / ExamPause 多 key 合并无丢失", () => {
  const { file, cleanup } = makeTempDb();
  const db = openLearningWriter(file);
  try {
    upsertShenlunArsenalSrsCard(db, {
      cardId: "card-a",
      entry: { due: 1000, lastReviewedAt: 900, level: 1, reps: 1, lapses: 0 },
      mastered: true,
      now: 1000,
    });
    upsertShenlunArsenalSrsCard(db, {
      cardId: "card-b",
      entry: { due: 2000, lastReviewedAt: 1800, level: 2, reps: 3, lapses: 0 },
      mastered: false,
      now: 1800,
    });
    upsertShenlunArsenalSrsCard(db, {
      cardId: "card-a",
      entry: { due: 3000, lastReviewedAt: 2500, level: 0, reps: 2, lapses: 1 },
      mastered: false,
      now: 2500,
    });
    upsertShenlunArsenalSrsCard(db, {
      cardId: "card-c",
      entry: { due: 4000, lastReviewedAt: 3500, level: 3, reps: 4, lapses: 0 },
      mastered: true,
      now: 3500,
    });

    upsertShenlunEssayOutline(db, {
      drillId: "d1",
      outline: {
        pickedTheme: "双主题 AB",
        title: "标题一",
        thesis: "总论点一",
        pts: ["分一", "分二", "分三"],
        updatedAt: 1000,
      },
      now: 1000,
    });
    upsertShenlunEssayOutline(db, {
      drillId: "d2",
      outline: {
        pickedTheme: "单主题",
        title: "标题二",
        thesis: "总论点二",
        pts: ["甲", "乙", "丙"],
        updatedAt: 2000,
      },
      now: 2000,
    });

    upsertShenlunExamPause(db, {
      sessionId: "ses-1",
      pauseState: { pauseCount: 1, pausedTotalSec: 60, pausedAt: null },
      now: 1000,
    });
    upsertShenlunExamPause(db, {
      sessionId: "ses-2",
      pauseState: { pauseCount: 2, pausedTotalSec: 180, pausedAt: 2000 },
      now: 2000,
    });

    const ov = getShenlunOverviewSnapshot(db);
    const srs = ov.prefs.arsenal_srs as Record<string, { due: number }>;
    assert.equal(srs["card-a"]?.due, 3000);
    assert.equal(srs["card-b"]?.due, 2000);
    assert.equal(srs["card-c"]?.due, 4000);
    assert.deepEqual(ov.prefs.arsenal_mastered, ["card-c"]);

    const outlines = ov.prefs.drills_essay_outlines as Record<string, { title: string }>;
    assert.equal(outlines.d1?.title, "标题一");
    assert.equal(outlines.d2?.title, "标题二");

    const pauses = ov.prefs.exam_session_pauses as Record<string, { pauseCount: number }>;
    assert.equal(pauses["ses-1"]?.pauseCount, 1);
    assert.equal(pauses["ses-2"]?.pauseCount, 2);

    db.close();
  } finally {
    cleanup();
  }
});


