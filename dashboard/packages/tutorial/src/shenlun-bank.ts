/**
 * 申论题库契约（M22.1）
 *
 * 纯函数层：类型、unknown 解析、跨文件校验、manifest 投影。
 * 不 import `node:fs`、不读文件；IO 在 `scripts/build-shenlun-bank.ts`。
 *
 * 关键约束：
 *  - 单题沿用 `ShenlunQuestion`，不另发明题目类型；
 *  - `questionHash` 直接调 `computeShenlunQuestionHash`，不另写哈希；
 *  - 校验复用 `parseShenlunPaper`（把单题包成一张合成卷），
 *    因此题干/引用/证据/占位规则与 21 页真题卷完全同源；
 *  - 2025 卷作者态必须与 `shenlun-bank/source/paper.json` 解析结果逐题等价，
 *    由构建器做往返保真断言（questionHash 相等）。
 */
import {
  SHENLUN_QUESTION_TYPES,
  computeShenlunQuestionHash,
  findShenlunPlaceholders,
  parseShenlunPaper,
  resolveShenlunQuote,
  type ShenlunMaterial,
  type ShenlunPaperExamType,
  type ShenlunQuestion,
  type ShenlunQuestionType,
} from "./shenlun-build.ts";

export const SHENLUN_BANK_SCHEMA_VERSION = 1 as const;

/** 题库已接入/预留的省份；新增省份必须先在这里登记 meta。 */
export const SHENLUN_BANK_PROVINCES = ["jiangsu-a", "zhejiang-a"] as const;
export type ShenlunBankProvince = (typeof SHENLUN_BANK_PROVINCES)[number];

export const SHENLUN_BANK_PROVINCE_META = {
  "jiangsu-a": {
    examType: "江苏省考",
    paperCategory: "A类",
    label: "江苏 A",
    shortLabel: "江苏",
    /** 江苏 A 固定 4 题；缺题只标注，不补造 */
    expectedQuestionIds: ["q1", "q2", "q3", "q4"],
    defaultPaperId: "jiangsu-a-2026",
  },
  "zhejiang-a": {
    examType: "浙江省考",
    paperCategory: "A类",
    label: "浙江 A",
    shortLabel: "浙江",
    /** 浙江 A 固定 3 题；缺题只标注，不补造 */
    expectedQuestionIds: ["q1", "q2", "q3"],
    defaultPaperId: "zhejiang-a-2026",
  },
} as const satisfies Record<
  ShenlunBankProvince,
  {
    examType: ShenlunPaperExamType;
    paperCategory: "A类";
    label: string;
    shortLabel: string;
    expectedQuestionIds: readonly string[];
    defaultPaperId: string;
  }
>;

export type ShenlunBankExamType =
  (typeof SHENLUN_BANK_PROVINCE_META)[ShenlunBankProvince]["examType"];

/** 该省完整卷应有的题号；`complete` 与 `missingQuestionIds` 都按它判定 */
export function expectedQuestionIds(
  province: ShenlunBankProvince,
): readonly string[] {
  return SHENLUN_BANK_PROVINCE_META[province].expectedQuestionIds;
}

export const SHENLUN_BANK_ANSWER_ORIGINS = [
  "fenbi",
  "public-analysis",
] as const;
export type ShenlunBankAnswerOrigin =
  (typeof SHENLUN_BANK_ANSWER_ORIGINS)[number];

/** 兼容导出：江苏 A 的卷类型（历史 import 不变） */
export const SHENLUN_BANK_EXAM_TYPE: ShenlunBankExamType =
  SHENLUN_BANK_PROVINCE_META["jiangsu-a"].examType;
export const SHENLUN_BANK_PAPER_CATEGORY = "A类" as const;

// ---------------------------------------------------------------------------
// 类型
// ---------------------------------------------------------------------------

export interface ShenlunBankSource {
  /** 来源册，如 "01_归纳概括题" */
  volume: string;
  /** 该题在文档中的原始题号，如 "第三题" */
  sourceQuestionLabel: string;
  /** 答案来源：粉笔官方解析 / 网络公开解析 */
  answerOrigin: ShenlunBankAnswerOrigin;
  /** 2026 年题必须写明「网络公开解析，非粉笔官方」 */
  answerOriginNote: string | null;
}

