/**
 * SLQ 组：申论自评证据链与二稿摘要（任务卡 SLE-1 / SLE-2）
 *
 * 断言前缀用 SLQ（quote）：SLE 已被「申论大作文专项」占用，
 * 而 verify 的 id 一旦分配永不复用（见 types.ts）。
 *
 * 只读纯函数，不读写 localStorage、不写库、不发网络：
 *  - SLQ-01：原句必须逐字命中本稿，只容忍空白/NFKC 全半角差异
 *  - SLQ-02：未绑定原句只进「未验证」计数，不改 covered / weak 口径
 *  - SLQ-03：旧记录不补造 userQuote，storage schemaVersion 锁 1
 *  - SLQ-04：二稿定级只看状态先后，首次判断不算退步
 *  - SLQ-05：hash / rubricVersion 不一致时不做逐点比较，摘要为空
 */
import {
  isShenlunQuoteInAnswer,
  resolveShenlunPointEvidence,
  splitShenlunAnswerSentences,
} from "../../apps/web/src/lib/shenlun-evidence.ts";
import {
  compareShenlunAttempts,
  parseShenlunProgress,
  SHENLUN_PROGRESS_SCHEMA_VERSION,
  shenlunQuestionKey,
  type ShenlunAttempt,
  type ShenlunPointReview,
} from "../../apps/web/src/lib/shenlun-learning.ts";
import { projectShenlunReview } from "../../apps/web/src/lib/shenlun-review-layout.ts";
import type { CheckGroup, CheckResult } from "./types.ts";

const PAPER_ID = "SLQ-paper";
const QUESTION_ID = "SLQ-q1";
const QUESTION_KEY = shenlunQuestionKey(PAPER_ID, QUESTION_ID);
const ANSWER = "一是加强监管力度。二是完善法规体系。";

function pointReview(
  status: ShenlunPointReview["status"],
  userQuote?: string,
): ShenlunPointReview {
  return {
    status,
    cause: null,
    note: "",
    ...(userQuote === undefined ? {} : { userQuote }),
    updatedAt: 1_000,
  };
}

function attempt(
  overrides: Partial<ShenlunAttempt> & Pick<ShenlunAttempt, "attemptId">,
): ShenlunAttempt {
  return {
    questionKey: QUESTION_KEY,
    questionHash: "SLQ-hash-v1",
    rubricVersion: "SLQ-rubric-v1",
    answerText: ANSWER,
    logicalCharacterCount: 20,
    usedCellCount: 20,
    startedAt: 1_000,
    submittedAt: 2_000,
    durationSeconds: 1,
    reviews: {},
    reviewCompletedAt: null,
    ...overrides,
  };
}

function result(problems: string[], detail: string, repro: string): CheckResult {
  return problems.length === 0
    ? { ok: true, detail }
    : { ok: false, detail: problems.slice(0, 10).join("；"), repro };
}

const sle01 = (): CheckResult => {
  const problems: string[] = [];
  if (!isShenlunQuoteInAnswer("一是加强监管力度。", ANSWER)) {
    problems.push("原文切片必须通过逐字校验");
  }
  if (!isShenlunQuoteInAnswer("一是 加强监管\n力度。", ANSWER)) {
    problems.push("空白差异必须放行");
  }
  if (isShenlunQuoteInAnswer("一是加强监督力度。", ANSWER)) {
    problems.push("改一个字必须判失败");
  }
  if (isShenlunQuoteInAnswer("一是加强监管力度．", ANSWER)) {
    problems.push("换终止符必须判失败");
  }
  if (isShenlunQuoteInAnswer("", ANSWER) || isShenlunQuoteInAnswer("   ", ANSWER)) {
    problems.push("空原句必须判失败");
  }
  const sentences = splitShenlunAnswerSentences(ANSWER);
  if (sentences.length !== 2 || !sentences.every((s) => ANSWER.includes(s))) {
    problems.push(`切句必须来自原文切片，实际 ${JSON.stringify(sentences)}`);
  }
  const invalid = resolveShenlunPointEvidence(
    { userQuote: "一是加强监督力度。" },
    ANSWER,
  );
  if (invalid.state !== "invalid" || invalid.quote === null) {
    problems.push("校验失败必须返回 invalid 且保留原句");
  }
  return result(problems, "逐字校验、空白容错、切句均符合契约", "npm run verify -- --only=SLQ-01");
};

const sle02 = (): CheckResult => {
  const problems: string[] = [];
  const withoutQuote = projectShenlunReview({
    attempt: attempt({
      attemptId: "SLQ-a1",
      reviews: { p1: pointReview("covered") },
    }),
    points: [{ pointId: "p1" }],
    criteria: [],
  });
  if (withoutQuote.summary.unverified !== 1) {
    problems.push(`未绑定原句应记 1 条未验证，实际 ${withoutQuote.summary.unverified}`);
  }
  if (withoutQuote.summary.covered !== 1) {
    problems.push("未绑定不得改动 covered 计数");
  }
  if (withoutQuote.summary.weak !== 0) {
    problems.push("未绑定不得把 covered 降级成待改进");
  }
  const withQuote = projectShenlunReview({
    attempt: attempt({
      attemptId: "SLQ-a2",
      reviews: { p1: pointReview("covered", "一是加强监管力度。") },
    }),
    points: [{ pointId: "p1" }],
    criteria: [],
  });
  if (withQuote.summary.unverified !== 0) {
    problems.push("绑定有效原句后不应再有未验证");
  }
  if (withQuote.summary.covered !== 1) {
    problems.push("绑定原句不得改变 covered 计数");
  }
  // missed 不需要原句，不参与未验证
  const missed = projectShenlunReview({
    attempt: attempt({
      attemptId: "SLQ-a3",
      reviews: { p1: pointReview("missed") },
    }),
    points: [{ pointId: "p1" }],
    criteria: [],
  });
  if (missed.summary.unverified !== 0) {
    problems.push("missed 不应计入未验证");
  }
  return result(problems, "未验证只做提示，覆盖口径未变", "npm run verify -- --only=SLQ-02");
};

