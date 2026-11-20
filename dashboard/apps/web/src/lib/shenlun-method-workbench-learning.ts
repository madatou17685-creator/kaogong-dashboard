/**
 * 小题方法工作台 · 本机状态（M63）
 *
 * 纯函数层：不读 DOM、不读写 localStorage，便于 node --test 与 verify。
 *
 * - 存储 key：`kg:shenlun-method-workbench:v1`；
 * - 与正式作答 `kg:shenlun:v1`、带做 `kg:shenlun-method-guide:v1`、
 *   方法自测 `kg:tutorial:v1:shenlun-fangfa` 完全隔离；
 * - 工作台阶段不生成 attempt；只有用户带去作答并正式提交后才进入作答统计；
 * - 不做自动判分/正确率/掌握度，只给结构检查与覆盖状态。
 */

import type {
  ShenlunFormatCheckItem,
  ShenlunMethodChecks,
  ShenlunMethodModel,
} from "@kg/tutorial/shenlun-method-model";

export const SHENLUN_WORKBENCH_KEY = "kg:shenlun-method-workbench:v1";
export const SHENLUN_WORKBENCH_SCHEMA_VERSION = 1;
export const SHENLUN_WORKBENCH_MAX_PICKS = 200;
export const SHENLUN_WORKBENCH_MAX_MANUAL_PICKS = 20;
export const SHENLUN_WORKBENCH_MAX_MANUAL_QUOTE = 500;
export const SHENLUN_WORKBENCH_MAX_BUCKETS = 12;
export const SHENLUN_WORKBENCH_MAX_SENTENCE = 1200;

export const SHENLUN_WORKBENCH_STAGES = [
  "audit",
  "find",
  "group",
  "write",
  "review",
] as const;

export type ShenlunWorkbenchStage = (typeof SHENLUN_WORKBENCH_STAGES)[number];

export const SHENLUN_WORKBENCH_STAGE_LABELS: Record<
  ShenlunWorkbenchStage,
  string
> = {
  audit: "审题",
  find: "找点",
  group: "归并",
  write: "成句",
  review: "复盘",
};

export type ShenlunWorkbenchReviewStatus =
  | "covered"
  | "partial"
  | "missed"
  | "unverified";

export interface ShenlunWorkbenchAuditFields {
  questionType: string;
  object: string;
  scope: string;
  form: string;
  score: string;
  wordLimit: string;
}

export interface ShenlunWorkbenchAuditState {
  fields: ShenlunWorkbenchAuditFields;
  submitted: boolean;
}

export interface ShenlunWorkbenchManualPick {
  paragraphId: string;
  quote: string;
}

export interface ShenlunWorkbenchPick {
  pickId: string;
  candidateId: string;
  /** 用户标记的要点角色；空字符串表示未标 */
  role: string;
  /** 信号词类型；空字符串表示未标 */
  signal: string;
  createdAt: number;
  /** 用户从材料原文自选的要点；模型候选句没有这个字段 */
  manual?: ShenlunWorkbenchManualPick;
}

export interface ShenlunWorkbenchFindState {
  picks: ShenlunWorkbenchPick[];
  submitted: boolean;
  hintLevel: number;
}

export interface ShenlunWorkbenchBucket {
  bucketId: string;
  label: string;
  candidateIds: string[];
}

export interface ShenlunWorkbenchGroupState {
  buckets: ShenlunWorkbenchBucket[];
  submitted: boolean;
  hintLevel: number;
}

export interface ShenlunWorkbenchWriteState {
  /** bucketId -> 句子 */
  sentences: Record<string, string>;
  assembled: string;
  checksRun: boolean;
}

export interface ShenlunWorkbenchReviewState {
  statuses: Record<string, ShenlunWorkbenchReviewStatus>;
  /** pointId -> A–H 错因代码 */
  causes: Record<string, string>;
  /**
   * 本题显式标记过「再次出现 +1」的错因代码。
   * 只用于防止同一题同一代码重复累加，不代表错题本里的总次数。
   */
  recurrenceMarks?: Record<string, number>;
  submitted: boolean;
}

