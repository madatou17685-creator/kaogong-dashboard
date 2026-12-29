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
  DB_PATH: process.env.DB_PATH,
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
  process.env.DB_PATH = path.join(TMP_DIR, "nonexistent-fenbi.db");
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
  assert.equal(ir.options[0]?.media?.alt, "选项 A 图形");
});

test("Batch 1: 模考中 submit-question 与 reveal-attempted 均返回 409 防剧透，交卷单题超时降档 Hard", async () => {
  // 对第 3 套开启进行中模考
  const startRes = await qbankRoute.POST(
    new Request(`${BASE_ORIGIN}/api/qbank`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        action: "start-session",
        bankKey: "ziliaofenxi-600",
        setNo: 3,
        mode: "mock",
        forceNew: true,
      }),
    }),
  );
  assert.equal(startRes.status, 200);
  const { session: mock3 } = (await startRes.json()) as {
    session: { id: string };
  };

  // 模考进行中试图单题提交第 3 套题目 -> 409 MOCK_IN_PROGRESS
  const blockedSubmit = await qbankRoute.POST(
    new Request(`${BASE_ORIGIN}/api/qbank`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        action: "submit-question",
        bankKey: "ziliaofenxi-600",
        questionId: "zlx600-s03-q01",
        choice: "A",
        durationMs: 12_000,
      }),
    }),
  );
  assert.equal(blockedSubmit.status, 409);
  const blockedJson = (await blockedSubmit.json()) as {
    code: string;
    setNo: number;
  };
  assert.equal(blockedJson.code, "MOCK_IN_PROGRESS");
  assert.equal(blockedJson.setNo, 3);

  // 模考进行中试图通过 reveal-attempted 查看同套历史解析 -> 409
  const blockedReveal = await qbankRoute.GET(
    new Request(
      `${BASE_ORIGIN}/api/qbank?mode=reveal-attempted&bankKey=ziliaofenxi-600&questionId=zlx600-s03-q01`,
      { headers: { host: "127.0.0.1:3198" } },
    ),
  );
  assert.equal(blockedReveal.status, 409);

  // 先保存进度（含 questionDurationsMs），验证断点落盘
  const saveRes = await qbankRoute.POST(
    new Request(`${BASE_ORIGIN}/api/qbank`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        action: "save-session",
        sessionId: mock3.id,
        currentIndex: 2,
        elapsedSec: 215,
        answers: { "zlx600-s03-q01": loadQbankSet("ziliaofenxi-600", 3)!.materials[0]!.questions[0]!.answer },
        materialDurationsSec: { "1": 215 },
        questionDurationsMs: { "zlx600-s03-q01": 180_000 },
      }),
    }),
  );
  assert.equal(saveRes.status, 200);
  const savedJson = (await saveRes.json()) as {
    session: { questionDurationsMs: Record<string, number> };
  };
  assert.equal(savedJson.session.questionDurationsMs["zlx600-s03-q01"], 180_000);

  // 交卷：单题耗时 180s（超资料分析 75s 预算）答对 -> FSRS 降档 Hard
  const correctAns = loadQbankSet("ziliaofenxi-600", 3)!.materials[0]!.questions[0]!.answer;
  const subRes = await qbankRoute.POST(
    new Request(`${BASE_ORIGIN}/api/qbank`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        action: "submit-mock-session",
        sessionId: mock3.id,
        bankKey: "ziliaofenxi-600",
        setNo: 3,
        answers: { "zlx600-s03-q01": correctAns },
        elapsedSec: 215,
        materialDurationsSec: { "1": 215 },
        questionDurationsMs: { "zlx600-s03-q01": 180_000 },
      }),
    }),
  );
  assert.equal(subRes.status, 200);
  const subJson = (await subRes.json()) as {
    session: { questionDurationsMs: Record<string, number> };
    schedulesByQuestionId: Record<string, { rating: string }>;
  };
  assert.equal(subJson.session.questionDurationsMs["zlx600-s03-q01"], 180_000);
  assert.equal(
    subJson.schedulesByQuestionId["zlx600-s03-q01"]?.rating,
    "hard",
    "模考单题超 75s 预算答对应由 FSRS 降档为 Hard",
  );
});

