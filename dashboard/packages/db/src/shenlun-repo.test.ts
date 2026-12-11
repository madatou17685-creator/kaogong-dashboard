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
  deleteShenlunEssayAsset,
  finishShenlunPaperSession,
  getShenlunEssayStudioSnapshot,
  getShenlunOverviewSnapshot,
  getShenlunPaperQuestionStages,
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
  upsertShenlunEssayAsset,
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