export interface ShenlunWorkbenchState {
  schemaVersion: 1;
  questionKey: string;
  methodVersion: string;
  stage: ShenlunWorkbenchStage;
  audit: ShenlunWorkbenchAuditState;
  find: ShenlunWorkbenchFindState;
  group: ShenlunWorkbenchGroupState;
  write: ShenlunWorkbenchWriteState;
  review: ShenlunWorkbenchReviewState;
  startedAt: number;
  updatedAt: number;
  completedAt: number | null;
}

export interface ShenlunWorkbenchStoreV1 {
  schemaVersion: 1;
  workbenches: Record<string, ShenlunWorkbenchState>;
}

export type ShenlunWorkbenchReadStatus =
  | "ok"
  | "empty"
  | "unreadable"
  | "version-mismatch";

export interface ShenlunWorkbenchReadResult {
  status: ShenlunWorkbenchReadStatus;
  store: ShenlunWorkbenchStoreV1;
  state: ShenlunWorkbenchState | null;
  error: string | null;
}

export function emptyShenlunWorkbenchStore(): ShenlunWorkbenchStoreV1 {
  return { schemaVersion: SHENLUN_WORKBENCH_SCHEMA_VERSION, workbenches: {} };
}

export function emptyShenlunWorkbenchState(
  questionKey: string,
  methodVersion: string,
  now = Date.now(),
): ShenlunWorkbenchState {
  return {
    schemaVersion: SHENLUN_WORKBENCH_SCHEMA_VERSION,
    questionKey,
    methodVersion,
    stage: "audit",
    audit: {
      fields: {
        questionType: "",
        object: "",
        scope: "",
        form: "",
        score: "",
        wordLimit: "",
      },
      submitted: false,
    },
    find: { picks: [], submitted: false, hintLevel: 0 },
    group: { buckets: [], submitted: false, hintLevel: 0 },
    write: { sentences: {}, assembled: "", checksRun: false },
    review: { statuses: {}, causes: {}, recurrenceMarks: {}, submitted: false },
    startedAt: now,
    updatedAt: now,
    completedAt: null,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isStage(value: unknown): value is ShenlunWorkbenchStage {
  return (
    typeof value === "string" &&
    (SHENLUN_WORKBENCH_STAGES as readonly string[]).includes(value)
  );
}

function isReviewStatus(
  value: unknown,
): value is ShenlunWorkbenchReviewStatus {
  return (
    value === "covered" ||
    value === "partial" ||
    value === "missed" ||
    value === "unverified"
  );
}

function isAuditFields(value: unknown): value is ShenlunWorkbenchAuditFields {
  if (!isRecord(value)) return false;
  return (
    typeof value.questionType === "string" &&
    typeof value.object === "string" &&
    typeof value.scope === "string" &&
    typeof value.form === "string" &&
    typeof value.score === "string" &&
    typeof value.wordLimit === "string"
  );
}

function parseManualPick(
  value: unknown,
): ShenlunWorkbenchManualPick | null {
  if (!isRecord(value)) return null;
  if (typeof value.paragraphId !== "string") return null;
  if (typeof value.quote !== "string") return null;
  const paragraphId = value.paragraphId.trim();
  const quote = value.quote.trim();
  if (paragraphId.length === 0 || quote.length === 0) return null;
  if (quote.length > SHENLUN_WORKBENCH_MAX_MANUAL_QUOTE) return null;
  return { paragraphId, quote };
}

function parsePick(value: unknown): ShenlunWorkbenchPick | null {
  if (!isRecord(value)) return null;
  if (typeof value.pickId !== "string") return null;
  if (typeof value.candidateId !== "string") return null;
  if (typeof value.role !== "string" || typeof value.signal !== "string") {
    return null;
  }
  if (typeof value.createdAt !== "number" || !Number.isFinite(value.createdAt)) {
    return null;
  }
  const manual = parseManualPick(value.manual);
  return {
    pickId: value.pickId,
    candidateId: value.candidateId,
    role: value.role,
    signal: value.signal,
    createdAt: value.createdAt,
    ...(manual ? { manual } : {}),
  };
}

function parseBucket(value: unknown): ShenlunWorkbenchBucket | null {
  if (!isRecord(value)) return null;
  if (typeof value.bucketId !== "string") return null;
  if (typeof value.label !== "string") return null;
  if (!isStringArray(value.candidateIds)) return null;
  return {
    bucketId: value.bucketId,
    label: value.label,
    candidateIds: value.candidateIds,
  };
}

function parseWorkbench(value: unknown): ShenlunWorkbenchState | null {
  if (!isRecord(value)) return null;
  if (value.schemaVersion !== SHENLUN_WORKBENCH_SCHEMA_VERSION) return null;
  if (typeof value.questionKey !== "string") return null;
  if (typeof value.methodVersion !== "string") return null;
  if (!isStage(value.stage)) return null;
  if (!isRecord(value.audit) || !isAuditFields(value.audit.fields)) return null;
  if (typeof value.audit.submitted !== "boolean") return null;
  if (!isRecord(value.find)) return null;
  if (!Array.isArray(value.find.picks)) return null;
  const picks: ShenlunWorkbenchPick[] = [];
  for (const pick of value.find.picks) {
    const parsed = parsePick(pick);
    if (!parsed) return null;
    picks.push(parsed);
  }
  if (typeof value.find.submitted !== "boolean") return null;
  if (typeof value.find.hintLevel !== "number") return null;
  if (!isRecord(value.group)) return null;
  if (!Array.isArray(value.group.buckets)) return null;
  const buckets: ShenlunWorkbenchBucket[] = [];
  for (const bucket of value.group.buckets) {
    const parsed = parseBucket(bucket);
    if (!parsed) return null;
    buckets.push(parsed);
  }
  if (typeof value.group.submitted !== "boolean") return null;
  if (typeof value.group.hintLevel !== "number") return null;
  if (!isRecord(value.write)) return null;
  if (!isRecord(value.write.sentences)) return null;
  const sentences: Record<string, string> = {};
  for (const [key, sentence] of Object.entries(value.write.sentences)) {
    if (typeof sentence !== "string") return null;
    sentences[key] = sentence;
  }
  if (typeof value.write.assembled !== "string") return null;
  if (typeof value.write.checksRun !== "boolean") return null;
  if (!isRecord(value.review)) return null;
  if (!isRecord(value.review.statuses)) return null;
  const statuses: Record<string, ShenlunWorkbenchReviewStatus> = {};
  for (const [key, status] of Object.entries(value.review.statuses)) {
    if (!isReviewStatus(status)) return null;
    statuses[key] = status;
  }
  if (!isRecord(value.review.causes)) return null;
  const causes: Record<string, string> = {};
  for (const [key, cause] of Object.entries(value.review.causes)) {
    if (typeof cause !== "string") return null;
    causes[key] = cause;
  }
  const recurrenceMarks: Record<string, number> = {};
  if (isRecord(value.review.recurrenceMarks)) {
    for (const [key, mark] of Object.entries(value.review.recurrenceMarks)) {
      if (typeof mark === "number" && Number.isFinite(mark) && mark > 0) {
        recurrenceMarks[key] = mark;
      }
    }
  }
  if (typeof value.review.submitted !== "boolean") return null;
  if (typeof value.startedAt !== "number") return null;
  if (typeof value.updatedAt !== "number") return null;
  if (
    value.completedAt !== null &&
    (typeof value.completedAt !== "number" || !Number.isFinite(value.completedAt))
  ) {
    return null;
  }

  return {
    schemaVersion: SHENLUN_WORKBENCH_SCHEMA_VERSION,
    questionKey: value.questionKey,
    methodVersion: value.methodVersion,
    stage: value.stage,
    audit: { fields: value.audit.fields, submitted: value.audit.submitted },
    find: {
      picks: picks.slice(0, SHENLUN_WORKBENCH_MAX_PICKS),
      submitted: value.find.submitted,
      hintLevel: value.find.hintLevel,
    },
    group: {
      buckets: buckets.slice(0, SHENLUN_WORKBENCH_MAX_BUCKETS),
      submitted: value.group.submitted,
      hintLevel: value.group.hintLevel,
    },
    write: {
      sentences,
      assembled: value.write.assembled.slice(0, 5000),
      checksRun: value.write.checksRun,
    },
    review: {
      statuses,
      causes,
      recurrenceMarks,
      submitted: value.review.submitted,
    },
    startedAt: value.startedAt,
    updatedAt: value.updatedAt,
    completedAt: value.completedAt,
  };
}

export function parseShenlunWorkbenchStore(
  raw: string | null,
): ShenlunWorkbenchReadResult {
  if (raw === null) {
    return {
      status: "empty",
      store: emptyShenlunWorkbenchStore(),
      state: null,
      error: null,
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      status: "unreadable",
      store: emptyShenlunWorkbenchStore(),
      state: null,
      error: "本机方法工作台数据不是合法 JSON。",
    };
  }
  if (!isRecord(parsed)) {
    return {
      status: "unreadable",
      store: emptyShenlunWorkbenchStore(),
      state: null,
      error: "本机方法工作台数据结构不合法。",
    };
  }
  if (parsed.schemaVersion !== SHENLUN_WORKBENCH_SCHEMA_VERSION) {
    return {
      status: "version-mismatch",
      store: emptyShenlunWorkbenchStore(),
      state: null,
      error: "本机方法工作台数据版本不匹配，旧数据不混入本次。",
    };
  }
  if (!isRecord(parsed.workbenches)) {
    return {
      status: "unreadable",
      store: emptyShenlunWorkbenchStore(),
      state: null,
      error: "本机方法工作台缺少 workbenches。",
    };
  }

  const store = emptyShenlunWorkbenchStore();
  for (const [key, value] of Object.entries(parsed.workbenches)) {
    const state = parseWorkbench(value);
    if (state) store.workbenches[key] = state;
  }
  return { status: "ok", store, state: null, error: null };
}

export function getShenlunWorkbenchFromStore(
  store: ShenlunWorkbenchStoreV1,
  questionKey: string,
  methodVersion: string,
): ShenlunWorkbenchReadResult {
  const state = store.workbenches[questionKey] ?? null;
  if (!state) {
    return { status: "empty", store, state: null, error: null };
  }
  if (state.methodVersion !== methodVersion) {
    return {
      status: "version-mismatch",
      store,
      state: null,
      error: "本机工作台进度来自旧方法版本，旧进度不混入本次。",
    };
  }
  return { status: "ok", store, state, error: null };
}

export function countShenlunWorkbenchText(text: string): number {
  return text.replace(/\s+/gu, "").length;
}

export function normalizeShenlunWorkbenchQuote(value: string): string {
  return value.replace(/\s+/gu, "");
}

/** 自选要点必须是对应段落的连续原文（忽略空白差异）。 */
export function shenlunManualQuoteMatches(
  paragraphText: string,
  quote: string,
): boolean {
  const normalizedQuote = normalizeShenlunWorkbenchQuote(quote);
  if (normalizedQuote.length === 0) return false;
  return normalizeShenlunWorkbenchQuote(paragraphText).includes(normalizedQuote);
}

/**
 * 自选要点的稳定 id：同一段同一句只生成一个，避免重复添加。
 * 不依赖 crypto，浏览器与 node --test 都能用。
 */
export function makeShenlunManualPickId(
  paragraphId: string,
  quote: string,
): string {
  const normalized = normalizeShenlunWorkbenchQuote(quote);
  let hash = 0;
  for (let index = 0; index < normalized.length; index += 1) {
    hash = (hash * 31 + normalized.charCodeAt(index)) | 0;
  }
  return `manual:${paragraphId}:${Math.abs(hash).toString(36)}`;
}

/**
 * 两段引文的近似重合度，0–1。
 * 用于把自选要点和模型候选句对上：包含关系直接 1，否则按较短句的二字片段覆盖率。
 */
export function shenlunQuoteOverlap(left: string, right: string): number {
  const a = normalizeShenlunWorkbenchQuote(left);
  const b = normalizeShenlunWorkbenchQuote(right);
  if (a.length === 0 || b.length === 0) return 0;
  if (a.includes(b) || b.includes(a)) return 1;
  const shorter = a.length <= b.length ? a : b;
  const longer = a.length <= b.length ? b : a;
  if (shorter.length < 2) return 0;
  let matched = 0;
  const total = shorter.length - 1;
  for (let index = 0; index < total; index += 1) {
    if (longer.includes(shorter.slice(index, index + 2))) matched += 1;
  }
  return total === 0 ? 0 : matched / total;
}

/**
 * 概括词是否有材料依据。
 *
 * 不要求逐字连续：材料里常是「沉浸式展陈」，概括词压成「沉浸展陈」。
 * 先看整词是否出现；否则按二字片段覆盖率判断，≥60% 视为有依据。
 */
export function shenlunLabelMaterialSupport(
  label: string,
  quotes: readonly string[],
): { supported: boolean; matched: number; total: number } {
  const normalizedLabel = label.replace(/\s+/gu, "");
  const normalizedQuotes = quotes.map((quote) => quote.replace(/\s+/gu, ""));
  if (normalizedLabel.length === 0) {
    return { supported: false, matched: 0, total: 0 };
  }
  if (normalizedQuotes.some((quote) => quote.includes(normalizedLabel))) {
    return { supported: true, matched: 1, total: 1 };
  }
  const chunks: string[] = [];
  for (let index = 0; index < normalizedLabel.length - 1; index += 1) {
    chunks.push(normalizedLabel.slice(index, index + 2));
  }
  if (chunks.length === 0) {
    return { supported: false, matched: 0, total: 0 };
  }
  const matched = chunks.filter((chunk) =>
    normalizedQuotes.some((quote) => quote.includes(chunk)),
  ).length;
  return {
    supported: matched / chunks.length >= 0.6,
    matched,
    total: chunks.length,
  };
}

export interface ShenlunFormatCheckResult {
  item: ShenlunFormatCheckItem;
  matched: boolean;
  matchedKeyword: string | null;
}

/** 公文格式自检：关键词命中只说明“检测到”，不代表格式分满分。 */
export function evaluateShenlunFormatChecklist(
  text: string,
  checklist: readonly ShenlunFormatCheckItem[],
): ShenlunFormatCheckResult[] {
  const normalized = text.replace(/\s+/gu, "");
  return checklist.map((item) => {
    const matchedKeyword =
      item.keywords.find((keyword) =>
        normalized.includes(keyword.replace(/\s+/gu, "")),
      ) ?? null;
    return {
      item,
      matched: matchedKeyword !== null,
      matchedKeyword,
    };
  });
}

export function buildShenlunAssembledAnswer(
  sentences: readonly string[],
  form: "one-paragraph" | "bullets" | "official-doc" | "free",
): string {
  const cleaned = sentences
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 0);
  if (cleaned.length === 0) return "";
  if (form === "one-paragraph") {
    const joined = cleaned
      .map((sentence) => sentence.replace(/[。；;]+$/u, ""))
      .join("；");
    return `${joined}。`;
  }
  return cleaned.join("\n");
}

function splitSentenceSegments(text: string): string[] {
  return text
    .split(/[。；;\n]/u)
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0);
}

