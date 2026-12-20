/**
 * 申论材料引用匹配、试卷结构校验与题目规范哈希（纯函数层）
 *
 * 供 `shenlun-bank.ts`、`shenlun-bank-meta.ts`、`shenlun-method-model.ts` 共用。
 */
import { createHash } from "node:crypto";

// ---------------------------------------------------------------------------
// 输入契约
// ---------------------------------------------------------------------------

import {
  SHENLUN_QUESTION_TYPES,
  type ShenlunQuestionType,
} from "./shenlun-question-types.ts";

export {
  SHENLUN_QUESTION_TYPES,
  type ShenlunQuestionType,
} from "./shenlun-question-types.ts";

export const SHENLUN_SOURCE_KINDS = [
  "official",
  "authorized-copy",
  "recollection",
  "user-provided",
] as const;
export type ShenlunSourceKind = (typeof SHENLUN_SOURCE_KINDS)[number];

export const SHENLUN_REFERENCE_SOURCE_KINDS = [
  "official",
  "institution",
  "teacher",
  "user",
  "unknown",
] as const;
export type ShenlunReferenceSourceKind =
  (typeof SHENLUN_REFERENCE_SOURCE_KINDS)[number];

export const SHENLUN_INDEPENDENCE = [
  "independent",
  "same-source",
  "unknown",
] as const;
export type ShenlunIndependence = (typeof SHENLUN_INDEPENDENCE)[number];

export const SHENLUN_REVIEW_MODES = ["coverage", "essay"] as const;
export type ShenlunReviewMode = (typeof SHENLUN_REVIEW_MODES)[number];

export interface ShenlunParagraph {
  paragraphId: string;
  text: string;
}

export interface ShenlunMaterial {
  materialId: string;
  ordinal: number;
  label: string;
  title: string | null;
  paragraphs: ShenlunParagraph[];
}

export interface ShenlunReference {
  referenceId: string;
  organization: string;
  answerText: string;
  sourceName: string;
  sourceUrl: string | null;
  sourceKind: ShenlunReferenceSourceKind;
  independence: ShenlunIndependence;
  referenceGroup: string | null;
  reviewed: true;
  notes: string | null;
}

export interface ShenlunEvidence {
  materialId: string;
  paragraphId: string;
  quote: string;
  occurrence: number | null;
}

export interface ShenlunRubricPoint {
  pointId: string;
  label: string;
  materialEvidence: ShenlunEvidence[];
  referenceIds: string[];
  note: string | null;
}

export interface ShenlunEssayCriterion {
  criterionId: string;
  label: string;
  description: string;
  prompts: string[];
  referenceIds: string[];
}

export interface ShenlunWordLimit {
  min: number | null;
  max: number | null;
  label: string;
}

export interface ShenlunQuestion {
  questionId: string;
  ordinal: number;
  questionType: ShenlunQuestionType;
  sourceQuestionType: string;
  title: string;
  prompt: string;
  requirements: string[];
  wordLimit: ShenlunWordLimit | null;
  maxScore: number | null;
  materialIds: string[];
  references: ShenlunReference[];
  rubric: {
    rubricVersion: string;
    reviewMode: ShenlunReviewMode;
    points: ShenlunRubricPoint[];
    essayCriteria: ShenlunEssayCriterion[];
  };
}

/** 已接入/预留的省级申论卷类型；新增省份先加到这里，再补 authoring 源。 */
export const SHENLUN_PAPER_EXAM_TYPES = [
  "江苏省考",
  "浙江省考",
  "广东省考",
] as const;
export type ShenlunPaperExamType = (typeof SHENLUN_PAPER_EXAM_TYPES)[number];

export const SHENLUN_PAPER_CATEGORIES = ["A类", "省市/县镇"] as const;
export type ShenlunPaperCategory = (typeof SHENLUN_PAPER_CATEGORIES)[number];

export interface ShenlunPaper {
  schemaVersion: 1;
  paperId: string;
  title: string;
  examType: ShenlunPaperExamType;
  paperCategory: ShenlunPaperCategory;
  year: number;
  sourceKind: ShenlunSourceKind;
  sourceName: string;
  sourceUrl: string | null;
  rightsConfirmed: true;
  rightsNote: string;
  materials: ShenlunMaterial[];
  questions: ShenlunQuestion[];
}