const sle03 = (): CheckResult => {
  const problems: string[] = [];
  if (SHENLUN_PROGRESS_SCHEMA_VERSION !== 1) {
    problems.push("storage schemaVersion 必须锁 1，升版会清空存量作答");
  }
  const parsed = parseShenlunProgress(
    JSON.stringify({
      schemaVersion: 1,
      drafts: {},
      attempts: {
        [QUESTION_KEY]: [
          {
            attemptId: "SLQ-legacy",
            questionHash: "SLQ-hash-v1",
            rubricVersion: "SLQ-rubric-v1",
            answerText: ANSWER,
            logicalCharacterCount: 20,
            usedCellCount: 20,
            startedAt: 1_000,
            submittedAt: 2_000,
            durationSeconds: 1,
            reviews: {
              p1: {
                status: "covered",
                cause: null,
                note: "",
                updatedAt: 3,
              },
            },
            reviewCompletedAt: null,
          },
        ],
      },
    }),
  );
  const review = parsed.attempts[QUESTION_KEY]?.[0]?.reviews.p1;
  if (!review) {
    problems.push("旧记录必须能读出 reviews");
  } else if (Object.prototype.hasOwnProperty.call(review, "userQuote")) {
    problems.push("旧记录不得补造 userQuote");
  }
  return result(problems, "旧记录不补造、schemaVersion 仍为 1", "npm run verify -- --only=SLQ-03");
};

const sle04 = (): CheckResult => {
  const problems: string[] = [];
  const comparison = compareShenlunAttempts(
    attempt({
      attemptId: "SLQ-b1",
      reviews: { p1: pointReview("covered") },
    }),
    attempt({
      attemptId: "SLQ-b2",
      submittedAt: 3_000,
      reviews: {
        p1: pointReview("partial"),
        p2: pointReview("missed"),
      },
    }),
    ["p1", "p2", "p3"],
  );
  const kindById = new Map(
    comparison.points.map((point) => [point.pointId, point.kind]),
  );
  if (kindById.get("p1") !== "regressed") {
    problems.push(`covered → partial 应为 regressed，实际 ${kindById.get("p1")}`);
  }
  if (kindById.get("p2") !== "newly-reviewed") {
    problems.push(`null → missed 应为 newly-reviewed，实际 ${kindById.get("p2")}`);
  }
  if (kindById.get("p3") !== "unreviewed") {
    problems.push(`两稿都未评应为 unreviewed，实际 ${kindById.get("p3")}`);
  }
  if (comparison.summary.regressed !== 1) {
    problems.push(`退步只能记 1 条，实际 ${comparison.summary.regressed}`);
  }
  if (comparison.summary.newlyReviewed !== 1) {
    problems.push(`首次判断应记 1 条，实际 ${comparison.summary.newlyReviewed}`);
  }
  if (comparison.summary.total !== 3) {
    problems.push(`total 应为 3，实际 ${comparison.summary.total}`);
  }
  const improved = compareShenlunAttempts(
    attempt({ attemptId: "SLQ-b3", reviews: { p1: pointReview("partial") } }),
    attempt({
      attemptId: "SLQ-b4",
      submittedAt: 3_000,
      reviews: { p1: pointReview("covered") },
    }),
    ["p1"],
  );
  if (improved.summary.improved !== 1 || improved.points[0]?.kind !== "improved") {
    problems.push("partial → covered 应记 improved");
  }
  return result(problems, "二稿定级只排状态，首次判断不算退步", "npm run verify -- --only=SLQ-04");
};

const sle05 = (): CheckResult => {
  const problems: string[] = [];
  const comparison = compareShenlunAttempts(
    attempt({ attemptId: "SLQ-c1" }),
    attempt({
      attemptId: "SLQ-c2",
      submittedAt: 3_000,
      questionHash: "SLQ-hash-v2",
    }),
    ["p1"],
  );
  if (comparison.comparable) problems.push("hash 不同必须判不可比");
  if (comparison.points.length !== 0) problems.push("不可比时不得返回逐点结果");
  if (comparison.summary.total !== 0) problems.push("不可比时 total 必须为 0");
  const nonZero = Object.entries(comparison.summary).filter(
    ([key, value]) => key !== "total" && value !== 0,
  );
  if (nonZero.length > 0) {
    problems.push(`不可比时摘要必须全 0，实际 ${JSON.stringify(nonZero)}`);
  }
  return result(problems, "不可比两稿保留历史快照、摘要为空", "npm run verify -- --only=SLQ-05");
};

export const shenlunEvidenceGroup: CheckGroup = {
  prefix: "SLQ",
  label: "申论自评证据链",
  checks: [
    { id: "SLQ-01", name: "原句逐字校验", run: async () => sle01() },
    { id: "SLQ-02", name: "未验证不改覆盖口径", run: async () => sle02() },
    { id: "SLQ-03", name: "旧记录不补造与版本锁", run: async () => sle03() },
    { id: "SLQ-04", name: "二稿变化定级", run: async () => sle04() },
    { id: "SLQ-05", name: "不可比两稿摘要为空", run: async () => sle05() },
  ],
};