export interface ShenlunWorkbenchCheckIssue {
  id: string;
  severity: "info" | "warn";
  message: string;
}

function includesNormalized(haystack: string, needle: string): boolean {
  return haystack
    .replace(/\s+/gu, "")
    .includes(needle.replace(/\s+/gu, ""));
}

export function checkShenlunWorkbenchSentence({
  sentence,
  label,
  materialTexts,
  checks,
  form,
}: {
  sentence: string;
  label: string;
  /** 本题全部材料段落；概括词检查按整题材料，而不是只看选中句 */
  materialTexts: readonly string[];
  checks: ShenlunMethodChecks;
  form?: "one-paragraph" | "bullets" | "official-doc" | "free";
}): ShenlunWorkbenchCheckIssue[] {
  const issues: ShenlunWorkbenchCheckIssue[] = [];
  const trimmed = sentence.trim();
  if (trimmed.length === 0) {
    issues.push({
      id: "empty",
      severity: "warn",
      message: "这一组还没写句子。",
    });
    return issues;
  }

  // 公文的结构标签（格式/收束等）不是“概括词”，不做材料来源与 4–8 字检查。
  const isOfficialDoc = form === "official-doc";
  const labelLength = countShenlunWorkbenchText(label);
  const [minLabel, maxLabel] = checks.leadingWordChars;
  if (!isOfficialDoc && (labelLength < minLabel || labelLength > maxLabel)) {
    issues.push({
      id: "label-length",
      severity: "warn",
      message: `概括词「${label || "未填"}」${labelLength} 字，建议 ${minLabel}–${maxLabel} 字。`,
    });
  }
  if (
    !isOfficialDoc &&
    label.length > 0 &&
    materialTexts.length > 0 &&
    !shenlunLabelMaterialSupport(label, materialTexts).supported
  ) {
    issues.push({
      id: "label-source",
      severity: "warn",
      message: `概括词「${label}」在本题材料里找不到依据，可能自创；优先用材料已有词或其压缩形式。`,
    });
  }

  const sentenceLength = countShenlunWorkbenchText(trimmed);
  if (sentenceLength > checks.maxSentenceChars) {
    issues.push({
      id: "sentence-length",
      severity: "warn",
      message: `这一句 ${sentenceLength} 字，超过单条建议上限 ${checks.maxSentenceChars} 字，考虑拆成两条。`,
    });
  }

  for (const word of checks.waterWords) {
    if (word.length > 0 && includesNormalized(trimmed, word)) {
      issues.push({
        id: `water-${word}`,
        severity: "info",
        message: `出现「${word}」这类水词；确认它是否产生采分点，否则删掉省字数。`,
      });
    }
  }

  return issues;
}

