import assert from "node:assert/strict";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import test, { after, before } from "node:test";
import { computeNextSrsEntry } from "../../lib/shenlun-arsenal-srs.ts";
import { openFileTestDb } from "../../../../../packages/db/src/testing.ts";
import {
  getNextCacheSpies,
  installNextRouteTestHooks,
  resetNextCacheSpies,
} from "../../test-helpers/next-route-harness.ts";

installNextRouteTestHooks();

const TMP_DIR = path.join(
  "/tmp",
  `kaogong-api-int-${process.pid}-${Date.now()}`,
);
const FENBI_DB = path.join(TMP_DIR, "fenbi.db");
const LEARNING_DB = path.join(TMP_DIR, "learning.db");
const MISSING_FENBI_DB = path.join(TMP_DIR, "missing-fenbi.db");

const SAVED_ENV = {
  DB_PATH: process.env.DB_PATH,
  KG_LEARNING_DB_PATH: process.env.KG_LEARNING_DB_PATH,
  KG_ALLOWED_HOSTS: process.env.KG_ALLOWED_HOSTS,
  NODE_ENV: process.env.NODE_ENV,
};

const BASE_ORIGIN = "http://127.0.0.1:3199";

function sameOriginHeaders(extra?: Record<string, string>): Headers {
  return new Headers({
    host: "127.0.0.1:3199",
    origin: BASE_ORIGIN,
    "content-type": "application/json",
    ...extra,
  });
}