/**
 * 题库单题 = 现有 ShenlunQuestion（原样复用，保证 computeShenlunQuestionHash 可直接算）
 *            + 卷级归属 + 来源声明 + 单题材料快照
 */
export interface ShenlunBankQuestion {
  schemaVersion: 1;
  paperId: string;
  year: number;
  /** 所属省份；题目源可省略，构建时从卷派生 */
  province: ShenlunBankProvince;
  examType: ShenlunBankExamType;
  paperCategory: typeof SHENLUN_BANK_PAPER_CATEGORY;
  /** 恒等于 `${paperId}/${question.questionId}`，构建器强制校验 */
  questionKey: string;
  /** 与 paper.json 完全同构；ordinal 即卷内题序 */
  question: ShenlunQuestion;
  /** 按 question.materialIds 从卷级材料池展开的自包含快照，供单题加载 */
  materials: ShenlunMaterial[];
  /** 参考答案之后的结构点评 / 两版差异 / 来源说明，只做展示，不进 answerText */
  answerNote: string | null;
  source: ShenlunBankSource;
  rightsNote: string;
}

export interface ShenlunBankPaper {
  paperId: string;
  year: number;
  title: string;
  province: ShenlunBankProvince;
  /** 卷级材料池，materialId = "m1".."mN" */
  materials: ShenlunMaterial[];
  /** 按题序排列的 questionKey */
  questionKeys: string[];
  /** 该省 expectedQuestionIds 齐全才算完整卷 */
  complete: boolean;
  /** 缺哪些题，如 ["q1"] */
  missingQuestionIds: string[];
}

// ---------------------------------------------------------------------------
// 作者态输入
// ---------------------------------------------------------------------------

export interface ShenlunBankPaperSource {
  schemaVersion: 1;
  paperId: string;
  year: number;
  title: string;
  province: ShenlunBankProvince;
  /** 卷级材料池（唯一材料来源，单题不重复存） */
  materials: ShenlunMaterial[];
  /** 本卷实际收录的题号，按题序；上限 q1..q9，完整度按省判定 */
  questionIds: string[];
  rightsNote: string;
}

export interface ShenlunBankQuestionSource {
  schemaVersion: 1;
  paperId: string;
  year: number;
  questionKey: string;
  /** 可选：若填写，必须与所属卷 province 一致 */
  province: ShenlunBankProvince | null;
  /** 原始 JSON，由 buildShenlunBankQuestion 校验后才成为 ShenlunQuestion */
  question: unknown;
  answerNote: string | null;
  source: ShenlunBankSource;
  rightsNote: string;
}

export interface ShenlunBankPaperParseResult {
  ok: boolean;
  paper: ShenlunBankPaperSource | null;
  errors: string[];
}

export interface ShenlunBankQuestionParseResult {
  ok: boolean;
  source: ShenlunBankQuestionSource | null;
  errors: string[];
}

export interface ShenlunBankQuestionBuildResult {
  ok: boolean;
  entry: ShenlunBankQuestion | null;
  errors: string[];
  /** 材料证据总数 / 命中数；未命中会直接判失败，不静默删除 */
  evidenceTotal: number;
  evidenceHits: number;
}

// ---------------------------------------------------------------------------
// unknown 读取工具（与 shenlun-build.ts 的校验口径一致）
// ---------------------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function fail(errors: string[], path: string, message: string): void {
  errors.push(`${path}: ${message}`);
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
  options: { min?: number; max?: number } = {},
): number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    fail(errors, path, "必须是整数");
    return 0;
  }
  if (options.min !== undefined && value < options.min) {
    fail(errors, path, `不能小于 ${options.min}`);
  }
  if (options.max !== undefined && value > options.max) {
    fail(errors, path, `不能大于 ${options.max}`);
  }
  return value;
}

function readStringArray(
  errors: string[],
  value: unknown,
  path: string,
): string[] {
  if (!Array.isArray(value)) {
    fail(errors, path, "必须是数组");
    return [];
  }
  return value.map((item, index) =>
    readString(errors, item, `${path}[${index}]`),
  );
}

function readEnum<T extends string>(
  errors: string[],
  value: unknown,
  path: string,
  allowed: readonly T[],
): T {
  if (typeof value !== "string" || !allowed.includes(value as T)) {
    fail(errors, path, `必须是 ${allowed.join(" / ")} 之一`);
    return allowed[0] as T;
  }
  return value as T;
}