export interface ShenlunWorkbenchAnswerCheckInput {
  text: string;
  labels: readonly string[];
  checks: ShenlunMethodChecks;
  form: "one-paragraph" | "bullets" | "official-doc" | "free";
  maxWords: number | null;
  formatChecklist?: readonly ShenlunFormatCheckItem[];
}

export function checkShenlunWorkbenchAnswer({
  text,
  labels,
  checks,
  form,
  maxWords,
  formatChecklist,
}: ShenlunWorkbenchAnswerCheckInput): ShenlunWorkbenchCheckIssue[] {
  const issues: ShenlunWorkbenchCheckIssue[] = [];
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    issues.push({
      id: "empty-answer",
      severity: "warn",
      message: "还没有组装答案。",
    });
    return issues;
  }

  const total = countShenlunWorkbenchText(trimmed);
  if (maxWords !== null && total > maxWords) {
    issues.push({
      id: "total-over",
      severity: "warn",
      message: `当前 ${total} 字，超过题干上限 ${maxWords} 字。`,
    });
  }

  const segments = splitSentenceSegments(trimmed);
  const first = segments[0] ?? "";
  const summaryOpeners = [
    "随着",
    "近年来",
    "当前",
    "总的来说",
    "综上所述",
    "由此可见",
    "取得了显著成效",
    "具有重要意义",
  ];
  const firstLooksLikeSummary =
    summaryOpeners.some((opener) => first.startsWith(opener)) ||
    first.includes("取得了显著成效") ||
    first.includes("显著成效有");
  if (checks.summarySentence === "forbidden") {
    if (firstLooksLikeSummary) {
      issues.push({
        id: "summary-forbidden",
        severity: "warn",
        message:
          "归纳概括通常不写总括句；开头这句如果拿不到采分点，删掉把字数留给要点。",
      });
    }
  } else if (checks.summarySentence === "required") {
    const hasSummaryCue = [
      "这是",
      "所谓",
      "指的是",
      "表明",
      "说明",
      "本质",
      "意味着",
    ].some((cue) => first.includes(cue));
    if (!hasSummaryCue) {
      issues.push({
        id: "summary-required",
        severity: "warn",
        message:
          "综合分析通常需要先有总括/阐释句；确认第一句是否已经把对象解释清楚。",
      });
    }
  }

  if (form === "one-paragraph") {
    if (trimmed.includes("\n")) {
      issues.push({
        id: "form-newline",
        severity: "warn",
        message: "题干要求一段话；当前有换行，提交前压成一段。",
      });
    }
    if (/(^|\n)\s*(\d+[.、]|[一二三四五六七八九十]+、|（\d+）)/u.test(trimmed)) {
      issues.push({
        id: "form-numbering",
        severity: "warn",
        message: "题干要求一段话；当前出现序号/分条标记，提交前去掉。",
      });
    }
  }

  if (form === "official-doc" && formatChecklist && formatChecklist.length > 0) {
    for (const result of evaluateShenlunFormatChecklist(
      trimmed,
      formatChecklist,
    )) {
      if (result.matched) continue;
      issues.push({
        id: `format-${result.item.label}`,
        severity: result.item.required ? "warn" : "info",
        message: `${result.item.required ? "未检测到" : "未检测到（可选）"}「${result.item.label}」${
          result.item.note
            ? `：${result.item.note}`
            : "；确认这个格式要素是否齐全。"
        }`,
      });
    }
  }

  const normalizedLabels = labels
    .map((label) => label.trim())
    .filter((label) => label.length > 0);
  for (let index = 0; index < normalizedLabels.length; index += 1) {
    const label = normalizedLabels[index]!;
    const duplicates = normalizedLabels.filter(
      (candidate, candidateIndex) =>
        candidateIndex !== index && candidate === label,
    );
    if (duplicates.length > 0) {
      issues.push({
        id: `duplicate-label-${index}`,
        severity: "info",
        message: `概括词「${label}」重复出现；检查是否把同一组拆成了两条。`,
      });
    }
  }

  for (const label of normalizedLabels) {
    if (form === "official-doc") continue;
    if (!shenlunLabelMaterialSupport(label, [trimmed]).supported) {
      issues.push({
        id: `missing-label-${label}`,
        severity: "info",
        message: `组名「${label}」没有出现在组装答案里；确认这一组是否真的写进了答案。`,
      });
    }
  }

  return issues;
}

