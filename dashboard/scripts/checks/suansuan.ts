/**
 * SS 组：速算练习题库、纯逻辑与页面（M20 SS1 + SS2 + SS3）
 *
 * 只读 bank.json / manifest.json / content/suansuan/source/ 与 apps/web 源文件；
 * 不写库、不写内容、不发网络、不读 localStorage。
 *
 * SS-01 题库产物与 manifest
 * SS-02 题量与结构基线
 * SS-03 题型分布与编号
 * SS-04 计算答案自洽
 * SS-05 答案 PDF 对照
 * SS-06 62期十三缺答案标记
 * SS-07 判分与容差
 * SS-08 会话选择
 * SS-09 本机存储 schema
 * SS-10 统计口径
 * SS-11 路由/导航/空态
 * SS-12 方法卡覆盖
 * SS-13 手写草稿
 * SS-14 分节评级（网页补偿）
 *
 * 题库未生成时 SS-01–06 返回 skipped，不算失败；SS-07–14 始终运行。
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  computeBankHash,
  readSuansuanBank,
} from "@kg/suansuan/bank";
import {
  buildSuansuanBankIndex,
  buildSuansuanStats,
  emptySuansuanStorage,
  expectedSuansuanAnswerText,
  evaluateSuansuanRubric,
  gradeSuansuanAnswer,
  normalizeSuansuanNumber,
  suansuanAllowedRangeText,
  suansuanRubricFor,
  parseSuansuanConfig,
  parseSuansuanStorage,
  recordSuansuanAttempt,
  recordSuansuanSession,
  selectSuansuanSession,
  setSuansuanLastConfig,
  suansuanDrillHref,
  suansuanHintForType,
  suansuanMethodCard,
  typeFromQuestionId,
  SUANSUAN_ATTEMPT_LIMIT,
  SUANSUAN_INPUT_OVERHEAD_SECONDS,
  SUANSUAN_METHOD_CARDS,
  SUANSUAN_METHOD_TIPS,
  SUANSUAN_RUBRIC,
  SUANSUAN_SESSION_LIMIT,
} from "@kg/suansuan";
import type {
  SuansuanBank,
  SuansuanConfig,
  SuansuanManifest,
  SuansuanQuestion,
  SuansuanSection,
  SuansuanSession,
  SuansuanSessionItemStats,
  SuansuanStorageV1,
  SuansuanType,
} from "@kg/suansuan";
import {
  SUANSUAN_FIXTURE_BANK,
  SUANSUAN_FIXTURE_QUESTIONS,
} from "../../packages/suansuan/src/test-fixtures.ts";
import { BUILD_COMMAND } from "../lib/suansuan-build.ts";
import type { CheckGroup, CheckResult } from "./types.ts";

const ROOT = process.cwd();
const SOURCE_DIR = path.join(ROOT, "content", "suansuan", "source");
const EXPECTED = {
  questions: 1316,
  responses: 1736,
  keyed: 1269,
  missing: 47,
  excluded: 2,
  excludedIds: ["ss-61-06-assume-04", "ss-62-05-compare-02"],
  perCohortQuestions: 658,
  perCohortResponses: 868,
  perSetQuestions: 47,
  perSetResponses: 62,
  byType: {
    sum: 2,
    subtract: 4,
    multiply: 8,
    divide: 14,
    compare: 4,
    assume: 15,
  } satisfies Record<SuansuanType, number>,
} as const;

const TYPES: readonly SuansuanType[] = [
  "sum",
  "subtract",
  "multiply",
  "divide",
  "compare",
  "assume",
];

const TYPE_RANK: Record<SuansuanType, number> = {
  sum: 0,
  subtract: 1,
  multiply: 2,
  divide: 3,
  compare: 4,
  assume: 5,
};

const SECTION_RANK = {
  basic: 0,
  divide: 1,
  compare: 2,
  assume: 3,
} as const;

interface Loaded {
  bank: SuansuanBank;
  manifest: SuansuanManifest;
}

type LoadResult =
  | { ok: true; value: Loaded }
  | { ok: false; skipped: boolean; detail: string };

function load(): LoadResult {
  const result = readSuansuanBank(ROOT);
  if (result.bank !== null && result.manifest !== null && result.error === null) {
    return { ok: true, value: { bank: result.bank, manifest: result.manifest } };
  }
  if (result.bank === null && result.error?.startsWith("题库尚未生成")) {
    return { ok: false, skipped: true, detail: result.error };
  }
  return {
    ok: false,
    skipped: false,
    detail: result.error ?? "bank.json / manifest.json 不完整",
  };
}

function skipped(result: LoadResult): CheckResult | null {
  if (result.ok) return null;
  if (result.skipped) {
    return {
      ok: true,
      skipped: true,
      detail: `${result.detail}；构建：${BUILD_COMMAND}`,
    };
  }
  return { ok: false, detail: result.detail, repro: BUILD_COMMAND };
}

function responseCount(question: SuansuanQuestion): number {
  return question.type === "assume" ? 2 : 1;
}

function groupBySet(
  questions: readonly SuansuanQuestion[],
): Map<string, SuansuanQuestion[]> {
  const map = new Map<string, SuansuanQuestion[]>();
  for (const question of questions) {
    const key = `${question.cohort}-${question.assignment}`;
    map.set(key, [...(map.get(key) ?? []), question]);
  }
  return map;
}

const ss01 = (): CheckResult => {
  const result = readSuansuanBank(ROOT);
  if (result.bank === null && result.error?.startsWith("题库尚未生成")) {
    return {
      ok: true,
      skipped: true,
      detail: `${result.error}；构建：${BUILD_COMMAND}`,
    };
  }
  const problems: string[] = [];
  if (result.bank === null) {
    return {
      ok: false,
      detail: result.error ?? "bank.json 读取失败",
      repro: BUILD_COMMAND,
    };
  }
  if (result.manifest === null) {
    return {
      ok: false,
      detail: result.error ?? "manifest.json 读取失败",
      repro: BUILD_COMMAND,
    };
  }
  const { bank, manifest } = result;
  if (result.error !== null) problems.push(result.error);
  if (bank.schemaVersion !== 1) problems.push("bank.schemaVersion != 1");
  if (manifest.schemaVersion !== 1) problems.push("manifest.schemaVersion != 1");
  const actualHash = computeBankHash(bank.questions);
  if (actualHash !== manifest.bankHash) {
    problems.push(`bankHash 不一致：bank=${actualHash} manifest=${manifest.bankHash}`);
  }
  if (bank.source.files.length !== 32) {
    problems.push(`bank.source.files ${bank.source.files.length} 份，期望 32`);
  }
  if (manifest.source.files.length !== 32) {
    problems.push(`manifest.source.files ${manifest.source.files.length} 份，期望 32`);
  }
  const roleCount = (role: string): number =>
    manifest.source.files.filter((file) => file.role === role).length;
  if (roleCount("answer") !== 27) problems.push(`answer 源文件 ${roleCount("answer")} 份，期望 27`);
  if (roleCount("workbook") !== 2) problems.push(`workbook 源文件 ${roleCount("workbook")} 份，期望 2`);
  if (roleCount("handout") !== 2) problems.push(`handout 源文件 ${roleCount("handout")} 份，期望 2`);
  if (roleCount("html") !== 1) problems.push(`html 源文件 ${roleCount("html")} 份，期望 1`);
  if (!existsSync(SOURCE_DIR)) {
    problems.push(`源目录不存在：${SOURCE_DIR}`);
  } else {
    for (const file of manifest.source.files) {
      const local = path.join(SOURCE_DIR, file.path);
      if (!existsSync(local)) {
        problems.push(`源文件缺失：${file.path}`);
        continue;
      }
      const buffer = readFileSync(local);
      const sha256 = createHash("sha256").update(buffer).digest("hex");
      if (sha256 !== file.sha256) {
        problems.push(`源文件哈希不一致：${file.path}`);
      }
      if (buffer.byteLength !== file.bytes) {
        problems.push(`源文件大小不一致：${file.path}`);
      }
    }
  }
  const bankFiles = [...bank.source.files].sort();
  const manifestFiles = manifest.source.files.map((file) => file.path).sort();
  if (JSON.stringify(bankFiles) !== JSON.stringify(manifestFiles)) {
    problems.push("bank.source.files 与 manifest.source.files 不一致");
  }
  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? `bank/manifest schema 合法；1,316 题；32 份源文件哈希一致；bankHash=${manifest.bankHash.slice(0, 12)}…`
        : problems.join("；"),
    ...(problems.length > 0 ? { repro: BUILD_COMMAND } : {}),
  };
};

const ss02 = (): CheckResult => {
  const loaded = load();
  const early = skipped(loaded);
  if (early !== null) return early;
  if (!loaded.ok) return { ok: false, detail: loaded.detail, repro: BUILD_COMMAND };
  const { bank, manifest } = loaded.value;
  const problems: string[] = [];
  const questions = bank.questions;
  const responses = questions.reduce((total, question) => total + responseCount(question), 0);
  if (questions.length !== EXPECTED.questions) {
    problems.push(`题 ${questions.length}，期望 ${EXPECTED.questions}`);
  }
  if (responses !== EXPECTED.responses) {
    problems.push(`作答 ${responses}，期望 ${EXPECTED.responses}`);
  }
  if (manifest.counts.questions !== questions.length) {
    problems.push(`manifest.questions ${manifest.counts.questions} 与 bank 不一致`);
  }
  if (manifest.counts.responses !== responses) {
    problems.push(`manifest.responses ${manifest.counts.responses} 与 bank 不一致`);
  }
  const sets = groupBySet(questions);
  if (sets.size !== 28) problems.push(`套数 ${sets.size}，期望 28`);
  for (const cohort of [61, 62] as const) {
    const cohortQuestions = questions.filter((question) => question.cohort === cohort);
    const cohortResponses = cohortQuestions.reduce(
      (total, question) => total + responseCount(question),
      0,
    );
    if (cohortQuestions.length !== EXPECTED.perCohortQuestions) {
      problems.push(`${cohort}期题 ${cohortQuestions.length}，期望 ${EXPECTED.perCohortQuestions}`);
    }
    if (cohortResponses !== EXPECTED.perCohortResponses) {
      problems.push(`${cohort}期作答 ${cohortResponses}，期望 ${EXPECTED.perCohortResponses}`);
    }
    if (sets.size !== 28) continue;
    for (let assignment = 1; assignment <= 14; assignment += 1) {
      const list = sets.get(`${cohort}-${assignment}`) ?? [];
      const count = list.reduce(
        (total, question) => total + responseCount(question),
        0,
      );
      if (list.length !== EXPECTED.perSetQuestions) {
        problems.push(`${cohort}-${assignment} 题 ${list.length}，期望 47`);
      }
      if (count !== EXPECTED.perSetResponses) {
        problems.push(`${cohort}-${assignment} 作答 ${count}，期望 62`);
      }
    }
  }
  if (manifest.counts.byAssignment.length !== 28) {
    problems.push(`manifest.byAssignment ${manifest.counts.byAssignment.length} 条，期望 28`);
  }
  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? `1,316 题 / 1,736 作答；28 套 × 47 题 / 62 作答；61/62 各 658/868`
        : problems.join("；"),
    ...(problems.length > 0 ? { repro: BUILD_COMMAND } : {}),
  };
};

const ss03 = (): CheckResult => {
  const loaded = load();
  const early = skipped(loaded);
  if (early !== null) return early;
  if (!loaded.ok) return { ok: false, detail: loaded.detail, repro: BUILD_COMMAND };
  const { bank } = loaded.value;
  const problems: string[] = [];
  const ids = new Set<string>();
  const sets = groupBySet(bank.questions);
  const idPattern =
    /^ss-(61|62)-(\d{2})-(sum|subtract|multiply|divide|compare|assume)-(\d{2})$/;

  for (const question of bank.questions) {
    if (ids.has(question.id)) problems.push(`重复 id：${question.id}`);
    ids.add(question.id);
    const match = idPattern.exec(question.id);
    if (match === null) {
      problems.push(`id 格式非法：${question.id}`);
      continue;
    }
    if (Number(match[1]) !== question.cohort) problems.push(`${question.id} cohort 与 id 不一致`);
    if (Number(match[2]) !== question.assignment) problems.push(`${question.id} assignment 与 id 不一致`);
    if (match[3] !== question.type) problems.push(`${question.id} type 与 id 不一致`);
    if (Number(match[4]) !== question.index) problems.push(`${question.id} index 与 id 不一致`);
  }

  for (const [key, list] of sets) {
    const counts = Object.fromEntries(
      TYPES.map((type) => [type, list.filter((question) => question.type === type).length]),
    ) as Record<SuansuanType, number>;
    for (const type of TYPES) {
      if (counts[type] !== EXPECTED.byType[type]) {
        problems.push(`${key} ${type} ${counts[type]}，期望 ${EXPECTED.byType[type]}`);
      }
    }
    for (const type of TYPES) {
      const typeList = list.filter((question) => question.type === type);
      typeList.forEach((question, index) => {
        if (question.index !== index + 1) {
          problems.push(`${key} ${type} 序号不连续：${question.id}`);
        }
      });
    }
  }

  const sorted = [...bank.questions].sort((left, right) => {
    if (left.cohort !== right.cohort) return left.cohort - right.cohort;
    if (left.assignment !== right.assignment) return left.assignment - right.assignment;
    if (left.section !== right.section) {
      return SECTION_RANK[left.section] - SECTION_RANK[right.section];
    }
    if (left.type !== right.type) return TYPE_RANK[left.type] - TYPE_RANK[right.type];
    return left.index - right.index;
  });
  for (let index = 0; index < sorted.length; index += 1) {
    if (sorted[index]?.id !== bank.questions[index]?.id) {
      problems.push(`题库顺序不是 期→套→分节→题型→序号（第 ${index + 1} 题）`);
      break;
    }
  }

  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? `28 套题型分布 2/4/8/14/4/15；1,316 个 id 唯一且 期/套/题型/序号 一致；顺序稳定`
        : problems.slice(0, 12).join("；"),
    ...(problems.length > 0 ? { repro: BUILD_COMMAND } : {}),
  };
};

const ss04 = (): CheckResult => {
  const loaded = load();
  const early = skipped(loaded);
  if (early !== null) return early;
  if (!loaded.ok) return { ok: false, detail: loaded.detail, repro: BUILD_COMMAND };
  const { bank } = loaded.value;
  const problems: string[] = [];
  const push = (id: string, message: string): void => {
    if (problems.length < 20) problems.push(`${id} ${message}`);
  };
  const hasDecimals = (value: number, decimals: number): boolean => {
    const factor = 10 ** decimals;
    return Math.abs(value * factor - Math.round(value * factor)) < 1e-9;
  };

  for (const question of bank.questions) {
    if (question.type === "sum") {
      if (question.operands.length !== 4) push(question.id, "operands 不是 4 个");
      if (question.operands.some((value) => value <= 0)) push(question.id, "操作数非正");
      const exact = question.operands.reduce((total, value) => total + value, 0);
      if (exact !== question.exact) push(question.id, `求和 ${question.exact} ≠ ${exact}`);
      if (question.answer !== question.exact) push(question.id, "求和 answer ≠ exact");
    } else if (question.type === "subtract") {
      if (question.left <= 0 || question.right <= 0) push(question.id, "操作数非正");
      if (question.left - question.right !== question.exact) {
        push(question.id, `差 ${question.exact} ≠ ${question.left - question.right}`);
      }
      if (question.answer !== question.exact) push(question.id, "减法 answer ≠ exact");
    } else if (question.type === "multiply") {
      if (question.base <= 0 || question.ratePct <= 0) push(question.id, "底数/增长率为非正");
      const exact = (question.base * question.ratePct) / 100;
      if (Math.abs(question.exact - exact) > 1e-9) {
        push(question.id, `乘法 exact ${question.exact} ≠ ${exact}`);
      }
      if (Math.abs(question.answer - exact) > 0.05 + 1e-9) {
        push(question.id, `乘法 answer ${question.answer} 与 exact ${exact} 超出 ±0.05`);
      }
      if (!hasDecimals(question.answer, 1)) push(question.id, "乘法 answer 不是 1 位小数");
    } else if (question.type === "divide") {
      if (question.numerator <= 0 || question.denominator <= 0) {
        push(question.id, "分子/分母非正");
      }
      const exact = (question.numerator / question.denominator) * 100;
      if (Math.abs(question.exactPct - exact) > 1e-9) {
        push(question.id, `除法 exactPct ${question.exactPct} ≠ ${exact}`);
      }
      if (Math.abs(question.answerPct - exact) > 0.005 + 1e-9) {
        push(question.id, `除法 answerPct ${question.answerPct} 超出 ±0.005`);
      }
      if (!hasDecimals(question.answerPct, 2)) {
        push(question.id, "除法 answerPct 不是 2 位小数");
      }
    } else if (question.type === "compare") {
      const left = question.left;
      const right = question.right;
      if (left.denominator === 0 || right.denominator === 0) {
        push(question.id, "分母为 0");
      }
      if (left.numerator <= 0 || right.numerator <= 0) push(question.id, "分子非正");
      const cross =
        left.numerator * right.denominator - right.numerator * left.denominator;
      if (cross === 0) {
        push(question.id, "两边相等，无法判定");
      } else {
        const expected = cross < 0 ? "<" : ">";
        if (question.answer !== expected) {
          push(question.id, `比较 ${question.answer} ≠ ${expected}`);
        }
      }
    } else {
      if (question.current <= 0) push(question.id, "B 非正");
      if (question.ratePct <= -100) push(question.id, "R <= -100");
      const exactA = question.current / (1 + question.ratePct / 100);
      if (Math.abs(question.exactA - exactA) > 1e-9) {
        push(question.id, `exactA ${question.exactA} ≠ ${exactA}`);
      }
      if (question.answerA + question.answerX !== question.current) {
        push(question.id, `A+X=${question.answerA + question.answerX} ≠ B=${question.current}`);
      }
      if (Math.abs(question.answerA - exactA) > 1) {
        push(question.id, `A ${question.answerA} 与 exactA ${exactA} 相差超过 1`);
      }
      if (!Number.isInteger(question.answerA) || !Number.isInteger(question.answerX)) {
        push(question.id, "A/X 不是整数");
      }
    }
  }

  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? `1,316 题公式自洽：求和/减法精确、乘法 ±0.05/1 位、除法 ±0.005/2 位、比较交叉相乘、假设分配 A+X=B`
        : problems.join("；"),
    ...(problems.length > 0 ? { repro: BUILD_COMMAND } : {}),
  };
};

const ss05 = (): CheckResult => {
  const loaded = load();
  const early = skipped(loaded);
  if (early !== null) return early;
  if (!loaded.ok) return { ok: false, detail: loaded.detail, repro: BUILD_COMMAND };
  const { bank, manifest } = loaded.value;
  const problems: string[] = [];
  const keyed = bank.questions.filter(
    (question) => question.source.answerPdfPage !== null,
  ).length;
  const matched = bank.questions.filter(
    (question) => question.keyStatus === "matched",
  ).length;
  const excluded = bank.questions.filter(
    (question) => question.keyStatus === "excluded",
  ).length;
  const missing = bank.questions.filter(
    (question) => question.keyStatus === "missing",
  ).length;

  if (manifest.counts.keyed !== EXPECTED.keyed) {
    problems.push(`manifest.keyed ${manifest.counts.keyed}，期望 ${EXPECTED.keyed}`);
  }
  if (keyed !== EXPECTED.keyed) problems.push(`bank keyed ${keyed}，期望 ${EXPECTED.keyed}`);
  if (matched + excluded !== EXPECTED.keyed) {
    problems.push(`matched+excluded=${matched + excluded}，期望 ${EXPECTED.keyed}`);
  }
  if (manifest.keyParity.matched !== matched) {
    problems.push(`manifest.matched ${manifest.keyParity.matched} ≠ bank ${matched}`);
  }
  if (manifest.keyParity.missing !== missing) {
    problems.push(`manifest.missing ${manifest.keyParity.missing} ≠ bank ${missing}`);
  }
  if (manifest.keyParity.excluded.length !== excluded) {
    problems.push(`manifest.excluded ${manifest.keyParity.excluded.length} ≠ bank ${excluded}`);
  }
  if (missing !== EXPECTED.missing) problems.push(`missing ${missing}，期望 ${EXPECTED.missing}`);
  if (excluded !== EXPECTED.excluded) {
    problems.push(`excluded ${excluded}，期望 ${EXPECTED.excluded}`);
  }
  if (manifest.keyParity.unexplained !== 0) {
    problems.push(`unexplained ${manifest.keyParity.unexplained}，期望 0`);
  }
  const expectedExcluded = new Set<string>(EXPECTED.excludedIds);
  const actualExcluded = new Set(
    manifest.keyParity.excluded.map((entry) => entry.id),
  );
  for (const id of EXPECTED.excludedIds) {
    if (!actualExcluded.has(id)) problems.push(`manifest 缺少排除项 ${id}`);
  }
  for (const id of actualExcluded) {
    if (!expectedExcluded.has(id)) problems.push(`manifest 多出排除项 ${id}`);
  }
  for (const id of EXPECTED.excludedIds) {
    const question = bank.questions.find((item) => item.id === id);
    if (question === undefined) {
      problems.push(`排除项 ${id} 不在 bank`);
      continue;
    }
    if (question.keyStatus !== "excluded") {
      problems.push(`${id} keyStatus=${question.keyStatus}，期望 excluded`);
    }
    if (question.answerSource !== "computed") {
      problems.push(`${id} answerSource=${question.answerSource}，期望 computed`);
    }
    if (question.source.answerPdfPage === null) {
      problems.push(`${id} answerPdfPage=null，期望保留答案页`);
    }
  }
  const excludedIds = new Set<string>();
  for (const entry of manifest.keyParity.excluded) {
    if (entry.reason.trim().length === 0) problems.push(`排除项 ${entry.id} 没有 reason`);
    if (excludedIds.has(entry.id)) problems.push(`排除项重复：${entry.id}`);
    excludedIds.add(entry.id);
    const question = bank.questions.find((item) => item.id === entry.id);
    if (question === undefined) {
      problems.push(`排除项 ${entry.id} 不在 bank`);
    } else {
      if (question.keyStatus !== "excluded") problems.push(`${entry.id} keyStatus 不是 excluded`);
      if (question.answerSource !== "computed") problems.push(`${entry.id} answerSource 不是 computed`);
    }
  }
  for (const question of bank.questions) {
    if (question.keyStatus === "matched" && question.answerSource !== "key") {
      problems.push(`${question.id} matched 但 answerSource=${question.answerSource}`);
      break;
    }
  }

  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? `matched ${manifest.keyParity.matched} + excluded ${manifest.keyParity.excluded.length} = ${EXPECTED.keyed}；missing ${EXPECTED.missing}；unexplained 0；排除项 ${EXPECTED.excludedIds.join("、")} 均 excluded/computed 且保留答案页`
        : problems.join("；"),
    ...(problems.length > 0 ? { repro: BUILD_COMMAND } : {}),
  };
};

const ss06 = (): CheckResult => {
  const loaded = load();
  const early = skipped(loaded);
  if (early !== null) return early;
  if (!loaded.ok) return { ok: false, detail: loaded.detail, repro: BUILD_COMMAND };
  const { bank, manifest } = loaded.value;
  const problems: string[] = [];
  const target = bank.questions.filter(
    (question) => question.cohort === 62 && question.assignment === 13,
  );
  if (target.length !== 47) problems.push(`62期十三 ${target.length} 题，期望 47`);
  const missing = target.filter((question) => question.keyStatus === "missing");
  const computed = target.filter((question) => question.answerSource === "computed");
  if (missing.length !== 47) problems.push(`62期十三 missing ${missing.length}，期望 47`);
  if (computed.length !== 47) problems.push(`62期十三 computed ${computed.length}，期望 47`);
  for (const question of target) {
    if (question.source.answerPdfPage !== null) {
      problems.push(`${question.id} answerPdfPage 不是 null`);
      break;
    }
  }
  const otherMissing = bank.questions.filter(
    (question) =>
      question.keyStatus === "missing" &&
      !(question.cohort === 62 && question.assignment === 13),
  );
  if (otherMissing.length > 0) {
    problems.push(`其他套也有 missing：${otherMissing[0]?.id} 等 ${otherMissing.length} 题`);
  }
  if (manifest.counts.computedOnly !== EXPECTED.missing) {
    problems.push(`manifest.computedOnly ${manifest.counts.computedOnly}，期望 47`);
  }
  const entry = manifest.counts.byAssignment.find(
    (item) => item.cohort === 62 && item.assignment === 13,
  );
  if (entry === undefined) {
    problems.push("manifest.byAssignment 缺少 62-13");
  } else if (entry.keyed !== 0) {
    problems.push(`manifest 62-13 keyed ${entry.keyed}，期望 0`);
  }
  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? "62期作业十三恰好 47 题 missing + computed；answerPdfPage=null；manifest computedOnly=47"
        : problems.join("；"),
    ...(problems.length > 0 ? { repro: BUILD_COMMAND } : {}),
  };
};

function fixtureQuestion(
  type: SuansuanType,
  index = 1,
): SuansuanQuestion | null {
  return (
    SUANSUAN_FIXTURE_QUESTIONS.find(
      (question) =>
        question.cohort === 61 &&
        question.assignment === 1 &&
        question.type === type &&
        question.index === index,
    ) ?? null
  );
}

function toFullWidthText(text: string): string {
  return text
    .replace(/[0-9]/g, (char) => "０１２３４５６７８９"[Number(char)] ?? char)
    .replace(/-/g, "－")
    .replace(/%/g, "％");
}

function makeCheckSession(id: string, at: number): SuansuanSession {
  const zero = (): SuansuanSessionItemStats => ({
    count: 0,
    answered: 0,
    correct: 0,
    activeMs: 0,
  });
  return {
    id,
    at,
    mode: "type",
    practiceMode: "practice",
    cohort: "mixed",
    assignment: null,
    type: "sum",
    itemCount: 2,
    answeredCount: 1,
    correctCount: 1,
    skippedCount: 0,
    activeMs: 1200,
    perType: {
      sum: { count: 2, answered: 1, correct: 1, activeMs: 1200 },
      subtract: zero(),
      multiply: zero(),
      divide: zero(),
      compare: zero(),
      assume: zero(),
    },
    perSection: {
      basic: { count: 2, answered: 1, correct: 1, activeMs: 1200 },
      divide: zero(),
      compare: zero(),
      assume: zero(),
    },
  };
}

function checkAttempt(
  questionId: string,
  at: number,
  correct: boolean,
): Parameters<typeof recordSuansuanAttempt>[1] {
  return {
    questionId,
    at,
    answer: { kind: "number", value: 1 },
    correct,
    elapsedMs: 1000,
    practiceMode: "practice",
    sessionId: "ss-check",
  };
}

const ss07 = (): CheckResult => {
  const problems: string[] = [];
  const expect = (ok: boolean, message: string): void => {
    if (!ok) problems.push(message);
  };

  const sum = fixtureQuestion("sum");
  if (sum === null || sum.type !== "sum") {
    problems.push("fixture 缺少 sum");
  } else {
    expect(
      gradeSuansuanAnswer(sum, { kind: "number", value: String(sum.exact) }).correct,
      "求和精确值应判对",
    );
    expect(
      !gradeSuansuanAnswer(sum, { kind: "number", value: String(sum.exact + 1) })
        .correct,
      "求和差 1 应判错",
    );
    expect(
      !gradeSuansuanAnswer(sum, {
        kind: "number",
        value: `${sum.exact}.5`,
      }).parsed,
      "求和应拒绝非整数",
    );
    expect(/^\d+$/.test(expectedSuansuanAnswerText(sum)), "求和展示应为整数");
  }

  const subtract = fixtureQuestion("subtract");
  if (subtract === null || subtract.type !== "subtract") {
    problems.push("fixture 缺少 subtract");
  } else {
    expect(
      gradeSuansuanAnswer(subtract, {
        kind: "number",
        value: String(subtract.exact),
      }).correct,
      "减法精确值应判对",
    );
    expect(
      !gradeSuansuanAnswer(subtract, {
        kind: "number",
        value: String(subtract.exact - 1),
      }).correct,
      "减法差 1 应判错",
    );
  }

  const multiply = fixtureQuestion("multiply");
  if (multiply === null || multiply.type !== "multiply") {
    problems.push("fixture 缺少 multiply");
  } else {
    const tolerance = Math.max(0.05, Math.abs(multiply.exact) * 0.01);
    expect(
      gradeSuansuanAnswer(multiply, {
        kind: "number",
        value: String(multiply.exact + tolerance),
      }).correct,
      "乘法 +1% 应判对",
    );
    expect(
      gradeSuansuanAnswer(multiply, {
        kind: "number",
        value: String(multiply.exact - tolerance),
      }).correct,
      "乘法 −1% 应判对",
    );
    expect(
      !gradeSuansuanAnswer(multiply, {
        kind: "number",
        value: String(multiply.exact + tolerance + 0.001),
      }).correct,
      "乘法超出 +1% 应判错",
    );
    expect(
      /^\d+\.\d$/.test(expectedSuansuanAnswerText(multiply)),
      "乘法展示应为 1 位小数",
    );
    expect(
      suansuanAllowedRangeText(multiply) !== null,
      "乘法应给出允许区间",
    );
  }

  const divide = fixtureQuestion("divide");
  if (divide === null || divide.type !== "divide") {
    problems.push("fixture 缺少 divide");
  } else {
    const tolerance = Math.max(0.005, Math.abs(divide.exactPct) * 0.01);
    expect(
      gradeSuansuanAnswer(divide, {
        kind: "number",
        value: String(divide.exactPct + tolerance),
      }).correct,
      "除法 +1% 应判对",
    );
    expect(
      !gradeSuansuanAnswer(divide, {
        kind: "number",
        value: String(divide.exactPct + tolerance + 0.001),
      }).correct,
      "除法超出 +1% 应判错",
    );
    expect(
      /^\d+\.\d{2}%$/.test(expectedSuansuanAnswerText(divide)),
      "除法展示应为 2 位小数 + %",
    );
    expect(
      suansuanAllowedRangeText(divide) !== null,
      "除法应给出允许区间",
    );
  }

  const over100 = fixtureQuestion("divide", 2);
  if (over100 === null || over100.type !== "divide") {
    problems.push("fixture 缺少 >100% 的 divide");
  } else {
    expect(over100.exactPct > 100, "fixture 的 >100% 除法缺失");
    expect(
      gradeSuansuanAnswer(over100, {
        kind: "number",
        value: `${over100.answerPct.toFixed(2)}%`,
      }).correct,
      ">100% 除法应判对且不截断",
    );
  }

  const compare = fixtureQuestion("compare");
  if (compare === null || compare.type !== "compare") {
    problems.push("fixture 缺少 compare");
  } else {
    expect(
      gradeSuansuanAnswer(compare, {
        kind: "compare",
        value: compare.answer,
      }).correct,
      "比较方向正确应判对",
    );
    expect(
      !gradeSuansuanAnswer(compare, {
        kind: "compare",
        value: compare.answer === "<" ? ">" : "<",
      }).correct,
      "比较方向相反应判错",
    );
  }

  const assume = fixtureQuestion("assume");
  if (assume === null || assume.type !== "assume") {
    problems.push("fixture 缺少 assume");
  } else {
    const tolerance = Math.max(1, Math.abs(assume.exactA) * 0.01);
    const offset = Math.max(1, Math.floor(tolerance * 0.5));
    const nearA = assume.answerA + offset;
    const nearX = assume.answerX + offset;
    expect(nearA + nearX !== assume.current, "fixture 应能构造 A+X≠B");
    expect(
      gradeSuansuanAnswer(assume, {
        kind: "pair",
        a: String(assume.answerA),
        x: String(assume.answerX),
      }).correct,
      "假设分配精确值应判对",
    );
    expect(
      gradeSuansuanAnswer(assume, {
        kind: "pair",
        a: String(nearA),
        x: String(nearX),
      }).correct,
      "假设分配 A、X 都在容差内（A+X≠B）应判对",
    );
    const farA = assume.answerA + Math.ceil(tolerance) + 1;
    const aOff = gradeSuansuanAnswer(assume, {
      kind: "pair",
      a: String(farA),
      x: String(assume.answerX),
    });
    expect(
      !aOff.correct && aOff.detail.includes("超出"),
      "假设分配 A 超出应判错",
    );
    const farX = assume.answerX + Math.ceil(tolerance) + 1;
    const xOff = gradeSuansuanAnswer(assume, {
      kind: "pair",
      a: String(assume.answerA),
      x: String(farX),
    });
    expect(
      !xOff.correct && xOff.detail.includes("超出"),
      "假设分配 X 超出应判错",
    );
    expect(
      !gradeSuansuanAnswer(assume, {
        kind: "pair",
        a: String(farA),
        x: String(farX),
      }).correct,
      "假设分配 A、X 都超出应判错",
    );
    const rangeText = suansuanAllowedRangeText(assume);
    expect(
      rangeText !== null &&
        rangeText.includes("A ") &&
        rangeText.includes("X "),
      "假设分配应给出 A、X 两段允许区间",
    );
  }

  const negative = SUANSUAN_FIXTURE_QUESTIONS.find(
    (question) => question.type === "assume" && question.ratePct < 0,
  );
  if (negative === undefined || negative.type !== "assume") {
    problems.push("fixture 缺少负增长 assume");
  } else {
    expect(negative.answerX < 0, "负增长率 X 应为负");
    expect(
      gradeSuansuanAnswer(negative, {
        kind: "pair",
        a: String(negative.answerA),
        x: String(negative.answerX),
      }).correct,
      "负增长率应按 X<0 判对",
    );
  }

  expect(
    normalizeSuansuanNumber("１２３４") === 1234,
    "全角数字应可解析",
  );
  expect(
    normalizeSuansuanNumber("１，２３４") === 1234,
    "全角千分位应可解析",
  );
  expect(
    normalizeSuansuanNumber("154.23％") === 154.23,
    "全角百分号应可解析",
  );
  expect(
    normalizeSuansuanNumber("－１２３") === -123,
    "全角负号应可解析",
  );
  if (sum !== null && sum.type === "sum") {
    const withCommas = String(sum.exact).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    expect(
      gradeSuansuanAnswer(sum, {
        kind: "number",
        value: toFullWidthText(withCommas),
      }).correct,
      "全角 + 千分位输入应可直接判分",
    );
  }
  for (const raw of ["", "NaN", "Infinity", "1e3", "0x10", "12.3.4"]) {
    expect(normalizeSuansuanNumber(raw) === null, `应拒绝输入 ${raw}`);
  }

  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? "判分边界通过：精确/±1%/下限保护/>100%/负增长率/A±1%/X±1%/全角/千分位/空值"
        : problems.join("；"),
  };
};

const ss08 = (): CheckResult => {
  const problems: string[] = [];
  const expect = (ok: boolean, message: string): void => {
    if (!ok) problems.push(message);
  };
  const index = buildSuansuanBankIndex(SUANSUAN_FIXTURE_BANK);

  const assignment = parseSuansuanConfig({
    mode: "assignment",
    cohort: "61",
    assignment: "1",
  });
  expect(assignment.ok, "整套参数解析失败");
  if (assignment.ok) {
    const selected = selectSuansuanSession(index, assignment.config);
    expect(selected.ok, "整套选题失败");
    if (selected.ok) {
      expect(selected.ids.length === 47, `整套 ${selected.ids.length} 题，期望 47`);
      expect(
        selected.ids.every((id) => id.startsWith("ss-61-01-")),
        "整套选题混入其他套",
      );
      expect(
        selected.ids[0] === "ss-61-01-sum-01",
        "整套未按库序（首题不是 sum-01）",
      );
    }
  }

  const typeConfig = parseSuansuanConfig({
    mode: "type",
    type: "assume",
    count: "10",
    seed: "abc",
  });
  expect(typeConfig.ok, "单题型参数解析失败");
  if (typeConfig.ok) {
    const first = selectSuansuanSession(index, typeConfig.config);
    const second = selectSuansuanSession(index, typeConfig.config);
    expect(first.ok && first.ids.length === 10, "单题型 count=10 未生效");
    expect(
      first.ok && new Set(first.ids).size === first.ids.length,
      "单题型选题有重复",
    );
    expect(
      first.ok && second.ok && JSON.stringify(first.ids) === JSON.stringify(second.ids),
      "同 seed 选题顺序不一致",
    );
  }

  expect(
    parseSuansuanConfig({ mode: "type", type: "sum", count: "50" }).ok,
    "count=50 应允许",
  );
  expect(
    !parseSuansuanConfig({ mode: "type", type: "sum", count: "0" }).ok,
    "count=0 应拒绝",
  );
  expect(
    !parseSuansuanConfig({ mode: "type", type: "sum", count: "51" }).ok,
    "count=51 应拒绝",
  );
  expect(
    !parseSuansuanConfig({ mode: "assignment", cohort: "61", assignment: "15" }).ok,
    "assignment=15 应拒绝",
  );
  expect(
    !parseSuansuanConfig({ mode: "type", type: "bad" }).ok,
    "未知题型应拒绝",
  );
  expect(
    !parseSuansuanConfig({ mode: "type", type: "sum", practice: "fast" }).ok,
    "未知 practice 应拒绝",
  );
  expect(
    !parseSuansuanConfig({ mode: "type", type: "sum", seed: "bad seed" }).ok,
    "非法 seed 应拒绝",
  );
  expect(!parseSuansuanConfig({}).ok, "缺 mode 应拒绝");

  const review = parseSuansuanConfig({
    mode: "review",
    ids: "ss-61-01-sum-01,ss-62-14-sum-01,ss-61-01-sum-02",
  });
  expect(review.ok, "review 参数解析失败");
  if (review.ok) {
    const selected = selectSuansuanSession(index, review.config);
    expect(selected.ok, "review 选题失败");
    if (selected.ok) {
      expect(
        JSON.stringify(selected.ids) ===
          JSON.stringify(["ss-61-01-sum-01", "ss-61-01-sum-02"]),
        "review 未过滤未知题或顺序不对",
      );
      expect(
        JSON.stringify(selected.droppedUnknown) ===
          JSON.stringify(["ss-62-14-sum-01"]),
        "review 未回报未知题",
      );
    }
  }
  const tooMany = Array.from({ length: 51 }, (_, offset) => {
    const assignmentNo = String(Math.floor(offset / 14) + 1).padStart(2, "0");
    const indexNo = String((offset % 14) + 1).padStart(2, "0");
    return `ss-61-${assignmentNo}-divide-${indexNo}`;
  });
  expect(
    !parseSuansuanConfig({ mode: "review", ids: tooMany.join(",") }).ok,
    "review 超过 50 题应拒绝",
  );

  if (assignment.ok) {
    const href = suansuanDrillHref(assignment.config);
    const roundTrip = parseSuansuanConfig(
      new URL(href, "http://127.0.0.1").searchParams,
    );
    expect(
      roundTrip.ok &&
        JSON.stringify(roundTrip.config) === JSON.stringify(assignment.config),
      "drill href 往返不一致",
    );
  }

  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? "整套 47；单题型 1–50 与 seed 同序；review 1–50 过滤未知；坏参数 8 例；href 往返一致"
        : problems.join("；"),
  };
};

const ss09 = (): CheckResult => {
  const problems: string[] = [];
  const expect = (ok: boolean, message: string): void => {
    if (!ok) problems.push(message);
  };
  const empty = emptySuansuanStorage();
  const emptyJson = JSON.stringify(empty);

  for (const raw of [undefined, null, "", "{bad", { schemaVersion: 2 }]) {
    expect(
      JSON.stringify(parseSuansuanStorage(raw)) === emptyJson,
      `坏数据未回退空态：${String(raw)}`,
    );
  }

  let storage: SuansuanStorageV1 = empty;
  for (let offset = 0; offset < 25; offset += 1) {
    storage = recordSuansuanAttempt(
      storage,
      checkAttempt("ss-61-01-sum-01", offset, offset % 2 === 0),
    );
  }
  expect(
    storage.attempts["ss-61-01-sum-01"]?.length === SUANSUAN_ATTEMPT_LIMIT,
    "attempt 未截断到 20 条",
  );
  expect(
    storage.attempts["ss-61-01-sum-01"]?.[0]?.at === 5,
    "attempt 未保留最近 20 条",
  );

  let sessions = empty;
  for (let offset = 0; offset < 55; offset += 1) {
    sessions = recordSuansuanSession(
      sessions,
      makeCheckSession(`s${offset}`, offset),
    );
  }
  expect(sessions.sessions.length === SUANSUAN_SESSION_LIMIT, "session 未截断到 50 组");
  expect(sessions.sessions[0]?.id === "s54", "session 未最新在前");
  const newest = sessions.sessions[0];
  if (newest !== undefined) {
    expect(
      recordSuansuanSession(sessions, newest) === sessions,
      "重复 session.id 未忽略",
    );
  }

  const before = JSON.stringify(storage);
  const next = recordSuansuanAttempt(storage, checkAttempt("ss-61-01-sum-01", 99, true));
  expect(JSON.stringify(storage) === before, "recordSuansuanAttempt 修改了输入");
  expect(next !== storage, "recordSuansuanAttempt 未返回新对象");

  let wrong = empty;
  wrong = recordSuansuanAttempt(wrong, checkAttempt("ss-61-01-sum-02", 100, false));
  expect(wrong.wrong["ss-61-01-sum-02"]?.wrongCount === 1, "答错未进错题");
  expect(wrong.wrong["ss-61-01-sum-02"]?.firstWrongAt === 100, "firstWrongAt 不对");
  wrong = recordSuansuanAttempt(wrong, checkAttempt("ss-61-01-sum-02", 200, false));
  expect(wrong.wrong["ss-61-01-sum-02"]?.wrongCount === 2, "错题未累计");
  expect(wrong.wrong["ss-61-01-sum-02"]?.lastWrongAt === 200, "lastWrongAt 未更新");
  wrong = recordSuansuanAttempt(wrong, checkAttempt("ss-61-01-sum-02", 300, true));
  expect(wrong.wrong["ss-61-01-sum-02"] === undefined, "答对未移出错题");

  const unknown = recordSuansuanAttempt(
    empty,
    checkAttempt("ss-62-14-sum-01", 100, false),
  );
  expect(
    unknown.attempts["ss-62-14-sum-01"]?.length === 1,
    "格式合法的未知题 id 未保留",
  );
  expect(typeFromQuestionId("ss-62-14-sum-01") === "sum", "typeFromQuestionId 不对");
  expect(
    recordSuansuanAttempt(empty, checkAttempt("bad-id", 100, false)) === empty,
    "格式非法 id 应忽略",
  );

  const reviewConfig: SuansuanConfig = {
    mode: "review",
    practiceMode: "practice",
    cohort: "mixed",
    assignment: null,
    type: null,
    count: 2,
    seed: "review",
    ids: ["ss-61-01-sum-01", "ss-61-01-sum-02"],
  };
  let withConfig = setSuansuanLastConfig(empty, reviewConfig);
  const roundTripConfig = parseSuansuanStorage(withConfig);
  expect(
    JSON.stringify(roundTripConfig.lastConfig) === JSON.stringify(reviewConfig),
    "lastConfig review 未保留",
  );

  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? `空/坏 JSON/坏 schema 回退；attempt ${SUANSUAN_ATTEMPT_LIMIT}；session ${SUANSUAN_SESSION_LIMIT}；错题进出；未知 id；不可变`
        : problems.join("；"),
  };
};

const ss10 = (): CheckResult => {
  const problems: string[] = [];
  const expect = (ok: boolean, message: string): void => {
    if (!ok) problems.push(message);
  };
  const index = buildSuansuanBankIndex(SUANSUAN_FIXTURE_BANK);
  const now = new Date(2026, 10, 2, 12, 0, 0).getTime();
  const atDaysAgo = (days: number): number => {
    const date = new Date(now);
    return new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate() - days,
      12,
      0,
      0,
    ).getTime();
  };
  const add = (
    storage: SuansuanStorageV1,
    questionId: string,
    at: number,
    correct: boolean,
    elapsedMs: number,
  ): SuansuanStorageV1 =>
    recordSuansuanAttempt(storage, {
      questionId,
      at,
      answer: { kind: "number", value: 1 },
      correct,
      elapsedMs,
      practiceMode: "practice",
      sessionId: "ss-check",
    });

  let storage = emptySuansuanStorage();
  storage = add(storage, "ss-61-01-sum-01", atDaysAgo(0), true, 5000);
  storage = add(storage, "ss-61-01-sum-02", atDaysAgo(0), true, 0);
  storage = add(storage, "ss-62-13-sum-01", atDaysAgo(0), false, 10000);
  storage = add(storage, "ss-61-01-divide-01", atDaysAgo(1), true, 3000);
  storage = add(storage, "ss-61-01-divide-02", atDaysAgo(3), false, 0);

  const stats = buildSuansuanStats(storage, index, now);
  expect(stats.todayCount === 3, `今日 ${stats.todayCount}，期望 3`);
  expect(stats.totalAttempts === 5, `总作答 ${stats.totalAttempts}，期望 5`);
  expect(stats.accuracy === 0.6, "累计正确率不是 3/5");
  expect(stats.medianElapsedMs === 5000, "中位用时未剔除 0ms");
  expect(stats.streakDays === 2, `连续天数 ${stats.streakDays}，期望 2`);
  expect(stats.wrongCount === 2, `待重练 ${stats.wrongCount}，期望 2`);
  expect(stats.last14Days.length === 14, "14 天桶不是 14 项");
  expect(stats.last14Days.at(-1)?.count === 3, "今天桶计数不对");
  expect(stats.byType.sum.medianElapsedMs === 7500, "分题型中位用时不对");
  expect(stats.byType.sum.accuracy === 2 / 3, "分题型正确率不对");
  expect(stats.nextAction.kind === "review", "有错题时下一步不是 review");
  if (stats.nextAction.kind === "review") {
    expect(stats.nextAction.ids.length === 2, "review 题数不对");
    expect(
      stats.nextAction.ids[0] === "ss-62-13-sum-01",
      "review 未按最近错题优先",
    );
    expect(
      stats.nextAction.reason.includes("待重练 2 题"),
      "review 理由缺少待重练数量",
    );
  }

  const unknownWrong = add(
    emptySuansuanStorage(),
    "ss-62-14-sum-01",
    atDaysAgo(0),
    false,
    1000,
  );
  const unknownStats = buildSuansuanStats(unknownWrong, index, now);
  expect(unknownStats.unknownWrongCount === 1, "未知错题未单独计数");
  expect(unknownStats.nextAction.kind === "start", "未知错题不应进入 review");

  const assignmentConfig: SuansuanConfig = {
    mode: "assignment",
    practiceMode: "practice",
    cohort: 61,
    assignment: 1,
    type: null,
    count: 47,
    seed: "default",
    ids: [],
  };
  const continueStorage = setSuansuanLastConfig(
    add(emptySuansuanStorage(), "ss-61-01-sum-01", atDaysAgo(0), true, 1000),
    assignmentConfig,
  );
  const continueStats = buildSuansuanStats(continueStorage, index, now);
  expect(continueStats.nextAction.kind === "continue", "无错题时未走 continue");
  if (continueStats.nextAction.kind === "continue") {
    expect(
      continueStats.nextAction.reason === "上次：61期作业一 · 整套",
      "continue 理由不是上次配置标签",
    );
  }

  const reviewLast = setSuansuanLastConfig(emptySuansuanStorage(), {
    ...assignmentConfig,
    mode: "review",
    assignment: null,
    count: 1,
    ids: ["ss-61-01-sum-01"],
  });
  const reviewLastStats = buildSuansuanStats(reviewLast, index, now);
  expect(
    reviewLastStats.nextAction.kind === "start",
    "lastConfig=review 不应参与 continue",
  );
  if (reviewLastStats.nextAction.kind === "start") {
    expect(reviewLastStats.nextAction.reason.includes("n=0"), "无记录时理由不是 n=0");
  }

  const emptyStats = buildSuansuanStats(emptySuansuanStorage(), index, now);
  expect(emptyStats.accuracy === null, "0 次作答正确率应为 null");
  expect(emptyStats.nextAction.kind === "start", "空库下一步不是 start");

  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? "今日 3；正确率 3/5=60%；中位 5000ms（剔除 0）；连续 2 天；14 桶；review/continue/start 分支正确"
        : problems.join("；"),
  };
};

const ss11 = (): CheckResult => {
  const problems: string[] = [];
  const expect = (ok: boolean, message: string): void => {
    if (!ok) problems.push(message);
  };
  const webRoot = path.join(ROOT, "apps", "web");
  const componentDir = path.join(webRoot, "src", "components", "suansuan");
  const read = (relative: string): string | null => {
    const file = path.join(ROOT, relative);
    return existsSync(file) ? readFileSync(file, "utf8") : null;
  };

  const required = [
    "apps/web/src/lib/suansuan.ts",
    "apps/web/src/app/(dashboard)/suansuan/page.tsx",
    "apps/web/src/app/(dashboard)/suansuan/drill/page.tsx",
    "apps/web/src/components/suansuan/suansuan-home.tsx",
    "apps/web/src/components/suansuan/suansuan-drill.tsx",
    "apps/web/src/components/suansuan/suansuan-summary.tsx",
    "apps/web/src/components/suansuan/question-card.tsx",
    "apps/web/src/components/suansuan/method-sheet.tsx",
    "apps/web/src/components/suansuan/use-suansuan-storage.ts",
  ];
  for (const file of required) {
    if (!existsSync(path.join(ROOT, file))) problems.push(`缺少 ${file}`);
  }

  const homePage = read("apps/web/src/app/(dashboard)/suansuan/page.tsx");
  const drillPage = read("apps/web/src/app/(dashboard)/suansuan/drill/page.tsx");
  const serverLib = read("apps/web/src/lib/suansuan.ts");
  const shell = read("apps/web/src/components/app-shell.tsx");
  const home = read("apps/web/src/components/suansuan/suansuan-home.tsx");
  const drill = read("apps/web/src/components/suansuan/suansuan-drill.tsx");
  const storageHook = read(
    "apps/web/src/components/suansuan/use-suansuan-storage.ts",
  );
  const storageStatus = read(
    "apps/web/src/components/suansuan/storage-status.tsx",
  );

  if (homePage === null) {
    problems.push("首页路由不可读");
  } else {
    expect(homePage.includes("export const instant = false"), "首页缺 instant = false");
    expect(homePage.includes("await io()"), "首页缺 await io()");
    expect(homePage.includes("getSuansuanData"), "首页没有走 server-only 题库读取");
  }

  if (drillPage === null) {
    problems.push("drill 路由不可读");
  } else {
    expect(
      drillPage.includes("export const instant = false"),
      "drill 缺 instant = false",
    );
    expect(drillPage.includes("await connection()"), "drill 缺 await connection()");
    expect(drillPage.includes("searchParams"), "drill 没有读 searchParams");
    expect(
      drillPage.includes("parseSuansuanConfig") &&
        drillPage.includes("selectSuansuanSession"),
      "drill 没有在服务端 parse/select",
    );
    expect(
      drillPage.includes("参数无效") || drillPage.includes("题库尚未生成"),
      "drill 没有无效参数/题库空态分支",
    );
  }

  if (serverLib === null) {
    problems.push("lib/suansuan.ts 不可读");
  } else {
    expect(serverLib.includes('import "server-only"'), "lib 缺 server-only");
    expect(serverLib.includes("cache("), "lib 没有用 cache() 包装");
    expect(
      serverLib.includes("readSuansuanBank") &&
        serverLib.includes("buildSuansuanBankIndex"),
      "lib 没有读 bank 并生成索引",
    );
    expect(
      serverLib.includes("suansuan:build"),
      "lib 的空态缺 suansuan:build 构建命令",
    );
  }

  const webPkg = read("apps/web/package.json");
  if (webPkg === null) {
    problems.push("apps/web/package.json 不可读");
  } else {
    try {
      const parsed: unknown = JSON.parse(webPkg);
      const deps =
        typeof parsed === "object" && parsed !== null
          ? (parsed as Record<string, unknown>)["dependencies"]
          : null;
      const hasDep =
        typeof deps === "object" &&
        deps !== null &&
        (deps as Record<string, unknown>)["@kg/suansuan"] === "*";
      expect(hasDep, "apps/web 依赖缺 @kg/suansuan");
    } catch {
      problems.push("apps/web/package.json 不是合法 JSON");
    }
  }

  if (shell === null) {
    problems.push("app-shell.tsx 不可读");
  } else {
    expect(shell.includes('href: "/suansuan"'), "导航缺 /suansuan");
    expect(shell.includes('label: "速算练习"'), "导航缺「速算练习」");
    expect(shell.includes("Calculator"), "导航缺 Calculator 图标");
  }

  if (home === null) {
    problems.push("首页组件不可读");
  } else {
    expect(home.includes("题库尚未生成"), "首页空态缺「题库尚未生成」");
    expect(home.includes("suansuan:build"), "首页空态缺构建命令");
    expect(home.includes("data-suansuan-home"), "首页缺 data-suansuan-home");
    expect(home.includes("data-suansuan-ready"), "首页缺 data-suansuan-ready");
    expect(home.includes("data-suansuan-kpi"), "首页缺 data-suansuan-kpi");
    expect(
      home.includes("SuansuanSaveBadge"),
      "首页没有渲染保存态",
    );
    expect(
      home.includes("stats.nextAction"),
      "首页没有直接用 stats.nextAction",
    );
  }

  if (drill === null) {
    problems.push("drill 组件不可读");
  } else {
    expect(drill.includes("data-suansuan-drill"), "drill 缺 data-suansuan-drill");
    expect(drill.includes("data-suansuan-phase"), "drill 缺 data-suansuan-phase");
    expect(
      drill.includes('"gate"') &&
        drill.includes('"answering"') &&
        drill.includes('"feedback"') &&
        drill.includes('"paused"') &&
        drill.includes('"finished"'),
      "drill phase 取值不是 gate/answering/feedback/paused/finished",
    );
    expect(
      drill.includes("data-suansuan-question"),
      "drill 缺 data-suansuan-question",
    );
    expect(
      drill.includes("data-suansuan-feedback"),
      "drill 缺 data-suansuan-feedback",
    );
    expect(drill.includes("performance.now()"), "drill 计时没有用 performance.now");
    expect(
      drill.includes("visibilitychange"),
      "drill 缺切后台自动暂停",
    );
  }

  if (storageHook === null) {
    problems.push("存储 hook 不可读");
  } else {
    expect(
      storageHook.includes("SUANSUAN_STORAGE_KEY") &&
        storageHook.includes("parseSuansuanStorage") &&
        storageHook.includes("recordSuansuanAttempt") &&
        storageHook.includes("recordSuansuanSession"),
      "存储 hook 没有复用 @kg/suansuan 的 key/解析/写入函数",
    );
    expect(storageHook.includes("pagehide"), "存储 hook 缺 pagehide flush");
    expect(
      storageHook.includes("visibilitychange"),
      "存储 hook 缺 visibilitychange flush",
    );
    expect(
      storageHook.includes("CustomEvent") && storageHook.includes('"storage"'),
      "存储 hook 缺同页/跨 Tab 同步",
    );
    expect(
      storageHook.includes("绝不显示") || storageHook.includes("绝不"),
      "存储 hook 没有约束「绝不显示已保存」",
    );
  }

  if (storageStatus === null) {
    problems.push("storage-status.tsx 不可读");
  } else {
    expect(
      storageStatus.includes("data-suansuan-save-state"),
      "保存态组件缺 data-suansuan-save-state",
    );
    expect(
      storageStatus.includes("复制备份"),
      "写失败提示缺「复制备份」",
    );
  }

  if (existsSync(componentDir)) {
    for (const file of readdirSync(componentDir)) {
      if (!/\.(ts|tsx)$/.test(file)) continue;
      const text = readFileSync(path.join(componentDir, file), "utf8");
      if (text.includes("@kg/suansuan/bank")) {
        problems.push(`${file} 从 client 组件引用了 @kg/suansuan/bank`);
      }
      if (text.includes('from "node:fs"') || text.includes("from 'node:fs'")) {
        problems.push(`${file} 引入了 node:fs`);
      }
    }
  } else {
    problems.push("components/suansuan 目录不存在");
  }

  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? "路由/导航/空态齐全：首页 io()+索引，drill connection()+searchParams；空态含 suansuan:build；client 不引用 ./bank"
        : problems.join("；"),
    ...(problems.length > 0 ? { repro: "npm run verify -- --only=SS-11" } : {}),
  };
};

const ss12 = (): CheckResult => {
  const problems: string[] = [];
  const expect = (ok: boolean, message: string): void => {
    if (!ok) problems.push(message);
  };
  const read = (relative: string): string | null => {
    const file = path.join(ROOT, relative);
    return existsSync(file) ? readFileSync(file, "utf8") : null;
  };

  if (SUANSUAN_METHOD_CARDS.length !== 6) {
    problems.push(`方法卡 ${SUANSUAN_METHOD_CARDS.length} 张，期望 6`);
  }
  const cardTypes = new Set<string>();
  for (const card of SUANSUAN_METHOD_CARDS) {
    cardTypes.add(card.type);
    if (card.steps.length < 3 || card.steps.length > 5) {
      problems.push(`${card.type} 要点 ${card.steps.length} 条，期望 3–5`);
    }
    if (card.steps.some((step) => step.trim().length === 0)) {
      problems.push(`${card.type} 有空要点`);
    }
    if (card.whenToUse.trim().length === 0) problems.push(`${card.type} 缺「何时用」`);
    if (
      card.example.prompt.trim().length === 0 ||
      card.example.answer.trim().length === 0
    ) {
      problems.push(`${card.type} 例子不完整`);
    }
    if (!card.example.note.includes("示例")) {
      problems.push(`${card.type} 例子没有标注「示例」`);
    }
    if (!card.source.includes("四海")) {
      problems.push(`${card.type} 没有标注来源`);
    }
  }
  for (const type of TYPES) {
    if (!cardTypes.has(type)) problems.push(`方法卡缺 ${type}`);
  }

  for (const type of TYPES) {
    const tip = SUANSUAN_METHOD_TIPS[type];
    if (typeof tip !== "string" || tip.trim().length < 8) {
      problems.push(`错题提示缺 ${type}`);
    }
    if (suansuanHintForType(type) !== tip) {
      problems.push(`suansuanHintForType(${type}) 与提示表不一致`);
    }
    const card = suansuanMethodCard(type);
    if (card.type !== type) problems.push(`suansuanMethodCard(${type}) 返回错误卡`);
  }

  const methodSheet = read("apps/web/src/components/suansuan/method-sheet.tsx");
  const drill = read("apps/web/src/components/suansuan/suansuan-drill.tsx");
  const summary = read("apps/web/src/components/suansuan/suansuan-summary.tsx");
  const questionCard = read("apps/web/src/components/suansuan/question-card.tsx");
  const home = read("apps/web/src/components/suansuan/suansuan-home.tsx");

  if (methodSheet === null) {
    problems.push("method-sheet.tsx 不可读");
  } else {
    expect(
      methodSheet.includes("SUANSUAN_METHOD_CARDS") ||
        methodSheet.includes("SuansuanMethodCard"),
      "方法卡组件没有用方法卡数据",
    );
    expect(methodSheet.includes("<details"), "方法卡没有用 <details> 收起");
    expect(methodSheet.includes("示例"), "方法卡没有显示「示例」");
    expect(methodSheet.includes("来源"), "方法卡没有显示来源");
  }

  if (drill === null) {
    problems.push("drill 组件不可读");
  } else {
    expect(drill.includes("gradeSuansuanAnswer"), "drill 没有调用判分");
    expect(drill.includes("feedback.grade.hint"), "drill 没有显示方法提示");
  }

  if (summary === null) {
    problems.push("summary 组件不可读");
  } else {
    expect(summary.includes("suansuanHintForType"), "汇总错题清单缺方法提示");
    expect(summary.includes("expectedSuansuanAnswerText"), "汇总缺参考答案");
  }

  if (questionCard === null) {
    problems.push("question-card 不可读");
  } else {
    const affordances = [
      ["求和", "question.operands"],
      ["减法", "question.left"],
      ["乘法", "question.ratePct"],
      ["除法", "question.numerator"],
      ["比较", "onCompare"],
      ["假设分配", "question.current"],
    ] as const;
    for (const [label, token] of affordances) {
      expect(questionCard.includes(token), `question-card 缺 ${label} 渲染`);
    }
  }

  if (home === null) {
    problems.push("首页组件不可读");
  } else {
    expect(home.includes("MethodSheet"), "首页没有渲染方法速查");
  }

  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? "6 类方法卡各 3–5 条要点 + 标注示例 + 来源；6 类错题提示齐全；首页/汇总/drill 均实际渲染"
        : problems.join("；"),
    ...(problems.length > 0 ? { repro: "npm run verify -- --only=SS-12" } : {}),
  };
};

const ss13 = (): CheckResult => {
  const problems: string[] = [];
  const expect = (ok: boolean, message: string): void => {
    if (!ok) problems.push(message);
  };
  const read = (relative: string): string | null => {
    const file = path.join(ROOT, relative);
    return existsSync(file) ? readFileSync(file, "utf8") : null;
  };

  const scratch = read("apps/web/src/components/suansuan/scratch-pad.tsx");
  const questionCard = read(
    "apps/web/src/components/suansuan/question-card.tsx",
  );
  const drill = read("apps/web/src/components/suansuan/suansuan-drill.tsx");
  const webPackage = read("apps/web/package.json");

  if (scratch === null) {
    problems.push("scratch-pad.tsx 不存在");
  } else {
    expect(scratch.startsWith('"use client";'), 'scratch-pad 缺 "use client"');
    expect(
      scratch.includes("paintIncremental") && scratch.includes("paintAll"),
      "草稿板没有用 canvas 增量内核（M21 起必须只补画新一段）",
    );
    expect(
      !scratch.includes("buildInkPath") && !scratch.includes("perfect-freehand"),
      "草稿板回退到了 SVG/perfect-freehand 全量重算",
    );
    expect(
      !scratch.includes("decimateStroke"),
      "草稿板又在提交前抽稀（落笔即所见，抬笔不许改形状）",
    );
    expect(scratch.includes("createHistory"), "草稿板没有撤销历史栈");
    expect(
      scratch.includes("data-suansuan-scratch"),
      "草稿板缺 data-suansuan-scratch 钩子",
    );
    expect(
      scratch.includes("data-ink-canvas") && scratch.includes("data-ink-count"),
      "草稿板缺 canvas 笔迹标记（e2e 靠它读笔数）",
    );
    expect(
      scratch.includes("data-suansuan-question-frame"),
      "书写层没有挂在题干卡片上",
    );
    expect(
      scratch.includes("min-h-72"),
      "展开书写层时题干卡片没有增高留出书写空间",
    );
    expect(scratch.includes('role="img"'), "题干框缺 role=img");
    expect(scratch.includes("touch-none"), "书写面没有禁用触屏滚动");
    expect(scratch.includes('role="toolbar"'), "工具栏缺 role=toolbar");
    expect(
      scratch.includes('aria-label="草稿工具"'),
      "工具栏缺 aria-label=草稿工具",
    );
    expect(
      !/localStorage\.|window\.localStorage|sessionStorage\.|window\.sessionStorage/.test(
        scratch,
      ),
      "草稿板不应写本机存储",
    );
    expect(
      !scratch.includes("SUANSUAN_STORAGE_KEY"),
      "草稿板不应碰练习记录 key",
    );
    expect(
      !scratch.includes("pen-mode") && !scratch.includes("hasSeenPen"),
      "草稿板不应复用教程的笔模式（手指必须能画）",
    );
    expect(
      scratch.includes("getCoalescedEvents"),
      "草稿板没有读取合并的指针采样（iPad 240Hz 会被丢成 60Hz）",
    );
    expect(
      scratch.includes("inkStrokeWidth") && scratch.includes("eraserWidth"),
      "草稿板没有按书写面宽度换算笔触/橡皮口径",
    );
    expect(
      scratch.includes("eraseAlong") && scratch.includes("kind"),
      "草稿板橡皮不是像素擦除（M21 起必须能擦半笔且可 undo）",
    );
    expect(
      !scratch.includes('setAttribute("d"'),
      "草稿板实时层又回到 SVG path 重算",
    );
    expect(
      scratch.includes("bindScrollBlock") && scratch.includes("lockPageScroll"),
      "草稿板没有挡触摸滚动（书写时页面会跟着走）",
    );
  }

  if (questionCard === null) {
    problems.push("question-card 组件不可读");
  } else {
    const frames = (questionCard.match(/<ScratchPad/g) ?? []).length;
    expect(
      frames >= 6,
      `6 种题型没有全部用 ScratchPad 渲染题干框（找到 ${frames} 处）`,
    );
    expect(
      questionCard.includes("scratch: QuestionScratchProps"),
      "question-card 没有接收题上书写状态",
    );
  }

  if (drill === null) {
    problems.push("drill 组件不可读");
  } else {
    expect(
      drill.includes("scratch={{"),
      "drill 没有把草稿状态透传给题干框",
    );
    expect(
      !drill.includes("<ScratchPad"),
      "drill 不应再渲染底部草稿面板",
    );
    expect(drill.includes("scratchStrokes"), "drill 没有提升草稿状态");
    expect(drill.includes("aria-expanded"), "草稿开关缺 aria-expanded");
    expect(
      drill.includes('aria-controls="suansuan-scratch-panel"'),
      "草稿开关缺 aria-controls",
    );
    const resets = (drill.match(/setScratchStrokes\(\[\]\)/g) ?? []).length;
    expect(resets >= 2, `重开/换题没有清空草稿（找到 ${resets} 处）`);
  }

  if (webPackage === null) {
    problems.push("apps/web/package.json 不可读");
  } else {
    for (const dependency of [
      "tldraw",
      "excalidraw",
      "signature_pad",
      "fabric",
      "konva",
    ]) {
      expect(
        !webPackage.includes(`"${dependency}"`),
        `不应新增绘图依赖 ${dependency}`,
      );
    }
  }

  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? "草稿层挂在题干卡片内；6 种题型全部接入；开关/暂停保留/换题清空；不写本机存储；未新增绘图依赖"
        : problems.join("；"),
    ...(problems.length > 0 ? { repro: "npm run verify -- --only=SS-13" } : {}),
  };
};

const ss14 = (): CheckResult => {
  const problems: string[] = [];
  const expect = (ok: boolean, message: string): void => {
    if (!ok) problems.push(message);
  };

  const expected: Record<
    SuansuanSection,
    {
      count: number;
      overhead: number;
      excellent: [number, number];
      pass: [number, number];
    }
  > = {
    basic: { count: 14, overhead: 5, excellent: [360, 1], pass: [420, 1] },
    divide: { count: 14, overhead: 5, excellent: [420, 1], pass: [510, 2] },
    compare: { count: 4, overhead: 1, excellent: [240, 1], pass: [330, 1] },
    assume: { count: 15, overhead: 10, excellent: [1020, 3], pass: [1260, 5] },
  };

  expect(SUANSUAN_RUBRIC.length === 4, "标准应为 4 节");
  expect(
    SUANSUAN_INPUT_OVERHEAD_SECONDS.basic === 5 &&
      SUANSUAN_INPUT_OVERHEAD_SECONDS.divide === 5 &&
      SUANSUAN_INPUT_OVERHEAD_SECONDS.compare === 1 &&
      SUANSUAN_INPUT_OVERHEAD_SECONDS.assume === 10,
    "输入补偿应为 5/5/1/10 秒",
  );

  for (const [section, values] of Object.entries(expected)) {
    const rubric = suansuanRubricFor(section as SuansuanSection, values.count);
    if (rubric === null) {
      problems.push(`缺少 ${section} 标准`);
      continue;
    }
    expect(
      rubric.material.excellent.seconds === values.excellent[0] &&
        rubric.material.excellent.maxWrong === values.excellent[1],
      `${section} 材料优秀标准不对`,
    );
    expect(
      rubric.material.pass.seconds === values.pass[0] &&
        rubric.material.pass.maxWrong === values.pass[1],
      `${section} 材料及格标准不对`,
    );
    expect(
      rubric.inputOverheadSeconds === values.overhead,
      `${section} 输入补偿不对`,
    );
    expect(
      rubric.web.excellent.seconds ===
        rubric.material.excellent.seconds + values.count * values.overhead &&
        rubric.web.excellent.maxWrong === rubric.material.excellent.maxWrong,
      `${section} 网页优秀标准不对`,
    );
    expect(
      rubric.web.pass.seconds ===
        rubric.material.pass.seconds + values.count * values.overhead &&
        rubric.web.pass.maxWrong === rubric.material.pass.maxWrong,
      `${section} 网页及格标准不对`,
    );
  }

  const excellent = evaluateSuansuanRubric({
    section: "basic",
    count: 14,
    activeMs: 430_000,
    wrongCount: 1,
  });
  expect(excellent?.level === "excellent", "基础 430s 应为网页优秀");
  const withinWebPass = evaluateSuansuanRubric({
    section: "basic",
    count: 14,
    activeMs: 450_000,
    wrongCount: 1,
  });
  expect(
    withinWebPass?.level === "pass" && withinWebPass.label === "达到及格",
    "基础 450s（超材料及格）应判网页及格",
  );
  const passEdge = evaluateSuansuanRubric({
    section: "basic",
    count: 14,
    activeMs: 490_000,
    wrongCount: 1,
  });
  expect(passEdge?.level === "pass", "基础 490s 应为网页及格边界");
  const overWebPass = evaluateSuansuanRubric({
    section: "basic",
    count: 14,
    activeMs: 491_000,
    wrongCount: 1,
  });
  expect(
    overWebPass?.level === "keep" && overWebPass.detail === "错题达标、用时超标",
    "基础 491s 应超网页及格",
  );
  const wrongOver = evaluateSuansuanRubric({
    section: "basic",
    count: 14,
    activeMs: 430_000,
    wrongCount: 2,
  });
  expect(
    wrongOver?.level === "keep" && wrongOver.detail === "用时达标、错题超标",
    "基础错 2 应超优秀错题线",
  );
  expect(
    evaluateSuansuanRubric({
      section: "divide",
      count: 10,
      activeMs: 1000,
      wrongCount: 0,
    }) === null,
    "题量不匹配不应评级",
  );

  return {
    ok: problems.length === 0,
    detail:
      problems.length === 0
        ? "4 节 material 保留 PDF 原值；web = material + 题量×补偿（5/5/1/10s）；基础 430s 优秀、490s 及格、491s 继续练"
        : problems.join("；"),
    ...(problems.length > 0 ? { repro: "npm run verify -- --only=SS-14" } : {}),
  };
};

export const suansuanGroup: CheckGroup = {
  prefix: "SS",
  label: "速算练习题库",
  checks: [
    { id: "SS-01", name: "题库产物与 manifest", run: async () => ss01() },
    { id: "SS-02", name: "题量与结构基线", run: async () => ss02() },
    { id: "SS-03", name: "题型分布与编号", run: async () => ss03() },
    { id: "SS-04", name: "计算答案自洽", run: async () => ss04() },
    { id: "SS-05", name: "答案 PDF 对照", run: async () => ss05() },
    { id: "SS-06", name: "62期十三缺答案标记", run: async () => ss06() },
    { id: "SS-07", name: "判分与容差", run: async () => ss07() },
    { id: "SS-08", name: "会话选择", run: async () => ss08() },
    { id: "SS-09", name: "本机存储 schema", run: async () => ss09() },
    { id: "SS-10", name: "统计口径", run: async () => ss10() },
    { id: "SS-11", name: "路由/导航/空态", run: async () => ss11() },
    { id: "SS-12", name: "方法卡覆盖", run: async () => ss12() },
    { id: "SS-13", name: "手写草稿", run: async () => ss13() },
    { id: "SS-14", name: "分节评级（网页补偿）", run: async () => ss14() },
  ],
};
