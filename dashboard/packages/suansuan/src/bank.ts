/**
 * 速算题库读取器（仅服务端）
 *
 * 该文件使用 node:fs / node:crypto，**不得**从 `src/index.ts` re-export，
 * 避免客户端 bundle 引入 fs。
 */
import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type {
  SuansuanBank,
  SuansuanCohort,
  SuansuanKeyStatus,
  SuansuanManifest,
  SuansuanQuestion,
  SuansuanSection,
  SuansuanSourceRole,
  SuansuanType,
} from "./types.ts";

const TYPES: readonly SuansuanType[] = [
  "sum",
  "subtract",
  "multiply",
  "divide",
  "compare",
  "assume",
];
const SECTIONS: readonly SuansuanSection[] = [
  "basic",
  "divide",
  "compare",
  "assume",
];
const KEY_STATUSES: readonly SuansuanKeyStatus[] = [
  "matched",
  "missing",
  "excluded",
];
const ROLES: readonly SuansuanSourceRole[] = [
  "handout",
  "workbook",
  "answer",
  "html",
];
const ID_PATTERN =
  /^ss-(61|62)-(\d{2})-(sum|subtract|multiply|divide|compare|assume)-(\d{2})$/;
const HASH_PATTERN = /^[a-f0-9]{64}$/;

export const SUANS_SOURCE_LABEL = "四海速算提升训练营 61/62期";

/**
 * dashboard/ 根目录：本文件在 packages/suansuan/src/ 下，向上三级。
 *
 * 不能用 `process.cwd()`：Next.js 在 apps/web 下启动时 cwd 是 apps/web，
 * 会定位到 apps/web/content/suansuan/。测试与构建脚本可传 root 覆盖。
 */
export const SUANS_DASHBOARD_ROOT = process.env.KG_DASHBOARD_ROOT
  ? path.resolve(process.env.KG_DASHBOARD_ROOT)
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