export interface ShenlunParseResult {
  ok: boolean;
  paper: ShenlunPaper | null;
  errors: string[];
}

// ---------------------------------------------------------------------------
// 通用校验工具
// ---------------------------------------------------------------------------

const PLACEHOLDER_PATTERN = /(TEST-|TODO|\[待补充\])/u;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function fail(errors: string[], path: string, message: string): void {
  errors.push(`${path}: ${message}`);
}

function readRecord(
  errors: string[],
  value: unknown,
  path: string,
): Record<string, unknown> {
  if (!isRecord(value)) {
    fail(errors, path, "必须是对象");
    return {};
  }
  return value;
}

function readArray(
  errors: string[],
  value: unknown,
  path: string,
): unknown[] {
  if (!Array.isArray(value)) {
    fail(errors, path, "必须是数组");
    return [];
  }
  return value;
}

function readString(
  errors: string[],
  value: unknown,
  path: string,
  options: { allowEmpty?: boolean } = {},
): string {
  if (typeof value !== "string") {
    fail(errors, path, "必须是字符串");
    return "";
  }
  const trimmed = value.trim();
  if (options.allowEmpty !== true && trimmed.length === 0) {
    fail(errors, path, "不能为空");
    return "";
  }
  return trimmed;
}

function readNullableString(
  errors: string[],
  value: unknown,
  path: string,
): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") {
    fail(errors, path, "必须是字符串或 null");
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function readInt(
  errors: string[],
  value: unknown,
  path: string,
  options: { min?: number; max?: number; nullable?: boolean } = {},
): number | null {
  if (value === null || value === undefined) {
    if (options.nullable === true) return null;
    fail(errors, path, "必须是整数");
    return null;
  }
  if (typeof value !== "number" || !Number.isInteger(value)) {
    fail(errors, path, "必须是整数");
    return null;
  }
  if (options.min !== undefined && value < options.min) {
    fail(errors, path, `不能小于 ${options.min}`);
  }
  if (options.max !== undefined && value > options.max) {
    fail(errors, path, `不能大于 ${options.max}`);
  }
  return value;
}

function readEnum<T extends string>(
  errors: string[],
  value: unknown,
  path: string,
  allowed: readonly T[],
): T {
  if (typeof value !== "string" || !(allowed as readonly string[]).includes(value)) {
    fail(errors, path, `必须是 ${allowed.join(" | ")} 之一`);
    return allowed[0] as T;
  }
  return value as T;
}

function readStringArray(
  errors: string[],
  value: unknown,
  path: string,
  options: { allowEmpty?: boolean } = {},
): string[] {
  const array = readArray(errors, value, path);
  const result = array.map((item, index) =>
    readString(errors, item, `${path}[${index}]`, options),
  );
  if (options.allowEmpty !== true && result.length === 0) {
    fail(errors, path, "至少需要 1 项");
  }
  return result;
}

/**
 * 生产内容占位扫描（SLN-11 / 构建门禁）。
 * 只扫正文文本，不扫 id；测试 fixture 的 TEST-* id 不会被误伤。
 */
export function findShenlunPlaceholders(paper: ShenlunPaper): string[] {
  const hits: string[] = [];
  const check = (value: string, path: string): void => {
    if (PLACEHOLDER_PATTERN.test(value)) hits.push(path);
  };

  paper.materials.forEach((material, index) => {
    const path = `materials[${index}]`;
    check(material.label, `${path}.label`);
    if (material.title) check(material.title, `${path}.title`);
    material.paragraphs.forEach((paragraph, paragraphIndex) => {
      check(paragraph.text, `${path}.paragraphs[${paragraphIndex}].text`);
    });
  });

  paper.questions.forEach((question, index) => {
    const path = `questions[${index}]`;
    check(question.title, `${path}.title`);
    check(question.prompt, `${path}.prompt`);
    question.requirements.forEach((requirement, requirementIndex) => {
      check(requirement, `${path}.requirements[${requirementIndex}]`);
    });
    question.references.forEach((reference, referenceIndex) => {
      check(reference.answerText, `${path}.references[${referenceIndex}].answerText`);
    });
    question.rubric.points.forEach((point, pointIndex) => {
      const pointPath = `${path}.rubric.points[${pointIndex}]`;
      check(point.label, `${pointPath}.label`);
      if (point.note) check(point.note, `${pointPath}.note`);
      point.materialEvidence.forEach((evidence, evidenceIndex) => {
        check(
          evidence.quote,
          `${pointPath}.materialEvidence[${evidenceIndex}].quote`,
        );
      });
    });
    question.rubric.essayCriteria.forEach((criterion, criterionIndex) => {
      const criterionPath = `${path}.rubric.essayCriteria[${criterionIndex}]`;
      check(criterion.label, `${criterionPath}.label`);
      check(criterion.description, `${criterionPath}.description`);
      criterion.prompts.forEach((prompt, promptIndex) => {
        check(prompt, `${criterionPath}.prompts[${promptIndex}]`);
      });
    });
  });

  return hits;
}

