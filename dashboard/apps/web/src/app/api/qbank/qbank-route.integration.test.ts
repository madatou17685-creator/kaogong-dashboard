import assert from "node:assert/strict";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import test, { after, before } from "node:test";
import { loadQbankSet } from "@kg/qbank";
import { installNextRouteTestHooks } from "../../../test-helpers/next-route-harness.ts";
import { qbankQuestionToIR } from "../../../lib/qbank-adapter.ts";

installNextRouteTestHooks();

const TMP_DIR = path.join(
  "/tmp",
  `kaogong-qbank-api-${process.pid}-${Date.now()}`,
);
const LEARNING_DB = path.join(TMP_DIR, "learning.db");
const SAVED_ENV = {
  KG_LEARNING_DB_PATH: process.env.KG_LEARNING_DB_PATH,
  KG_ALLOWED_HOSTS: process.env.KG_ALLOWED_HOSTS,
};

const BASE_ORIGIN = "http://127.0.0.1:3198";

function headers(extra?: Record<string, string>): Headers {
  return new Headers({
    host: "127.0.0.1:3198",
    origin: BASE_ORIGIN,
    "content-type": "application/json",
    ...extra,
  });
}

let qbankRoute: typeof import("./route.ts");
let assetRoute: typeof import("../../qbank/[bankKey]/assets/[...path]/route.ts");

before(async () => {
  mkdirSync(TMP_DIR, { recursive: true });
  process.env.KG_LEARNING_DB_PATH = LEARNING_DB;
  process.env.KG_ALLOWED_HOSTS = "127.0.0.1:3198,localhost:3198";
  qbankRoute = await import("./route.ts");
  assetRoute = await import("../../qbank/[bankKey]/assets/[...path]/route.ts");
});

after(() => {
  for (const [k, v] of Object.entries(SAVED_ENV)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  rmSync(TMP_DIR, { recursive: true, force: true });
});

test("GET /api/qbank: 只读不建库且数据层严密防剧透", async () => {
  const res = await qbankRoute.GET(
    new Request(`${BASE_ORIGIN}/api/qbank?mode=set&bankKey=ziliaofenxi-600&setNo=1`, {
      headers: { host: "127.0.0.1:3198" },
    }),
  );
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.equal(existsSync(LEARNING_DB), false, "GET 不应创建 learning.db");

  const text = await res.text();
  for (const forbidden of [
    '"answer"',
    '"referenceAccuracy"',
    '"questionType"',
    '"analysis"',
    '"peanutNotes"',
    '"materialLocators"',
    '"sourceExam"',
    "四川省公务员",
  ]) {
    assert.equal(text.includes(forbidden), false, `GET 未作答返回泄露了 ${forbidden}`);
  }
});

test("POST /api/qbank: 跨源拒绝 403，服务端判分与多次模考历史保留", async () => {
  const cross = await qbankRoute.POST(
    new Request(`${BASE_ORIGIN}/api/qbank`, {
      method: "POST",
      headers: headers({ origin: "https://evil.example" }),
      body: JSON.stringify({ action: "start-session", bankKey: "ziliaofenxi-600", setNo: 1 }),
    }),
  );
  assert.equal(cross.status, 403);

  // 单题服务端判分（客户端传入假 correct 也被忽略）
  const qRes = await qbankRoute.POST(
    new Request(`${BASE_ORIGIN}/api/qbank`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        action: "submit-question",
        bankKey: "ziliaofenxi-600",
        questionId: "zlx600-s01-q01",
        choice: "A", // 标准答案是 C
        correct: true, // 恶意伪造
        durationMs: 32_000,
      }),
    }),
  );
  assert.equal(qRes.status, 200);
  const qJson = (await qRes.json()) as {
    correct: boolean;
    revealed: { answer: string; referenceAccuracy: number; questionType: string };
  };
  assert.equal(qJson.correct, false, "必须以服务端标准答案判分");
  assert.equal(qJson.revealed.answer, "C");
  assert.equal(qJson.revealed.referenceAccuracy, 89);

  // 启动整套模考：此时 GET 必须再次隐藏所有解析防止重刷剧透
  const startRes = await qbankRoute.POST(
    new Request(`${BASE_ORIGIN}/api/qbank`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        action: "start-session",
        bankKey: "ziliaofenxi-600",
        setNo: 1,
        mode: "mock",
        timeLimitSec: 1500,
        forceNew: true,
      }),
    }),
  );
  const startJson = (await startRes.json()) as { session: { id: string } };
  assert.ok(startJson.session.id);

  const midGet = await qbankRoute.GET(
    new Request(`${BASE_ORIGIN}/api/qbank?mode=set&bankKey=ziliaofenxi-600&setNo=1`, {
      headers: { host: "127.0.0.1:3198" },
    }),
  );
  const midJson = (await midGet.json()) as {
    revealedByQuestionId: Record<string, unknown>;
  };
  assert.equal(
    Object.keys(midJson.revealedByQuestionId).length,
    0,
    "模考进行中不得泄露已做过题目的答案",
  );

  // 交卷
  const subRes = await qbankRoute.POST(
    new Request(`${BASE_ORIGIN}/api/qbank`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        action: "submit-mock-session",
        sessionId: startJson.session.id,
        bankKey: "ziliaofenxi-600",
        setNo: 1,
        answers: { "zlx600-s01-q01": "C" },
        elapsedSec: 210,
        materialDurationsSec: { "1": 210 },
      }),
    }),
  );
  assert.equal(subRes.status, 200);
  const subJson = (await subRes.json()) as {
    session: { status: string; correctCount: number };
    revealedByQuestionId: Record<string, unknown>;
  };
  assert.equal(subJson.session.status, "completed");
  assert.equal(subJson.session.correctCount, 1);
  assert.equal(Object.keys(subJson.revealedByQuestionId).length, 20);
});