function makePost(
  pathname: string,
  body: unknown,
  headers?: Headers,
): Request {
  return new Request(`${BASE_ORIGIN}${pathname}`, {
    method: "POST",
    headers: headers ?? sameOriginHeaders(),
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

function makeGet(pathnameWithQuery: string): Request {
  return new Request(`${BASE_ORIGIN}${pathnameWithQuery}`, {
    method: "GET",
    headers: { host: "127.0.0.1:3199" },
  });
}

type LearningRouteMod = typeof import("./learning/route.ts");
type HealthRouteMod = typeof import("./health/route.ts");
type ShenlunRouteMod = typeof import("./shenlun/route.ts");
type PracticeQueueRouteMod = typeof import("./practice/queue/route.ts");
type TutorialsSearchRouteMod = typeof import("./tutorials/search/route.ts");
type SyncRouteMod = typeof import("./sync/route.ts");
type SettingsActionsMod = typeof import("../(dashboard)/settings/actions.ts");
type UserExamPrefsMod = typeof import("../../lib/queries/user-exam-prefs.ts");

let learningRoute: LearningRouteMod;
let healthRoute: HealthRouteMod;
let shenlunRoute: ShenlunRouteMod;
let practiceQueueRoute: PracticeQueueRouteMod;
let tutorialsSearchRoute: TutorialsSearchRouteMod;
let syncRoute: SyncRouteMod;
let settingsActions: SettingsActionsMod;
let userExamPrefs: UserExamPrefsMod;

before(async () => {
  mkdirSync(TMP_DIR, { recursive: true });
  const fenbi = openFileTestDb(FENBI_DB);
  fenbi.close();

  process.env.DB_PATH = FENBI_DB;
  process.env.KG_LEARNING_DB_PATH = LEARNING_DB;
  process.env.KG_ALLOWED_HOSTS = "127.0.0.1:3199,localhost:3199";

  learningRoute = await import("./learning/route.ts");
  healthRoute = await import("./health/route.ts");
  shenlunRoute = await import("./shenlun/route.ts");
  practiceQueueRoute = await import("./practice/queue/route.ts");
  tutorialsSearchRoute = await import("./tutorials/search/route.ts");
  syncRoute = await import("./sync/route.ts");
  settingsActions = await import("../(dashboard)/settings/actions.ts");
  userExamPrefs = await import("../../lib/queries/user-exam-prefs.ts");
});

after(() => {
  for (const [key, val] of Object.entries(SAVED_ENV)) {
    if (val === undefined) delete process.env[key];
    else process.env[key] = val;
  }
  rmSync(TMP_DIR, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------
// 1. /api/practice/queue & /api/tutorials/search（只读 + 不触发建库）
// ---------------------------------------------------------------------------

test("GET /api/practice/queue: 非法 mode 返回 400；合法组卷返回 200 且不创建 learning.db", async () => {
  const bad = await practiceQueueRoute.GET(
    makeGet("/api/practice/queue?mode=bogus"),
  );
  assert.equal(bad.status, 400);
  assert.equal(bad.headers.get("cache-control"), "no-store");

  const ok = await practiceQueueRoute.GET(
    makeGet(
      "/api/practice/queue?mode=recognize&course=ziliaofenxi&size=4&seed=42",
    ),
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("cache-control"), "no-store");
  const json = (await ok.json()) as {
    mode: string;
    courseKey: string;
    poolTotal: number;
    items: unknown[];
  };
  assert.equal(json.mode, "recognize");
  assert.equal(json.courseKey, "ziliaofenxi");
  assert.ok(json.poolTotal > 0);
  assert.ok(json.items.length > 0 && json.items.length <= 4);
  assert.equal(
    existsSync(LEARNING_DB),
    false,
    "只读组卷不得触发创建空白 learning.db",
  );
});

test("GET /api/tutorials/search: 空词返回空数组；单课与 scope=all 返回匹配结果", async () => {
  const empty = await tutorialsSearchRoute.GET(
    makeGet("/api/tutorials/search?q="),
  );
  assert.equal(empty.status, 200);
  assert.deepEqual(((await empty.json()) as { results: unknown[] }).results, []);

  const single = await tutorialsSearchRoute.GET(
    makeGet("/api/tutorials/search?key=ziliaofenxi&q=%E5%9F%BA%E6%9C%9F"),
  );
  assert.equal(single.status, 200);
  const singleJson = (await single.json()) as {
    scope: string;
    key: string;
    results: unknown[];
  };
  assert.equal(singleJson.scope, "key");
  assert.equal(singleJson.key, "ziliaofenxi");
  assert.ok(singleJson.results.length > 0);

  const globalRes = await tutorialsSearchRoute.GET(
    makeGet(
      "/api/tutorials/search?scope=all&q=%E5%A2%9E%E9%95%BF%E7%8E%87",
    ),
  );
  assert.equal(globalRes.status, 200);
  const globalJson = (await globalRes.json()) as {
    scope: string;
    key: string | null;
    results: Array<{ tutorialKey?: string }>;
  };
  assert.equal(globalJson.scope, "all");
  assert.equal(globalJson.key, null);
  assert.ok(globalJson.results.length > 0);
  assert.ok(typeof globalJson.results[0]?.tutorialKey === "string");
});

// ---------------------------------------------------------------------------
// 2. /api/learning（同源校验 / 入参校验 / 写入持久化）
// ---------------------------------------------------------------------------

test("POST /api/learning: 跨源拒绝 403、畸形入参拒绝 400、合法写入持久化并可读回", async () => {
  const crossOrigin = await learningRoute.POST(
    makePost(
      "/api/learning",
      { action: "visit", courseKey: "ziliaofenxi", lessonId: "zl-c1-p1" },
      new Headers({
        host: "127.0.0.1:3199",
        origin: "http://evil.example",
        "content-type": "application/json",
      }),
    ),
  );
  assert.equal(crossOrigin.status, 403);

  const missingAction = await learningRoute.POST(
    makePost("/api/learning", { courseKey: "ziliaofenxi" }),
  );
  assert.equal(missingAction.status, 400);

  const badDrill = await learningRoute.POST(
    makePost("/api/learning", {
      action: "drill-run",
      id: "d-bad-1",
      courseKey: "ziliaofenxi",
      kind: "practice",
      size: 5,
      correct: 8,
      durationMs: 1000,
    }),
  );
  assert.equal(badDrill.status, 400);

  const badFuture = await learningRoute.POST(
    makePost("/api/learning", {
      action: "answer",
      courseKey: "ziliaofenxi",
      questionId: "q-bad-ts",
      choice: "A",
      correct: true,
      at: Date.UTC(2099, 0, 1),
    }),
  );
  assert.equal(badFuture.status, 400);

  // 合法写入：答题 + 笔记 + 速算状态
  const ansRes = await learningRoute.POST(
    makePost("/api/learning", {
      action: "answer",
      courseKey: "ziliaofenxi",
      questionId: "int-q-1",
      lessonId: "zl-c1-p1",
      source: "lesson",
      choice: "B",
      correct: false,
      durationMs: 18500,
      errorTags: ["公式记错"],
    }),
  );
  assert.equal(ansRes.status, 200);
  const ansJson = (await ansRes.json()) as { ok: boolean };
  assert.equal(ansJson.ok, true);

  const noteRes = await learningRoute.POST(
    makePost("/api/learning", {
      action: "note",
      courseKey: "ziliaofenxi",
      targetId: "int-q-1",
      lessonId: "zl-c1-p1",
      text: "基期公式需看现期与增长率",
    }),
  );
  assert.equal(noteRes.status, 200);

  const ssRes = await learningRoute.POST(
    makePost("/api/learning", {
      action: "suansuan-state",
      state: { version: 1, sessions: [{ id: "s1" }] },
    }),
  );
  assert.equal(ssRes.status, 200);

  // 读回校验
  const missingKey = await learningRoute.GET(
    makeGet("/api/learning?mode=snapshot"),
  );
  assert.equal(missingKey.status, 400);

  const snapRes = await learningRoute.GET(
    makeGet("/api/learning?mode=snapshot&courseKey=ziliaofenxi"),
  );
  assert.equal(snapRes.status, 200);
  const snapJson = (await snapRes.json()) as {
    snapshot: {
      questions: Record<
        string,
        { currentChoice: string | null; currentCorrect: boolean | null }
      >;
      notes: Record<string, { noteText: string }>;
    };
  };
  assert.equal(snapJson.snapshot.questions["int-q-1"]?.currentChoice, "B");
  assert.equal(snapJson.snapshot.questions["int-q-1"]?.currentCorrect, false);
  assert.equal(
    snapJson.snapshot.notes["int-q-1"]?.noteText,
    "基期公式需看现期与增长率",
  );

  const ssGet = await learningRoute.GET(
    makeGet("/api/learning?mode=suansuan"),
  );
  assert.equal(ssGet.status, 200);
  const ssJson = (await ssGet.json()) as {
    state: { version?: number; sessions?: unknown[] } | null;
  };
  assert.equal(ssJson.state?.version, 1);
  assert.equal(ssJson.state?.sessions?.length, 1);

  const ssInfPost = await learningRoute.POST(
    makePost("/api/learning", {
      action: "suansuan-infinite-state",
      state: { schemaVersion: 1, attempts: [], sessions: [], wrong: {}, lastConfig: null },
    }),
  );
  assert.equal(ssInfPost.status, 200);

  const ssInfGet = await learningRoute.GET(
    makeGet("/api/learning?mode=suansuan-infinite"),
  );
  assert.equal(ssInfGet.status, 200);
  const ssInfJson = (await ssInfGet.json()) as {
    state: { schemaVersion?: number; attempts?: unknown[] } | null;
  };
  assert.equal(ssInfJson.state?.schemaVersion, 1);
  assert.deepEqual(ssInfJson.state?.attempts, []);

  // 确认 infinite_v1 不覆盖静库 v1 状态
  const ssGetAfter = await learningRoute.GET(
    makeGet("/api/learning?mode=suansuan"),
  );
  const ssJsonAfter = (await ssGetAfter.json()) as {
    state: { version?: number; sessions?: unknown[] } | null;
  };
  assert.equal(ssJsonAfter.state?.version, 1);
  assert.equal(ssJsonAfter.state?.sessions?.length, 1);
});

// ---------------------------------------------------------------------------
// 3. /api/shenlun（同源校验 / province 白名单 400 / 草稿持久化）
// ---------------------------------------------------------------------------

test("POST/GET /api/shenlun: 跨源 403、setPref(province) 非法值 400、草稿与偏好持久可读回", async () => {
  const cross = await shenlunRoute.POST(
    makePost(
      "/api/shenlun",
      { action: "setPref", key: "province", value: "jiangsu-a" },
      new Headers({
        host: "127.0.0.1:3199",
        origin: "https://attacker.invalid",
        "content-type": "application/json",
      }),
    ),
  );
  assert.equal(cross.status, 403);

  const badPrefMissing = await shenlunRoute.POST(
    makePost("/api/shenlun", { action: "setPref", key: "province" }),
  );
  assert.equal(badPrefMissing.status, 400);

  const badPrefValue = await shenlunRoute.POST(
    makePost("/api/shenlun", {
      action: "setPref",
      key: "province",
      value: "unknown-province",
    }),
  );
  assert.equal(badPrefValue.status, 400);

  const badMode = await shenlunRoute.GET(makeGet("/api/shenlun?mode=bogus"));
  assert.equal(badMode.status, 400);

  const okPref = await shenlunRoute.POST(
    makePost("/api/shenlun", {
      action: "setPref",
      key: "province",
      value: "jiangsu-a",
    }),
  );
  assert.equal(okPref.status, 200);

  const okDraft = await shenlunRoute.POST(
    makePost("/api/shenlun", {
      action: "saveDraft",
      questionKey: "jiangsu-a-2026/q1",
      paperId: "jiangsu-a-2026",
      answerText: "一、推动产业升级，完善配套服务。",
      charCount: 16,
      gridCells: 16,
      elapsedSec: 120,
    }),
  );
  assert.equal(okDraft.status, 200);

  const wsRes = await shenlunRoute.GET(
    makeGet(
      "/api/shenlun?mode=workspace&questionKey=jiangsu-a-2026/q1&paperId=jiangsu-a-2026",
    ),
  );
  assert.equal(wsRes.status, 200);
  const wsJson = (await wsRes.json()) as {
    draft: { answerText: string; elapsedSec: number } | null;
  };
  assert.equal(wsJson.draft?.answerText, "一、推动产业升级，完善配套服务。");
  assert.equal(wsJson.draft?.elapsedSec, 120);

  const overviewRes = await shenlunRoute.GET(
    makeGet("/api/shenlun?mode=overview"),
  );
  assert.equal(overviewRes.status, 200);
  const overviewJson = (await overviewRes.json()) as {
    prefs?: { province?: string; exam_session_pauses?: Record<string, unknown> };
  };
  assert.equal(overviewJson.prefs?.province, "jiangsu-a");

  // P0-1 & P1-2: 整卷模考二次保存去重与暂停记录持久化
  const startExamRes = await shenlunRoute.POST(
    makePost("/api/shenlun", {
      action: "startPaperSession",
      paperId: "jiangsu-a-2025",
      province: "jiangsu-a",
      examMode: true,
      durationLimitSec: 9000,
    }),
  );
  assert.equal(startExamRes.status, 200);
  const { session: examSession } = (await startExamRes.json()) as {
    session: { id: string };
  };

  const pausePrefRes = await shenlunRoute.POST(
    makePost("/api/shenlun", {
      action: "setPref",
      key: "exam_session_pauses",
      value: {
        [examSession.id]: {
          pauseCount: 1,
          pausedTotalSec: 90,
          pausedAt: null,
        },
      },
    }),
  );
  assert.equal(pausePrefRes.status, 200);

  const att1Res = await shenlunRoute.POST(
    makePost("/api/shenlun", {
      action: "submitAttempt",
      questionKey: "jiangsu-a-2025/q1",
      paperId: "jiangsu-a-2025",
      paperSessionId: examSession.id,
      mode: "initial",
      inputMedium: "keyboard",
      answerText: "首次保存的考场答卷",
      charCount: 9,
      gridCells: 11,
      elapsedSec: 180,
    }),
  );
  assert.equal(att1Res.status, 200);
  const att1 = ((await att1Res.json()) as { attempt: { id: string } }).attempt;

  const att2Res = await shenlunRoute.POST(
    makePost("/api/shenlun", {
      action: "submitAttempt",
      questionKey: "jiangsu-a-2025/q1",
      paperId: "jiangsu-a-2025",
      paperSessionId: examSession.id,
      mode: "initial",
      inputMedium: "keyboard",
      answerText: "修改后二次保存的考场答卷",
      charCount: 12,
      gridCells: 14,
      elapsedSec: 260,
    }),
  );
  assert.equal(att2Res.status, 200);
  const att2 = ((await att2Res.json()) as { attempt: { id: string; answerText: string } }).attempt;
  assert.equal(att2.id, att1.id);
  assert.equal(att2.answerText, "修改后二次保存的考场答卷");

  const finishRes = await shenlunRoute.POST(
    makePost("/api/shenlun", {
      action: "finishPaperSession",
      sessionId: examSession.id,
      outcome: "complete",
    }),
  );
  assert.equal(finishRes.status, 200);
  const finishJson = (await finishRes.json()) as {
    report: { items: Array<{ questionKey: string; charCount: number }> } | null;
  };
  assert.equal(finishJson.report?.items.length, 1);
  assert.equal(finishJson.report?.items[0]?.charCount, 12);
});

test("POST /api/shenlun Batch 3: 边界校验 400（scaffoldJson/offset/durationLimitSec）与单卡原子并发合并无丢失", async () => {
  // 1) scaffoldJson 非法 JSON → 400；合法 JSON → 200
  const badDraftScaffold = await shenlunRoute.POST(
    makePost("/api/shenlun", {
      action: "saveDraft",
      questionKey: "jiangsu-a-2026/q1",
      paperId: "jiangsu-a-2026",
      answerText: "测试内容",
      scaffoldJson: "{broken-json",
    }),
  );
  assert.equal(badDraftScaffold.status, 400);

  const badAttemptScaffold = await shenlunRoute.POST(
    makePost("/api/shenlun", {
      action: "submitAttempt",
      questionKey: "jiangsu-a-2026/q2",
      paperId: "jiangsu-a-2026",
      mode: "initial",
      inputMedium: "keyboard",
      answerText: "测试正式答卷内容",
      scaffoldJson: "not-json",
    }),
  );
  assert.equal(badAttemptScaffold.status, 400);

  const okDraftScaffold = await shenlunRoute.POST(
    makePost("/api/shenlun", {
      action: "saveDraft",
      questionKey: "jiangsu-a-2026/q1",
      paperId: "jiangsu-a-2026",
      answerText: "测试合法脚手架",
      scaffoldJson: JSON.stringify({ audit: { object: "产业升级" } }),
    }),
  );
  assert.equal(okDraftScaffold.status, 200);

  // 2) upsertAnnotation 偏移边界校验
  const negStart = await shenlunRoute.POST(
    makePost("/api/shenlun", {
      action: "upsertAnnotation",
      questionKey: "jiangsu-a-2026/q1",
      paperId: "jiangsu-a-2026",
      materialId: "m1",
      paragraphId: "m1-p1",
      startOffset: -1,
      endOffset: 5,
      quote: "测试引用",
      tag: "quote",
    }),
  );
  assert.equal(negStart.status, 400);

  const reversedOffset = await shenlunRoute.POST(
    makePost("/api/shenlun", {
      action: "upsertAnnotation",
      questionKey: "jiangsu-a-2026/q1",
      paperId: "jiangsu-a-2026",
      materialId: "m1",
      paragraphId: "m1-p1",
      startOffset: 10,
      endOffset: 4,
      quote: "测试引用",
      tag: "quote",
    }),
  );
  assert.equal(reversedOffset.status, 400);

  const okOffset = await shenlunRoute.POST(
    makePost("/api/shenlun", {
      action: "upsertAnnotation",
      questionKey: "jiangsu-a-2026/q1",
      paperId: "jiangsu-a-2026",
      materialId: "m1",
      paragraphId: "m1-p1",
      startOffset: 0,
      endOffset: 4,
      quote: "测试引用",
      tag: "quote",
    }),
  );
  assert.equal(okOffset.status, 200);

  // 3) startPaperSession durationLimitSec 范围 [600, 18000]
  const tooShort = await shenlunRoute.POST(
    makePost("/api/shenlun", {
      action: "startPaperSession",
      paperId: "zhejiang-a-2025",
      durationLimitSec: 599,
    }),
  );
  assert.equal(tooShort.status, 400);

  const tooLong = await shenlunRoute.POST(
    makePost("/api/shenlun", {
      action: "startPaperSession",
      paperId: "zhejiang-a-2025",
      durationLimitSec: 18001,
    }),
  );
  assert.equal(tooLong.status, 400);

  const minDur = await shenlunRoute.POST(
    makePost("/api/shenlun", {
      action: "startPaperSession",
      paperId: "zhejiang-a-2025",
      durationLimitSec: 600,
    }),
  );
  assert.equal(minDur.status, 200);

  const maxDur = await shenlunRoute.POST(
    makePost("/api/shenlun", {
      action: "startPaperSession",
      paperId: "zhejiang-a-2024",
      durationLimitSec: 18000,
    }),
  );
  assert.equal(maxDur.status, 200);

  // 4) 并发单卡原子写：多 SRS 卡 + 多提纲 + 多暂停状态互不覆盖
  const now = Date.now();
  const srsRes = await Promise.all(
    ["card-1", "card-2", "card-3", "card-4"].map((cardId, i) =>
      shenlunRoute.POST(
        makePost("/api/shenlun", {
          action: "upsertArsenalSrsCard",
          cardId,
          entry: {
            due: now + i * 1000,
            lastReviewedAt: now,
            level: i,
            reps: i + 1,
            lapses: 0,
          },
          mastered: i % 2 === 0,
        }),
      ),
    ),
  );
  for (const r of srsRes) assert.equal(r.status, 200);

  const outlineRes = await Promise.all(
    ["drill-a", "drill-b", "drill-c"].map((drillId, i) =>
      shenlunRoute.POST(
        makePost("/api/shenlun", {
          action: "upsertEssayOutline",
          drillId,
          outline: {
            pickedTheme: "双主题 AB",
            title: `并发标题-${i}`,
            thesis: `并发论点-${i}`,
            pts: ["一", "二", "三"],
            updatedAt: now + i,
          },
        }),
      ),
    ),
  );
  for (const r of outlineRes) assert.equal(r.status, 200);

  const ovRes = await shenlunRoute.GET(makeGet("/api/shenlun?mode=overview"));
  assert.equal(ovRes.status, 200);
  const ov = (await ovRes.json()) as {
    prefs: {
      arsenal_srs?: Record<string, unknown>;
      arsenal_mastered?: string[];
      drills_essay_outlines?: Record<string, { title: string }>;
    };
  };
  assert.equal(Object.keys(ov.prefs.arsenal_srs ?? {}).length, 4);
  assert.ok(ov.prefs.arsenal_mastered?.includes("card-1"));
  assert.ok(ov.prefs.arsenal_mastered?.includes("card-3"));
  assert.equal(ov.prefs.drills_essay_outlines?.["drill-a"]?.title, "并发标题-0");
  assert.equal(ov.prefs.drills_essay_outlines?.["drill-b"]?.title, "并发标题-1");
  assert.equal(ov.prefs.drills_essay_outlines?.["drill-c"]?.title, "并发标题-2");

  // 5) 真实 FSRS ArsenalSrsEntry 结构（dueAt/intervalDays/level/fsrs）写入与持久化
  const realEntry = computeNextSrsEntry(undefined, "good", now);
  const realSrsRes = await shenlunRoute.POST(
    makePost("/api/shenlun", {
      action: "upsertArsenalSrsCard",
      cardId: "phrase-conv-ind-01",
      entry: realEntry,
      mastered: true,
    }),
  );
  assert.equal(realSrsRes.status, 200);
  const ov2Res = await shenlunRoute.GET(makeGet("/api/shenlun?mode=overview"));
  assert.equal(ov2Res.status, 200);
  const ov2 = (await ov2Res.json()) as {
    prefs: {
      arsenal_srs?: Record<string, { dueAt?: number; intervalDays?: number; level?: number }>;
      arsenal_mastered?: string[];
    };
  };
  const savedReal = ov2.prefs.arsenal_srs?.["phrase-conv-ind-01"];
  assert.ok(savedReal && typeof savedReal.dueAt === "number");
  assert.equal(savedReal.intervalDays, realEntry.intervalDays);
  assert.equal(savedReal.level, realEntry.level);
  assert.ok(ov2.prefs.arsenal_mastered?.includes("phrase-conv-ind-01"));
});

// ---------------------------------------------------------------------------
// 4. /api/sync（同源校验 / 429 互斥锁 / 503 生产错误脱敏）
// ---------------------------------------------------------------------------

test("POST /api/sync: 跨源 403、运行锁返回 429 + Retry-After、缺库返回 503 且生产态脱敏", async () => {
  const cross = await syncRoute.POST(
    makePost(
      "/api/sync",
      {},
      new Headers({
        host: "127.0.0.1:3199",
        origin: "http://other.local",
      }),
    ),
  );
  assert.equal(cross.status, 403);
  assert.deepEqual(await cross.json(), { ok: false, reason: "forbidden" });

  // 在隔离 /tmp fenbi.db 插入一条进行中的非增量同步锁，触发 429 而不实际 spawn collector
  const wdb = new DatabaseSync(FENBI_DB);
  const now = Date.now();
  wdb
    .prepare(
      `INSERT INTO sync_runs (mode, status, started_at, heartbeat_at, requests, failed)
       VALUES ('history', 'running', ?, ?, 0, 0)`,
    )
    .run(now - 5_000, now - 1_000);
  wdb.close();

  const busy = await syncRoute.POST(makePost("/api/sync", {}));
  assert.equal(busy.status, 429);
  assert.ok(Number(busy.headers.get("retry-after")) >= 1);
  const busyJson = (await busy.json()) as {
    ok: boolean;
    reason: string;
    runningRunId?: number;
  };
  assert.equal(busyJson.ok, false);
  assert.equal(busyJson.reason, "busy");
  assert.ok(typeof busyJson.runningRunId === "number");

  // 清除运行锁后测试缺失数据库时的 503 与生产态错误脱敏（不泄露路径）
  const wdb2 = new DatabaseSync(FENBI_DB);
  wdb2.exec("DELETE FROM sync_runs");
  wdb2.close();

  const env = process.env as Record<string, string | undefined>;
  const prevNodeEnv = env.NODE_ENV;
  const g = globalThis as { __kgResolvedPath?: string };
  env.DB_PATH = MISSING_FENBI_DB;
  delete g.__kgResolvedPath;
  env.NODE_ENV = "production";
  try {
    const unavailable = await syncRoute.POST(makePost("/api/sync", {}));
    assert.equal(unavailable.status, 503);
    const body = (await unavailable.json()) as {
      ok: boolean;
      reason: string;
      error: string;
    };
    assert.equal(body.ok, false);
    assert.equal(body.reason, "db_unavailable");
    assert.equal(body.error, "数据库不可用");
    assert.ok(
      !body.error.includes("/tmp/"),
      "生产环境错误响应不得泄露内部文件路径",
    );
  } finally {
    env.DB_PATH = FENBI_DB;
    delete g.__kgResolvedPath;
    if (prevNodeEnv === undefined) delete env.NODE_ENV;
    else env.NODE_ENV = prevNodeEnv;
  }
});

// ---------------------------------------------------------------------------
// 5. settings/actions.ts Server Actions（入参校验 / 持久化 / 缓存失效）
// ---------------------------------------------------------------------------

test("settings/actions: saveExamDateAction / saveBlueprintAction / applyExamPresetAction 端到端写隔离库", async () => {
  const initialState = { status: "idle" as const };

  // 1) 非法考期直接拦截，不触发 revalidate
  resetNextCacheSpies();
  const badDateForm = new FormData();
  badDateForm.set("examDate", "2026-02-31");
  const badDateRes = await settingsActions.saveExamDateAction(
    initialState,
    badDateForm,
  );
  assert.equal(badDateRes.status, "error");
  assert.equal(getNextCacheSpies().revalidatedPaths.length, 0);

  // 2) 合法考期经 collector/settings.ts 写入隔离 /tmp fenbi.db
  resetNextCacheSpies();
  const okDateForm = new FormData();
  okDateForm.set("examDate", "2027-01-15");
  const okDateRes = await settingsActions.saveExamDateAction(
    initialState,
    okDateForm,
  );
  assert.equal(okDateRes.status, "success");
  assert.ok(getNextCacheSpies().updatedTags.includes("blueprint"));
  assert.ok(getNextCacheSpies().revalidatedPaths.includes("/settings"));

  // 3) 空蓝图表单拒绝
  const emptyBpRes = await settingsActions.saveBlueprintAction(
    initialState,
    new FormData(),
  );
  assert.equal(emptyBpRes.status, "error");

  // 4) 未知预设拒绝；合法预设 guangdong 写入 fenbi.db 并同步 learning.db 申论偏好
  const badPresetForm = new FormData();
  badPresetForm.set("presetId", "mars");
  const badPresetRes = await settingsActions.applyExamPresetAction(
    initialState,
    badPresetForm,
  );
  assert.equal(badPresetRes.status, "error");

  resetNextCacheSpies();
  const okPresetForm = new FormData();
  okPresetForm.set("presetId", "guangdong");
  const okPresetRes = await settingsActions.applyExamPresetAction(
    initialState,
    okPresetForm,
  );
  assert.equal(okPresetRes.status, "success");
  assert.ok(getNextCacheSpies().updatedTags.includes("blueprint"));

  // 验证隔离库持久化状态
  const rFenbi = new DatabaseSync(FENBI_DB, { readOnly: true });
  const bp = rFenbi
    .prepare(
      "SELECT name, total_questions, exam_date FROM blueprints WHERE is_active = 1",
    )
    .get() as { name: string; total_questions: number; exam_date: string | null };
  rFenbi.close();
  assert.equal(bp.name, "广东省考");
  assert.equal(bp.total_questions, 90);
  assert.equal(bp.exam_date, "2027-01-15");

  const rLearning = new DatabaseSync(LEARNING_DB, { readOnly: true });
  const pref = rLearning
    .prepare("SELECT value_json FROM shenlun_prefs WHERE key = 'province'")
    .get() as { value_json: string } | undefined;
  const examPrefRow = rLearning
    .prepare("SELECT preset_key, exam_date FROM user_exam_prefs WHERE id = 1")
    .get() as { preset_key: string | null; exam_date: string | null } | undefined;
  rLearning.close();
  assert.equal(JSON.parse(pref?.value_json ?? "null"), "guangdong");
  assert.equal(examPrefRow?.preset_key, "guangdong");
  assert.equal(examPrefRow?.exam_date, "2027-01-15");
});

// ---------------------------------------------------------------------------
// 6. B1 冷启动（无 fenbi.db）：/api/health 200、settings/actions 直写 learning.db、老用户继承 fenbi.db
// ---------------------------------------------------------------------------

test("B1 冷启动与老用户继承: /api/health 返回 200 unconfigured，冷态配置直写 learning.db，老用户未设时继承 fenbi.db", async () => {
  const env = process.env as Record<string, string | undefined>;
  const g = globalThis as { __kgResolvedPath?: string };

  // 1) 老用户场景：learning.db 清空 user_exam_prefs，fenbi.db 已有「广东省考 / 2027-01-15」→ 必须继承！
  const wLearn = new DatabaseSync(LEARNING_DB);
  wLearn.exec("DELETE FROM user_exam_prefs");
  wLearn.close();

  const inherited = userExamPrefs.readEffectiveExamPrefs("2026-12-01");
  assert.equal(inherited.source, "fenbi");
  assert.equal(inherited.presetId, "guangdong");
  assert.equal(inherited.examDate, "2027-01-15");

  // 2) 冷启动场景（DB_PATH 指向不存在文件）：/api/health 返回 200 + unconfigured，且 settings/actions 直接写入 learning.db
  env.DB_PATH = MISSING_FENBI_DB;
  delete g.__kgResolvedPath;
  try {
    const healthRes = await healthRoute.GET();
    assert.equal(healthRes.status, 200);
    const healthJson = (await healthRes.json()) as {
      ok: boolean;
      db: string;
      learningDb: string;
      fenbiDb: string;
      rows: { sessions: number | null };
    };
    assert.equal(healthJson.ok, true);
    assert.equal(healthJson.db, "unconfigured");
    assert.equal(healthJson.learningDb, "ok");
    assert.equal(healthJson.fenbiDb, "unconfigured");
    assert.equal(healthJson.rows.sessions, null);

    // 冷启动下直接切换考情预设与考期（不依赖 fenbi.db）
    const presetForm = new FormData();
    presetForm.set("presetId", "zhejiang-a");
    const presetRes = await settingsActions.applyExamPresetAction(
      { status: "idle" },
      presetForm,
    );
    assert.equal(presetRes.status, "success");

    const dateForm = new FormData();
    dateForm.set("examDate", "2027-03-20");
    const dateRes = await settingsActions.saveExamDateAction(
      { status: "idle" },
      dateForm,
    );
    assert.equal(dateRes.status, "success");

    const coldPrefs = userExamPrefs.readEffectiveExamPrefs("2027-03-10");
    assert.equal(coldPrefs.source, "learning");
    assert.equal(coldPrefs.presetId, "zhejiang-a");
    assert.equal(coldPrefs.examDate, "2027-03-20");
    assert.equal(coldPrefs.daysLeft, 10);
  } finally {
    env.DB_PATH = FENBI_DB;
    delete g.__kgResolvedPath;
  }

  // 有 fenbi.db 时 /api/health 返回 200 + ok
  const healthOkRes = await healthRoute.GET();
  assert.equal(healthOkRes.status, 200);
  const healthOkJson = (await healthOkRes.json()) as {
    ok: boolean;
    db: string;
    learningDb: string;
    fenbiDb: string;
    rows: { sessions: number | null };
  };
  assert.equal(healthOkJson.ok, true);
  assert.equal(healthOkJson.db, "ok");
  assert.equal(healthOkJson.learningDb, "ok");
  assert.equal(healthOkJson.fenbiDb, "ok");
  assert.equal(typeof healthOkJson.rows.sessions, "number");
});

// ---------------------------------------------------------------------------
// 7. B2 统一复习合流 + 防剧透端到端验证（/api/practice/queue?mode=due）
// ---------------------------------------------------------------------------

test("B2 端到端防剧透: /api/practice/queue?mode=due 严格过滤 in_progress 模考题，交卷后合流且含有效题干与选项", async () => {
  const { createQbankSession, recordQuestionAttempt, submitQbankMockSession } =
    await import("../../../../../packages/db/src/index.ts");
  const { openLearningWriter } = await import(
    "../../../../../packages/db/src/learning-db.ts"
  );

  const db = openLearningWriter(LEARNING_DB);
  const pastTs = Date.now() - 3 * 86_400_000;
  // 先清空之前用例写入的测试题目，避免干扰
  db.exec("DELETE FROM question_states; DELETE FROM question_attempts; DELETE FROM qbank_sessions;");

  // Set 1 开启进行中模考 + 写入历史错题（模拟正在重刷模考中的第 1 套）
  recordQuestionAttempt(db, {
    courseKey: "qbank:ziliaofenxi-600",
    questionId: "zlx600-s01-q01",
    lessonId: "set-01",
    source: "drill",
    choice: "A",
    correct: false,
    at: pastTs,
  });
  const inProgressMock = createQbankSession(db, {
    bankKey: "ziliaofenxi-600",
    setNo: 1,
    mode: "mock",
    totalQuestions: 20,
    at: pastTs + 1000,
  });

  // Set 2 已交卷错题（无进行中模考）
  recordQuestionAttempt(db, {
    courseKey: "qbank:ziliaofenxi-600",
    questionId: "zlx600-s02-q01",
    lessonId: "set-02",
    source: "drill",
    choice: "B",
    correct: false,
    at: pastTs,
  });
  db.close();

  // 1) 模考进行中：Set 1 题目不得出现在 /api/practice/queue?mode=due，Set 2 正常合流
  const duringRes = await practiceQueueRoute.GET(
    makeGet("/api/practice/queue?mode=due&course=all&size=10&seed=1"),
  );
  assert.equal(duringRes.status, 200);
  const duringJson = (await duringRes.json()) as {
    items: Array<{ question: { id: string; courseKey: string; options: unknown[] } }>;
  };
  const duringIds = duringJson.items.map((i) => i.question.id);
  assert.equal(
    duringIds.includes("zlx600-s01-q01"),
    false,
    "in_progress 模考中的套题严禁提前剧透进统一复习队列",
  );
  assert.equal(
    duringIds.includes("zlx600-s02-q01"),
    true,
    "已交卷的题库到期错题应合流进入统一复习队列",
  );
  const mergedItem = duringJson.items.find((i) => i.question.id === "zlx600-s02-q01");
  assert.equal(mergedItem?.question.courseKey, "qbank:ziliaofenxi-600");
  assert.ok((mergedItem?.question.options.length ?? 0) >= 4);

  // 2) 交卷结算 Set 1 模考（q02 答错、且强制把 due_at 拨到过去模拟到期）
  const db2 = openLearningWriter(LEARNING_DB);
  submitQbankMockSession(db2, {
    sessionId: inProgressMock.id,
    bankKey: "ziliaofenxi-600",
    setNo: 1,
    gradedQuestions: [
      { questionId: "zlx600-s01-q01", choice: "C", correct: true, durationMs: 30_000 },
      { questionId: "zlx600-s01-q02", choice: "D", correct: false, durationMs: 40_000 },
    ],
    elapsedSec: 90,
    materialDurationsSec: {},
    questionDurationsMs: {},
    at: pastTs + 2000,
  });
  db2.close();

  const afterRes = await practiceQueueRoute.GET(
    makeGet("/api/practice/queue?mode=due&course=all&size=10&seed=1"),
  );
  assert.equal(afterRes.status, 200);
  const afterJson = (await afterRes.json()) as {
    items: Array<{ question: { id: string } }>;
  };
  const afterIds = afterJson.items.map((i) => i.question.id);
  assert.equal(
    afterIds.includes("zlx600-s01-q02"),
    true,
    "模考交卷后的错题到期后应正式进入统一复习队列",
  );
});