test("Batch 1: 错题本与收藏默认盲测防剧透，reveal-attempted 只读查看不新增尝试记录", async () => {
  // 收藏第 1 套 Q1（已在前置测试提交过）
  await qbankRoute.POST(
    new Request(`${BASE_ORIGIN}/api/qbank`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        action: "toggle-favorite",
        bankKey: "ziliaofenxi-600",
        questionId: "zlx600-s01-q01",
      }),
    }),
  );

  // GET drill wrong / favorite 默认绝不泄露答案与解析
  for (const filter of ["wrong", "favorite"]) {
    const drillRes = await qbankRoute.GET(
      new Request(
        `${BASE_ORIGIN}/api/qbank?mode=drill&bankKey=ziliaofenxi-600&filter=${filter}`,
        { headers: { host: "127.0.0.1:3198" } },
      ),
    );
    assert.equal(drillRes.status, 200);
    const drillText = await drillRes.text();
    assert.equal(
      drillText.includes('"revealed"'),
      false,
      `filter=${filter} 初始默认盲测态不得泄露 revealed`,
    );
  }

  // 未作答题通过 reveal-attempted 请求 -> 403
  const unattemptedRes = await qbankRoute.GET(
    new Request(
      `${BASE_ORIGIN}/api/qbank?mode=reveal-attempted&bankKey=ziliaofenxi-600&questionId=zlx600-s10-q01`,
      { headers: { host: "127.0.0.1:3198" } },
    ),
  );
  assert.equal(unattemptedRes.status, 403);

  // 已作答题通过 reveal-attempted 只读查看：返回解析且 attemptCount 不变
  const reveal1 = await qbankRoute.GET(
    new Request(
      `${BASE_ORIGIN}/api/qbank?mode=reveal-attempted&bankKey=ziliaofenxi-600&questionId=zlx600-s01-q01`,
      { headers: { host: "127.0.0.1:3198" } },
    ),
  );
  assert.equal(reveal1.status, 200);
  const r1 = (await reveal1.json()) as {
    revealed: { answer: string };
    questionState: { attemptCount: number };
  };
  assert.equal(r1.revealed.answer, "C");
  const beforeCount = r1.questionState.attemptCount;

  const reveal2 = await qbankRoute.GET(
    new Request(
      `${BASE_ORIGIN}/api/qbank?mode=reveal-attempted&bankKey=ziliaofenxi-600&questionId=zlx600-s01-q01`,
      { headers: { host: "127.0.0.1:3198" } },
    ),
  );
  const r2 = (await reveal2.json()) as {
    questionState: { attemptCount: number };
  };
  assert.equal(
    r2.questionState.attemptCount,
    beforeCount,
    "只读查看历史解析绝不写入新的答题尝试记录",
  );
});

test("Batch 3: /drill 载荷按 materialId 去重 <= 760KB，API 严格拦截极端输入，单套裁剪下发笔迹", async () => {
  // 1. /drill pitfall 240 题按 materialsById 去重，总序列化字节数 <= 760 KB
  const drillRes = await qbankRoute.GET(
    new Request(
      `${BASE_ORIGIN}/api/qbank?mode=drill&bankKey=ziliaofenxi-600&filter=pitfall`,
      { headers: { host: "127.0.0.1:3198" } },
    ),
  );
  assert.equal(drillRes.status, 200);
  const rawText = await drillRes.text();
  const payloadKb = Math.round(Buffer.byteLength(rawText, "utf8") / 1024);
  assert.ok(
    payloadKb <= 760,
    `pitfall 240 题去重后载荷应 <= 760KB，实际 ${payloadKb}KB`,
  );
  const parsedDrill = JSON.parse(rawText) as {
    materialsById: Record<string, unknown>;
    items: Array<{ materialId: string }>;
  };
  assert.equal(parsedDrill.items.length, 240);
  assert.ok(
    Object.keys(parsedDrill.materialsById).length < 130,
    "材料应按 materialId 去重而非重复 240 次",
  );

  // 2. 极端输入校验：非法 choice、超长 noteText、非数组 strokesJson、负 elapsedSec 均返回 400
  const badChoice = await qbankRoute.POST(
    new Request(`${BASE_ORIGIN}/api/qbank`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        action: "submit-question",
        bankKey: "ziliaofenxi-600",
        questionId: "zlx600-s10-q01",
        choice: "Z",
      }),
    }),
  );
  assert.equal(badChoice.status, 400);

  const badNote = await qbankRoute.POST(
    new Request(`${BASE_ORIGIN}/api/qbank`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        action: "save-note",
        bankKey: "ziliaofenxi-600",
        targetId: "zlx600-s10-q01",
        noteText: "x".repeat(20_005),
      }),
    }),
  );
  assert.equal(badNote.status, 400);

  const badStrokes = await qbankRoute.POST(
    new Request(`${BASE_ORIGIN}/api/qbank`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        action: "save-annotation",
        bankKey: "ziliaofenxi-600",
        targetId: "mat:zlx600-s01-m1",
        strokesJson: '{"not":"array"}',
      }),
    }),
  );
  assert.equal(badStrokes.status, 400);

  // 3. 按当前套卷裁剪下发手写笔迹：保存第 1 套与第 2 套笔迹，请求第 1 套绝不下发第 2 套笔迹
  const saveAnn1 = await qbankRoute.POST(
    new Request(`${BASE_ORIGIN}/api/qbank`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        action: "save-annotation",
        bankKey: "ziliaofenxi-600",
        targetId: "mat:zlx600-s01-m1",
        strokesJson: '[{"id":"s1","points":[]}]',
        aspect: 1,
      }),
    }),
  );
  assert.equal(saveAnn1.status, 200);

  const saveAnn2 = await qbankRoute.POST(
    new Request(`${BASE_ORIGIN}/api/qbank`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        action: "save-annotation",
        bankKey: "ziliaofenxi-600",
        targetId: "mat:zlx600-s02-m1",
        strokesJson: '[{"id":"s2","points":[]}]',
        aspect: 1,
      }),
    }),
  );
  assert.equal(saveAnn2.status, 200);

  const set1Res = await qbankRoute.GET(
    new Request(`${BASE_ORIGIN}/api/qbank?mode=set&bankKey=ziliaofenxi-600&setNo=1`, {
      headers: { host: "127.0.0.1:3198" },
    }),
  );
  const set1Json = (await set1Res.json()) as {
    snapshot: { annotations: Record<string, unknown> };
  };
  assert.ok("mat:zlx600-s01-m1" in set1Json.snapshot.annotations);
  assert.equal(
    "mat:zlx600-s02-m1" in set1Json.snapshot.annotations,
    false,
    "第 1 套页面不得下发第 2 套的手写笔迹",
  );
});