function prefixErrors(errors: readonly string[], prefix: string): string[] {
  return errors.map((error) => `${prefix}${error}`);
}

// ---------------------------------------------------------------------------
// 解析：卷
// ---------------------------------------------------------------------------

/** 卷级材料池用 parseShenlunPaper 校验：把材料包成一张零题合成卷 */
export function parseShenlunBankPaperSource(
  raw: unknown,
): ShenlunBankPaperParseResult {
  const errors: string[] = [];
  if (!isRecord(raw)) {
    fail(errors, "paper", "必须是对象");
    return { ok: false, paper: null, errors };
  }

  const schemaVersion = readInt(errors, raw.schemaVersion, "schemaVersion", {
    min: 1,
  });
  if (schemaVersion !== SHENLUN_BANK_SCHEMA_VERSION) {
    fail(errors, "schemaVersion", `只支持 ${SHENLUN_BANK_SCHEMA_VERSION}`);
  }
  const paperId = readString(errors, raw.paperId, "paperId");
  const year = readInt(errors, raw.year, "year", { min: 2000, max: 2100 });
  const title = readString(errors, raw.title, "title");
  const rightsNote = readString(errors, raw.rightsNote, "rightsNote");
  const province = readEnum(
    errors,
    raw.province,
    "province",
    SHENLUN_BANK_PROVINCES,
  );
  const provinceMeta = SHENLUN_BANK_PROVINCE_META[province];
  const questionIds = readStringArray(errors, raw.questionIds, "questionIds");

  const seenQuestionIds = new Set<string>();
  for (const [index, questionId] of questionIds.entries()) {
    if (!/^q[1-9]$/u.test(questionId)) {
      fail(errors, `questionIds[${index}]`, `非法题号：${questionId}`);
    }
    if (seenQuestionIds.has(questionId)) {
      fail(errors, `questionIds[${index}]`, `重复题号：${questionId}`);
    }
    seenQuestionIds.add(questionId);
  }

  // 材料校验：借用 paper.json 的同一套段落/证据规则。
  // 部分卷（2019/2018/2020）只收录资料 3/5/2-3，原序号不连续；
  // 合成卷里临时按 1..N 排序通过连续性质检，落库仍保留原 ordinal。
  const rawMaterials = Array.isArray(raw.materials) ? raw.materials : [];
  const originalOrdinals = rawMaterials.map((item, index) =>
    isRecord(item) && typeof item.ordinal === "number" ? item.ordinal : index + 1,
  );
  const validationMaterials = rawMaterials.map((item, index) =>
    isRecord(item) ? { ...item, ordinal: index + 1 } : item,
  );
  const synthetic = {
    schemaVersion: 1,
    paperId,
    title,
    examType: provinceMeta.examType,
    paperCategory: provinceMeta.paperCategory,
    year,
    sourceKind: "recollection",
    sourceName: "题库构建器（本地）",
    sourceUrl: null,
    rightsConfirmed: true,
    rightsNote,
    materials: validationMaterials,
    questions: [],
  };
  const parsed = parseShenlunPaper(synthetic);
  if (!parsed.ok || parsed.paper === null) {
    errors.push(...prefixErrors(parsed.errors, "paper."));
  }

  if (errors.length > 0 || parsed.paper === null) {
    return { ok: false, paper: null, errors };
  }

  return {
    ok: true,
    paper: {
      schemaVersion: SHENLUN_BANK_SCHEMA_VERSION,
      paperId,
      year,
      title,
      province,
      materials: parsed.paper.materials.map((material, index) => ({
        ...material,
        ordinal: originalOrdinals[index] ?? index + 1,
      })),
      questionIds,
      rightsNote,
    },
    errors: [],
  };
}

// ---------------------------------------------------------------------------
// 解析：单题
// ---------------------------------------------------------------------------