export function isShenlunWorkbenchStageComplete(
  state: ShenlunWorkbenchState,
  stage: ShenlunWorkbenchStage,
): boolean {
  switch (stage) {
    case "audit":
      return state.audit.submitted;
    case "find":
      return state.find.submitted;
    case "group":
      return state.group.submitted;
    case "write":
      return state.write.assembled.trim().length > 0;
    case "review":
      return state.review.submitted;
  }
}

export function isShenlunWorkbenchComplete(
  state: ShenlunWorkbenchState,
): boolean {
  // 完成口径与目录一致：五个阶段都完成才算完成。
  // completedAt 只记录首次提交复盘的时间，不单独作为完成依据。
  return SHENLUN_WORKBENCH_STAGES.every((stage) =>
    isShenlunWorkbenchStageComplete(state, stage),
  );
}

export function shenlunWorkbenchCoverageCounts(
  state: ShenlunWorkbenchState,
  totalPoints: number,
): { covered: number; partial: number; missed: number; pending: number } {
  const values = Object.values(state.review.statuses);
  const covered = values.filter((status) => status === "covered").length;
  const partial = values.filter((status) => status === "partial").length;
  const missed = values.filter((status) => status === "missed").length;
  return {
    covered,
    partial,
    missed,
    pending: Math.max(0, totalPoints - covered - partial - missed),
  };
}

