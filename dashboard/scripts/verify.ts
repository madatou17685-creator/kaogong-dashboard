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
  scoreRank: 392913,
  totalUsers: 12446083,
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
  record(
    "排名",
    r.scoreRankIndex === BASELINE.scoreRank && r.totalUserCount === BASELINE.totalUsers,
    `实际 ${r.scoreRankIndex}/${r.totalUserCount}`,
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
printSummary();