export interface ReadSuansuanBankResult {
  bank: SuansuanBank | null;
  manifest: SuansuanManifest | null;
  error: string | null;
  bankPath: string;
  manifestPath: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isInteger(value: unknown): value is number {
  return isFiniteNumber(value) && Number.isInteger(value);
}

function isString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function isType(value: unknown): value is SuansuanType {
  return typeof value === "string" && (TYPES as readonly string[]).includes(value);
}

function isSection(value: unknown): value is SuansuanSection {
  return (
    typeof value === "string" && (SECTIONS as readonly string[]).includes(value)
  );
}

function isKeyStatus(value: unknown): value is SuansuanKeyStatus {
  return (
    typeof value === "string" &&
    (KEY_STATUSES as readonly string[]).includes(value)
  );
}

function isRole(value: unknown): value is SuansuanSourceRole {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

function isCohort(value: unknown): value is SuansuanCohort {
  return value === 61 || value === 62;
}

function requireNumber(
  record: Record<string, unknown>,
  key: string,
  where: string,
): number {
  const value = record[key];
  if (!isFiniteNumber(value)) throw new Error(`${where}.${key} 必须是有限数字`);
  return value;
}

function requireInteger(
  record: Record<string, unknown>,
  key: string,
  where: string,
): number {
  const value = record[key];
  if (!isInteger(value)) throw new Error(`${where}.${key} 必须是整数`);
  return value;
}

function requireString(
  record: Record<string, unknown>,
  key: string,
  where: string,
): string {
  const value = record[key];
  if (!isString(value)) throw new Error(`${where}.${key} 必须是非空字符串`);
  return value;
}

function validateBase(
  value: unknown,
  where: string,
): asserts value is Record<string, unknown> & {
  id: string;
  cohort: SuansuanCohort;
  assignment: number;
  section: SuansuanSection;
  type: SuansuanType;
  index: number;
  keyStatus: SuansuanKeyStatus;
  answerSource: "key" | "computed";
} {
  if (!isRecord(value)) throw new Error(`${where} 必须是对象`);
  const id = requireString(value, "id", where);
  const match = ID_PATTERN.exec(id);
  if (match === null) throw new Error(`${where}.id 不符合 ss-期-套-题型-序号：${id}`);
  const cohort = value["cohort"];
  if (!isCohort(cohort)) throw new Error(`${where}.cohort 必须是 61/62`);
  if (String(cohort) !== match[1]) throw new Error(`${where}.cohort 与 id 不一致`);
  const assignment = requireInteger(value, "assignment", where);
  if (assignment < 1 || assignment > 14) {
    throw new Error(`${where}.assignment 必须在 1..14`);
  }
  if (String(assignment).padStart(2, "0") !== match[2]) {
    throw new Error(`${where}.assignment 与 id 不一致`);
  }
  const section = value["section"];
  if (!isSection(section)) throw new Error(`${where}.section 非法`);
  const type = value["type"];
  if (!isType(type)) throw new Error(`${where}.type 非法`);
  if (type !== match[3]) throw new Error(`${where}.type 与 id 不一致`);
  const expectedSection: SuansuanSection =
    type === "sum" || type === "subtract" || type === "multiply"
      ? "basic"
      : type === "divide"
        ? "divide"
        : type === "compare"
          ? "compare"
          : "assume";
  if (section !== expectedSection) {
    throw new Error(`${where}.section 与 type 不一致`);
  }
  const index = requireInteger(value, "index", where);
  if (index < 1) throw new Error(`${where}.index 必须 >= 1`);
  if (String(index).padStart(2, "0") !== match[4]) {
    throw new Error(`${where}.index 与 id 不一致`);
  }
  const keyStatus = value["keyStatus"];
  if (!isKeyStatus(keyStatus)) throw new Error(`${where}.keyStatus 非法`);
  const answerSource = value["answerSource"];
  if (answerSource !== "key" && answerSource !== "computed") {
    throw new Error(`${where}.answerSource 非法`);
  }
  if (keyStatus === "matched" && answerSource !== "key") {
    throw new Error(`${where}: matched 必须 answerSource=key`);
  }
  if (keyStatus !== "matched" && answerSource !== "computed") {
    throw new Error(`${where}: ${keyStatus} 必须 answerSource=computed`);
  }
}

function validateSource(
  value: unknown,
  where: string,
  keyStatus: SuansuanKeyStatus,
): void {
  if (!isRecord(value)) throw new Error(`${where}.source 必须是对象`);
  const workbookPdfPage = requireInteger(value, "workbookPdfPage", `${where}.source`);
  const workbookPrintedPage = requireInteger(
    value,
    "workbookPrintedPage",
    `${where}.source`,
  );
  if (workbookPdfPage < 3 || workbookPdfPage > 30) {
    throw new Error(`${where}.source.workbookPdfPage 越界`);
  }
  if (workbookPrintedPage !== workbookPdfPage - 1) {
    throw new Error(`${where}.source.workbookPrintedPage 应等于 PDF 页-1`);
  }
  const answerPdfPage = value["answerPdfPage"];
  if (answerPdfPage !== null && !isInteger(answerPdfPage)) {
    throw new Error(`${where}.source.answerPdfPage 必须是 1/2/null`);
  }
  if (isInteger(answerPdfPage) && (answerPdfPage < 1 || answerPdfPage > 2)) {
    throw new Error(`${where}.source.answerPdfPage 必须是 1/2/null`);
  }
  if (keyStatus === "missing" && answerPdfPage !== null) {
    throw new Error(`${where}: missing 必须 answerPdfPage=null`);
  }
  if (keyStatus !== "missing" && answerPdfPage === null) {
    throw new Error(`${where}: ${keyStatus} 必须有 answerPdfPage`);
  }
}

function validateQuestion(value: unknown, index: number): SuansuanQuestion {
  const where = `questions[${index}]`;
  validateBase(value, where);
  const keyStatus = value["keyStatus"];
  validateSource(value["source"], where, keyStatus);
  const type = value["type"];
  if (type === "sum") {
    const operands = value["operands"];
    if (!Array.isArray(operands) || operands.length !== 4) {
      throw new Error(`${where}.operands 必须是 4 个数`);
    }
    const list: unknown[] = operands;
    if (!list.every(isFiniteNumber)) {
      throw new Error(`${where}.operands 必须全部是有限数字`);
    }
    requireNumber(value, "answer", where);
    requireNumber(value, "exact", where);
  } else if (type === "subtract") {
    requireNumber(value, "left", where);
    requireNumber(value, "right", where);
    requireNumber(value, "answer", where);
    requireNumber(value, "exact", where);
  } else if (type === "multiply") {
    requireNumber(value, "base", where);
    requireNumber(value, "ratePct", where);
    requireNumber(value, "answer", where);
    requireNumber(value, "exact", where);
  } else if (type === "divide") {
    requireNumber(value, "numerator", where);
    const denominator = requireNumber(value, "denominator", where);
    if (denominator === 0) throw new Error(`${where}.denominator 不能为 0`);
    requireNumber(value, "answerPct", where);
    requireNumber(value, "exactPct", where);
  } else if (type === "compare") {
    const left = value["left"];
    const right = value["right"];
    if (!isRecord(left) || !isRecord(right)) {
      throw new Error(`${where}.left/right 必须是对象`);
    }
    const leftDen = requireNumber(left, "denominator", `${where}.left`);
    const rightDen = requireNumber(right, "denominator", `${where}.right`);
    if (leftDen === 0 || rightDen === 0) {
      throw new Error(`${where} 比较题分母不能为 0`);
    }
    requireNumber(left, "numerator", `${where}.left`);
    requireNumber(right, "numerator", `${where}.right`);
    const answer = value["answer"];
    if (answer !== "<" && answer !== ">") {
      throw new Error(`${where}.answer 必须是 < 或 >`);
    }
  } else {
    requireNumber(value, "current", where);
    const ratePct = requireNumber(value, "ratePct", where);
    if (ratePct <= -100) throw new Error(`${where}.ratePct 必须 > -100`);
    requireNumber(value, "answerA", where);
    requireNumber(value, "answerX", where);
    requireNumber(value, "exactA", where);
  }
  return value as unknown as SuansuanQuestion;
}

/** 深度排序对象键，保证 bankHash 与键插入顺序无关 */
export function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (isRecord(value)) {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort()) {
      out[key] = canonicalize(value[key]);
    }
    return out;
  }
  return value;
}