export function parseShenlunBankQuestionSource(
  raw: unknown,
): ShenlunBankQuestionParseResult {
  const errors: string[] = [];
  if (!isRecord(raw)) {
    fail(errors, "question", "必须是对象");
    return { ok: false, source: null, errors };
  }

  const schemaVersion = readInt(errors, raw.schemaVersion, "schemaVersion", {
    min: 1,
  });
  if (schemaVersion !== SHENLUN_BANK_SCHEMA_VERSION) {
    fail(errors, "schemaVersion", `只支持 ${SHENLUN_BANK_SCHEMA_VERSION}`);
  }
  const paperId = readString(errors, raw.paperId, "paperId");
  const year = readInt(errors, raw.year, "year", { min: 2000, max: 2100 });
  const questionKey = readString(errors, raw.questionKey, "questionKey");
  const province =
    raw.province === undefined || raw.province === null
      ? null
      : readEnum(errors, raw.province, "province", SHENLUN_BANK_PROVINCES);

  const questionRecord = isRecord(raw.question) ? raw.question : null;
  if (questionRecord === null) {
    fail(errors, "question", "必须是对象");
  } else {
    const questionId = readString(
      errors,
      questionRecord.questionId,
      "question.questionId",
    );
    if (questionKey !== `${paperId}/${questionId}`) {
      fail(
        errors,
        "questionKey",
        `应等于 ${paperId}/${questionId}（实际 ${questionKey}）`,
      );
    }
    const ordinal = readInt(errors, questionRecord.ordinal, "question.ordinal", {
      min: 1,
      max: 9,
    });
    if (questionId !== `q${ordinal}`) {
      fail(
        errors,
        "question.questionId",
        `应与 ordinal 对应为 q${ordinal}（实际 ${questionId}）`,
      );
    }
  }

  const answerNote = readNullableString(errors, raw.answerNote, "answerNote");
  const rightsNote = readString(errors, raw.rightsNote, "rightsNote");

  const sourceRecord = isRecord(raw.source) ? raw.source : null;
  let source: ShenlunBankSource | null = null;
  if (sourceRecord === null) {
    fail(errors, "source", "必须是对象");
  } else {
    const volume = readString(errors, sourceRecord.volume, "source.volume");
    const sourceQuestionLabel = readString(
      errors,
      sourceRecord.sourceQuestionLabel,
      "source.sourceQuestionLabel",
    );
    const answerOrigin = readEnum(
      errors,
      sourceRecord.answerOrigin,
      "source.answerOrigin",
      SHENLUN_BANK_ANSWER_ORIGINS,
    );
    const answerOriginNote = readNullableString(
      errors,
      sourceRecord.answerOriginNote,
      "source.answerOriginNote",
    );
    if (answerOrigin === "public-analysis" && answerOriginNote === null) {
      fail(
        errors,
        "source.answerOriginNote",
        "public-analysis 必须写明「网络公开解析，非粉笔官方」",
      );
    }
    source = {
      volume,
      sourceQuestionLabel,
      answerOrigin,
      answerOriginNote,
    };
  }

  if (errors.length > 0 || source === null) {
    return { ok: false, source: null, errors };
  }

  return {
    ok: true,
    source: {
      schemaVersion: SHENLUN_BANK_SCHEMA_VERSION,
      paperId,
      year,
      questionKey,
      province,
      question: raw.question,
      answerNote,
      source,
      rightsNote,
    },
    errors: [],
  };
}

// ---------------------------------------------------------------------------
// 构建：单题（校验 + 材料展开 + 证据计数）
// ---------------------------------------------------------------------------

function collectEvidenceStats(
  question: ShenlunQuestion,
  materials: readonly ShenlunMaterial[],
  errors: string[],
  prefix: string,
): { total: number; hits: number } {
  const materialById = new Map(materials.map((m) => [m.materialId, m]));
  let total = 0;
  let hits = 0;
  question.rubric.points.forEach((point, pointIndex) => {
    point.materialEvidence.forEach((evidence, evidenceIndex) => {
      total += 1;
      const path = `${prefix}.rubric.points[${pointIndex}].materialEvidence[${evidenceIndex}]`;
      const material = materialById.get(evidence.materialId);
      if (!material) {
        fail(errors, `${path}.materialId`, `无法解析材料：${evidence.materialId}`);
        return;
      }
      const paragraph = material.paragraphs.find(
        (item) => item.paragraphId === evidence.paragraphId,
      );
      if (!paragraph) {
        fail(
          errors,
          `${path}.paragraphId`,
          `无法解析段落：${evidence.paragraphId}`,
        );
        return;
      }
      const resolution = resolveShenlunQuote(
        paragraph.text,
        evidence.quote,
        evidence.occurrence,
      );
      if (!resolution.ok) {
        fail(errors, `${path}.quote`, resolution.message);
        return;
      }
      hits += 1;
    });
  });
  return { total, hits };
}