// ---------------------------------------------------------------------------
// 文本归一化与证据定位
// ---------------------------------------------------------------------------

/** 证据比对口径：去掉全部空白（含 PDF 软换行、全角空格），不做标点改写 */
export function normalizeShenlunText(value: string): string {
  return value.replace(/\s+/gu, "");
}

/** 返回 quote 在段落中的全部 0 基起点；归一化后连续匹配 */
export function findShenlunQuoteMatches(
  paragraphText: string,
  quote: string,
): number[] {
  const haystack = normalizeShenlunText(paragraphText);
  const needle = normalizeShenlunText(quote);
  if (needle.length === 0) return [];
  const matches: number[] = [];
  let cursor = 0;
  while (cursor <= haystack.length - needle.length) {
    const index = haystack.indexOf(needle, cursor);
    if (index < 0) break;
    matches.push(index);
    cursor = index + 1;
  }
  return matches;
}

export interface ShenlunQuoteResolution {
  ok: boolean;
  /** 1 基 occurrence；未填时默认 1 */
  occurrence: number;
  message: string;
}

export function resolveShenlunQuote(
  paragraphText: string,
  quote: string,
  occurrence: number | null,
): ShenlunQuoteResolution {
  const matches = findShenlunQuoteMatches(paragraphText, quote);
  if (matches.length === 0) {
    return { ok: false, occurrence: occurrence ?? 1, message: "quote 不在该段落连续原文中" };
  }
  if (occurrence === null && matches.length > 1) {
    return {
      ok: false,
      occurrence: 1,
      message: `quote 出现 ${matches.length} 次，必须填写 occurrence`,
    };
  }
  const resolved = occurrence ?? 1;
  if (resolved < 1 || resolved > matches.length) {
    return {
      ok: false,
      occurrence: resolved,
      message: `occurrence=${resolved} 超出出现次数 ${matches.length}`,
    };
  }
  return { ok: true, occurrence: resolved, message: "" };
}

// ---------------------------------------------------------------------------
// paper.json 解析
// ---------------------------------------------------------------------------

function parseParagraphs(
  errors: string[],
  value: unknown,
  path: string,
): ShenlunParagraph[] {
  const array = readArray(errors, value, path);
  return array.map((item, index) => {
    const itemPath = `${path}[${index}]`;
    const record = readRecord(errors, item, itemPath);
    const paragraphId = readString(errors, record.paragraphId, `${itemPath}.paragraphId`);
    const text = readString(errors, record.text, `${itemPath}.text`);
    return { paragraphId, text };
  });
}

function parseMaterials(errors: string[], value: unknown): ShenlunMaterial[] {
  const array = readArray(errors, value, "materials");
  return array.map((item, index) => {
    const path = `materials[${index}]`;
    const record = readRecord(errors, item, path);
    return {
      materialId: readString(errors, record.materialId, `${path}.materialId`),
      ordinal: readInt(errors, record.ordinal, `${path}.ordinal`, {
        min: 1,
      }) as number,
      label: readString(errors, record.label, `${path}.label`),
      title: readNullableString(errors, record.title, `${path}.title`),
      paragraphs: parseParagraphs(errors, record.paragraphs, `${path}.paragraphs`),
    };
  });
}