export function canonicalQuestionsJson(questions: readonly SuansuanQuestion[]): string {
  return JSON.stringify(canonicalize(questions));
}

/** 对规范化 questions（稳定键序、无时间戳）做 SHA-256 */
export function computeBankHash(questions: readonly SuansuanQuestion[]): string {
  return createHash("sha256").update(canonicalQuestionsJson(questions)).digest("hex");
}

export function validateSuansuanBank(value: unknown): SuansuanBank {
  if (!isRecord(value)) throw new Error("bank 必须是对象");
  if (value["schemaVersion"] !== 1) throw new Error("bank.schemaVersion 必须是 1");
  const source = value["source"];
  if (!isRecord(source)) throw new Error("bank.source 必须是对象");
  requireString(source, "label", "bank.source");
  const generatedAt = requireString(source, "generatedAt", "bank.source");
  if (Number.isNaN(Date.parse(generatedAt))) {
    throw new Error("bank.source.generatedAt 不是合法时间");
  }
  const files = source["files"];
  if (!Array.isArray(files) || files.some((file) => !isString(file))) {
    throw new Error("bank.source.files 必须是字符串数组");
  }
  const questions = value["questions"];
  if (!Array.isArray(questions) || questions.length === 0) {
    throw new Error("bank.questions 必须是非空数组");
  }
  const seen = new Set<string>();
  questions.forEach((question, index) => {
    const checked = validateQuestion(question, index);
    if (seen.has(checked.id)) throw new Error(`重复 id：${checked.id}`);
    seen.add(checked.id);
  });
  return value as unknown as SuansuanBank;
}

