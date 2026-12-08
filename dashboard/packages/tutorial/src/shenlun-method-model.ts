/**
 * 申论小题方法模型（M63）
 *
 * 与题库分离的作者层：按 `questionKey` 引用题干/材料/rubric/参考答案，
 * 不改 `questionHash`，也不复制第二份答案。
 *
 * 模型只描述「怎么教」：审题切块、候选要点、参考归并、双版本结构、
 * 成句检查与复盘锚点。所有 quote/paragraphId/pointId/referenceId 必须命中题库，
 * 构建期校验，失败不静默删除。
 */

import type {
  ShenlunBankPaper,
  ShenlunBankQuestion,
} from "./shenlun-bank.ts";
import { findShenlunQuoteMatches } from "./shenlun-quote.ts";

export const SHENLUN_METHOD_MODEL_SCHEMA_VERSION = 1;
export const SHENLUN_METHOD_MODEL_VERSION = "2026-11-19.1";

export const SHENLUN_METHOD_QUESTION_TYPES = [
  "归纳概括",
  "综合分析",
  "提出对策",
  "公文写作",
] as const;

export type ShenlunMethodQuestionType =
  (typeof SHENLUN_METHOD_QUESTION_TYPES)[number];

export const SHENLUN_AUDIT_ROLES = [
  "verb",
  "noun",
  "scope",
  "requirement",
  "score",
  "word-limit",
] as const;

export type ShenlunAuditRole = (typeof SHENLUN_AUDIT_ROLES)[number];

export const SHENLUN_CANDIDATE_ROLES = [
  "measure",
  "effect",
  "problem",
  "cause",
  "countermeasure",
  "meaning",
  "background",
] as const;

export type ShenlunCandidateRole = (typeof SHENLUN_CANDIDATE_ROLES)[number];

export const SHENLUN_CANDIDATE_TRAPS = [
  "process",
  "background",
  "out-of-scope",
  "duplicate",
] as const;

export type ShenlunCandidateTrap =
  (typeof SHENLUN_CANDIDATE_TRAPS)[number];

export type ShenlunMethodAnswerForm =
  | "one-paragraph"
  | "bullets"
  | "official-doc"
  | "free";

export interface ShenlunMethodChunk {
  /** 题干连续原文；chunks.join("") 必须等于 prompt */
  text: string;
  role: ShenlunAuditRole;
  /** 这个成分对作答的影响；提交审题后显示 */
  note: string;
}

export interface ShenlunMethodAudit {
  chunks: ShenlunMethodChunk[];
  expected: {
    questionType: ShenlunMethodQuestionType;
    /** 作答对象，例如「文化创意与旅游深度融合的成效」 */
    object: string;
    /** 本题允许阅读的材料 id */
    scopeMaterialIds: string[];
    answerForm: ShenlunMethodAnswerForm;
    /** 参考句数区间 */
    sentenceRange: [number, number];
    /** 参考要点数区间 */
    pointCountRange: [number, number];
  };
  /** 常见审题陷阱 */
  traps: string[];
}

export interface ShenlunMethodCandidate {
  candidateId: string;
  materialId: string;
  paragraphId: string;
  /** 材料连续原文；构建期按空白归一化校验 */
  quote: string;
  role: ShenlunCandidateRole;
  /** 命中的采分点；干扰项为 null */
  pointId: string | null;
  trap: ShenlunCandidateTrap | null;
  /** 选项级解释；提交找点后显示 */
  note: string;
}

export interface ShenlunMethodBucket {
  bucketId: string;
  /** 参考概括词；应来自材料或材料近义提炼 */
  label: string;
  labelSource: "material" | "derived";
  /** 为什么这样归并 */
  rationale: string;
  candidateIds: string[];
  /** 材料骨架顺序，从 1 开始 */
  order: number;
  /** 对应采分点；一个点一个桶 */
  pointId: string;
}

