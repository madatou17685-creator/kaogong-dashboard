/**
 * 申论内容契约与页面投影（M18.1）
 *
 * 唯一内容源：packages/tutorial/src/shenlun-bank/source/paper.json
 * 本文件只做纯函数：unknown 校验、ID/引用/证据校验、页面投影、questionHash、计数。
 * 不读文件、不写文件、不碰数据库；IO 在 scripts/build-shenlun.ts。
 */
import { createHash } from "node:crypto";
import { SHENLUN_FANGFA_CHAPTERS } from "./shenlun-fangfa/course.ts";
import type {
  RawBlock,
  RawCalloutBlock,
  RawCtaPanelBlock,
  RawKeyPointBlock,
  RawOutline,
  RawPage,
  RawProseBlock,
  RawRichParagraph,
  RawShenlunMaterialBlock,
  RawShenlunMaterialRef,
  RawShenlunEssayCriterion,
  RawShenlunMaterialSnapshot,
  RawShenlunMethodBridgeBlock,
  RawShenlunPracticeBlock,
  RawShenlunReference,
  RawShenlunReviewBlock,
  RawShenlunReviewGuideBlock,
  RawShenlunRubricPoint,
} from "./raw-types.ts";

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
      if (point.materialEvidence.length === 0) {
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

// ---------------------------------------------------------------------------
// 页面投影
// ---------------------------------------------------------------------------

export const SHENLUN_PAGE_IDS = {
  overview: "c0-p0",
  material: (ordinal: number) => `c1-p${ordinal}`,
  method: (ordinal: number) => `m2-p${ordinal}`,
  practice: (ordinal: number) => `c2-p${ordinal}`,
  reviewGuide: (ordinal: number) => `r2-p${ordinal}`,
  review: "c3-p0",
} as const;

/**
 * 题型 → 方法论页 + 只读块（M19.2）。
 *
 * 这里只存页面 id 与块 id，正文由 resolveMethodBridgeSource 从
 * shenlun-fangfa/course.ts 抽取；不手抄、不编造第二份内容源。
 */
export interface ShenlunMethodBridgeSource {
  methodPageId: string;
  sourceBlockIds: readonly string[];
}

export const SHENLUN_METHOD_BRIDGE_SOURCES: Record<
  ShenlunQuestionType,
  ShenlunMethodBridgeSource
> = {
  归纳概括: {
    methodPageId: "slm-06",
    sourceBlockIds: ["slm-06-prose", "slm-06-rules", "slm-06-flow"],
  },
  综合分析: {
    methodPageId: "slm-07",
    sourceBlockIds: ["slm-07-prose", "slm-07-total", "slm-07-flow"],
  },
  提出对策: {
    methodPageId: "slm-08",
    sourceBlockIds: ["slm-08-prose", "slm-08-table", "slm-08-flow"],
  },
  公文写作: {
    methodPageId: "slm-09",
    sourceBlockIds: ["slm-09-prose", "slm-09-formats", "slm-09-structure"],
  },
  综合写作: {
    methodPageId: "slm-11",
    sourceBlockIds: ["slm-11-first", "slm-11-scores", "slm-11-flow"],
  },
};

const METHOD_BRIDGE_BLOCK_TYPES: ReadonlySet<string> = new Set([
  "prose",
  "key-point",
  "table",
  "flow",
  "compare",
  "callout",
  "tip",
]);

interface ResolvedMethodBridgeSource {
  methodPageId: string;
  methodPageTitle: string;
  blocks: RawBlock[];
}

function findMethodPage(methodPageId: string) {
  return SHENLUN_FANGFA_CHAPTERS.flatMap((chapter) => chapter.pages).find(
    (page) => page.id === methodPageId,
  );
}

function resolveMethodBridgeSource(
  question: ShenlunQuestion,
): ResolvedMethodBridgeSource {
  const source = SHENLUN_METHOD_BRIDGE_SOURCES[question.questionType];
  if (!source) {
    throw new Error(
      `${question.questionId} 的题型 ${question.questionType} 没有方法导入映射`,
    );
  }
  const methodPage = findMethodPage(source.methodPageId);
  if (!methodPage) {
    throw new Error(
      `${question.questionId} 的方法导入映射指向不存在的方法论页：${source.methodPageId}`,
    );
  }

  const blockById = new Map(
    methodPage.blocks.map((block) => [block.id, block]),
  );
  const blocks: RawBlock[] = [];
  for (const blockId of source.sourceBlockIds) {
    const block = blockById.get(blockId);
    if (!block) {
      throw new Error(
        `${question.questionId} 的方法导入引用了 ${source.methodPageId} 中不存在的块：${blockId}`,
      );
    }
    if (!METHOD_BRIDGE_BLOCK_TYPES.has(block.type)) {
      throw new Error(
        `${question.questionId} 的方法导入块 ${blockId} 类型为 ${block.type}，只允许非互动内容块`,
      );
    }
    // 只读投影：避免与方法论页共享可变对象；块 id 保持源 id 以便追溯。
    blocks.push(structuredClone(block));
  }

  return {
    methodPageId: methodPage.id,
    methodPageTitle: methodPage.title,
    blocks,
  };
}

function rich(text: string): RawRichParagraph {
  return [{ text }];
}

function buildOverviewPage(paper: ShenlunPaper): RawPage {
  const materialCount = paper.materials.length;
  const questionCount = paper.questions.length;
  const referenceCount = paper.questions.reduce(
    (sum, question) => sum + question.references.length,
    0,
  );
  const pointCount = paper.questions.reduce(
    (sum, question) => sum + question.rubric.points.length,
    0,
  );

  const prose: RawProseBlock = {
    id: "shenlun-overview-prose",
    type: "prose",
    title: paper.title,
    paragraphs: [
      rich(
        `本教程只包含一套真实试卷：${paper.year} 年${paper.examType}申论 ${paper.paperCategory}，${questionCount} 题 / 100 分。`,
      ),
      rich(
        `来源：${paper.sourceName}；${paper.rightsNote}`,
      ),
      rich(
        "页面结构：试卷导览 → 给定资料 → 逐题作答 → 全卷复盘。参考答案在首次提交后展开；本模块只做人工逐点复盘，不计算正确率、AI 分或预测分。",
      ),
    ],
  };

  const keyPoint: RawKeyPointBlock = {
    id: "shenlun-overview-audit",
    type: "key-point",
    title: "完整性审计",
    points: [
      { content: rich(`材料 ${materialCount} 份 / ${paper.materials.reduce((sum, item) => sum + item.paragraphs.length, 0)} 个自然段`) },
      { content: rich(`题目 ${questionCount} 道 / 参考答案 ${referenceCount} 份（同源组另列）`) },
      { content: rich(`评分点 ${pointCount} 个；缺材料题、缺题干题、缺答案题均为 0`) },
      { content: rich(`页面 ${materialCount + questionCount + 2} = ${materialCount} 材料 + ${questionCount} 作答 + 2 导览/复盘`) },
    ],
  };

  const callout: RawCalloutBlock = {
    id: "shenlun-overview-scope",
    type: "callout",
    variant: "info",
    title: "口径说明",
    content: [
      rich(
        "参考答案为粉笔系同源整理，不冒充官方答案或独立机构共识；页面显示原始答案数与同源归组数。",
      ),
      rich(
        "作答、逐点状态与二稿比较只保存在本机浏览器 kg:shenlun:v1；不写数据库、不请求外网。",
      ),
    ],
  };

  const cta: RawCtaPanelBlock = {
    id: "shenlun-overview-cta",
    type: "cta-panel",
    title: "开始学习",
    content: [rich("先读材料，再作答；首次提交后展开参考答案。")],
    actions: [
      { label: "读给定资料 1", targetPageId: SHENLUN_PAGE_IDS.material(1) },
      { label: "开始第 1 题", targetPageId: SHENLUN_PAGE_IDS.practice(1) },
      { label: "全卷复盘", targetPageId: SHENLUN_PAGE_IDS.review },
    ],
  };

  return {
    id: SHENLUN_PAGE_IDS.overview,
    nodeId: `shenlun-${SHENLUN_PAGE_IDS.overview}`,
    title: "试卷导览",
    subtitle: `${paper.examType} · ${paper.paperCategory} · ${paper.year}`,
    accessLevel: "free",
    accessible: true,
    intro: rich(
      "本页只展示试卷来源、完整性审计与使用说明；材料与题目均由 paper.json 生成。",
    ),
    blocks: [prose, keyPoint, callout, cta],
  };
}

function buildMaterialPage(
  paper: ShenlunPaper,
  material: ShenlunMaterial,
): RawPage {
  const block: RawShenlunMaterialBlock = {
    id: `shenlun-material-${material.materialId}`,
    type: "shenlun-material",
    paperId: paper.paperId,
    materialId: material.materialId,
    ordinal: material.ordinal,
    label: material.label,
    title: material.title,
    sourceLabel: paper.sourceName,
    paragraphs: material.paragraphs,
  };
  return {
    id: SHENLUN_PAGE_IDS.material(material.ordinal),
    nodeId: `shenlun-${SHENLUN_PAGE_IDS.material(material.ordinal)}`,
    title: material.label,
    subtitle: material.title ?? undefined,
    accessLevel: "free",
    accessible: true,
    intro: rich(
      "本页为原文只读材料；段落左侧的 paragraphId 是题目证据锚点，可从小题页跳回。",
    ),
    blocks: [block],
  };
}

function buildMethodBridgePage(
  paper: ShenlunPaper,
  question: ShenlunQuestion,
): RawPage {
  const source = resolveMethodBridgeSource(question);
  const block: RawShenlunMethodBridgeBlock = {
    id: `shenlun-method-bridge-${question.questionId}`,
    type: "shenlun-method-bridge",
    title: `第 ${question.ordinal} 题 · 方法导入`,
    paperId: paper.paperId,
    questionId: question.questionId,
    questionType: question.questionType,
    methodPageId: source.methodPageId,
    methodPageTitle: source.methodPageTitle,
    sourceBlockIds: source.blocks.map((sourceBlock) => sourceBlock.id),
    ctaLabel: `去作答第 ${question.ordinal} 题`,
    practicePageId: SHENLUN_PAGE_IDS.practice(question.ordinal),
  };

  return {
    id: SHENLUN_PAGE_IDS.method(question.ordinal),
    nodeId: `shenlun-${SHENLUN_PAGE_IDS.method(question.ordinal)}`,
    title: `第 ${question.ordinal} 题 · 方法导入`,
    subtitle: `${question.questionType} · 对应方法论 ${source.methodPageId}`,
    accessLevel: "free",
    accessible: true,
    intro: rich(
      "本页先给出本题对应的方法入口；下面几段只读引用方法论，不替代真题答案。读完再去作答页独立书写。",
    ),
    blocks: [block, ...source.blocks],
  };
}

const SHENLUN_ERROR_NOTEBOOK_PAGE_ID = "slm-16";

function buildReviewGuidePage(
  paper: ShenlunPaper,
  question: ShenlunQuestion,
): RawPage {
  const source = resolveMethodBridgeSource(question);
  const errorNotebookPage = findMethodPage(SHENLUN_ERROR_NOTEBOOK_PAGE_ID);
  if (!errorNotebookPage) {
    throw new Error(
      `复盘指引缺少方法论错题库页：${SHENLUN_ERROR_NOTEBOOK_PAGE_ID}`,
    );
  }
  const relatedMethodPageIds = [source.methodPageId, errorNotebookPage.id];
  const relatedMethodTitles: Record<string, string> = {
    [source.methodPageId]: source.methodPageTitle,
    [errorNotebookPage.id]: errorNotebookPage.title,
  };
  const block: RawShenlunReviewGuideBlock = {
    id: `shenlun-review-guide-${question.questionId}`,
    type: "shenlun-review-guide",
    title: `第 ${question.ordinal} 题 · 复盘指引`,
    paperId: paper.paperId,
    questionId: question.questionId,
    questionTitle: question.title,
    practicePageId: SHENLUN_PAGE_IDS.practice(question.ordinal),
    relatedMethodPageIds,
    relatedMethodTitles,
    errorChecklistCta: "去方法论第 16 节记录错因",
    errorNotebookPageId: errorNotebookPage.id,
  };

  return {
    id: SHENLUN_PAGE_IDS.reviewGuide(question.ordinal),
    nodeId: `shenlun-${SHENLUN_PAGE_IDS.reviewGuide(question.ordinal)}`,
    title: `第 ${question.ordinal} 题 · 复盘指引`,
    subtitle: "回方法 · 回本题自评 · 记录错因",
    accessLevel: "free",
    accessible: true,
    intro: rich(
      "本页只指路：先回本题完成逐点自评，再回方法页对照，最后到错题库记录错因；本页不重复评分。",
    ),
    blocks: [block],
  };
}

function buildPracticePage(
  paper: ShenlunPaper,
  question: ShenlunQuestion,
): RawPage {
  const materialById = new Map(
    paper.materials.map((material) => [material.materialId, material]),
  );
  const snapshots: RawShenlunMaterialSnapshot[] = question.materialIds.flatMap(
    (materialId) => {
      const material = materialById.get(materialId);
      if (!material) return [];
      return [
        {
          materialId: material.materialId,
          ordinal: material.ordinal,
          label: material.label,
          title: material.title,
          pageId: SHENLUN_PAGE_IDS.material(material.ordinal),
          paragraphs: material.paragraphs,
        },
      ];
    },
  );
  const block: RawShenlunPracticeBlock = {
    id: `shenlun-practice-${question.questionId}`,
    type: "shenlun-practice",
    paperId: paper.paperId,
    paperTitle: paper.title,
    questionId: question.questionId,
    ordinal: question.ordinal,
    questionType: question.questionType,
    sourceQuestionType: question.sourceQuestionType,
    title: question.title,
    prompt: question.prompt,
    requirements: question.requirements,
    wordLimit: question.wordLimit,
    maxScore: question.maxScore,
    questionHash: computeShenlunQuestionHash(question),
    materials: snapshots,
    materialIndex: paper.materials.map(
      (material): RawShenlunMaterialRef => ({
        materialId: material.materialId,
        ordinal: material.ordinal,
        label: material.label,
        pageId: SHENLUN_PAGE_IDS.material(material.ordinal),
      }),
    ),
    references: question.references,
    rubric: question.rubric,
  };
  return {
    id: SHENLUN_PAGE_IDS.practice(question.ordinal),
    nodeId: `shenlun-${SHENLUN_PAGE_IDS.practice(question.ordinal)}`,
    title: `第 ${question.ordinal} 题`,
    subtitle: question.title,
    accessLevel: "free",
    accessible: true,
    blocks: [block],
  };
}

function buildReviewPage(paper: ShenlunPaper): RawPage {
  const block: RawShenlunReviewBlock = {
    id: `shenlun-review-${paper.paperId}`,
    type: "shenlun-review",
    paperId: paper.paperId,
    paperTitle: paper.title,
    materialCount: paper.materials.length,
    questionCount: paper.questions.length,
    referenceCount: paper.questions.reduce(
      (sum, question) => sum + question.references.length,
      0,
    ),
    referenceGroups: [
      ...new Set(
        paper.questions
          .flatMap((question) => question.references)
          .map((reference) => reference.referenceGroup)
          .filter((group): group is string => typeof group === "string"),
      ),
    ],
    rubricPointCount: paper.questions.reduce(
      (sum, question) => sum + question.rubric.points.length,
      0,
    ),
    questions: paper.questions.map((question) => ({
      questionId: question.questionId,
      ordinal: question.ordinal,
      title: question.title,
      questionHash: computeShenlunQuestionHash(question),
      rubricVersion: question.rubric.rubricVersion,
      reviewMode: question.rubric.reviewMode,
      referenceCount: question.references.length,
      points: question.rubric.points.map((point) => ({
        pointId: point.pointId,
        label: point.label,
      })),
      essayCriteria: question.rubric.essayCriteria.map((criterion) => ({
        criterionId: criterion.criterionId,
        label: criterion.label,
      })),
    })),
  };
  return {
    id: SHENLUN_PAGE_IDS.review,
    nodeId: `shenlun-${SHENLUN_PAGE_IDS.review}`,
    title: "全卷复盘",
    subtitle: "只读元数据；作答与逐点状态从本机 kg:shenlun:v1 读取",
    accessLevel: "free",
    accessible: true,
    intro: rich(
      "本页只聚合每题最新 attempt；逐点状态与二稿对比从本机 kg:shenlun:v1 读取，不计算正确率或预测分。",
    ),
    blocks: [block],
  };
}

function assertUniqueShenlunPageAndBlockIds(pages: RawPage[]): void {
  const pageIds = new Set<string>();
  const blockIds = new Set<string>();
  for (const page of pages) {
    if (pageIds.has(page.id)) {
      throw new Error(`重复页面 id：${page.id}`);
    }
    pageIds.add(page.id);
    for (const block of page.blocks) {
      if (blockIds.has(block.id)) {
        throw new Error(`重复块 id：${block.id}（页面 ${page.id}）`);
      }
      blockIds.add(block.id);
    }
  }
}

/** paper.json → 21 页（M 材料 + Q × 3 方法/作答/复盘指引 + 2 导览/复盘） */
export function buildShenlunPages(paper: ShenlunPaper): RawPage[] {
  const pages = [
    buildOverviewPage(paper),
    ...paper.materials.map((material) => buildMaterialPage(paper, material)),
    ...paper.questions.flatMap((question) => [
      buildMethodBridgePage(paper, question),
      buildPracticePage(paper, question),
      buildReviewGuidePage(paper, question),
    ]),
    buildReviewPage(paper),
  ];
  assertUniqueShenlunPageAndBlockIds(pages);
  return pages;
}

export function buildShenlunOutline(paper: ShenlunPaper): RawOutline {
  const materialPages = paper.materials.map((material) => ({
    id: SHENLUN_PAGE_IDS.material(material.ordinal),
    title: material.label,
  }));
  const questionPages = paper.questions.flatMap((question) => [
    {
      id: SHENLUN_PAGE_IDS.method(question.ordinal),
      title: `第 ${question.ordinal} 题 · 方法导入`,
    },
    {
      id: SHENLUN_PAGE_IDS.practice(question.ordinal),
      title: `第 ${question.ordinal} 题`,
    },
    {
      id: SHENLUN_PAGE_IDS.reviewGuide(question.ordinal),
      title: `第 ${question.ordinal} 题 · 复盘指引`,
    },
  ]);
  const overviewPage = { id: SHENLUN_PAGE_IDS.overview, title: "试卷导览" };
  const reviewPage = { id: SHENLUN_PAGE_IDS.review, title: "全卷复盘" };
  const allPages = [
    overviewPage,
    ...materialPages,
    ...questionPages,
    reviewPage,
  ];

  const chapters = [
    { title: "试卷导览", pages: [overviewPage] },
    { title: "给定资料", pages: materialPages },
    { title: "逐题训练", pages: questionPages },
    { title: "全卷复盘", pages: [reviewPage] },
  ];

  return {
    tutorial: {
      id: 7,
      tutorialKey: "shenlun/jiangsu-a-2025",
      title: paper.title,
      subtitle: `申论 · ${paper.questions.length} 题 / 100 分`,
      description:
        "2025 江苏省考申论 A 卷：材料阅读、文本作答、多参考答案对照与人工逐点复盘。",
      coverUrl: null,
      categoryCode: "shenlun",
      accessMode: "local",
    },
    product: null,
    unlocked: true,
    defaultPageId: SHENLUN_PAGE_IDS.overview,
    toc: chapters.map((chapter, chapterIndex) => ({
      id: `shenlun-c${chapterIndex + 1}`,
      title: chapter.title,
      level: 1,
      children: chapter.pages.map((page) => ({
        id: page.id,
        title: page.title,
        level: 2,
        pageId: page.id,
        accessLevel: "free",
        accessible: true,
      })),
    })),
    pages: allPages.map((page) => ({
      id: page.id,
      nodeId: `shenlun-${page.id}`,
      title: page.title,
      accessLevel: "free",
      accessible: true,
    })),
  };
}

// ---------------------------------------------------------------------------
// 计数
// ---------------------------------------------------------------------------

export interface ShenlunContentCounts {
  materials: number;
  paragraphs: number;
  questions: number;
  references: number;
  reviewedReferences: number;
  rubricPoints: number;
  /** 内容页 = M + Q + 2（导览 + 材料 + 作答 + 全卷复盘）；不含方法导入/复盘指引 */
  pages: number;
  /** 构建总页数 = pages + 2Q（每题方法导入 + 复盘指引） */
  totalPages: number;
  referenceGroups: number;
}

export function computeShenlunContentCounts(
  paper: ShenlunPaper,
): ShenlunContentCounts {
  const references = paper.questions.flatMap((question) => question.references);
  const pages = paper.materials.length + paper.questions.length + 2;
  return {
    materials: paper.materials.length,
    paragraphs: paper.materials.reduce(
      (sum, material) => sum + material.paragraphs.length,
      0,
    ),
    questions: paper.questions.length,
    references: references.length,
    reviewedReferences: references.filter((reference) => reference.reviewed).length,
    rubricPoints: paper.questions.reduce(
      (sum, question) => sum + question.rubric.points.length,
      0,
    ),
    pages,
    totalPages: pages + paper.questions.length * 2,
    referenceGroups: new Set(
      references
        .map((reference) => reference.referenceGroup)
        .filter((group): group is string => typeof group === "string"),
    ).size,
  };
}