export function validateSuansuanManifest(value: unknown): SuansuanManifest {
  if (!isRecord(value)) throw new Error("manifest 必须是对象");
  if (value["schemaVersion"] !== 1) {
    throw new Error("manifest.schemaVersion 必须是 1");
  }
  requireString(value, "generatedAt", "manifest");
  const bankHash = requireString(value, "bankHash", "manifest");
  if (!HASH_PATTERN.test(bankHash)) throw new Error("manifest.bankHash 必须是 sha256");
  const counts = value["counts"];
  if (!isRecord(counts)) throw new Error("manifest.counts 必须是对象");
  for (const key of ["questions", "responses", "keyed", "computedOnly"]) {
    requireInteger(counts, key, "manifest.counts");
  }
  const byCohort = counts["byCohort"];
  if (!isRecord(byCohort)) throw new Error("manifest.counts.byCohort 必须是对象");
  for (const cohort of ["61", "62"]) {
    const entry = byCohort[cohort];
    if (!isRecord(entry)) throw new Error(`manifest.counts.byCohort.${cohort} 缺失`);
    for (const key of ["questions", "responses", "keyed"]) {
      requireInteger(entry, key, `manifest.counts.byCohort.${cohort}`);
    }
  }
  const byType = counts["byType"];
  if (!isRecord(byType)) throw new Error("manifest.counts.byType 必须是对象");
  for (const type of TYPES) requireInteger(byType, type, "manifest.counts.byType");
  const byAssignment = counts["byAssignment"];
  if (!Array.isArray(byAssignment)) {
    throw new Error("manifest.counts.byAssignment 必须是数组");
  }
  byAssignment.forEach((entry, index) => {
    if (!isRecord(entry)) {
      throw new Error(`manifest.counts.byAssignment[${index}] 必须是对象`);
    }
    const where = `manifest.counts.byAssignment[${index}]`;
    const cohort = entry["cohort"];
    if (!isCohort(cohort)) throw new Error(`${where}.cohort 非法`);
    const assignment = requireInteger(entry, "assignment", where);
    if (assignment < 1 || assignment > 14) throw new Error(`${where}.assignment 越界`);
    for (const key of ["questions", "responses", "keyed"]) {
      requireInteger(entry, key, where);
    }
  });
  const keyParity = value["keyParity"];
  if (!isRecord(keyParity)) throw new Error("manifest.keyParity 必须是对象");
  for (const key of ["matched", "missing", "unexplained"]) {
    requireInteger(keyParity, key, "manifest.keyParity");
  }
  const excluded = keyParity["excluded"];
  if (!Array.isArray(excluded)) {
    throw new Error("manifest.keyParity.excluded 必须是数组");
  }
  excluded.forEach((entry, index) => {
    if (!isRecord(entry)) {
      throw new Error(`manifest.keyParity.excluded[${index}] 必须是对象`);
    }
    requireString(entry, "id", `manifest.keyParity.excluded[${index}]`);
    requireString(entry, "reason", `manifest.keyParity.excluded[${index}]`);
  });
  const source = value["source"];
  if (!isRecord(source)) throw new Error("manifest.source 必须是对象");
  requireString(source, "root", "manifest.source");
  const files = source["files"];
  if (!Array.isArray(files)) throw new Error("manifest.source.files 必须是数组");
  files.forEach((entry, index) => {
    if (!isRecord(entry)) {
      throw new Error(`manifest.source.files[${index}] 必须是对象`);
    }
    const where = `manifest.source.files[${index}]`;
    requireString(entry, "path", where);
    const sha256 = requireString(entry, "sha256", where);
    if (!HASH_PATTERN.test(sha256)) throw new Error(`${where}.sha256 非法`);
    const bytes = requireInteger(entry, "bytes", where);
    if (bytes < 1) throw new Error(`${where}.bytes 非法`);
    const role = entry["role"];
    if (!isRole(role)) throw new Error(`${where}.role 非法`);
  });
  return value as unknown as SuansuanManifest;
}