export function buildShenlunBankQuestion(
  source: ShenlunBankQuestionSource,
  paper: ShenlunBankPaperSource,
): ShenlunBankQuestionBuildResult {
  const errors: string[] = [];
  const prefix = `${source.questionKey}.`;

  if (source.paperId !== paper.paperId) {
    fail(errors, `${prefix}paperId`, `与卷 ${paper.paperId} 不一致`);
  }
  if (source.year !== paper.year) {
    fail(errors, `${prefix}year`, `与卷年份 ${paper.year} 不一致`);
  }
  if (source.province !== null && source.province !== paper.province) {
    fail(
      errors,
      `${prefix}province`,
      `与卷 ${paper.paperId} 的 ${paper.province} 不一致`,
    );
  }
  if (!isRecord(source.question)) {
    fail(errors, `${prefix}question`, "必须是对象");
    return { ok: false, entry: null, errors, evidenceTotal: 0, evidenceHits: 0 };
  }

  const rawQuestion = source.question;
  const questionId = readString(
    errors,
    rawQuestion.questionId,
    `${prefix}question.questionId`,
  );
  const ordinal = readInt(
    errors,
    rawQuestion.ordinal,
    `${prefix}question.ordinal`,
    { min: 1, max: 9 },
  );
  if (source.questionKey !== `${paper.paperId}/${questionId}`) {
    fail(
      errors,
      `${prefix}questionKey`,
      `应等于 ${paper.paperId}/${questionId}`,
    );
  }
  if (!paper.questionIds.includes(questionId)) {
    fail(errors, `${prefix}questionId`, `卷未收录 ${questionId}`);
  }

  const materialIds = readStringArray(
    errors,
    rawQuestion.materialIds,
    `${prefix}question.materialIds`,
  );
  const materialById = new Map(
    paper.materials.map((material) => [material.materialId, material]),
  );
  const expandedMaterials: ShenlunMaterial[] = [];
  const seenMaterialIds = new Set<string>();
  for (const [index, materialId] of materialIds.entries()) {
    if (seenMaterialIds.has(materialId)) {
      fail(
        errors,
        `${prefix}question.materialIds[${index}]`,
        `重复材料：${materialId}`,
      );
      continue;
    }
    seenMaterialIds.add(materialId);
    const material = materialById.get(materialId);
    if (!material) {
      fail(
        errors,
        `${prefix}question.materialIds[${index}]`,
        `卷材料池没有 ${materialId}`,
      );
      continue;
    }
    expandedMaterials.push(material);
  }

  if (errors.length > 0) {
    return { ok: false, entry: null, errors, evidenceTotal: 0, evidenceHits: 0 };
  }

  // 合成一张单题卷，复用 paper.json 的完整校验（含证据 quote 精确命中）。
  // 材料用整卷材料池：证据可以落在该题 materialIds 之外（例如 2025 q4 的证据落在资料 6）。
  const syntheticQuestion: Record<string, unknown> = {
    ...rawQuestion,
    ordinal: 1,
  };
  const provinceMeta = SHENLUN_BANK_PROVINCE_META[paper.province];
  const syntheticPaper = {
    schemaVersion: 1,
    paperId: paper.paperId,
    title: paper.title,
    examType: provinceMeta.examType,
    paperCategory: provinceMeta.paperCategory,
    year: paper.year,
    sourceKind: "recollection",
    sourceName: "题库构建器（本地）",
    sourceUrl: null,
    rightsConfirmed: true,
    rightsNote: source.rightsNote,
    // 部分卷材料原序号不连续（如只有资料 5），校验卷临时按 1..N 排序；
    // 单题快照仍用 paper.materials 的原 ordinal。
    materials: paper.materials.map((material, index) => ({
      ...material,
      ordinal: index + 1,
    })),
    questions: [syntheticQuestion],
  };
  const parsed = parseShenlunPaper(syntheticPaper);
  if (!parsed.ok || parsed.paper === null) {
    errors.push(...prefixErrors(parsed.errors, prefix));
    return { ok: false, entry: null, errors, evidenceTotal: 0, evidenceHits: 0 };
  }

  const placeholders = findShenlunPlaceholders(parsed.paper);
  if (placeholders.length > 0) {
    for (const placeholder of placeholders) {
      fail(errors, `${prefix}${placeholder}`, "含占位内容");
    }
  }

  const parsedQuestion = parsed.paper.questions[0];
  if (!parsedQuestion) {
    fail(errors, `${prefix}question`, "解析后没有题目");
    return { ok: false, entry: null, errors, evidenceTotal: 0, evidenceHits: 0 };
  }

  if (parsedQuestion.maxScore === null || parsedQuestion.maxScore <= 0) {
    fail(errors, `${prefix}question.maxScore`, "题库题必须填写正分值");
  }
  if (parsedQuestion.wordLimit === null) {
    fail(errors, `${prefix}question.wordLimit`, "题库题必须填写字数口径");
  } else if (
    parsedQuestion.wordLimit.max !== null &&
    parsedQuestion.wordLimit.max <= 0
  ) {
    fail(errors, `${prefix}question.wordLimit.max`, "字数上限必须为正数");
  } else if (
    parsedQuestion.wordLimit.min !== null &&
    parsedQuestion.wordLimit.min <= 0
  ) {
    fail(errors, `${prefix}question.wordLimit.min`, "字数下限必须为正数");
  }
  if (source.answerNote !== null && /(TODO|\[待补充\]|TEST-)/u.test(source.answerNote)) {
    fail(errors, `${prefix}answerNote`, "含占位内容");
  }

  const evidence = collectEvidenceStats(
    parsedQuestion,
    paper.materials,
    errors,
    prefix,
  );
  if (errors.length > 0) {
    return {
      ok: false,
      entry: null,
      errors,
      evidenceTotal: evidence.total,
      evidenceHits: evidence.hits,
    };
  }

  const question: ShenlunQuestion = { ...parsedQuestion, ordinal };

  return {
    ok: true,
    entry: {
      schemaVersion: SHENLUN_BANK_SCHEMA_VERSION,
      paperId: paper.paperId,
      year: paper.year,
      province: paper.province,
      examType: provinceMeta.examType,
      paperCategory: provinceMeta.paperCategory,
      questionKey: source.questionKey,
      question,
      materials: expandedMaterials,
      answerNote: source.answerNote,
      source: source.source,
      rightsNote: source.rightsNote,
    },
    errors: [],
    evidenceTotal: evidence.total,
    evidenceHits: evidence.hits,
  };
}