test("GET /api/qbank?mode=session: 仅放行已完成会话且在 redo 后仍完整返回解析", async () => {
  // 缺少 sessionId -> 400
  const missing = await qbankRoute.GET(
    new Request(`${BASE_ORIGIN}/api/qbank?mode=session`, {
      headers: { host: "127.0.0.1:3198" },
    }),
  );
  assert.equal(missing.status, 400);

  // 新建一条进行中会话（基于已有作答记录的第 01 套）-> 404 防剧透
  const startRes = await qbankRoute.POST(
    new Request(`${BASE_ORIGIN}/api/qbank`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        action: "start-session",
        bankKey: "ziliaofenxi-600",
        setNo: 1,
        mode: "mock",
        forceNew: true,
      }),
    }),
  );
  const { session: inProg } = (await startRes.json()) as {
    session: { id: string };
  };
  const inProgGet = await qbankRoute.GET(
    new Request(`${BASE_ORIGIN}/api/qbank?mode=session&sessionId=${inProg.id}`, {
      headers: { host: "127.0.0.1:3198" },
    }),
  );
  assert.equal(inProgGet.status, 404);

  // 放弃该会话 -> 404 防剧透，且 mode=set 恢复正常返回已作答解析
  await qbankRoute.POST(
    new Request(`${BASE_ORIGIN}/api/qbank`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ action: "abandon-session", sessionId: inProg.id }),
    }),
  );
  const abandonedGet = await qbankRoute.GET(
    new Request(`${BASE_ORIGIN}/api/qbank?mode=session&sessionId=${inProg.id}`, {
      headers: { host: "127.0.0.1:3198" },
    }),
  );
  assert.equal(abandonedGet.status, 404);

  const resumedSetGet = await qbankRoute.GET(
    new Request(`${BASE_ORIGIN}/api/qbank?mode=set&bankKey=ziliaofenxi-600&setNo=1`, {
      headers: { host: "127.0.0.1:3198" },
    }),
  );
  const resumedSetJson = (await resumedSetGet.json()) as {
    revealedByQuestionId: Record<string, unknown>;
  };
  assert.ok(
    Object.keys(resumedSetJson.revealedByQuestionId).length >= 1,
    "放弃模考后 mode=set 应恢复返回已作答题目解析",
  );

  // 再开一次并交卷完成，随后 redo-questions 清空 currentChoice，mode=session 仍应返回全部 20 题解析
  const start2 = await qbankRoute.POST(
    new Request(`${BASE_ORIGIN}/api/qbank`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        action: "start-session",
        bankKey: "ziliaofenxi-600",
        setNo: 2,
        mode: "mock",
        forceNew: true,
      }),
    }),
  );
  const { session: mock2 } = (await start2.json()) as {
    session: { id: string };
  };
  await qbankRoute.POST(
    new Request(`${BASE_ORIGIN}/api/qbank`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        action: "submit-mock-session",
        sessionId: mock2.id,
        bankKey: "ziliaofenxi-600",
        setNo: 2,
        answers: { "zlx600-s02-q01": "D" },
        elapsedSec: 120,
        materialDurationsSec: { "1": 120 },
      }),
    }),
  );
  await qbankRoute.POST(
    new Request(`${BASE_ORIGIN}/api/qbank`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        action: "redo-questions",
        bankKey: "ziliaofenxi-600",
        questionIds: ["zlx600-s02-q01", "zlx600-s02-q02"],
      }),
    }),
  );

  const completedGet = await qbankRoute.GET(
    new Request(`${BASE_ORIGIN}/api/qbank?mode=session&sessionId=${mock2.id}`, {
      headers: { host: "127.0.0.1:3198" },
    }),
  );
  assert.equal(completedGet.status, 200);
  const completedJson = (await completedGet.json()) as {
    session: { status: string; correctCount: number };
    revealedByQuestionId: Record<string, unknown>;
  };
  assert.equal(completedJson.session.status, "completed");
  assert.equal(completedJson.session.correctCount, 1);
  assert.equal(Object.keys(completedJson.revealedByQuestionId).length, 20);
});