/** 把用户桶与参考桶对照；只描述差异，不给分数。 */
export interface ShenlunWorkbenchBucketDiff {
  pointId: string;
  referenceLabel: string;
  userBucketIds: string[];
  matchedCandidateIds: string[];
  missingCandidateIds: string[];
  extraCandidateIds: string[];
  kind: "matched" | "split" | "merged" | "missing" | "extra";
}

export function diffShenlunWorkbenchBuckets(
  model: ShenlunMethodModel,
  buckets: readonly ShenlunWorkbenchBucket[],
): ShenlunWorkbenchBucketDiff[] {
  const candidateToPoint = new Map(
    model.candidates
      .filter((candidate) => candidate.pointId !== null)
      .map((candidate) => [candidate.candidateId, candidate.pointId as string]),
  );
  const modelCandidateIds = new Set(
    model.candidates.map((candidate) => candidate.candidateId),
  );
  const diffs: ShenlunWorkbenchBucketDiff[] = [];

  for (const referenceBucket of model.buckets) {
    const pointId = referenceBucket.pointId;
    // 公文“格式”点没有材料候选；按组名匹配，避免把空桶判成漏组。
    if (referenceBucket.candidateIds.length === 0) {
      const referenceLabel = referenceBucket.label.replace(/\s+/gu, "");
      const userBucket = buckets.find((bucket) => {
        const userLabel = bucket.label.replace(/\s+/gu, "");
        return (
          userLabel.length > 0 &&
          (referenceLabel.includes(userLabel) ||
            userLabel.includes(referenceLabel) ||
            (referenceLabel.includes("格式") && userLabel.includes("格式")))
        );
      });
      diffs.push({
        pointId,
        referenceLabel: referenceBucket.label,
        userBucketIds: userBucket ? [userBucket.bucketId] : [],
        matchedCandidateIds: [],
        missingCandidateIds: [],
        extraCandidateIds: userBucket
          ? userBucket.candidateIds.filter((candidateId) =>
              modelCandidateIds.has(candidateId),
            )
          : [],
        kind: userBucket ? "matched" : "missing",
      });
      continue;
    }
    const referenceCandidateIds = new Set(referenceBucket.candidateIds);
    const userBuckets = buckets.filter((bucket) =>
      bucket.candidateIds.some(
        (candidateId) => candidateToPoint.get(candidateId) === pointId,
      ),
    );
    const matched = new Set<string>();
    for (const bucket of userBuckets) {
      for (const candidateId of bucket.candidateIds) {
        if (referenceCandidateIds.has(candidateId)) matched.add(candidateId);
      }
    }
    const missing = referenceBucket.candidateIds.filter(
      (candidateId) => !matched.has(candidateId),
    );
    const extra = userBuckets.flatMap((bucket) =>
      bucket.candidateIds.filter((candidateId) => {
        // 自选要点不在模型候选里，不参与参考骨架 diff，避免误判成“多/错”。
        if (!modelCandidateIds.has(candidateId)) return false;
        return candidateToPoint.get(candidateId) !== pointId;
      }),
    );
    const kind: ShenlunWorkbenchBucketDiff["kind"] =
      userBuckets.length === 0
        ? "missing"
        : userBuckets.length > 1
          ? "split"
          : extra.length > 0 && matched.size === 0
            ? "extra"
            : "matched";
    diffs.push({
      pointId,
      referenceLabel: referenceBucket.label,
      userBucketIds: userBuckets.map((bucket) => bucket.bucketId),
      matchedCandidateIds: [...matched],
      missingCandidateIds: missing,
      extraCandidateIds: [...new Set(extra)],
      kind,
    });
  }

  const coveredPoints = new Set(diffs.flatMap((diff) => diff.userBucketIds));
  for (const bucket of buckets) {
    if (coveredPoints.has(bucket.bucketId)) continue;
    // 纯自选要点桶不参与参考骨架对照；只有模型候选才能回答“多了/错了”。
    const knownCandidateIds = bucket.candidateIds.filter((candidateId) =>
      modelCandidateIds.has(candidateId),
    );
    if (knownCandidateIds.length === 0) continue;
    diffs.push({
      pointId: "",
      referenceLabel: "未对应参考点",
      userBucketIds: [bucket.bucketId],
      matchedCandidateIds: [],
      missingCandidateIds: [],
      extraCandidateIds: knownCandidateIds,
      kind: "extra",
    });
  }
  return diffs;
}