export function computeShenlunBankQuestionHash(
  entry: ShenlunBankQuestion,
): string {
  return computeShenlunQuestionHash(entry.question);
}

// ---------------------------------------------------------------------------
// manifest
// ---------------------------------------------------------------------------

export interface ShenlunBankManifestQuestion {
  questionKey: string;
  paperId: string;
  province: ShenlunBankProvince;
  year: number;
  questionType: ShenlunQuestionType;
  ordinal: number;
  title: string;
  questionHash: string;
  rubricVersion: string;
  pointIds: string[];
  criterionIds: string[];
  referenceCount: number;
  materialIds: string[];
  maxScore: number | null;
  wordLimitLabel: string | null;
  promptChars: number;
  answerChars: number;
  answerNoteChars: number;
  evidenceCount: number;
  /** 从 entry.source.answerOrigin 派生；不参与 questionHash。 */
  answerOrigin?: ShenlunBankAnswerOrigin;
}

export interface ShenlunBankManifestPaper {
  paperId: string;
  province: ShenlunBankProvince;
  year: number;
  title: string;
  complete: boolean;
  missingQuestionIds: string[];
  questionKeys: string[];
  materialCount: number;
}

/** 单省口径计数；`byProvince` 的每一项与顶层 counts 同形 */
export interface ShenlunBankProvinceCounts {
  papers: number;
  questions: number;
  completePapers: number;
  partialPapers: number;
  byQuestionType: Record<string, number>;
  byYear: Record<string, number>;
  evidence: { total: number; hits: number; rate: number };
}

export interface ShenlunBankCounts extends ShenlunBankProvinceCounts {
  byProvince: Record<ShenlunBankProvince, ShenlunBankProvinceCounts>;
}

