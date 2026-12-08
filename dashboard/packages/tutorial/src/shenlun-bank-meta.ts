/**
 * 申论题库纯元数据（M38.1 根因修复）
 *
 * 只放客户端需要的省 meta、manifest 类型、计数与切片：
 *  - 不 import `node:crypto` / `node:fs`；
 *  - 对 `shenlun-quote.ts` 只允许 `import type`，运行时擦除。
 *
 * `shenlun-bank.ts` 从这里 re-export，老的
 * `@kg/tutorial/shenlun-bank` 公开 API 保持不变。
 */
import type {
  ShenlunPaperCategory,
  ShenlunPaperExamType,
} from "./shenlun-quote.ts";
import {
  SHENLUN_QUESTION_TYPES,
  type ShenlunQuestionType,
} from "./shenlun-question-types.ts";

/** 题库已接入/预留的省份；新增省份必须先在这里登记 meta。 */
export const SHENLUN_BANK_PROVINCES = [
  "jiangsu-a",
  "zhejiang-a",
  "guangdong",
] as const;
export type ShenlunBankProvince = (typeof SHENLUN_BANK_PROVINCES)[number];

export interface ShenlunBankProvinceMeta {
  examType: ShenlunPaperExamType;
  paperCategory: ShenlunPaperCategory;
  label: string;
  shortLabel: string;
  expectedQuestionIds: readonly string[];
  defaultPaperId: string;
}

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
  guangdong: {
    examType: "广东省考",
    paperCategory: "省市/县镇",
    label: "广东",
    shortLabel: "广东",
    /** 广东省考（省市卷/县镇卷）固定 3 题；缺题只标注，不补造 */
    expectedQuestionIds: ["q1", "q2", "q3"],
    defaultPaperId: "guangdong-shishi-2026",
  },
} as const satisfies Record<ShenlunBankProvince, ShenlunBankProvinceMeta>;

export type ShenlunBankExamType =
  (typeof SHENLUN_BANK_PROVINCE_META)[ShenlunBankProvince]["examType"];

export const SHENLUN_BANK_ANSWER_ORIGINS = [
  "fenbi",
  "public-analysis",
] as const;
export type ShenlunBankAnswerOrigin =
  (typeof SHENLUN_BANK_ANSWER_ORIGINS)[number];

/** 展示层来源类型；只影响页面文案，不参与 questionHash。 */
export const SHENLUN_BANK_DISPLAY_SOURCE_KINDS = [
  "fenbi-export",
  "fenbi-recollection",
  "public-analysis",
  "local-classification",
] as const;
export type ShenlunBankDisplaySourceKind =
  (typeof SHENLUN_BANK_DISPLAY_SOURCE_KINDS)[number];

export interface ShenlunBankProvenanceFile {
  kind: "docx" | "json" | "pdf";
  name: string;
  bytes: number | null;
  sha256: string | null;
  checkedAt: string | null;
  /** verified = 本机已核对 hash；missing = 原文件不在本机；not-hashed = 未做存证 */
  status: "verified" | "missing" | "not-hashed";
}

export interface ShenlunBankPaperProvenance {
  sourceKind?: ShenlunBankDisplaySourceKind;
  answerSourceKind?: ShenlunBankDisplaySourceKind;
  displayName: string;
  notes?: string | null;
  files?: ShenlunBankProvenanceFile[];
}

export interface ShenlunBankProvenance {
  province: ShenlunBankProvince;
  sourceKind: ShenlunBankDisplaySourceKind;
  displayName: string;
  rightsNote: string;
  notes: string | null;
  missingYears: number[];
  files: ShenlunBankProvenanceFile[];
  /** 卷级例外：2025 回忆版、2026 公开解析等。 */
  paperOverrides?: Record<string, ShenlunBankPaperProvenance>;
}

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
  /** 展示层来源；旧产物可缺省，页面必须能降级。 */
  provenance?: Partial<Record<ShenlunBankProvince, ShenlunBankProvenance>>;
}

export function countChars(text: string): number {
  return text.replace(/\s+/gu, "").length;
}

/** 单省计数；manifest 与 slice 共用，避免两套口径 */
export function countShenlunBank(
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

export interface ShenlunResolvedPaperProvenance {
  sourceKind: ShenlunBankDisplaySourceKind | null;
  answerSourceKind: ShenlunBankDisplaySourceKind | null;
  displayName: string | null;
  notes: string | null;
  files: ShenlunBankProvenanceFile[];
}

/**
 * 取某卷的展示来源：卷级 override 优先，否则用省级默认。
 * 旧 manifest 没有 provenance 时返回 null，页面按原文案降级。
 */
export function resolveShenlunPaperProvenance(
  manifest: ShenlunBankManifest,
  paperId: string,
  province: ShenlunBankProvince,
): ShenlunResolvedPaperProvenance | null {
  const provenance = manifest.provenance?.[province];
  if (!provenance) return null;
  const override = provenance.paperOverrides?.[paperId];
  return {
    sourceKind: override?.sourceKind ?? provenance.sourceKind,
    answerSourceKind: override?.answerSourceKind ?? provenance.sourceKind,
    displayName: override?.displayName ?? provenance.displayName,
    notes: override?.notes ?? provenance.notes,
    files: override?.files ?? provenance.files,
  };
}
