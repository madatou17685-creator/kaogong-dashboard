/**
 * 申论给定资料批注（M28）
 *
 * 纯函数层：不读 DOM、不读写 localStorage，便于 `node --test` 与 verify。
 *
 * 口径：
 *  - 批注只属于一道题：`questionKey = ${paperId}/${questionId}`；
 *  - offset 是段落 `ShenlunParagraph.text` 的 UTF-16 字符下标；
 *  - 同时保存 quote，原文轻微变化时按唯一出现位置恢复；
 *  - 同一段允许多条批注重叠，渲染时切成互不重叠的 segment，
 *    行内样式取 `updatedAt` 最新的一条，列表仍可访问全部。
 */

export const SHENLUN_ANNOTATION_KEY = "kg:shenlun-annotation:v1";
export const SHENLUN_ANNOTATION_SCHEMA_VERSION = 1;
export const SHENLUN_ANNOTATION_MAX_PER_QUESTION = 200;
export const SHENLUN_ANNOTATION_MAX_NOTE = 1000;
export const SHENLUN_ANNOTATION_MAX_QUOTE = 2000;

export const SHENLUN_ANNOTATION_COLORS = [
  "accent",
  "warning",
  "negative",
] as const;

export type ShenlunAnnotationColor =
  (typeof SHENLUN_ANNOTATION_COLORS)[number];

export interface ShenlunAnnotation {
  annotationId: string;
  /** `${paperId}/${questionId}`，如 `jiangsu-a-2026/q1` */
  questionKey: string;
  materialId: string;
  paragraphId: string;
  /** 段落 text 的 UTF-16 起始下标（含） */
  start: number;
  /** 段落 text 的 UTF-16 结束下标（不含） */
  end: number;
  /** 选中原文，必须满足 quote.length === end - start */
  quote: string;
  color: ShenlunAnnotationColor;
  note: string;
  createdAt: number;
  updatedAt: number;
}

export interface ShenlunAnnotationV1 {
  schemaVersion: 1;
  questions: Record<string, ShenlunAnnotation[]>;
}

export interface ShenlunAnnotationRange {
  start: number;
  end: number;
  /** 原 offset 失效，但 quote 在段内唯一命中 */
  repaired: boolean;
}

export interface ShenlunAnnotationSegment {
  start: number;
  end: number;
  text: string;
  /** 覆盖该 segment 的全部批注 id，按主批注优先级排序 */
  annotationIds: readonly string[];
  primaryId: string | null;
  primaryColor: ShenlunAnnotationColor | null;
  /** 主批注有备注 */
  primaryHasNote: boolean;
  /** 主批注的备注圆点应落在这一段的末尾 */
  noteAtEnd: boolean;
}

export interface ShenlunAnnotationParagraphMeta {
  materialId: string;
  materialOrdinal: number;
  materialLabel: string;
  /** 材料内第几段，从 1 开始 */
  paragraphIndex: number;
  text: string;
}

export interface ShenlunAnnotationMaterialLike {
  materialId: string;
  ordinal: number;
  label: string;
  paragraphs: readonly { paragraphId: string; text: string }[];
}

export interface ShenlunAnnotationPatch {
  color?: ShenlunAnnotationColor;
  note?: string;
}