function parseReferences(
  errors: string[],
  value: unknown,
  path: string,
): ShenlunReference[] {
  const array = readArray(errors, value, path);
  return array.map((item, index) => {
    const itemPath = `${path}[${index}]`;
    const record = readRecord(errors, item, itemPath);
    const reviewed = record.reviewed === true;
    if (!reviewed) {
      fail(errors, `${itemPath}.reviewed`, "必须是 true（参考答案需人工校对）");
    }
    const answerText = readString(errors, record.answerText, `${itemPath}.answerText`);
    return {
      referenceId: readString(errors, record.referenceId, `${itemPath}.referenceId`),
      organization: readString(errors, record.organization, `${itemPath}.organization`),
      answerText,
      sourceName: readString(errors, record.sourceName, `${itemPath}.sourceName`),
      sourceUrl: readNullableString(errors, record.sourceUrl, `${itemPath}.sourceUrl`),
      sourceKind: readEnum(
        errors,
        record.sourceKind,
        `${itemPath}.sourceKind`,
        SHENLUN_REFERENCE_SOURCE_KINDS,
      ),
      independence: readEnum(
        errors,
        record.independence,
        `${itemPath}.independence`,
        SHENLUN_INDEPENDENCE,
      ),
      referenceGroup: readNullableString(
        errors,
        record.referenceGroup,
        `${itemPath}.referenceGroup`,
      ),
      reviewed: true,
      notes: readNullableString(errors, record.notes, `${itemPath}.notes`),
    };
  });
}

function parseEvidence(
  errors: string[],
  value: unknown,
  path: string,
): ShenlunEvidence[] {
  const array = readArray(errors, value, path);
  return array.map((item, index) => {
    const itemPath = `${path}[${index}]`;
    const record = readRecord(errors, item, itemPath);
    return {
      materialId: readString(errors, record.materialId, `${itemPath}.materialId`),
      paragraphId: readString(errors, record.paragraphId, `${itemPath}.paragraphId`),
      quote: readString(errors, record.quote, `${itemPath}.quote`),
      occurrence:
        record.occurrence === null || record.occurrence === undefined
          ? null
          : (readInt(errors, record.occurrence, `${itemPath}.occurrence`, {
              min: 1,
            }) as number),
    };
  });
}

function parseRubricPoints(
  errors: string[],
  value: unknown,
  path: string,
): ShenlunRubricPoint[] {
  const array = readArray(errors, value, path);
  return array.map((item, index) => {
    const itemPath = `${path}[${index}]`;
    const record = readRecord(errors, item, itemPath);
    return {
      pointId: readString(errors, record.pointId, `${itemPath}.pointId`),
      label: readString(errors, record.label, `${itemPath}.label`),
      materialEvidence: parseEvidence(
        errors,
        record.materialEvidence,
        `${itemPath}.materialEvidence`,
      ),
      referenceIds: readStringArray(
        errors,
        record.referenceIds,
        `${itemPath}.referenceIds`,
      ),
      note: readNullableString(errors, record.note, `${itemPath}.note`),
    };
  });
}

function parseEssayCriteria(
  errors: string[],
  value: unknown,
  path: string,
): ShenlunEssayCriterion[] {
  if (value === undefined || value === null) return [];
  const array = readArray(errors, value, path);
  return array.map((item, index) => {
    const itemPath = `${path}[${index}]`;
    const record = readRecord(errors, item, itemPath);
    return {
      criterionId: readString(
        errors,
        record.criterionId,
        `${itemPath}.criterionId`,
      ),
      label: readString(errors, record.label, `${itemPath}.label`),
      description: readString(
        errors,
        record.description,
        `${itemPath}.description`,
      ),
      prompts: readStringArray(
        errors,
        record.prompts,
        `${itemPath}.prompts`,
      ),
      referenceIds: readStringArray(
        errors,
        record.referenceIds,
        `${itemPath}.referenceIds`,
      ),
    };
  });
}