export interface ShenlunMethodShape {
  /** single = 题库只有一版参考答案，不伪造小马哥/白鹭第二版 */
  version: "xiaoma" | "bailu" | "single";
  label: string;
  /** 结构说明，例如「五条并列，每条=地区+概括词+做法+成效」 */
  structure: string;
  /** 参考桶顺序；必须引用 buckets 里的 id */
  bucketOrder: string[];
  /** 句式参考 */
  sentencePattern: string;
  /** 参考字数 */
  wordCount: number;
  /** 这套结构的风险 */
  risk: string;
  /** 适合什么情况 */
  bestFor: string;
}

export interface ShenlunFormatCheckItem {
  /** 例如「标题」「称谓」「分条总结」「结束语」 */
  label: string;
  /** 命中任一关键词即视为出现 */
  keywords: string[];
  required: boolean;
  note?: string;
}

export interface ShenlunMethodReferenceAnchor {
  pointId: string;
  referenceId: string;
  /** 参考答案中的连续原句 */
  quote: string;
  note?: string;
}

export interface ShenlunMethodChecks {
  /** 归纳概括通常不写总括句；综合分析必须有 */
  summarySentence: "forbidden" | "required" | "optional";
  leadingWordChars: [number, number];
  maxSentenceChars: number;
  formRequirement: string;
  /** 非得分句/水词提示；命中只提醒，不自动改 */
  waterWords: string[];
  /** 公文格式自检；只对 official-doc 生效，关键词命中只是提醒 */
  formatChecklist?: ShenlunFormatCheckItem[];
}

export interface ShenlunMethodModel {
  schemaVersion: 1;
  methodVersion: string;
  questionKey: string;
  questionType: ShenlunMethodQuestionType;
  audit: ShenlunMethodAudit;
  candidates: ShenlunMethodCandidate[];
  buckets: ShenlunMethodBucket[];
  shapes: ShenlunMethodShape[];
  referenceAnchors: ShenlunMethodReferenceAnchor[];
  checks: ShenlunMethodChecks;
  commonTraps: string[];
  /** 同题型迁移题；必须是合法 questionKey */
  nextQuestions: string[];
}

export interface ShenlunMethodModelContext {
  question: ShenlunBankQuestion;
  paper: Pick<ShenlunBankPaper, "paperId" | "materials">;
}

export interface ShenlunMethodModelValidationResult {
  ok: boolean;
  errors: string[];
  model: ShenlunMethodModel | null;
}

/** 构建产物：模型 + 构建时题库版本，用于判断是否需要重建。 */
export interface ShenlunMethodModelArtifact {
  schemaVersion: 1;
  builtAt: string;
  questionHash: string;
  rubricVersion: string;
  model: ShenlunMethodModel;
}

export interface ShenlunMethodModelManifestEntry {
  questionKey: string;
  paperId: string;
  questionId: string;
  questionType: ShenlunMethodQuestionType;
  methodVersion: string;
  questionHash: string;
  rubricVersion: string;
}

export interface ShenlunMethodModelManifest {
  schemaVersion: 1;
  builtAt: string;
  counts: {
    models: number;
    byQuestionType: Record<string, number>;
  };
  models: ShenlunMethodModelManifestEntry[];
}

const QUESTION_KEY_PATTERN = /^[a-z0-9-]+\/q[1-9]$/u;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isNumberPair(value: unknown): value is [number, number] {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === "number" &&
    typeof value[1] === "number" &&
    Number.isFinite(value[0]) &&
    Number.isFinite(value[1])
  );
}

function isOneOf<T extends string>(
  value: unknown,
  allowed: readonly T[],
): value is T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value);
}