const EMPTY_ANNOTATIONS: readonly ShenlunAnnotation[] = Object.freeze([]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isPositiveInteger(value: unknown): value is number {
  return isFiniteNumber(value) && Number.isInteger(value) && value >= 0;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function isShenlunAnnotationColor(
  value: unknown,
): value is ShenlunAnnotationColor {
  return (
    typeof value === "string" &&
    (SHENLUN_ANNOTATION_COLORS as readonly string[]).includes(value)
  );
}

/** 题目标识：`paperId/qN`。题库当前只有 q1–q4，但这里不写死上限。 */
export function isShenlunQuestionKey(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[a-z0-9][a-z0-9-]*\/q[1-9][0-9]*$/u.test(value)
  );
}

export function emptyShenlunAnnotations(): ShenlunAnnotationV1 {
  return {
    schemaVersion: SHENLUN_ANNOTATION_SCHEMA_VERSION,
    questions: {},
  };
}

function clampNote(note: string): string {
  return note.slice(0, SHENLUN_ANNOTATION_MAX_NOTE);
}

/**
 * 校验一条批注。
 * quote 长度必须等于 end-start，否则 offset 不可信，直接丢弃。
 */
export function isValidShenlunAnnotation(
  value: unknown,
  expectedQuestionKey?: string,
): value is ShenlunAnnotation {
  if (!isRecord(value)) return false;
  const questionKey = value.questionKey;
  if (!isShenlunQuestionKey(questionKey)) return false;
  if (expectedQuestionKey !== undefined && questionKey !== expectedQuestionKey) {
    return false;
  }
  if (!isNonEmptyString(value.annotationId)) return false;
  if (!isNonEmptyString(value.materialId)) return false;
  if (!isNonEmptyString(value.paragraphId)) return false;
  if (!isShenlunAnnotationColor(value.color)) return false;
  if (typeof value.note !== "string") return false;
  if (value.note.length > SHENLUN_ANNOTATION_MAX_NOTE) return false;

  const start = value.start;
  const end = value.end;
  const quote = value.quote;
  if (!isPositiveInteger(start) || !isPositiveInteger(end)) return false;
  if (end <= start) return false;
  if (typeof quote !== "string" || quote.length === 0) return false;
  if (quote.length !== end - start) return false;
  if (quote.length > SHENLUN_ANNOTATION_MAX_QUOTE) return false;

  if (!isFiniteNumber(value.createdAt) || value.createdAt <= 0) return false;
  if (!isFiniteNumber(value.updatedAt) || value.updatedAt <= 0) return false;
  if (value.updatedAt < value.createdAt) return false;

  return true;
}

function parseAnnotation(
  value: unknown,
  expectedQuestionKey: string,
): ShenlunAnnotation | null {
  if (!isRecord(value)) return null;
  if (value.questionKey !== expectedQuestionKey) return null;
  const normalized = {
    annotationId: value.annotationId,
    questionKey: value.questionKey,
    materialId: value.materialId,
    paragraphId: value.paragraphId,
    start: value.start,
    end: value.end,
    quote: value.quote,
    color: value.color,
    note: typeof value.note === "string" ? clampNote(value.note) : value.note,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  };
  if (!isValidShenlunAnnotation(normalized, expectedQuestionKey)) return null;
  return normalized;
}

/**
 * 容错解析。
 * - 坏 JSON / 非 v1 / 非对象 → 空态；
 * - 每个 questionKey 内的坏记录逐条丢弃；
 * - 同一题重复 annotationId 只保留第一条；
 * - 超过上限保留最新 N 条（数组尾部为后写入）。
 */
export function parseShenlunAnnotations(
  raw: string | null,
): ShenlunAnnotationV1 {
  if (!raw) return emptyShenlunAnnotations();
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return emptyShenlunAnnotations();
  }
  if (
    !isRecord(parsed) ||
    parsed.schemaVersion !== SHENLUN_ANNOTATION_SCHEMA_VERSION ||
    !isRecord(parsed.questions)
  ) {
    return emptyShenlunAnnotations();
  }

  const questions: Record<string, ShenlunAnnotation[]> = {};
  for (const [questionKey, list] of Object.entries(parsed.questions)) {
    if (!isShenlunQuestionKey(questionKey) || !Array.isArray(list)) continue;
    const seen = new Set<string>();
    const kept: ShenlunAnnotation[] = [];
    for (const item of list) {
      const annotation = parseAnnotation(item, questionKey);
      if (!annotation || seen.has(annotation.annotationId)) continue;
      seen.add(annotation.annotationId);
      kept.push(annotation);
    }
    if (kept.length > 0) {
      questions[questionKey] = kept.slice(-SHENLUN_ANNOTATION_MAX_PER_QUESTION);
    }
  }

  return {
    schemaVersion: SHENLUN_ANNOTATION_SCHEMA_VERSION,
    questions,
  };
}