interface SuansuanBankCacheEntry {
  bankMtimeMs: number;
  bankSize: number;
  manifestMtimeMs: number;
  manifestSize: number;
  result: ReadSuansuanBankResult;
}

const suansuanBankCache = new Map<string, SuansuanBankCacheEntry>();

/**
 * 读取并校验题库。
 *
 * `root` 默认是 dashboard/ 根目录（由 import.meta.url 推导），
 * 因此在 apps/web 的 RSC 里调用也无需依赖 process.cwd()。
 */
export function readSuansuanBank(root = SUANS_DASHBOARD_ROOT): ReadSuansuanBankResult {
  const bankPath = path.join(root, "content", "suansuan", "bank.json");
  const manifestPath = path.join(root, "content", "suansuan", "manifest.json");
  const buildHint =
    'npm run suansuan:build -- --source "/Users/faust/Downloads/考公资料/速算练习"';

  const bankStat = statSync(bankPath, { throwIfNoEntry: false });
  if (!bankStat) {
    suansuanBankCache.delete(root);
    return {
      bank: null,
      manifest: null,
      error: `题库尚未生成：${bankPath}（先跑 ${buildHint}）`,
      bankPath,
      manifestPath,
    };
  }

  const manifestStat = statSync(manifestPath, { throwIfNoEntry: false });
  const cached = suansuanBankCache.get(root);
  if (
    cached &&
    manifestStat &&
    cached.bankMtimeMs === bankStat.mtimeMs &&
    cached.bankSize === bankStat.size &&
    cached.manifestMtimeMs === manifestStat.mtimeMs &&
    cached.manifestSize === manifestStat.size
  ) {
    return cached.result;
  }

  let bank: SuansuanBank;
  try {
    bank = validateSuansuanBank(JSON.parse(readFileSync(bankPath, "utf8")));
  } catch (error) {
    suansuanBankCache.delete(root);
    return {
      bank: null,
      manifest: null,
      error: `题库读取失败：${error instanceof Error ? error.message : String(error)}`,
      bankPath,
      manifestPath,
    };
  }

  if (!manifestStat) {
    suansuanBankCache.delete(root);
    return {
      bank,
      manifest: null,
      error: `manifest.json 缺失：${manifestPath}（先跑 ${buildHint}）`,
      bankPath,
      manifestPath,
    };
  }

  let manifest: SuansuanManifest;
  try {
    manifest = validateSuansuanManifest(
      JSON.parse(readFileSync(manifestPath, "utf8")),
    );
  } catch (error) {
    suansuanBankCache.delete(root);
    return {
      bank,
      manifest: null,
      error: `manifest 读取失败：${error instanceof Error ? error.message : String(error)}`,
      bankPath,
      manifestPath,
    };
  }

  const actualHash = computeBankHash(bank.questions);
  if (actualHash !== manifest.bankHash) {
    suansuanBankCache.delete(root);
    return {
      bank,
      manifest,
      error: `bankHash 不一致：bank=${actualHash} manifest=${manifest.bankHash}`,
      bankPath,
      manifestPath,
    };
  }

  const result: ReadSuansuanBankResult = {
    bank,
    manifest,
    error: null,
    bankPath,
    manifestPath,
  };
  suansuanBankCache.set(root, {
    bankMtimeMs: bankStat.mtimeMs,
    bankSize: bankStat.size,
    manifestMtimeMs: manifestStat.mtimeMs,
    manifestSize: manifestStat.size,
    result,
  });
  return result;
}