function parseWordLimit(
  errors: string[],
  value: unknown,
  path: string,
): ShenlunWordLimit | null {
  if (value === null || value === undefined) return null;
  const record = readRecord(errors, value, path);
  const min = readInt(errors, record.min, `${path}.min`, { min: 0, nullable: true });
  const max = readInt(errors, record.max, `${path}.max`, { min: 0, nullable: true });
  if (min !== null && max !== null && min > max) {
    fail(errors, path, "min 不能大于 max");
  }
  return {
    min,
    max,
    label: readString(errors, record.label, `${path}.label`),
  };
}

function parseQuestions(errors: string[], value: unknown): ShenlunQuestion[] {
  const array = readArray(errors, value, "questions");
  return array.map((item, index) => {
    const path = `questions[${index}]`;
    const record = readRecord(errors, item, path);
    const rubricRecord = readRecord(errors, record.rubric, `${path}.rubric`);
    const reviewMode =
      rubricRecord.reviewMode === undefined
        ? ("coverage" as const)
        : readEnum(
            errors,
            rubricRecord.reviewMode,
            `${path}.rubric.reviewMode`,
            SHENLUN_REVIEW_MODES,
          );
    return {
      questionId: readString(errors, record.questionId, `${path}.questionId`),
      ordinal: readInt(errors, record.ordinal, `${path}.ordinal`, {
        min: 1,
      }) as number,
      questionType: readEnum(
        errors,
        record.questionType,
        `${path}.questionType`,
        SHENLUN_QUESTION_TYPES,
      ),
      sourceQuestionType: readString(
        errors,
        record.sourceQuestionType,
        `${path}.sourceQuestionType`,
      ),
      title: readString(errors, record.title, `${path}.title`),
      prompt: readString(errors, record.prompt, `${path}.prompt`),
      requirements: readStringArray(
        errors,
        record.requirements,
        `${path}.requirements`,
      ),
      wordLimit: parseWordLimit(errors, record.wordLimit, `${path}.wordLimit`),
      maxScore:
        record.maxScore === null || record.maxScore === undefined
          ? null
          : (readInt(errors, record.maxScore, `${path}.maxScore`, {
              min: 1,
            }) as number),
      materialIds: readStringArray(
        errors,
        record.materialIds,
        `${path}.materialIds`,
      ),
      references: parseReferences(errors, record.references, `${path}.references`),
      rubric: {
        rubricVersion: readString(
          errors,
          rubricRecord.rubricVersion,
          `${path}.rubric.rubricVersion`,
        ),
        reviewMode,
        points: parseRubricPoints(
          errors,
          rubricRecord.points,
          `${path}.rubric.points`,
        ),
        essayCriteria:
          reviewMode === "essay"
            ? parseEssayCriteria(
                errors,
                rubricRecord.essayCriteria,
                `${path}.rubric.essayCriteria`,
              )
            : [],
      },
    };
  });
}

/** 解析 paper.json；所有错误带具体路径，收集后一次返回 */
export function parseShenlunPaper(raw: unknown): ShenlunParseResult {
  const errors: string[] = [];
  if (!isRecord(raw)) {
    return { ok: false, paper: null, errors: ["paper: 必须是对象"] };
  }

  if (raw.schemaVersion !== 1) {
    fail(errors, "schemaVersion", "必须是 1");
  }
  const paperId = readString(errors, raw.paperId, "paperId");
  if (!/^[a-z0-9-]+$/u.test(paperId)) {
    fail(errors, "paperId", "必须是稳定的小写 ASCII（a-z / 0-9 / -）");
  }
  const title = readString(errors, raw.title, "title");
  const examType = readEnum(
    errors,
    raw.examType,
    "examType",
    SHENLUN_PAPER_EXAM_TYPES,
  );
  const paperCategory = readEnum(
    errors,
    raw.paperCategory,
    "paperCategory",
    SHENLUN_PAPER_CATEGORIES,
  );
  const year = readInt(errors, raw.year, "year", {
    min: 2000,
    max: 2100,
  }) as number;
  const sourceKind = readEnum(errors, raw.sourceKind, "sourceKind", SHENLUN_SOURCE_KINDS);
  const sourceName = readString(errors, raw.sourceName, "sourceName");
  const sourceUrl = readNullableString(errors, raw.sourceUrl, "sourceUrl");
  const rightsConfirmed = raw.rightsConfirmed === true;
  if (!rightsConfirmed) {
    fail(errors, "rightsConfirmed", "必须是 true");
  }
  const rightsNote = readString(errors, raw.rightsNote, "rightsNote");
  const materials = parseMaterials(errors, raw.materials);
  const questions = parseQuestions(errors, raw.questions);

  const paper: ShenlunPaper = {
    schemaVersion: 1,
    paperId,
    title,
    examType,
    paperCategory,
    year,
    sourceKind,
    sourceName,
    sourceUrl,
    rightsConfirmed: true,
    rightsNote,
    materials,
    questions,
  };

  errors.push(...validateShenlunPaper(paper));

  return {
    ok: errors.length === 0,
    paper: errors.length === 0 ? paper : null,
    errors,
  };
}