test("tuxing-700: 只读防剧透、submit-question 揭晓 sourceExam/isPitfall、会话级草稿隔离与难题队列", async () => {
  // 1. 只读 GET set 不泄露 sourceExam / isPitfall / answer / analysis
  const getRes = await qbankRoute.GET(
    new Request(`${BASE_ORIGIN}/api/qbank?mode=set&bankKey=tuxing-700&setNo=1`, {
      headers: { host: "127.0.0.1:3198" },
    }),
  );
  assert.equal(getRes.status, 200);
  const rawSetText = await getRes.text();
  for (const forbidden of [
    '"answer"',
    '"sourceExam"',
    '"isPitfall"',
    '"analysis"',
    '"peanutNotes"',
    "26 广东事业",
    "24 内蒙古事业",
    "【思路】",
  ]) {
    assert.equal(rawSetText.includes(forbidden), false, `tuxing-700 GET 泄露了 ${forbidden}`);
  }

  // 2. submit-question 服务端判分与揭晓（无 referenceAccuracy，含 sourceExam / isPitfall）
  const subRes = await qbankRoute.POST(
    new Request(`${BASE_ORIGIN}/api/qbank`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        action: "submit-question",
        bankKey: "tuxing-700",
        questionId: "tx700-s01-q03",
        choice: "A",
        durationMs: 28_000,
      }),
    }),
  );
  assert.equal(subRes.status, 200);
  const subJson = (await subRes.json()) as {
    ok: boolean;
    correct: boolean;
    revealed: {
      answer: string;
      sourceExam?: string;
      isPitfall?: boolean;
      referenceAccuracy?: number;
      category: string;
    };
  };
  assert.equal(subJson.ok, true);
  assert.equal(subJson.correct, true);
  assert.equal(subJson.revealed.answer, "A");
  assert.equal(subJson.revealed.sourceExam, "24 内蒙古事业");
  assert.equal(subJson.revealed.isPitfall, true);
  assert.equal(subJson.revealed.referenceAccuracy, undefined);
  assert.equal(subJson.revealed.category, "黑白块");

  // 3. 启动模考会话并写入会话级单题草稿 q:<id>:sess:<sessionId>
  const startRes = await qbankRoute.POST(
    new Request(`${BASE_ORIGIN}/api/qbank`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        action: "start-session",
        bankKey: "tuxing-700",
        setNo: 2,
        mode: "mock",
        timeLimitSec: 900,
      }),
    }),
  );
  assert.equal(startRes.status, 200);
  const startJson = (await startRes.json()) as { session: { id: string } };
  const sessId = startJson.session.id;
  const targetId = `q:tx700-s02-q01:sess:${sessId}`;

  const annRes = await qbankRoute.POST(
    new Request(`${BASE_ORIGIN}/api/qbank`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        action: "save-annotation",
        bankKey: "tuxing-700",
        targetId,
        strokesJson: '[{"id":"tx-s1","points":[]}]',
        aspect: 1.5,
      }),
    }),
  );
  assert.equal(annRes.status, 200);

  const set2Res = await qbankRoute.GET(
    new Request(`${BASE_ORIGIN}/api/qbank?mode=set&bankKey=tuxing-700&setNo=2`, {
      headers: { host: "127.0.0.1:3198" },
    }),
  );
  const set2Json = (await set2Res.json()) as {
    speedBudgetSec: number;
    snapshot: { annotations: Record<string, unknown> };
  };
  assert.ok(targetId in set2Json.snapshot.annotations, "应返回会话级单题手写草稿");
  assert.ok(
    set2Json.speedBudgetSec === 52 || set2Json.speedBudgetSec === 55,
    `图推配速预算应来自当前蓝图（52s 或 55s），实际为 ${set2Json.speedBudgetSec}`,
  );

  // 4. drill?filter=pitfall 仅返回显式 isPitfall 题目（全量 01–35 套共 235 题）
  const drillRes = await qbankRoute.GET(
    new Request(`${BASE_ORIGIN}/api/qbank?mode=drill&bankKey=tuxing-700&filter=pitfall`, {
      headers: { host: "127.0.0.1:3198" },
    }),
  );
  assert.equal(drillRes.status, 200);
  const drillJson = (await drillRes.json()) as {
    items: Array<{ question: { id: string } }>;
    counts: { pitfall: number };
  };
  assert.equal(drillJson.counts.pitfall, 235);
  assert.equal(drillJson.items.length, 235);
});