export function annotationsForQuestion(
  store: ShenlunAnnotationV1,
  questionKey: string,
): readonly ShenlunAnnotation[] {
  return store.questions[questionKey] ?? EMPTY_ANNOTATIONS;
}

/** 只追加合法批注；超出上限、重复 id、questionKey 不匹配时原样返回。 */
export function addShenlunAnnotation(
  store: ShenlunAnnotationV1,
  annotation: ShenlunAnnotation,
): ShenlunAnnotationV1 {
  if (!isValidShenlunAnnotation(annotation)) return store;
  const current = store.questions[annotation.questionKey] ?? [];
  if (current.length >= SHENLUN_ANNOTATION_MAX_PER_QUESTION) return store;
  if (
    current.some((item) => item.annotationId === annotation.annotationId)
  ) {
    return store;
  }
  return {
    ...store,
    questions: {
      ...store.questions,
      [annotation.questionKey]: [...current, annotation],
    },
  };
}

/** 只允许改颜色和备注；offset / quote 不通过这里修改，避免误伤锚点。 */
export function updateShenlunAnnotation(
  store: ShenlunAnnotationV1,
  questionKey: string,
  annotationId: string,
  patch: ShenlunAnnotationPatch,
  now: number,
): ShenlunAnnotationV1 {
  const current = store.questions[questionKey];
  if (!current || !isFiniteNumber(now)) return store;
  const index = current.findIndex(
    (item) => item.annotationId === annotationId,
  );
  if (index < 0) return store;

  const existing = current[index];
  if (!existing) return store;

  const color =
    patch.color !== undefined && isShenlunAnnotationColor(patch.color)
      ? patch.color
      : existing.color;
  const note =
    patch.note !== undefined ? clampNote(patch.note) : existing.note;
  if (color === existing.color && note === existing.note) return store;

  const updated: ShenlunAnnotation = {
    ...existing,
    color,
    note,
    updatedAt: Math.max(now, existing.updatedAt),
  };
  const list = [...current];
  list[index] = updated;
  return {
    ...store,
    questions: {
      ...store.questions,
      [questionKey]: list,
    },
  };
}

export function removeShenlunAnnotation(
  store: ShenlunAnnotationV1,
  questionKey: string,
  annotationId: string,
): ShenlunAnnotationV1 {
  const current = store.questions[questionKey];
  if (!current) return store;
  const next = current.filter((item) => item.annotationId !== annotationId);
  if (next.length === current.length) return store;
  const questions = { ...store.questions };
  if (next.length === 0) delete questions[questionKey];
  else questions[questionKey] = next;
  return { ...store, questions };
}

/**
 * 选区首尾空白裁掉；全空白 / 非法下标返回 null。
 * 下标按 UTF-16 code unit 计，与 JS string.slice 一致。
 */
export function trimShenlunSelection(
  text: string,
  start: number,
  end: number,
): { start: number; end: number } | null {
  if (!Number.isInteger(start) || !Number.isInteger(end)) return null;
  const safeStart = Math.max(0, Math.min(text.length, start));
  const safeEnd = Math.max(0, Math.min(text.length, end));
  if (safeEnd <= safeStart) return null;

  let left = safeStart;
  let right = safeEnd;
  while (left < right && /\s/u.test(text[left] ?? "")) left += 1;
  while (right > left && /\s/u.test(text[right - 1] ?? "")) right -= 1;
  if (right <= left) return null;
  return { start: left, end: right };
}

/**
 * 把批注锚点解析到当前段落文本：
 *  - offset 精确命中 → 原样使用；
 *  - 否则 quote 在段内唯一出现 → 使用新位置；
 *  - 否则视为失效（列表仍保留备注，等待用户删除/重标）。
 */