// ---------------------------------------------------------------------------
// 跨引用与证据校验
// ---------------------------------------------------------------------------

function validateShenlunPaper(paper: ShenlunPaper): string[] {
  const errors: string[] = [];
  const materialById = new Map<string, ShenlunMaterial>();
  const paragraphById = new Map<string, { material: ShenlunMaterial; text: string }>();
  const questionById = new Map<string, ShenlunQuestion>();
  const referenceIds = new Set<string>();
  const pointIds = new Set<string>();

  paper.materials.forEach((material, index) => {
    const path = `materials[${index}]`;
    if (material.ordinal !== index + 1) {
      fail(errors, `${path}.ordinal`, `应为 ${index + 1}（材料序号连续）`);
    }
    if (materialById.has(material.materialId)) {
      fail(errors, `${path}.materialId`, `重复：${material.materialId}`);
    }
    materialById.set(material.materialId, material);
    if (material.paragraphs.length === 0) {
      fail(errors, `${path}.paragraphs`, "至少需要 1 段");
    }
    material.paragraphs.forEach((paragraph, paragraphIndex) => {
      const paragraphPath = `${path}.paragraphs[${paragraphIndex}]`;
      if (paragraphById.has(paragraph.paragraphId)) {
        fail(errors, `${paragraphPath}.paragraphId`, `重复：${paragraph.paragraphId}`);
      }
      if (paragraph.text.trim().length === 0) {
        fail(errors, `${paragraphPath}.text`, "不能为空");
      }
      paragraphById.set(paragraph.paragraphId, {
        material,
        text: paragraph.text,
      });
    });
  });

  paper.questions.forEach((question, index) => {
    const path = `questions[${index}]`;
    if (question.ordinal !== index + 1) {
      fail(errors, `${path}.ordinal`, `应为 ${index + 1}（题目序号连续）`);
    }
    if (questionById.has(question.questionId)) {
      fail(errors, `${path}.questionId`, `重复：${question.questionId}`);
    }
    questionById.set(question.questionId, question);

    for (const materialId of question.materialIds) {
      if (!materialById.has(materialId)) {
        fail(errors, `${path}.materialIds`, `无法解析材料：${materialId}`);
      }
    }

    // 江苏 A 保持「每题至少 2 份参考答案」；浙江 A 真实资料多为 1 份粉笔答案，
    // 不复制、不伪造第二份，按省放宽为 1 份。历史江苏断言不削弱。
    const minimumReferences = paper.examType === "浙江省考" ? 1 : 2;
    if (question.references.length < minimumReferences) {
      fail(
        errors,
        `${path}.references`,
        `每题至少需要 ${minimumReferences} 份参考答案`,
      );
    }
    const localReferenceIds = new Set<string>();
    question.references.forEach((reference, referenceIndex) => {
      const referencePath = `${path}.references[${referenceIndex}]`;
      if (localReferenceIds.has(reference.referenceId)) {
        fail(errors, `${referencePath}.referenceId`, `题内重复：${reference.referenceId}`);
      }
      if (referenceIds.has(reference.referenceId)) {
        fail(errors, `${referencePath}.referenceId`, `全卷重复：${reference.referenceId}`);
      }
      localReferenceIds.add(reference.referenceId);
      referenceIds.add(reference.referenceId);
      if (reference.independence === "same-source" && reference.referenceGroup === null) {
        fail(
          errors,
          `${referencePath}.referenceGroup`,
          "independence=same-source 时必须填写 referenceGroup",
        );
      }
      if (reference.independence === "independent" && reference.referenceGroup !== null) {
        fail(
          errors,
          `${referencePath}.referenceGroup`,
          "independence=independent 时不应归入同源组",
        );
      }
    });

    if (question.rubric.points.length === 0) {
      fail(errors, `${path}.rubric.points`, "至少需要 1 个评分点");
    }
    if (
      question.rubric.reviewMode === "essay" &&
      question.rubric.essayCriteria.length === 0
    ) {
      fail(
        errors,
        `${path}.rubric.essayCriteria`,
        "reviewMode=essay 时至少需要 1 个篇章维度",
      );
    }
    question.rubric.essayCriteria.forEach((criterion, criterionIndex) => {
      const criterionPath = `${path}.rubric.essayCriteria[${criterionIndex}]`;
      if (pointIds.has(criterion.criterionId)) {
        fail(
          errors,
          `${criterionPath}.criterionId`,
          `全卷重复：${criterion.criterionId}`,
        );
      }
      pointIds.add(criterion.criterionId);
      for (const referenceId of criterion.referenceIds) {
        if (!localReferenceIds.has(referenceId)) {
          fail(
            errors,
            `${criterionPath}.referenceIds`,
            `不属于本题的答案：${referenceId}`,
          );
        }
      }
    });
    question.rubric.points.forEach((point, pointIndex) => {
      const pointPath = `${path}.rubric.points[${pointIndex}]`;
      if (pointIds.has(point.pointId)) {
        fail(errors, `${pointPath}.pointId`, `全卷重复：${point.pointId}`);
      }
      pointIds.add(point.pointId);
      if (point.materialEvidence.length === 0 && !point.label.startsWith("格式")) {
        fail(errors, `${pointPath}.materialEvidence`, "至少需要 1 条材料证据");
      }
      for (const [evidenceIndex, evidence] of point.materialEvidence.entries()) {
        const evidencePath = `${pointPath}.materialEvidence[${evidenceIndex}]`;
        const material = materialById.get(evidence.materialId);
        if (!material) {
          fail(errors, `${evidencePath}.materialId`, `无法解析材料：${evidence.materialId}`);
          continue;
        }
        const paragraph = paragraphById.get(evidence.paragraphId);
        if (!paragraph) {
          fail(errors, `${evidencePath}.paragraphId`, `无法解析段落：${evidence.paragraphId}`);
          continue;
        }
        if (paragraph.material.materialId !== evidence.materialId) {
          fail(
            errors,
            `${evidencePath}.paragraphId`,
            `段落 ${evidence.paragraphId} 不属于 ${evidence.materialId}`,
          );
          continue;
        }
        const resolution = resolveShenlunQuote(
          paragraph.text,
          evidence.quote,
          evidence.occurrence,
        );
        if (!resolution.ok) {
          fail(errors, `${evidencePath}.quote`, resolution.message);
        }
      }
      if (point.referenceIds.length === 0) {
        fail(errors, `${pointPath}.referenceIds`, "至少需要 1 个参考答案映射");
      }
      for (const referenceId of point.referenceIds) {
        if (!localReferenceIds.has(referenceId)) {
          fail(errors, `${pointPath}.referenceIds`, `不属于本题的答案：${referenceId}`);
        }
      }
    });
  });

  return errors;
}

// ---------------------------------------------------------------------------
// questionHash
// ---------------------------------------------------------------------------

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((item) => canonicalize(item));
  if (isRecord(value)) {
    const result: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort()) {
      result[key] = canonicalize(value[key]);
    }
    return result;
  }
  return value;
}

/** 题干、要求、材料引用、答案与 rubric 的规范序列化哈希 */
export function computeShenlunQuestionHash(question: ShenlunQuestion): string {
  const canonical = canonicalize({
    questionId: question.questionId,
    ordinal: question.ordinal,
    questionType: question.questionType,
    sourceQuestionType: question.sourceQuestionType,
    title: question.title,
    prompt: question.prompt,
    requirements: question.requirements,
    wordLimit: question.wordLimit,
    maxScore: question.maxScore,
    materialIds: question.materialIds,
    references: question.references,
    rubric: question.rubric,
  });
  return createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
}
