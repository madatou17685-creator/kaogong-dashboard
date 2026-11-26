/**
 * 申论题库读取器（仅服务端，M22.2）
 *
 * 读 `content/shenlun/bank/**`。本文件使用 node:fs，**不得**从 `index.ts` re-export，
 * 避免客户端 bundle 引入 fs。Web 层通过 `@kg/tutorial/shenlun-bank-io` 引用。
 *
 * 根目录推导与 registry 一致：默认按本文件位置向上三级；standalone 部署可用
 * `KG_DASHBOARD_ROOT` 覆盖。不要依赖 process.cwd()（Next 在 apps/web 下启动）。
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readValidatedJsonCached } from "./json-cache.ts";
import type {
  ShenlunBankManifest,
  ShenlunBankManifestPaper,
  ShenlunBankManifestQuestion,
  ShenlunBankPaper,
  ShenlunBankProvince,
  ShenlunBankQuestion,
} from "./shenlun-bank.ts";
import { SHENLUN_BANK_PROVINCES } from "./shenlun-bank.ts";

const DASHBOARD_ROOT = process.env.KG_DASHBOARD_ROOT
  ? path.resolve(process.env.KG_DASHBOARD_ROOT)
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

const BANK_DIR = path.join(DASHBOARD_ROOT, "content", "shenlun", "bank");

export interface ShenlunBankReadResult<T> {
  data: T | null;
  error: string | null;
}

const PAPER_ID_PATTERN = /^[a-z0-9-]+$/u;
const QUESTION_ID_PATTERN = /^q[1-9]$/u;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isProvince(value: unknown): value is ShenlunBankProvince {
  return (
    typeof value === "string" &&
    (SHENLUN_BANK_PROVINCES as readonly string[]).includes(value)
  );
}

function isManifestQuestion(value: unknown): value is ShenlunBankManifestQuestion {
  if (!isRecord(value)) return false;
  return (
    typeof value.questionKey === "string" &&
    typeof value.paperId === "string" &&
    isProvince(value.province) &&
    typeof value.year === "number" &&
    typeof value.questionType === "string" &&
    typeof value.ordinal === "number" &&
    typeof value.title === "string" &&
    typeof value.questionHash === "string" &&
    typeof value.rubricVersion === "string" &&
    isStringArray(value.pointIds) &&
    isStringArray(value.criterionIds) &&
    typeof value.referenceCount === "number" &&
    isStringArray(value.materialIds) &&
    (value.answerOrigin === undefined ||
      value.answerOrigin === "fenbi" ||
      value.answerOrigin === "public-analysis")
  );
}

function isManifestPaper(value: unknown): value is ShenlunBankManifestPaper {
  if (!isRecord(value)) return false;
  return (
    typeof value.paperId === "string" &&
    isProvince(value.province) &&
    typeof value.year === "number" &&
    typeof value.title === "string" &&
    typeof value.complete === "boolean" &&
    isStringArray(value.missingQuestionIds) &&
    isStringArray(value.questionKeys)
  );
}

function isManifest(value: unknown): value is ShenlunBankManifest {
  if (!isRecord(value)) return false;
  if (value.schemaVersion !== 1) return false;
  if (!isRecord(value.counts)) return false;
  if (!Array.isArray(value.papers) || !value.papers.every(isManifestPaper)) {
    return false;
  }
  if (
    !Array.isArray(value.questions) ||
    !value.questions.every(isManifestQuestion)
  ) {
    return false;
  }
  return true;
}

function isQuestion(value: unknown): value is ShenlunBankQuestion {
  if (!isRecord(value)) return false;
  if (value.schemaVersion !== 1) return false;
  if (typeof value.paperId !== "string") return false;
  if (!isProvince(value.province)) return false;
  if (typeof value.year !== "number") return false;
  if (typeof value.questionKey !== "string") return false;
  if (!isRecord(value.question)) return false;
  if (!Array.isArray(value.materials)) return false;
  if (!isRecord(value.question.rubric)) return false;
  if (!Array.isArray(value.question.references)) return false;
  return true;
}

function isPaper(value: unknown): value is ShenlunBankPaper {
  if (!isRecord(value)) return false;
  return (
    typeof value.paperId === "string" &&
    isProvince(value.province) &&
    typeof value.year === "number" &&
    typeof value.title === "string" &&
    Array.isArray(value.materials) &&
    isStringArray(value.questionKeys) &&
    typeof value.complete === "boolean" &&
    isStringArray(value.missingQuestionIds)
  );
}

function missing(file: string): string {
  return `题库未构建：缺少 ${path.relative(DASHBOARD_ROOT, file)}。先运行 npm run shenlun:bank:build`;
}

export function readShenlunBankManifest(): ShenlunBankReadResult<ShenlunBankManifest> {
  const file = path.join(BANK_DIR, "manifest.json");
  const res = readValidatedJsonCached<ShenlunBankManifest>(file, (raw) =>
    isManifest(raw)
      ? { ok: true, value: raw }
      : { ok: false, error: "题库 manifest.json 结构不合法，请重新构建" },
  );
  if (res.kind === "missing") return { data: null, error: missing(file) };
  if (res.kind === "ok") return { data: res.value, error: null };
  return {
    data: null,
    error: res.error.startsWith("题库 ")
      ? res.error
      : `题库 manifest.json 读取失败：${res.error}`,
  };
}

export function readShenlunBankPaper(
  paperId: string,
): ShenlunBankReadResult<ShenlunBankPaper> {
  if (!PAPER_ID_PATTERN.test(paperId)) {
    return { data: null, error: `非法卷 id：${paperId}` };
  }
  const file = path.join(BANK_DIR, "papers", `${paperId}.json`);
  const res = readValidatedJsonCached<ShenlunBankPaper>(file, (raw) =>
    isPaper(raw)
      ? { ok: true, value: raw }
      : { ok: false, error: `卷 ${paperId} 结构不合法，请重新构建` },
  );
  if (res.kind === "missing") return { data: null, error: missing(file) };
  if (res.kind === "ok") return { data: res.value, error: null };
  return {
    data: null,
    error: res.error.startsWith("卷 ")
      ? res.error
      : `卷 ${paperId} 读取失败：${res.error}`,
  };
}

export function readShenlunBankQuestion(
  paperId: string,
  questionId: string,
): ShenlunBankReadResult<ShenlunBankQuestion> {
  if (!PAPER_ID_PATTERN.test(paperId)) {
    return { data: null, error: `非法卷 id：${paperId}` };
  }
  if (!QUESTION_ID_PATTERN.test(questionId)) {
    return { data: null, error: `非法题号：${questionId}` };
  }
  const file = path.join(BANK_DIR, "questions", paperId, `${questionId}.json`);
  const res = readValidatedJsonCached<ShenlunBankQuestion>(file, (raw) =>
    isQuestion(raw)
      ? { ok: true, value: raw }
      : { ok: false, error: `题 ${paperId}/${questionId} 结构不合法，请重新构建` },
  );
  if (res.kind === "missing") return { data: null, error: missing(file) };
  if (res.kind === "ok") return { data: res.value, error: null };
  return {
    data: null,
    error: res.error.startsWith("题 ")
      ? res.error
      : `题 ${paperId}/${questionId} 读取失败：${res.error}`,
  };
}

/** 按卷的 questionKeys 顺序读全部单题；任何一题缺失即整体失败 */
export function readShenlunBankPaperQuestions(
  paperId: string,
): ShenlunBankReadResult<ShenlunBankQuestion[]> {
  const paperResult = readShenlunBankPaper(paperId);
  if (paperResult.data === null) {
    return { data: null, error: paperResult.error };
  }
  const entries: ShenlunBankQuestion[] = [];
  for (const key of paperResult.data.questionKeys) {
    const [keyPaperId, questionId] = key.split("/");
    if (keyPaperId === undefined || questionId === undefined) {
      return { data: null, error: `卷 ${paperId} 的 questionKey 非法：${key}` };
    }
    const result = readShenlunBankQuestion(keyPaperId, questionId);
    if (result.data === null) {
      return { data: null, error: result.error };
    }
    entries.push(result.data);
  }
  return { data: entries, error: null };
}