export function resolveShenlunAnnotationRange(
  text: string,
  annotation: Pick<
    ShenlunAnnotation,
    "start" | "end" | "quote"
  >,
): ShenlunAnnotationRange | null {
  const { start, end, quote } = annotation;
  if (typeof quote !== "string" || quote.length === 0) return null;
  if (quote.length > SHENLUN_ANNOTATION_MAX_QUOTE) return null;
  if (
    Number.isInteger(start) &&
    Number.isInteger(end) &&
    start >= 0 &&
    end > start &&
    end - start === quote.length &&
    text.slice(start, end) === quote
  ) {
    return { start, end, repaired: false };
  }

  const first = text.indexOf(quote);
  if (first < 0) return null;
  if (text.indexOf(quote, first + quote.length) >= 0) return null;
  return { start: first, end: first + quote.length, repaired: true };
}

function compareResolvedAnnotations(
  left: { annotation: ShenlunAnnotation },
  right: { annotation: ShenlunAnnotation },
): number {
  if (left.annotation.updatedAt !== right.annotation.updatedAt) {
    return right.annotation.updatedAt - left.annotation.updatedAt;
  }
  if (left.annotation.createdAt !== right.annotation.createdAt) {
    return right.annotation.createdAt - left.annotation.createdAt;
  }
  return left.annotation.annotationId.localeCompare(
    right.annotation.annotationId,
  );
}

/**
 * 把段落切成互不重叠的 segment。
 * 同一段允许多条批注重叠；主批注 = updatedAt 最新（再按 createdAt、id 兜底）。
 * 保证 `segments.map(s => s.text).join("") === text`。
 */
export function buildShenlunAnnotationSegments(
  text: string,
  annotations: readonly ShenlunAnnotation[],
): ShenlunAnnotationSegment[] {
  if (text.length === 0) return [];

  const resolved = annotations.flatMap((annotation) => {
    const range = resolveShenlunAnnotationRange(text, annotation);
    return range ? [{ annotation, ...range }] : [];
  });
  if (resolved.length === 0) {
    return [
      {
        start: 0,
        end: text.length,
        text,
        annotationIds: [],
        primaryId: null,
        primaryColor: null,
        primaryHasNote: false,
        noteAtEnd: false,
      },
    ];
  }

  const boundaries = new Set<number>([0, text.length]);
  for (const item of resolved) {
    boundaries.add(item.start);
    boundaries.add(item.end);
  }
  const points = [...boundaries].sort((a, b) => a - b);
  const segments: ShenlunAnnotationSegment[] = [];

  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index];
    const end = points[index + 1];
    if (start === undefined || end === undefined || end <= start) continue;

    const active = resolved
      .filter((item) => item.start <= start && item.end >= end)
      .sort(compareResolvedAnnotations);
    const primary = active[0];
    if (!primary) {
      segments.push({
        start,
        end,
        text: text.slice(start, end),
        annotationIds: [],
        primaryId: null,
        primaryColor: null,
        primaryHasNote: false,
        noteAtEnd: false,
      });
      continue;
    }

    const hasNote = primary.annotation.note.trim().length > 0;
    segments.push({
      start,
      end,
      text: text.slice(start, end),
      annotationIds: active.map((item) => item.annotation.annotationId),
      primaryId: primary.annotation.annotationId,
      primaryColor: primary.annotation.color,
      primaryHasNote: hasNote,
      noteAtEnd: hasNote && end === primary.end,
    });
  }

  return segments;
}

/** 从材料列表构建「段落 → 资料/序号/原文」索引，供批注列表与失信判断使用。 */
export function buildShenlunAnnotationParagraphMeta(
  materials: readonly ShenlunAnnotationMaterialLike[],
): Map<string, ShenlunAnnotationParagraphMeta> {
  const map = new Map<string, ShenlunAnnotationParagraphMeta>();
  for (const material of materials) {
    material.paragraphs.forEach((paragraph, index) => {
      map.set(paragraph.paragraphId, {
        materialId: material.materialId,
        materialOrdinal: material.ordinal,
        materialLabel: material.label,
        paragraphIndex: index + 1,
        text: paragraph.text,
      });
    });
  }
  return map;
}
