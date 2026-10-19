#!/usr/bin/env node
/**
 * 数据基线校验（任务书 §10）
 *
 * 运行：
 *   npm run verify
 *
 * 原则：所有断言来自任务书 §1 的实测值。数字对不上时**先诊断，不改断言**。
 */

const BASELINE = {
  forecastScore: 68.29495193897563,
  answerCount: 3230,
  correctCount: 2305,
  exerciseCount: 225,
  exerciseDay: 59,
  /** 2026-10-18 实测快照：392913 / 12446083 = 3.156920936490621% */
  scoreRank: 392913,
  totalUsers: 12446083,
  /**
   * 排名断言的判定口径：**用百分位区间，不用绝对名次**。
   *
   * 原因：全站用户每天都在增长，绝对名次必然随日期漂移。
   * 2026-10-19 实测 393530 / 12458802，百分位 3.158650%，
   * 与基线 3.156921% 只差 0.0017pt，但绝对名次已差 617 位。
   * 用名次会天天红；用百分位才是在验「数据对不对」而不是「今天第几名」。
   */
  rankPercentile: (392913 / 12446083) * 100,
  /** 百分位容差（百分点）。任务书 §10「比率 ±0.1pt」对该值过宽，此处取 0.01pt */
  rankPercentileTolerancePt: 0.01,
  historyRecords: 375,
  completedSessions: 151,
  examSessions: 26,
  wrongActive: 849,
  noteCount: 3,
  collectCount: 5,
  activeDays: 98,
  maxGapDays: 326,
  coverageAnswered: 1699,
  coverageTotal: 28663,
  secondsPerQuestion: 69.3,
} as const;

interface Check {
  name: string;
  ok: boolean;
  detail: string;
}

const results: Check[] = [];

function record(name: string, ok: boolean, detail: string) {
  results.push({ name, ok, detail });
}

function near(actual: number | undefined | null, expected: number, tol: number) {
  if (actual === undefined || actual === null || Number.isNaN(actual)) return false;
  return Math.abs(actual - expected) <= tol;
}

// ---------------------------------------------------------------------------
// M0：仅验证「能拿到报告」。M1 之后逐步追加数据库断言。
// ---------------------------------------------------------------------------

async function checkReport() {
  // 延迟导入，避免 M0 阶段数据库未就绪时整脚本崩掉
  const { getReport, getUserInfo } = await import("../packages/fenbi/src/index.ts");

  try {
    const user = await getUserInfo();
    record("账号 Cookie 有效", Boolean(user?.id), `userId=${user?.id ?? "-"}`);
  } catch (e) {
    record("账号 Cookie 有效", false, e instanceof Error ? e.message : String(e));
    return;
  }

  const payload = await getReport();
  const r = payload?.tikuReport;
  if (!r) {
    record("报告可获取", false, "tikuReport 为空");
    return;
  }

  record(
    "预测分",
    near(r.forecastScore, BASELINE.forecastScore, 0.01),
    `实际 ${r.forecastScore?.toFixed(4)} / 期望 ${BASELINE.forecastScore.toFixed(4)}`,
  );
  record(
    "累计答题",
    r.answerCount === BASELINE.answerCount,
    `实际 ${r.answerCount} / 期望 ${BASELINE.answerCount}`,
  );
  record(
    "累计正确",
    r.correctCount === BASELINE.correctCount,
    `实际 ${r.correctCount} / 期望 ${BASELINE.correctCount}`,
  );
  record(
    "练习套数",
    r.exerciseCount === BASELINE.exerciseCount,
    `实际 ${r.exerciseCount} / 期望 ${BASELINE.exerciseCount}`,
  );
  record(
    "学习天数",
    r.exerciseDay === BASELINE.exerciseDay,
    `实际 ${r.exerciseDay} / 期望 ${BASELINE.exerciseDay}`,
  );
  // 排名：用百分位区间（绝对名次会随全站用户增长漂移，见 BASELINE.rankPercentile 注释）
  const rank = r.scoreRankIndex;
  const users = r.totalUserCount;
  const pct = rank !== undefined && users ? (rank / users) * 100 : NaN;
  record(
    "排名百分位",
    near(pct, BASELINE.rankPercentile, BASELINE.rankPercentileTolerancePt),
    `实际 ${rank}/${users} = ${Number.isNaN(pct) ? "-" : pct.toFixed(4)}% / ` +
      `期望 ${BASELINE.rankPercentile.toFixed(4)}% ±${BASELINE.rankPercentileTolerancePt}pt` +
      `（名次会随用户增长漂移，只验百分位）`,
  );
  record(
    "报告口径",
    r.userQuiz?.name === "国考-行政执法类",
    `实际 ${r.userQuiz?.name ?? "-"}（若粉笔切换了考试，此项会失败，属预期）`,
  );

  // 大纲覆盖：六模块已答 / 题库量
  let answered = 0;
  let total = 0;
  for (const kp of r.keypoints ?? []) {
    answered += kp.answerCount ?? 0;
    total += kp.questionCount ?? 0;
  }
  record(
    "大纲覆盖合计",
    answered === BASELINE.coverageAnswered && total === BASELINE.coverageTotal,
    `实际 ${answered}/${total} / 期望 ${BASELINE.coverageAnswered}/${BASELINE.coverageTotal}`,
  );
}

// ---------------------------------------------------------------------------
// T1.3 练习历史回填（sessions 表）
// ---------------------------------------------------------------------------

/** 任务书 §1.3 实测的 sheetType 分布：总数 / 已完成 */
const SHEET_TYPE_BASELINE: ReadonlyArray<readonly [number, number, number]> = [
  [1, 37, 18],
  [2, 31, 8],
  [3, 232, 64],
  [64, 2, 0],
  [151, 10, 4],
  [253, 22, 18],
  [3122, 40, 39],
  [3253, 1, 0],
];