export interface ShenlunBankManifest {
  schemaVersion: 1;
  builtAt: string;
  sourceHash: string;
  counts: ShenlunBankCounts;
  papers: ShenlunBankManifestPaper[];
  questions: ShenlunBankManifestQuestion[];
}

function countChars(text: string): number {
  return text.replace(/\s+/gu, "").length;
}

/** 单省计数；manifest 与 slice 共用，避免两套口径 */
function countShenlunBank(
  questions: readonly ShenlunBankManifestQuestion[],
  papers: readonly ShenlunBankManifestPaper[],
): ShenlunBankProvinceCounts {
  const byQuestionType: Record<string, number> = {};
  for (const type of SHENLUN_QUESTION_TYPES) byQuestionType[type] = 0;
  const byYear: Record<string, number> = {};
  let evidenceTotal = 0;
  for (const question of questions) {
    byQuestionType[question.questionType] =
      (byQuestionType[question.questionType] ?? 0) + 1;
    byYear[String(question.year)] = (byYear[String(question.year)] ?? 0) + 1;
    evidenceTotal += question.evidenceCount;
  }
  const completePapers = papers.filter((paper) => paper.complete).length;
  return {
    papers: papers.length,
    questions: questions.length,
    completePapers,
    partialPapers: papers.length - completePapers,
    byQuestionType,
    byYear,
    evidence: {
      total: evidenceTotal,
      hits: evidenceTotal,
      rate: evidenceTotal === 0 ? 0 : 1,
    },
  };
}

/** 由已校验的单题与卷生成 manifest；调用方负责传入确定的 builtAt / sourceHash */
export function buildShenlunBankManifest(
  entries: readonly ShenlunBankQuestion[],
  papers: readonly ShenlunBankPaper[],
  meta: { builtAt: string; sourceHash: string },
): ShenlunBankManifest {
  const sortedPapers = [...papers].sort(
    (a, b) => b.year - a.year || a.paperId.localeCompare(b.paperId),
  );
  const sortedEntries = [...entries].sort((a, b) => {
    if (a.year !== b.year) return b.year - a.year;
    if (a.paperId !== b.paperId) return a.paperId.localeCompare(b.paperId);
    return a.question.ordinal - b.question.ordinal;
  });

  const questions: ShenlunBankManifestQuestion[] = sortedEntries.map((entry) => {
    const question = entry.question;
    const evidenceCount = question.rubric.points.reduce(
      (sum, point) => sum + point.materialEvidence.length,
      0,
    );
    return {
      questionKey: entry.questionKey,
      paperId: entry.paperId,
      province: entry.province,
      year: entry.year,
      questionType: question.questionType,
      ordinal: question.ordinal,
      title: question.title,
      questionHash: computeShenlunBankQuestionHash(entry),
      rubricVersion: question.rubric.rubricVersion,
      pointIds: question.rubric.points.map((point) => point.pointId),
      criterionIds: question.rubric.essayCriteria.map(
        (criterion) => criterion.criterionId,
      ),
      referenceCount: question.references.length,
      materialIds: question.materialIds,
      maxScore: question.maxScore,
      wordLimitLabel: question.wordLimit?.label ?? null,
      promptChars: countChars(question.prompt),
      answerChars: question.references.reduce(
        (sum, reference) => sum + countChars(reference.answerText),
        0,
      ),
      answerNoteChars: entry.answerNote === null ? 0 : countChars(entry.answerNote),
      evidenceCount,
      answerOrigin: entry.source.answerOrigin,
    };
  });

  const manifestPapers: ShenlunBankManifestPaper[] = sortedPapers.map((paper) => ({
    paperId: paper.paperId,
    province: paper.province,
    year: paper.year,
    title: paper.title,
    complete: paper.complete,
    missingQuestionIds: paper.missingQuestionIds,
    questionKeys: paper.questionKeys,
    materialCount: paper.materials.length,
  }));

  const byProvince = Object.fromEntries(
    SHENLUN_BANK_PROVINCES.map((province) => [
      province,
      countShenlunBank(
        questions.filter((question) => question.province === province),
        manifestPapers.filter((paper) => paper.province === province),
      ),
    ]),
  ) as Record<ShenlunBankProvince, ShenlunBankProvinceCounts>;

  return {
    schemaVersion: SHENLUN_BANK_SCHEMA_VERSION,
    builtAt: meta.builtAt,
    sourceHash: meta.sourceHash,
    counts: {
      ...countShenlunBank(questions, manifestPapers),
      byProvince,
    },
    papers: manifestPapers,
    questions,
  };
}