export function parseShenlunMethodModel(
  raw: unknown,
): ShenlunMethodModel | null {
  if (!isRecord(raw)) return null;
  if (raw.schemaVersion !== SHENLUN_METHOD_MODEL_SCHEMA_VERSION) return null;
  if (typeof raw.methodVersion !== "string" || raw.methodVersion.length === 0) {
    return null;
  }
  if (typeof raw.questionKey !== "string") return null;
  if (!isOneOf(raw.questionType, SHENLUN_METHOD_QUESTION_TYPES)) return null;
  if (!isRecord(raw.audit)) return null;
  if (!Array.isArray(raw.audit.chunks)) return null;
  if (!isRecord(raw.audit.expected)) return null;
  if (!isStringArray(raw.audit.traps)) return null;
  if (!Array.isArray(raw.candidates)) return null;
  if (!Array.isArray(raw.buckets)) return null;
  if (!Array.isArray(raw.shapes)) return null;
  if (!Array.isArray(raw.referenceAnchors)) return null;
  if (!isRecord(raw.checks)) return null;
  if (!isStringArray(raw.commonTraps)) return null;
  if (!isStringArray(raw.nextQuestions)) return null;

  const expected = raw.audit.expected;
  if (!isOneOf(expected.questionType, SHENLUN_METHOD_QUESTION_TYPES)) {
    return null;
  }
  if (typeof expected.object !== "string") return null;
  if (!isStringArray(expected.scopeMaterialIds)) return null;
  if (
    !isOneOf(expected.answerForm, [
      "one-paragraph",
      "bullets",
      "official-doc",
      "free",
    ] as const)
  ) {
    return null;
  }
  if (!isNumberPair(expected.sentenceRange)) return null;
  if (!isNumberPair(expected.pointCountRange)) return null;

  const chunks: ShenlunMethodChunk[] = [];
  for (const chunk of raw.audit.chunks) {
    if (!isRecord(chunk)) return null;
    if (typeof chunk.text !== "string") return null;
    if (!isOneOf(chunk.role, SHENLUN_AUDIT_ROLES)) return null;
    if (typeof chunk.note !== "string") return null;
    chunks.push({ text: chunk.text, role: chunk.role, note: chunk.note });
  }

  const candidates: ShenlunMethodCandidate[] = [];
  for (const candidate of raw.candidates) {
    if (!isRecord(candidate)) return null;
    if (typeof candidate.candidateId !== "string") return null;
    if (typeof candidate.materialId !== "string") return null;
    if (typeof candidate.paragraphId !== "string") return null;
    if (typeof candidate.quote !== "string") return null;
    if (!isOneOf(candidate.role, SHENLUN_CANDIDATE_ROLES)) return null;
    const pointId =
      candidate.pointId === null
        ? null
        : typeof candidate.pointId === "string"
          ? candidate.pointId
          : undefined;
    if (pointId === undefined) return null;
    const trap =
      candidate.trap === null || candidate.trap === undefined
        ? null
        : isOneOf(candidate.trap, SHENLUN_CANDIDATE_TRAPS)
          ? candidate.trap
          : undefined;
    if (trap === undefined) return null;
    if (typeof candidate.note !== "string") return null;
    candidates.push({
      candidateId: candidate.candidateId,
      materialId: candidate.materialId,
      paragraphId: candidate.paragraphId,
      quote: candidate.quote,
      role: candidate.role,
      pointId,
      trap,
      note: candidate.note,
    });
  }

  const buckets: ShenlunMethodBucket[] = [];
  for (const bucket of raw.buckets) {
    if (!isRecord(bucket)) return null;
    if (typeof bucket.bucketId !== "string") return null;
    if (typeof bucket.label !== "string") return null;
    if (bucket.labelSource !== "material" && bucket.labelSource !== "derived") {
      return null;
    }
    if (typeof bucket.rationale !== "string") return null;
    if (!isStringArray(bucket.candidateIds)) return null;
    if (typeof bucket.order !== "number" || !Number.isFinite(bucket.order)) {
      return null;
    }
    if (typeof bucket.pointId !== "string") return null;
    buckets.push({
      bucketId: bucket.bucketId,
      label: bucket.label,
      labelSource: bucket.labelSource,
      rationale: bucket.rationale,
      candidateIds: bucket.candidateIds,
      order: bucket.order,
      pointId: bucket.pointId,
    });
  }

  const shapes: ShenlunMethodShape[] = [];
  for (const shape of raw.shapes) {
    if (!isRecord(shape)) return null;
    if (
      shape.version !== "xiaoma" &&
      shape.version !== "bailu" &&
      shape.version !== "single"
    ) {
      return null;
    }
    if (typeof shape.label !== "string") return null;
    if (typeof shape.structure !== "string") return null;
    if (!isStringArray(shape.bucketOrder)) return null;
    if (typeof shape.sentencePattern !== "string") return null;
    if (typeof shape.wordCount !== "number" || !Number.isFinite(shape.wordCount)) {
      return null;
    }
    if (typeof shape.risk !== "string") return null;
    if (typeof shape.bestFor !== "string") return null;
    shapes.push({
      version: shape.version,
      label: shape.label,
      structure: shape.structure,
      bucketOrder: shape.bucketOrder,
      sentencePattern: shape.sentencePattern,
      wordCount: shape.wordCount,
      risk: shape.risk,
      bestFor: shape.bestFor,
    });
  }

  const referenceAnchors: ShenlunMethodReferenceAnchor[] = [];
  for (const anchor of raw.referenceAnchors) {
    if (!isRecord(anchor)) return null;
    if (typeof anchor.pointId !== "string") return null;
    if (typeof anchor.referenceId !== "string") return null;
    if (typeof anchor.quote !== "string") return null;
    if (anchor.note !== undefined && typeof anchor.note !== "string") {
      return null;
    }
    referenceAnchors.push({
      pointId: anchor.pointId,
      referenceId: anchor.referenceId,
      quote: anchor.quote,
      ...(typeof anchor.note === "string" ? { note: anchor.note } : {}),
    });
  }

  const checks = raw.checks;
  if (
    checks.summarySentence !== "forbidden" &&
    checks.summarySentence !== "required" &&
    checks.summarySentence !== "optional"
  ) {
    return null;
  }
  if (!isNumberPair(checks.leadingWordChars)) return null;
  if (
    typeof checks.maxSentenceChars !== "number" ||
    !Number.isFinite(checks.maxSentenceChars)
  ) {
    return null;
  }
  if (typeof checks.formRequirement !== "string") return null;
  if (!isStringArray(checks.waterWords)) return null;

  const formatChecklist: ShenlunFormatCheckItem[] = [];
  if (checks.formatChecklist !== undefined) {
    if (!Array.isArray(checks.formatChecklist)) return null;
    for (const item of checks.formatChecklist) {
      if (!isRecord(item)) return null;
      if (typeof item.label !== "string") return null;
      if (!isStringArray(item.keywords)) return null;
      if (typeof item.required !== "boolean") return null;
      if (item.note !== undefined && typeof item.note !== "string") {
        return null;
      }
      formatChecklist.push({
        label: item.label,
        keywords: item.keywords,
        required: item.required,
        ...(typeof item.note === "string" ? { note: item.note } : {}),
      });
    }
  }

  return {
    schemaVersion: SHENLUN_METHOD_MODEL_SCHEMA_VERSION,
    methodVersion: raw.methodVersion,
    questionKey: raw.questionKey,
    questionType: raw.questionType,
    audit: {
      chunks,
      expected: {
        questionType: expected.questionType,
        object: expected.object,
        scopeMaterialIds: expected.scopeMaterialIds,
        answerForm: expected.answerForm,
        sentenceRange: expected.sentenceRange,
        pointCountRange: expected.pointCountRange,
      },
      traps: raw.audit.traps,
    },
    candidates,
    buckets,
    shapes,
    referenceAnchors,
    checks: {
      summarySentence: checks.summarySentence,
      leadingWordChars: checks.leadingWordChars,
      maxSentenceChars: checks.maxSentenceChars,
      formRequirement: checks.formRequirement,
      waterWords: checks.waterWords,
      ...(formatChecklist.length > 0 ? { formatChecklist } : {}),
    },
    commonTraps: raw.commonTraps,
    nextQuestions: raw.nextQuestions,
  };
}