test("GET /qbank/[bankKey]/assets: 拒绝路径穿越并安全提供本地裁切图", async () => {
  const traversal = await assetRoute.GET(
    new Request(`${BASE_ORIGIN}/qbank/ziliaofenxi-600/assets/../../manifest.json`),
    { params: Promise.resolve({ bankKey: "ziliaofenxi-600", path: ["..", "manifest.json"] }) },
  );
  assert.equal(traversal.status, 404);

  const set1 = loadQbankSet("ziliaofenxi-600", 1);
  const fig = set1?.materials[1]?.blocks.find((b) => b.type === "figure");
  assert.ok(fig && fig.type === "figure");
  const filename = fig.media.src.slice("assets/".length);
  const okRes = await assetRoute.GET(
    new Request(`${BASE_ORIGIN}/qbank/ziliaofenxi-600/assets/${filename}`),
    { params: Promise.resolve({ bankKey: "ziliaofenxi-600", path: [filename] }) },
  );
  assert.equal(okRes.status, 200);
  assert.equal(okRes.headers.get("content-type"), "image/png");
  assert.equal(okRes.headers.get("x-content-type-options"), "nosniff");
});

test("qbank-adapter: 四图表选项(options[].media)中性防剧透转换", () => {
  const fakeSha = "b".repeat(64);
  const ir = qbankQuestionToIR({
    id: "zlx600-s03-q01",
    bankKey: "ziliaofenxi-600",
    setNo: 3,
    materialNo: 1,
    questionNo: 1,
    globalNo: 41,
    stem: "以下柱状图符合要求的是：",
    options: (["A", "B", "C", "D"] as const).map((k) => ({
      key: k,
      media: { src: `assets/${fakeSha}.png`, alt: `可能含剧透说明 ${k}` },
    })),
  });
  assert.equal(ir.answer, "");
  assert.equal(ir.options.length, 4);
  assert.equal(
    ir.options[0]?.media?.src,
    `/qbank/ziliaofenxi-600/assets/${fakeSha}.png`,
  );
  assert.equal(ir.options[0]?.media?.alt, "选项 A 统计图");
});