/**
 * 按省切片：`papers` / `questions` 只保留该省，顶层 `counts` 是该省口径。
 *
 * `counts.byProvince` 保留切片前的两省完整快照（而不是把另一省清零），
 * 便于调用方同时展示对比；但页面统计只能读顶层 `counts`，不得用
 * `byProvince` 冒充当前省口径。返回新对象，不修改传入的 manifest。
 */
export function sliceShenlunBankManifest(
  manifest: ShenlunBankManifest,
  province: ShenlunBankProvince,
): ShenlunBankManifest {
  const papers = manifest.papers.filter((paper) => paper.province === province);
  const questions = manifest.questions.filter(
    (question) => question.province === province,
  );
  return {
    ...manifest,
    counts: {
      ...countShenlunBank(questions, papers),
      byProvince: manifest.counts.byProvince,
    },
    papers,
    questions,
  };
}

/**
 * 把单题按卷题序组装成 `ShenlunBankPaper`。
 * `questionIds` 是作者态收录清单；缺失题按该省 expectedQuestionIds 差集如实标注。
 */
export function buildShenlunBankPaper(
  paper: ShenlunBankPaperSource,
  entries: readonly ShenlunBankQuestion[],
): ShenlunBankPaper {
  const byId = new Map(
    entries.map((entry) => [entry.question.questionId, entry]),
  );
  const questionKeys = [...paper.questionIds]
    .sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)))
    .map((questionId) => {
      const entry = byId.get(questionId);
      if (!entry) {
        throw new Error(
          `卷 ${paper.paperId} 声明了 ${questionId}，但缺少对应单题`,
        );
      }
      return entry.questionKey;
    });
  const present = new Set(paper.questionIds);
  const missingQuestionIds = expectedQuestionIds(paper.province).filter(
    (questionId) => !present.has(questionId),
  );
  return {
    paperId: paper.paperId,
    year: paper.year,
    title: paper.title,
    province: paper.province,
    materials: paper.materials,
    questionKeys,
    complete: missingQuestionIds.length === 0,
    missingQuestionIds: [...missingQuestionIds],
  };
}

// ---------------------------------------------------------------------------
// 跨题校验
// ---------------------------------------------------------------------------

/** 同一卷内的 id 唯一性与题号连续性；发现冲突返回错误路径 */
export function validateShenlunBankEntries(
  entries: readonly ShenlunBankQuestion[],
): string[] {
  const errors: string[] = [];
  const questionKeys = new Set<string>();
  const referenceIds = new Set<string>();
  const rubricIds = new Set<string>();

  for (const [index, entry] of entries.entries()) {
    const prefix = `entries[${index}] ${entry.questionKey}`;
    if (questionKeys.has(entry.questionKey)) {
      fail(errors, prefix, "questionKey 重复");
    }
    questionKeys.add(entry.questionKey);

    if (entry.questionKey !== `${entry.paperId}/${entry.question.questionId}`) {
      fail(errors, prefix, "questionKey 与 paperId/questionId 不一致");
    }
    if (entry.question.questionId !== `q${entry.question.ordinal}`) {
      fail(errors, prefix, "questionId 与 ordinal 不一致");
    }

    for (const reference of entry.question.references) {
      const key = `${entry.paperId}/${reference.referenceId}`;
      if (referenceIds.has(key)) fail(errors, prefix, `referenceId 重复：${reference.referenceId}`);
      referenceIds.add(key);
    }
    for (const point of entry.question.rubric.points) {
      const key = `${entry.paperId}/${point.pointId}`;
      if (rubricIds.has(key)) fail(errors, prefix, `pointId 重复：${point.pointId}`);
      rubricIds.add(key);
    }
    for (const criterion of entry.question.rubric.essayCriteria) {
      const key = `${entry.paperId}/${criterion.criterionId}`;
      if (rubricIds.has(key)) {
        fail(errors, prefix, `criterionId 重复：${criterion.criterionId}`);
      }
      rubricIds.add(key);
    }
  }

  return errors;
}