async function checkSessions() {
  const { openReader } = await import("../packages/db/src/index.ts");
  const { existsSync } = await import("node:fs");
  const { dbPath } = await import("../packages/db/src/db.ts");

  if (!existsSync(dbPath())) {
    record("sessions 库存在", false, `未找到数据库：${dbPath()}（先跑 npm run db:migrate + npm run sync -- --history）`);
    return;
  }

  let db;
  try {
    db = openReader();
  } catch (e) {
    record("sessions 库可读", false, e instanceof Error ? e.message : String(e));
    return;
  }

  try {
    const one = <T>(sql: string): T => db.prepare(sql).get() as unknown as T;

    // 1. 总数 375
    const total = one<{ n: number }>("SELECT COUNT(*) AS n FROM sessions").n;
    record("sessions 总数", total === BASELINE.historyRecords, `实际 ${total} / 期望 ${BASELINE.historyRecords}`);

    // 2. 已完成 151
    const done = one<{ n: number }>("SELECT COUNT(*) AS n FROM sessions WHERE status = 1").n;
    record(
      "已完成会话",
      done === BASELINE.completedSessions,
      `实际 ${done} / 期望 ${BASELINE.completedSessions}`,
    );

    // 3. sheetType 分布（8 组，数与完成数逐项相等）
    const rows = db
      .prepare(
        `SELECT sheet_type, COUNT(*) AS total,
                SUM(CASE WHEN status = 1 THEN 1 ELSE 0 END) AS completed
           FROM sessions GROUP BY sheet_type ORDER BY sheet_type`,
      )
      .all() as unknown as Array<{ sheet_type: number; total: number; completed: number }>;

    const distOk =
      rows.length === SHEET_TYPE_BASELINE.length &&
      SHEET_TYPE_BASELINE.every(([t, totalN, doneN], i) => {
        const r = rows[i];
        return r !== undefined && r.sheet_type === t && r.total === totalN && r.completed === doneN;
      });
    record(
      "sheet_type 分布",
      distOk,
      `${rows.length} 组 ` + rows.map((r) => `${r.sheet_type}:${r.total}/${r.completed}`).join(" "),
    );

    // 4. 日期范围（Asia/Shanghai 归日）
    const range = one<{ min_d: string | null; max_d: string | null }>(
      `SELECT MIN(datetime(updated_time / 1000, 'unixepoch', '+8 hours')) AS min_d,
              MAX(datetime(updated_time / 1000, 'unixepoch', '+8 hours')) AS max_d
         FROM sessions`,
    );
    record(
      "最早 / 最近记录",
      range.min_d?.slice(0, 10) === "2022-03-03" && range.max_d?.slice(0, 10) === "2026-10-15",
      `实际 ${range.min_d?.slice(0, 10)} ~ ${range.max_d?.slice(0, 10)} / 期望 2022-03-03 ~ 2026-10-15`,
    );

    // 5. 真题/模考（type 1/2）已完成 26 套
    const exams = one<{ n: number }>(
      "SELECT COUNT(*) AS n FROM sessions WHERE sheet_type IN (1, 2) AND status = 1",
    ).n;
    record("真题/模考已完成", exams === BASELINE.examSessions, `实际 ${exams} / 期望 ${BASELINE.examSessions}`);

    // 6. 活跃日 98（Asia/Shanghai 归日，D6）
    const activeDays = one<{ n: number }>(
      `SELECT COUNT(DISTINCT date(updated_time / 1000, 'unixepoch', '+8 hours')) AS n FROM sessions`,
    ).n;
    record("活跃日", activeDays === BASELINE.activeDays, `实际 ${activeDays} / 期望 ${BASELINE.activeDays}`);

    // 7. 智能练习可算题量 1224（history 字段口径，仅 sheetType 3/151/253/3122）
    const practiceQ = one<{ n: number }>(
      `SELECT COALESCE(SUM(question_count), 0) AS n FROM sessions WHERE sheet_type IN (3, 151, 253, 3122)`,
    ).n;
    record("智能练习题量", practiceQ === 1224, `实际 ${practiceQ} / 期望 1224`);

    // 8. 口径守卫：已拉过 report 的会话才允许 question_count > 0 于真题
    const suspicious = one<{ n: number }>(
      `SELECT COUNT(*) AS n FROM sessions
        WHERE sheet_type IN (1, 2) AND status = 1 AND report_fetched_at IS NULL AND question_count > 0`,
    ).n;
    record(
      "真题题量未被 history 污染",
      suspicious === 0,
      `report_fetched_at IS NULL 却 question_count>0 的真题：${suspicious} 条（T1.4 前应为 26 套全 0）`,
    );
  } finally {
    db.close();
  }
}

// ---------------------------------------------------------------------------
// T1.2 请求封装加固（重试策略）
//
// 用进程内 mock server，不碰粉笔、不依赖外网。退避基数临时调成 20ms，
// 让 4 次尝试的总耗时落在几百毫秒内，避免拖慢 verify。
// ---------------------------------------------------------------------------

interface RetryProbe {
  status: number;
  requests: number;
  retries: number;
  failures: number;
  elapsedMs: number;
  errorName: string;
  errorMessage: string;
}