/**
 * 解析并校验方法模型。
 *
 * 校验分两层：
 *  1. 结构层：字段类型、枚举、范围；
 *  2. 内容层：题干切块、材料 quote、rubric point、参考答案锚点必须命中。
 */
export function validateShenlunMethodModel(
  raw: unknown,
  context: ShenlunMethodModelContext,
): ShenlunMethodModelValidationResult {
  const model = parseShenlunMethodModel(raw);
  if (!model) {
    return {
      ok: false,
      errors: ["方法模型结构非法：字段缺失或类型不正确。"],
      model: null,
    };
  }

  const errors: string[] = [];
  const question = context.question.question;
  const add = (message: string): void => {
    errors.push(message);
  };

  if (model.questionKey !== context.question.questionKey) {
    add(
      `questionKey 不一致：模型 ${model.questionKey}，题库 ${context.question.questionKey}`,
    );
  }
  if (model.questionType !== question.questionType) {
    add(
      `questionType 不一致：模型 ${model.questionType}，题库 ${question.questionType}`,
    );
  }

  // 1. 题干切块
  const joined = model.audit.chunks.map((chunk) => chunk.text).join("");
  if (joined !== question.prompt) {
    add("audit.chunks 拼接后与题干不完全一致。");
  }
  const chunkRoles = new Set(model.audit.chunks.map((chunk) => chunk.role));
  if (!chunkRoles.has("verb")) add("审题切块缺少动词（verb）。");
  if (!chunkRoles.has("noun")) add("审题切块缺少名词/对象（noun）。");

  // 2. 范围
  const materialIds = new Set(question.materialIds);
  for (const materialId of model.audit.expected.scopeMaterialIds) {
    if (!materialIds.has(materialId)) {
      add(`审题范围引用了本题之外的材料：${materialId}`);
    }
  }

  // 3. 材料段落与 quote
  const paragraphText = new Map<string, { materialId: string; text: string }>();
  for (const material of context.paper.materials) {
    for (const paragraph of material.paragraphs) {
      paragraphText.set(paragraph.paragraphId, {
        materialId: material.materialId,
        text: paragraph.text,
      });
    }
  }

  const pointIds = new Set(question.rubric.points.map((point) => point.pointId));
  const referenceIds = new Set(
    question.references.map((reference) => reference.referenceId),
  );
  const candidateIds = new Set<string>();

  for (const candidate of model.candidates) {
    if (candidateIds.has(candidate.candidateId)) {
      add(`candidateId 重复：${candidate.candidateId}`);
    }
    candidateIds.add(candidate.candidateId);

    const paragraph = paragraphText.get(candidate.paragraphId);
    if (!paragraph) {
      add(
        `候选 ${candidate.candidateId} 的 paragraphId 不存在：${candidate.paragraphId}`,
      );
      continue;
    }
    if (paragraph.materialId !== candidate.materialId) {
      add(
        `候选 ${candidate.candidateId} 的 materialId 与段落不一致：${candidate.materialId} / ${paragraph.materialId}`,
      );
    }
    if (findShenlunQuoteMatches(paragraph.text, candidate.quote).length === 0) {
      add(`候选 ${candidate.candidateId} 的 quote 不在段落连续原文中。`);
    }
    if (candidate.pointId !== null && !pointIds.has(candidate.pointId)) {
      add(
        `候选 ${candidate.candidateId} 引用了不存在的 pointId：${candidate.pointId}`,
      );
    }
    if (candidate.pointId === null && candidate.trap === null) {
      add(`候选 ${candidate.candidateId} 既没有 pointId，也没有 trap 标记。`);
    }
    if (candidate.pointId !== null && candidate.trap !== null) {
      add(`候选 ${candidate.candidateId} 同时是采分点和干扰项。`);
    }
  }

  // 4. 归并桶
  const bucketIds = new Set<string>();
  const bucketByPoint = new Map<string, string>();
  for (const bucket of model.buckets) {
    if (bucketIds.has(bucket.bucketId)) {
      add(`bucketId 重复：${bucket.bucketId}`);
    }
    bucketIds.add(bucket.bucketId);
    if (!pointIds.has(bucket.pointId)) {
      add(`桶 ${bucket.bucketId} 引用了不存在的 pointId：${bucket.pointId}`);
    }
    if (bucketByPoint.has(bucket.pointId)) {
      add(`pointId ${bucket.pointId} 对应了多个桶。`);
    }
    bucketByPoint.set(bucket.pointId, bucket.bucketId);
    for (const candidateId of bucket.candidateIds) {
      if (!candidateIds.has(candidateId)) {
        add(`桶 ${bucket.bucketId} 引用了不存在的候选：${candidateId}`);
      }
    }
  }
  for (const pointId of pointIds) {
    if (!bucketByPoint.has(pointId)) {
      add(`采分点 ${pointId} 没有被任何桶覆盖。`);
    }
  }

  // 正向候选必须落在对应点的桶里；干扰项不能进桶。
  const bucketByCandidate = new Map<string, string>();
  for (const bucket of model.buckets) {
    for (const candidateId of bucket.candidateIds) {
      bucketByCandidate.set(candidateId, bucket.bucketId);
    }
  }
  for (const candidate of model.candidates) {
    if (candidate.pointId !== null) {
      const expectedBucket = bucketByPoint.get(candidate.pointId);
      const actualBucket = bucketByCandidate.get(candidate.candidateId);
      if (expectedBucket !== actualBucket) {
        add(
          `候选 ${candidate.candidateId} 应放在桶 ${expectedBucket}，实际为 ${actualBucket ?? "未归并"}。`,
        );
      }
    } else if (bucketByCandidate.has(candidate.candidateId)) {
      add(`干扰项 ${candidate.candidateId} 不应进入归并桶。`);
    }
  }

  // 5. 结构（双版本或单版本）
  for (const shape of model.shapes) {
    for (const bucketId of shape.bucketOrder) {
      if (!bucketIds.has(bucketId)) {
        add(`结构 ${shape.version} 引用了不存在的桶：${bucketId}`);
      }
    }
    if (new Set(shape.bucketOrder).size !== bucketIds.size) {
      add(`结构 ${shape.version} 没有覆盖全部桶。`);
    }
  }
  const singleShapes = model.shapes.filter(
    (shape) => shape.version === "single",
  );
  if (model.shapes.length === 0) {
    add("至少需要一条结构。");
  } else if (singleShapes.length > 0) {
    if (model.shapes.length !== 1) {
      add("单版本结构不能和小马哥/白鹭结构混用。");
    }
    if (question.references.length > 1) {
      add("题库有多版参考答案，单版本结构应改为双版本对照。");
    }
  } else {
    if (!model.shapes.some((shape) => shape.version === "xiaoma")) {
      add("缺少小马哥版结构。");
    }
    if (!model.shapes.some((shape) => shape.version === "bailu")) {
      add("缺少白鹭版结构。");
    }
    if (question.references.length < 2) {
      add("题库只有一版参考答案，不能声明小马哥/白鹭双版本结构。");
    }
  }

  // 5.1 公文格式清单
  if (model.checks.formatChecklist !== undefined) {
    if (model.checks.formatChecklist.length === 0) {
      add("formatChecklist 为空。");
    }
    let requiredCount = 0;
    for (const item of model.checks.formatChecklist) {
      if (item.label.trim().length === 0) add("formatChecklist 有空白 label。");
      if (item.keywords.length === 0) {
        add(`formatChecklist「${item.label}」没有关键词。`);
      }
      if (item.required) requiredCount += 1;
    }
    if (requiredCount === 0) add("formatChecklist 至少需要一个 required 项。");
  }

  // 6. 参考答案锚点
  for (const anchor of model.referenceAnchors) {
    if (!pointIds.has(anchor.pointId)) {
      add(`参考答案锚点引用了不存在的 pointId：${anchor.pointId}`);
    }
    if (!referenceIds.has(anchor.referenceId)) {
      add(`参考答案锚点引用了不存在的 referenceId：${anchor.referenceId}`);
    }
    const reference = question.references.find(
      (entry) => entry.referenceId === anchor.referenceId,
    );
    if (
      reference &&
      findShenlunQuoteMatches(reference.answerText, anchor.quote).length === 0
    ) {
      add(
        `参考答案锚点不在 ${anchor.referenceId} 的连续原文中：${anchor.pointId}`,
      );
    }
  }

  // 7. 迁移题 key
  for (const questionKey of model.nextQuestions) {
    if (!QUESTION_KEY_PATTERN.test(questionKey)) {
      add(`nextQuestions 含非法 questionKey：${questionKey}`);
    }
  }

  return { ok: errors.length === 0, errors, model: errors.length === 0 ? model : null };
}
