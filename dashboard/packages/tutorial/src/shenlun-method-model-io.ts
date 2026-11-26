/**
 * 申论小题方法模型读取器（M63，仅服务端）
 *
 * 读 `content/shenlun/method-models/**`。使用 node:fs，不得从 `index.ts` re-export。
 * 模型由 `npm run shenlun:method:build` 从作者态 JSON 校验后生成。
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readValidatedJsonCached } from "./json-cache.ts";
import {
  parseShenlunMethodModel,
  type ShenlunMethodModelArtifact,
  type ShenlunMethodModelManifest,
} from "./shenlun-method-model.ts";

const DASHBOARD_ROOT = process.env.KG_DASHBOARD_ROOT
  ? path.resolve(process.env.KG_DASHBOARD_ROOT)
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

const MODEL_DIR = path.join(
  DASHBOARD_ROOT,
  "content",
  "shenlun",
  "method-models",
);

export interface ShenlunMethodModelReadResult<T> {
  data: T | null;
  error: string | null;
}

const PAPER_ID_PATTERN = /^[a-z0-9-]+$/u;
const QUESTION_ID_PATTERN = /^q[1-9]$/u;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function missing(file: string): string {
  return `方法模型未构建：缺少 ${path.relative(DASHBOARD_ROOT, file)}。先运行 npm run shenlun:method:build`;
}

function isManifest(value: unknown): value is ShenlunMethodModelManifest {
  if (!isRecord(value)) return false;
  if (value.schemaVersion !== 1) return false;
  if (typeof value.builtAt !== "string") return false;
  if (!isRecord(value.counts)) return false;
  if (typeof value.counts.models !== "number") return false;
  if (!Array.isArray(value.models)) return false;
  return value.models.every((entry) => {
    if (!isRecord(entry)) return false;
    return (
      typeof entry.questionKey === "string" &&
      typeof entry.paperId === "string" &&
      typeof entry.questionId === "string" &&
      typeof entry.questionType === "string" &&
      typeof entry.methodVersion === "string" &&
      typeof entry.questionHash === "string" &&
      typeof entry.rubricVersion === "string"
    );
  });
}

export function readShenlunMethodModelManifest(): ShenlunMethodModelReadResult<ShenlunMethodModelManifest> {
  const file = path.join(MODEL_DIR, "manifest.json");
  const res = readValidatedJsonCached<ShenlunMethodModelManifest>(file, (raw) =>
    isManifest(raw)
      ? { ok: true, value: raw }
      : { ok: false, error: "方法模型 manifest.json 结构不合法，请重新构建" },
  );
  if (res.kind === "missing") return { data: null, error: missing(file) };
  if (res.kind === "ok") return { data: res.value, error: null };
  return {
    data: null,
    error: res.error.startsWith("方法模型 ")
      ? res.error
      : `方法模型 manifest.json 读取失败：${res.error}`,
  };
}

export function readShenlunMethodModel(
  paperId: string,
  questionId: string,
): ShenlunMethodModelReadResult<ShenlunMethodModelArtifact> {
  if (!PAPER_ID_PATTERN.test(paperId)) {
    return { data: null, error: `非法卷 id：${paperId}` };
  }
  if (!QUESTION_ID_PATTERN.test(questionId)) {
    return { data: null, error: `非法题号：${questionId}` };
  }
  const file = path.join(MODEL_DIR, paperId, `${questionId}.json`);
  const res = readValidatedJsonCached<ShenlunMethodModelArtifact>(file, (raw) => {
    if (!isRecord(raw)) {
      return { ok: false, error: `方法模型 ${paperId}/${questionId} 结构不合法` };
    }
    if (raw.schemaVersion !== 1) {
      return {
        ok: false,
        error: `方法模型 ${paperId}/${questionId} schemaVersion 不匹配，请重新构建`,
      };
    }
    if (
      typeof raw.builtAt !== "string" ||
      typeof raw.questionHash !== "string" ||
      typeof raw.rubricVersion !== "string"
    ) {
      return { ok: false, error: `方法模型 ${paperId}/${questionId} 构建元数据缺失` };
    }
    const model = parseShenlunMethodModel(raw.model);
    if (!model) {
      return {
        ok: false,
        error: `方法模型 ${paperId}/${questionId} 的 model 结构不合法，请重新构建`,
      };
    }
    return {
      ok: true,
      value: {
        schemaVersion: 1,
        builtAt: raw.builtAt,
        questionHash: raw.questionHash,
        rubricVersion: raw.rubricVersion,
        model,
      },
    };
  });
  if (res.kind === "missing") return { data: null, error: missing(file) };
  if (res.kind === "ok") return { data: res.value, error: null };
  return {
    data: null,
    error: res.error.startsWith("方法模型 ")
      ? res.error
      : `方法模型 ${paperId}/${questionId} 读取失败：${res.error}`,
  };
}

export function readShenlunMethodModelForQuestion(
  questionKey: string,
): ShenlunMethodModelReadResult<ShenlunMethodModelArtifact> {
  const [paperId, questionId] = questionKey.split("/");
  if (paperId === undefined || questionId === undefined) {
    return { data: null, error: `非法 questionKey：${questionKey}` };
  }
  return readShenlunMethodModel(paperId, questionId);
}