async function probeRetry(
  handler: (n: number) => { status: number; body: string },
  opts: { retryBaseMs?: number; maxAttemptsGuardMs?: number } = {},
): Promise<RetryProbe> {
  const { createServer } = await import("node:http");
  const http = await import("node:http");

  const hits = { n: 0 };
  const server = createServer((_req, res) => {
    hits.n += 1;
    const { status, body } = handler(hits.n);
    res.writeHead(status, { "content-type": "application/json" });
    res.end(body);
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  const port = typeof addr === "object" && addr !== null ? addr.port : 0;

  const prevOverride = process.env.FENBI_HOST_OVERRIDE;
  const prevBase = process.env.FENBI_RETRY_BASE_MS;
  process.env.FENBI_HOST_OVERRIDE = `http://127.0.0.1:${port}`;
  process.env.FENBI_RETRY_BASE_MS = String(opts.retryBaseMs ?? 20);

  // 模块级常量在首次 import 时固化，必须用一个带查询串的模块路径强制重新求值
  const nonce = `?t=${Date.now()}-${Math.random()}`;
  const mod = await import(`../packages/fenbi/src/http.ts${nonce}`);
  const counter = mod.createRequestCounter();
  mod.setRequestListener(counter.onEvent);

  const startedAt = Date.now();
  let errorName = "";
  let errorMessage = "";
  try {
    await mod.fenbiGet("https://tiku.fenbi.com/api/__retry_probe__");
  } catch (e) {
    errorName = e instanceof Error ? e.name : typeof e;
    errorMessage = e instanceof Error ? e.message : String(e);
  } finally {
    mod.setRequestListener(null);
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (prevOverride === undefined) delete process.env.FENBI_HOST_OVERRIDE;
    else process.env.FENBI_HOST_OVERRIDE = prevOverride;
    if (prevBase === undefined) delete process.env.FENBI_RETRY_BASE_MS;
    else process.env.FENBI_RETRY_BASE_MS = prevBase;
  }

  return {
    status: hits.n,
    requests: counter.requests,
    retries: counter.retries,
    failures: counter.failures,
    elapsedMs: Date.now() - startedAt,
    errorName,
    errorMessage,
  };
}

async function checkRetryPolicy() {
  // 1. 500 → 重试 3 次后失败（共 4 次 HTTP）
  try {
    const probe = await probeRetry(() => ({ status: 500, body: JSON.stringify({ code: 500, msg: "sim-500" }) }));
    record(
      "500 重试 3 次后失败",
      probe.requests === 4 && probe.retries === 3 && probe.failures === 1 && probe.errorName === "FenbiApiError",
      `HTTP ${probe.requests} 次（重试 ${probe.retries}）、失败 ${probe.failures}、${probe.elapsedMs}ms、${probe.errorName}: ${probe.errorMessage}`,
    );
  } catch (e) {
    record("500 重试 3 次后失败", false, e instanceof Error ? e.message : String(e));
  }

  // 2. 429 → 同样重试 3 次
  try {
    const probe = await probeRetry(() => ({ status: 429, body: JSON.stringify({ code: 429, msg: "sim-429" }) }));
    record(
      "429 重试 3 次后失败",
      probe.requests === 4 && probe.retries === 3,
      `HTTP ${probe.requests} 次（重试 ${probe.retries}）、${probe.elapsedMs}ms`,
    );
  } catch (e) {
    record("429 重试 3 次后失败", false, e instanceof Error ? e.message : String(e));
  }

  // 3. 404 → 不重试
  try {
    const probe = await probeRetry(() => ({ status: 404, body: JSON.stringify({ code: 404, msg: "sim-404" }) }));
    record(
      "404 不重试",
      probe.requests === 1 && probe.retries === 0 && probe.errorName === "FenbiApiError",
      `HTTP ${probe.requests} 次（重试 ${probe.retries}）、${probe.elapsedMs}ms、${probe.errorMessage}`,
    );
  } catch (e) {
    record("404 不重试", false, e instanceof Error ? e.message : String(e));
  }

  // 4. 401 → AuthError 且不重试
  try {
    const probe = await probeRetry(() => ({ status: 401, body: JSON.stringify({ code: 401, msg: "未登录" }) }));
    record(
      "401 不重试并抛 AuthError",
      probe.requests === 1 && probe.retries === 0 && probe.errorName === "AuthError",
      `HTTP ${probe.requests} 次、${probe.elapsedMs}ms、${probe.errorName}: ${probe.errorMessage}`,
    );
  } catch (e) {
    record("401 不重试并抛 AuthError", false, e instanceof Error ? e.message : String(e));
  }

  // 5. 先 2 次 500 后成功 → 证明重试确实会「恢复」
  try {
    const probe = await probeRetry((n) =>
      n <= 2
        ? { status: 500, body: JSON.stringify({ code: 500, msg: "flaky" }) }
        : { status: 200, body: JSON.stringify({ code: 1, data: { recovered: true } }) },
    );
    record(
      "500 两次后恢复",
      probe.requests === 3 && probe.retries === 2 && probe.failures === 0 && probe.errorName === "",
      `HTTP ${probe.requests} 次（重试 ${probe.retries}）、失败 ${probe.failures}、${probe.elapsedMs}ms`,
    );
  } catch (e) {
    record("500 两次后恢复", false, e instanceof Error ? e.message : String(e));
  }
}

// ---------------------------------------------------------------------------
// T1.4 单场 report（session_chapters / session_keypoints）
// ---------------------------------------------------------------------------

async function checkSessionReports() {
  const { openReader } = await import("../packages/db/src/index.ts");
  const { existsSync } = await import("node:fs");
  const { dbPath } = await import("../packages/db/src/db.ts");

  if (!existsSync(dbPath())) {
    record("report 库存在", false, `未找到数据库：${dbPath()}（先跑 npm run sync -- --history --reports）`);
    return;
  }

  let db;
  try {
    db = openReader();
  } catch (e) {
    record("report 库可读", false, e instanceof Error ? e.message : String(e));
    return;
  }

  try {
    const one = <T>(sql: string): T => db.prepare(sql).get() as unknown as T;

    const fetched = one<{ n: number }>(
      "SELECT COUNT(*) AS n FROM sessions WHERE report_fetched_at IS NOT NULL",
    ).n;
    record(
      "report 已拉取",
      fetched === BASELINE.completedSessions,
      `实际 ${fetched} / 期望 ${BASELINE.completedSessions}`,
    );

    const chapters = one<{ n: number }>("SELECT COUNT(*) AS n FROM session_chapters").n;
    record("章节总数", chapters === 263, `实际 ${chapters} / 期望 263`);

    const keypoints = one<{ n: number }>("SELECT COUNT(*) AS n FROM session_keypoints").n;
    record("考点节点总数", keypoints === 4772, `实际 ${keypoints} / 期望 4772`);

    // paperId=0 归一化为 NULL 后，paper_id 非空恰为 26 套真题
    const papers = one<{ n: number }>(
      "SELECT COUNT(*) AS n FROM sessions WHERE paper_id IS NOT NULL",
    ).n;
    record("真题套数（paper_id）", papers === BASELINE.examSessions, `实际 ${papers} / 期望 ${BASELINE.examSessions}`);

    // score / full_mark 只对 paper_id IS NOT NULL 有意义
    const paperWithoutFullMark = one<{ n: number }>(
      "SELECT COUNT(*) AS n FROM sessions WHERE paper_id IS NOT NULL AND full_mark = 0",
    ).n;
    record(
      "真题满分非 0",
      paperWithoutFullMark === 0,
      `paper_id 非空但 full_mark=0 的场次：${paperWithoutFullMark}`,
    );

    // difficulty 一律 round 到 1 位小数
    const badDifficulty = one<{ n: number }>(
      "SELECT COUNT(*) AS n FROM sessions WHERE report_fetched_at IS NOT NULL AND difficulty != ROUND(difficulty, 1)",
    ).n;
    record("difficulty 已 round1", badDifficulty === 0, `不符：${badDifficulty} 场`);

    // 考点题量是「累计包含」语义：只有 depth=0 的求和等于报告题量
    const badDepth0 = one<{ n: number }>(`
      SELECT COUNT(*) AS n FROM (
        SELECT s.exercise_id
          FROM sessions s
          JOIN session_keypoints k ON k.session_id = s.exercise_id AND k.depth = 0
         WHERE s.report_fetched_at IS NOT NULL
         GROUP BY s.exercise_id
        HAVING SUM(k.question_count) != s.question_count
      )
    `).n;
    record("depth=0 题量对齐", badDepth0 === 0, `不符：${badDepth0} 场（全树求和会超 417.8%，只能看 depth=0）`);

    // 章节得分用 accurate_score（chapters.score 有 11/151 与总分不符）
    const badAccurate = one<{ n: number }>(`
      SELECT COUNT(*) AS n FROM (
        SELECT s.exercise_id
          FROM sessions s
          JOIN session_chapters c ON c.session_id = s.exercise_id
         WHERE s.report_fetched_at IS NOT NULL
         GROUP BY s.exercise_id
        HAVING ABS(SUM(c.accurate_score) - s.score) > 0.001
      )
    `).n;
    record("章节 accurate_score 对齐", badAccurate === 0, `不符：${badAccurate} 场`);

    // 章节名兜底：125 场练习 name 为 NULL 时用 keypoints[i].name 补上
    const sources = db
      .prepare("SELECT name_source, COUNT(*) AS n FROM session_chapters GROUP BY 1 ORDER BY 1")
      .all() as unknown as Array<{ name_source: string; n: number }>;
    const srcMap = new Map(sources.map((s) => [s.name_source, s.n]));
    const chapterN = srcMap.get("chapter") ?? 0;
    const keypointN = srcMap.get("keypoint") ?? 0;
    const missingN = srcMap.get("missing") ?? 0;
    record(
      "章节名兜底",
      chapterN === 138 && keypointN === 125 && missingN === 0,
      `chapter=${chapterN} keypoint=${keypointN} missing=${missingN} / 期望 138/125/0`,
    );

    // 云南卷回归样本
    const yunnan = one<{
      score: number;
      correct_count: number;
      question_count: number;
      paper_rank_pct: number;
      paper_avg_score: number;
    }>(
      `SELECT score, correct_count, question_count, paper_rank_pct, paper_avg_score
         FROM sessions WHERE exercise_id = 3900638915`,
    );
    record(
      "云南卷 3900638915",
      near(yunnan.score, 73.3, 0.01) &&
        yunnan.correct_count === 81 &&
        yunnan.question_count === 110 &&
        near(yunnan.paper_rank_pct, 77, 0.01) &&
        near(yunnan.paper_avg_score, 63.3, 0.01),
      `${yunnan.score} / ${yunnan.correct_count}/${yunnan.question_count} / pct ${yunnan.paper_rank_pct} / avg ${yunnan.paper_avg_score}`,
    );

    // 口径守卫：absent 只能来自「不在库的 id」，不能落到 status=0 的会话上
    // （否则用户做完这张卷子后会被选择器永久跳过）
    const incompleteMarked = one<{ n: number }>(
      "SELECT COUNT(*) AS n FROM sessions WHERE status = 0 AND report_status IS NOT NULL",
    ).n;
    record(
      "未完成会话未被标记",
      incompleteMarked === 0,
      `status=0 却带 report_status 的场次：${incompleteMarked}（必须为 0，否则做完后会被永久跳过）`,
    );
  } finally {
    db.close();
  }
}

// ---------------------------------------------------------------------------
// T1.5 逐题作答明细（answers）
// ---------------------------------------------------------------------------

async function checkAnswers() {
  const { openReader } = await import("../packages/db/src/index.ts");
  const { existsSync } = await import("node:fs");
  const { dbPath } = await import("../packages/db/src/db.ts");

  if (!existsSync(dbPath())) {
    record("answers 库存在", false, `未找到数据库：${dbPath()}`);
    return;
  }

  let db;
  try {
    db = openReader();
  } catch (e) {
    record("answers 库可读", false, e instanceof Error ? e.message : String(e));
    return;
  }

  try {
    const one = <T>(sql: string): T => db.prepare(sql).get() as unknown as T;

    // 1. 总行数 = 4109 = Σquestion_count
    const total = one<{ n: number }>("SELECT COUNT(*) AS n FROM answers").n;
    record("answers 总数", total === 4109, `实际 ${total} / 期望 4109`);

    // 2. status 三值分布（1=对 / -1=错 / 10=未作答判错）
    const dist = db
      .prepare("SELECT answer_status, COUNT(*) AS n FROM answers GROUP BY 1 ORDER BY 1")
      .all() as unknown as Array<{ answer_status: number; n: number }>;
    const distMap = new Map(dist.map((d) => [d.answer_status, d.n]));
    record(
      "answer_status 分布",
      distMap.get(1) === 1985 && distMap.get(-1) === 852 && distMap.get(10) === 1272,
      `1:${distMap.get(1) ?? 0} -1:${distMap.get(-1) ?? 0} 10:${distMap.get(10) ?? 0} / 期望 1985/852/1272`,
    );

    // 3. 逐场 SUM(correct) == correct_count（151/151）
    const badCorrect = one<{ n: number }>(`
      SELECT COUNT(*) AS n FROM (
        SELECT s.exercise_id
          FROM sessions s
          JOIN answers a ON a.session_id = s.exercise_id
         WHERE s.report_fetched_at IS NOT NULL
         GROUP BY s.exercise_id
        HAVING SUM(a.correct) != s.correct_count
      )
    `).n;
    record("逐场 correct 对齐", badCorrect === 0, `不符：${badCorrect} 场（correct 只认 report）`);

    // 4. 逐场行数 == question_count（151/151）
    const badRows = one<{ n: number }>(`
      SELECT COUNT(*) AS n FROM (
        SELECT s.exercise_id
          FROM sessions s
          JOIN answers a ON a.session_id = s.exercise_id
         WHERE s.report_fetched_at IS NOT NULL
         GROUP BY s.exercise_id
        HAVING COUNT(*) != s.question_count
      )
    `).n;
    record("逐场行数对齐", badRows === 0, `不符：${badRows} 场（行集 = report.answers 全集）`);

    // 5. 速度：948 条 / 82806 秒
    const timed = one<{ n: number; s: number | null }>(
      "SELECT COUNT(*) AS n, SUM(time_sec) AS s FROM answers WHERE time_sec > 0",
    );
    record(
      "time_sec>0 样本",
      timed.n === 948 && timed.s === 82806,
      `实际 ${timed.n} 条 / ${timed.s} 秒 / 期望 948 / 82806`,
    );

    // 6. 真题 2885 行 time_sec 全 0，且无一行 >0
    const examRows = one<{ n: number }>(`
      SELECT COUNT(*) AS n FROM answers a
        JOIN sessions s ON s.exercise_id = a.session_id
       WHERE s.sheet_type IN (1, 2)
    `).n;
    const examTimed = one<{ n: number }>(`
      SELECT COUNT(*) AS n FROM answers a
        JOIN sessions s ON s.exercise_id = a.session_id
       WHERE s.sheet_type IN (1, 2) AND a.time_sec > 0
    `).n;
    record(
      "真题无耗时",
      examRows === 2885 && examTimed === 0,
      `真题 ${examRows} 行 / time>0 的 ${examTimed} 行（必须 0，D7）`,
    );

    // 7. 真题 question_index / choice 全为 NULL（阶段 2 从不去碰它们）
    const examDetail = one<{ idx: number; ch: number }>(`
      SELECT SUM(CASE WHEN a.question_index IS NOT NULL THEN 1 ELSE 0 END) AS idx,
             SUM(CASE WHEN a.choice IS NOT NULL THEN 1 ELSE 0 END) AS ch
        FROM answers a JOIN sessions s ON s.exercise_id = a.session_id
       WHERE s.sheet_type IN (1, 2)
    `);
    record(
      "真题无明细列",
      (examDetail.idx ?? 0) === 0 && (examDetail.ch ?? 0) === 0,
      `question_index 非空 ${examDetail.idx ?? 0} / choice 非空 ${examDetail.ch ?? 0}（均须 0）`,
    );

    // 8. detail_fetched_at 非空 = 125
    const detailFetched = one<{ n: number }>(
      "SELECT COUNT(*) AS n FROM sessions WHERE detail_fetched_at IS NOT NULL",
    ).n;
    record("明细已拉取", detailFetched === 125, `实际 ${detailFetched} / 期望 125`);

    // 9. detail_status：ok 125 / not_applicable 26
    const ds = db
      .prepare(
        "SELECT COALESCE(detail_status, '(null)') AS s, COUNT(*) AS n FROM sessions GROUP BY 1",
      )
      .all() as unknown as Array<{ s: string; n: number }>;
    const dsMap = new Map(ds.map((d) => [d.s, d.n]));
    record(
      "detail_status 分布",
      dsMap.get("ok") === 125 && dsMap.get("not_applicable") === 26,
      `ok:${dsMap.get("ok") ?? 0} not_applicable:${dsMap.get("not_applicable") ?? 0} null:${dsMap.get("(null)") ?? 0}`,
    );

    // 10. not_applicable 必须全是 status=1（未完成真题一个都不能被标）
    const naIncomplete = one<{ n: number }>(
      "SELECT COUNT(*) AS n FROM sessions WHERE detail_status = 'not_applicable' AND status = 0",
    ).n;
    record(
      "未完成真题未被标 not_applicable",
      naIncomplete === 0,
      `status=0 且 not_applicable：${naIncomplete} 行（必须 0，否则做完后会被永久跳过）`,
    );

    // 11. 60 套样本（sheet_type 3/151/253/3122，updated_time DESC LIMIT 60）
    const sample = one<{
      n: number;
      sum_q: number;
      sum_ans: number;
      sum_correct: number;
      sum_elapsed: number;
    }>(`
      WITH s60 AS (
        SELECT exercise_id, question_count, answer_count, correct_count, elapsed_time
          FROM sessions
         WHERE status = 1 AND sheet_type IN (3, 151, 253, 3122)
         ORDER BY updated_time DESC LIMIT 60
      )
      SELECT COUNT(*) AS n, SUM(question_count) AS sum_q, SUM(answer_count) AS sum_ans,
             SUM(correct_count) AS sum_correct, SUM(elapsed_time) AS sum_elapsed
        FROM s60
    `);
    const secAnswered = sample.sum_elapsed / sample.sum_ans;
    const secPaper = sample.sum_elapsed / sample.sum_q;
    record(
      "60 套样本双分母",
      sample.n === 60 &&
        sample.sum_q === 548 &&
        sample.sum_ans === 488 &&
        sample.sum_correct === 418 &&
        sample.sum_elapsed === 33808 &&
        near(secAnswered, 69.3, 0.1) &&
        near(secPaper, 61.7, 0.1),
      `n=${sample.n} q=${sample.sum_q} ans=${sample.sum_ans} c=${sample.sum_correct} ` +
        `t=${sample.sum_elapsed} ${secAnswered.toFixed(1)}/已答 ${secPaper.toFixed(1)}/卷面`,
    );

    // 12. 同 60 套 depth=0：548 / 418 / 33808
    const mod = one<{ q: number | null; c: number | null; t: number | null }>(`
      WITH s60 AS (
        SELECT exercise_id FROM sessions
         WHERE status = 1 AND sheet_type IN (3, 151, 253, 3122)
         ORDER BY updated_time DESC LIMIT 60
      )
      SELECT SUM(k.question_count) AS q, SUM(k.correct_count) AS c, SUM(k.time_sec) AS t
        FROM session_keypoints k
        JOIN s60 ON s60.exercise_id = k.session_id
       WHERE k.depth = 0
    `);
    record(
      "模块 depth=0 对齐",
      (mod.q ?? 0) === 548 && (mod.c ?? 0) === 418 && (mod.t ?? 0) === 33808,
      `q=${mod.q ?? 0} c=${mod.c ?? 0} t=${mod.t ?? 0} / 期望 548/418/33808`,
    );
  } finally {
    db.close();
  }
}

// ---------------------------------------------------------------------------
// T1.6 报告快照与考点树 / T1.7 错题清单
// ---------------------------------------------------------------------------

async function checkSnapshotAndErrors() {
  const { openReader } = await import("../packages/db/src/index.ts");
  const { existsSync } = await import("node:fs");
  const { dbPath } = await import("../packages/db/src/db.ts");

  if (!existsSync(dbPath())) {
    record("快照库存在", false, `未找到数据库：${dbPath()}`);
    return;
  }

  let db;
  try {
    db = openReader();
  } catch (e) {
    record("快照库可读", false, e instanceof Error ? e.message : String(e));
    return;
  }

  try {
    const one = <T>(sql: string): T => db.prepare(sql).get() as unknown as T;

    // ── T1.6 ────────────────────────────────────────────────────────────
    const snapCount = one<{ n: number }>("SELECT COUNT(*) AS n FROM report_snapshots").n;
    record("快照已生成", snapCount >= 1, `实际 ${snapCount} 条（append-only，每次运行 +1）`);

    const latest = one<{
      id: number;
      quiz_name: string | null;
      forecast_score: number | null;
      answer_count: number | null;
      correct_count: number | null;
      exercise_count: number | null;
      exercise_day: number | null;
      score_rank: number | null;
      total_users: number | null;
    }>(`SELECT id, quiz_name, forecast_score, answer_count, correct_count,
               exercise_count, exercise_day, score_rank, total_users
          FROM report_snapshots ORDER BY captured_at DESC, id DESC LIMIT 1`);

    record(
      "最新快照指标",
      near(latest.forecast_score, BASELINE.forecastScore, 0.01) &&
        latest.answer_count === BASELINE.answerCount &&
        latest.correct_count === BASELINE.correctCount &&
        latest.exercise_count === BASELINE.exerciseCount &&
        latest.exercise_day === BASELINE.exerciseDay,
      `预测分 ${latest.forecast_score?.toFixed(4)} 答题 ${latest.answer_count}/${latest.correct_count} ` +
        `套数 ${latest.exercise_count} 天数 ${latest.exercise_day}`,
    );

    record(
      "快照口径",
      latest.quiz_name === "国考-行政执法类",
      `实际 ${latest.quiz_name ?? "-"}（报告口径，非单场口径）`,
    );

    // 排名用百分位（与报告断言同口径，绝对名次每日漂移）
    const rankPct =
      latest.score_rank !== null && latest.total_users
        ? (latest.score_rank / latest.total_users) * 100
        : NaN;
    record(
      "快照排名百分位",
      near(rankPct, BASELINE.rankPercentile, BASELINE.rankPercentileTolerancePt),
      `${latest.score_rank}/${latest.total_users} = ${Number.isNaN(rankPct) ? "-" : rankPct.toFixed(4)}%`,
    );

    // 最新快照的 depth 分布必须 6/29/119/151
    const depthRows = db
      .prepare(
        "SELECT depth, COUNT(*) AS n FROM keypoint_stats WHERE snapshot_id = ? GROUP BY depth ORDER BY depth",
      )
      .all(latest.id) as unknown as Array<{ depth: number; n: number }>;
    const depthMap = new Map(depthRows.map((r) => [r.depth, r.n]));
    record(
      "快照 depth 分布",
      depthMap.get(0) === 6 &&
        depthMap.get(1) === 29 &&
        depthMap.get(2) === 119 &&
        depthMap.get(3) === 151,
      `0:${depthMap.get(0) ?? 0} 1:${depthMap.get(1) ?? 0} 2:${depthMap.get(2) ?? 0} 3:${depthMap.get(3) ?? 0} / 期望 6/29/119/151`,
    );

    const statTotalReal = (
      db
        .prepare("SELECT COUNT(*) AS n FROM keypoint_stats WHERE snapshot_id = ?")
        .get(latest.id) as unknown as { n: number }
    ).n;
    record(
      "快照节点总数",
      statTotalReal === 305,
      `实际 ${statTotalReal} / 期望 305`,
    );

    // depth=0 六模块：answer 1699 / question 28663，name 无重复
    const mod0 = db
      .prepare(
        `SELECT name, answer_count, correct_count, question_count
           FROM keypoint_stats WHERE snapshot_id = ? AND depth = 0`,
      )
      .all(latest.id) as unknown as Array<{
      name: string;
      answer_count: number | null;
      correct_count: number | null;
      question_count: number | null;
    }>;
    const sumAnswered = mod0.reduce((s, m) => s + (m.answer_count ?? 0), 0);
    const sumBank = mod0.reduce((s, m) => s + (m.question_count ?? 0), 0);
    const uniqueNames = new Set(mod0.map((m) => m.name));
    record(
      "快照六模块",
      mod0.length === 6 && uniqueNames.size === 6 && sumAnswered === 1699 && sumBank === 28663,
      `模块 ${mod0.length} 个（去重 ${uniqueNames.size}） 已答 ${sumAnswered} 题库 ${sumBank} / 期望 6 / 1699 / 28663`,
    );

    // parent_id IS NULL 只有一级模块
    const rootOnly = (
      db
        .prepare(
          "SELECT COUNT(*) AS n FROM keypoint_stats WHERE snapshot_id = ? AND parent_id IS NULL",
        )
        .get(latest.id) as unknown as { n: number }
    ).n;
    record("快照根节点唯一", rootOnly === 6, `parent_id IS NULL 的行数 ${rootOnly} / 期望 6`);

    // keypoint_catalog 与报告树一致
    const catTotal = one<{ n: number }>("SELECT COUNT(*) AS n FROM keypoint_catalog").n;
    const catDepth = db
      .prepare("SELECT depth, COUNT(*) AS n FROM keypoint_catalog GROUP BY depth ORDER BY depth")
      .all() as unknown as Array<{ depth: number; n: number }>;
    const catMap = new Map(catDepth.map((r) => [r.depth, r.n]));
    record(
      "catalog 与报告树一致",
      catTotal === 305 &&
        catMap.get(0) === 6 &&
        catMap.get(1) === 29 &&
        catMap.get(2) === 119 &&
        catMap.get(3) === 151,
      `${catTotal} 节点；depth 0:${catMap.get(0) ?? 0} 1:${catMap.get(1) ?? 0} 2:${catMap.get(2) ?? 0} 3:${catMap.get(3) ?? 0}`,
    );

    // ── T1.7 ────────────────────────────────────────────────────────────
    const wq = one<{ total: number; active: number; cleared: number }>(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN cleared_at IS NULL THEN 1 ELSE 0 END) AS active,
              SUM(CASE WHEN cleared_at IS NOT NULL THEN 1 ELSE 0 END) AS cleared
         FROM wrong_questions`,
    );
    record(
      "活跃错题",
      wq.active === BASELINE.wrongActive && wq.total === BASELINE.wrongActive,
      `活跃 ${wq.active} / 总 ${wq.total} / 期望 ${BASELINE.wrongActive}`,
    );

    // 模块分布（任务书 §1.4 实测值）
    const byModule = db
      .prepare(
        `SELECT module, COUNT(*) AS n FROM wrong_questions
          WHERE cleared_at IS NULL GROUP BY module`,
      )
      .all() as unknown as Array<{ module: string; n: number }>;
    const modMap = new Map(byModule.map((m) => [m.module, m.n]));
    const expectedModules: ReadonlyArray<readonly [string, number]> = [
      ["判断推理", 255],
      ["言语理解与表达", 201],
      ["常识判断", 95],
      ["资料分析", 94],
      ["数量关系", 91],
      ["政治理论", 76],
      ["非行测考试大纲的题目", 37],
    ];
    const moduleOk =
      byModule.length === expectedModules.length &&
      expectedModules.every(([name, n]) => modMap.get(name) === n);
    record(
      "错题模块分布",
      moduleOk,
      byModule.map((m) => `${m.module}:${m.n}`).join(" | "),
    );

    // full_path 必须以 module 开头（去重时取错层会立刻暴露）
    const badPath = one<{ n: number }>(
      `SELECT COUNT(*) AS n FROM wrong_questions
        WHERE full_path NOT LIKE module || ' > %' AND full_path != module`,
    ).n;
    record("full_path 归属一致", badPath === 0, `不以 module 开头的行：${badPath}`);

    // 首轮状态：miss_count 全 0、无已清除
    const missSum = one<{ s: number | null }>(
      "SELECT SUM(miss_count) AS s FROM wrong_questions",
    ).s;
    record(
      "错题生命周期初始态",
      (missSum ?? 0) === 0 && wq.cleared === 0,
      `miss_count 合计 ${missSum ?? 0} / 已清除 ${wq.cleared}（首次同步后应全 0）`,
    );
  } finally {
    db.close();
  }
}

// ---------------------------------------------------------------------------
// T1.8 增量同步：状态收敛不变量
//
// 这 5 条是「长期反复跑增量后，库是否仍处于自洽状态」的直接证据，
// 比单次运行的 requests 数字更有价值 —— 它们能捕捉「跑了很多次之后
// 慢慢变脏」的问题（僵尸锁、未来时间戳、漏拉）。
// ---------------------------------------------------------------------------

async function checkIncrementalInvariants() {
  const { openReader } = await import("../packages/db/src/index.ts");
  const { existsSync } = await import("node:fs");
  const { dbPath } = await import("../packages/db/src/db.ts");

  if (!existsSync(dbPath())) {
    record("增量不变量库存在", false, `未找到数据库：${dbPath()}`);
    return;
  }

  let db;
  try {
    db = openReader();
  } catch (e) {
    record("增量不变量库可读", false, e instanceof Error ? e.message : String(e));
    return;
  }

  try {
    const one = <T>(sql: string, ...params: Array<number | string>): T =>
      db.prepare(sql).get(...params) as unknown as T;
    const now = Date.now();

    // 1. 无僵尸运行：超过 10 分钟还 running，会让互斥永久锁死
    const staleRuns = one<{ n: number }>(
      `SELECT COUNT(*) AS n FROM sync_runs
        WHERE status = 'running' AND started_at < ?`,
      now - 600_000,
    ).n;
    record(
      "无僵尸增量运行",
      staleRuns === 0,
      `status=running 且超过 10 分钟的记录：${staleRuns} 条（必须 0，否则互斥永久锁死）`,
    );

    // 2. 无未来时间戳：时钟兜底失效时，脏值会永久滞留
    const futureTs = one<{ n: number }>(
      `SELECT COUNT(*) AS n FROM sessions
        WHERE report_fetched_at > ?
           OR detail_fetched_at > ?`,
      now + 86_400_000,
      now + 86_400_000,
    ).n;
    record(
      "无未来时间戳",
      futureTs === 0,
      `fetched_at 超过 now+1d 的行：${futureTs} 条（必须 0）`,
    );

    // 3. 已完成会话全部有 report
    const missingReport = one<{ n: number }>(
      "SELECT COUNT(*) AS n FROM sessions WHERE status = 1 AND report_fetched_at IS NULL",
    ).n;
    record(
      "已完成必有 report",
      missingReport === 0,
      `status=1 但 report_fetched_at IS NULL：${missingReport} 条`,
    );

    // 4. 练习场全部有 detail 状态（要么拉过，要么标了 absent/invalid/error）
    const missingDetail = one<{ n: number }>(
      `SELECT COUNT(*) AS n FROM sessions
        WHERE status = 1
          AND sheet_type NOT IN (1, 2)
          AND detail_fetched_at IS NULL
          AND detail_status IS NULL`,
    ).n;
    record(
      "练习必有 detail 状态",
      missingDetail === 0,
      `练习场 detail 完全空白（既无 fetched_at 也无 status）：${missingDetail} 条`,
    );

    // 5. 已完成真题全部标 not_applicable
    const examNotMarked = one<{ n: number }>(
      `SELECT COUNT(*) AS n FROM sessions
        WHERE status = 1
          AND sheet_type IN (1, 2)
          AND (detail_status IS NULL OR detail_status != 'not_applicable')`,
    ).n;
    record(
      "真题必标 not_applicable",
      examNotMarked === 0,
      `status=1 的真题未标 not_applicable：${examNotMarked} 条`,
    );
  } finally {
    db.close();
  }
}

// ---------------------------------------------------------------------------

function printSummary() {
  const pass = results.filter((r) => r.ok).length;
  const total = results.length;
  const width = Math.max(...results.map((r) => r.name.length), 10);

  console.log("");
  console.log("─".repeat(72));
  for (const r of results) {
    const mark = r.ok ? "✓" : "✗";
    console.log(`${mark} ${r.name.padEnd(width)}  ${r.detail}`);
  }
  console.log("─".repeat(72));
  console.log(`${pass}/${total} passed${pass === total ? " 🎉" : ""}`);
  console.log("");
  if (pass !== total) process.exitCode = 1;
}

try {
  await checkReport();
} catch (e) {
  record("verify 执行", false, e instanceof Error ? e.message : String(e));
}

try {
  await checkSessions();
} catch (e) {
  record("sessions 校验", false, e instanceof Error ? e.message : String(e));
}

try {
  await checkSessionReports();
} catch (e) {
  record("report 校验", false, e instanceof Error ? e.message : String(e));
}

try {
  await checkAnswers();
} catch (e) {
  record("answers 校验", false, e instanceof Error ? e.message : String(e));
}

try {
  await checkSnapshotAndErrors();
} catch (e) {
  record("快照/错题校验", false, e instanceof Error ? e.message : String(e));
}

try {
  await checkIncrementalInvariants();
} catch (e) {
  record("增量不变量校验", false, e instanceof Error ? e.message : String(e));
}

try {
  await checkRetryPolicy();
} catch (e) {
  record("重试策略校验", false, e instanceof Error ? e.message : String(e));
}
printSummary();
