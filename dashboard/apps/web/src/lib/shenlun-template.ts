/**
 * 模板工坊本机存储与规则检查（M27）
 *
 * 口径：
 *  - 模板是「骨架 + 槽位」，不是整篇范文；
 *  - 保存的是用户填好的模板草稿，不是 attempt；
 *  - 规则检查只提示「可能跑题 / 可能重复 / 句式不统一」，不评分、不定档；
 *  - 坏数据一律回退空态，不阻塞作答。
 */
import type {
  ShenlunTemplate,
  ShenlunTemplateGenre,
  ShenlunTemplateThemeType,
} from "@kg/tutorial/shenlun-templates";

export const SHENLUN_TEMPLATE_STORAGE_KEY = "kg:shenlun-template:v1";
export const SHENLUN_TEMPLATE_SCHEMA_VERSION = 1;

export interface ShenlunTemplateDraft {
  templateId: string;
  questionKey: string | null;
  genre: ShenlunTemplateGenre;
  values: Record<string, string>;
  bases: [string, string, string];
  updatedAt: number;
}

export interface ShenlunSavedTemplate extends ShenlunTemplateDraft {
  id: string;
  name: string;
  createdAt: number;
  useCount: number;
}

export interface ShenlunTemplateStoreV1 {
  schemaVersion: typeof SHENLUN_TEMPLATE_SCHEMA_VERSION;
  drafts: Record<string, ShenlunTemplateDraft>;
  saved: ShenlunSavedTemplate[];
}

export interface ShenlunTemplateAnalysis {
  requiredTotal: number;
  requiredFilled: number;
  complete: boolean;
  missingLabels: string[];
  keywordMissing: string[];
  duplicatePointPairs: Array<[number, number]>;
  mixedPackaging: boolean;
  basisMissing: number[];
  warnings: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asNumber(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function parseBases(value: unknown): [string, string, string] {
  if (!Array.isArray(value)) return ["", "", ""];
  return [asString(value[0]), asString(value[1]), asString(value[2])];
}

function parseValues(value: unknown): Record<string, string> {
  if (!isRecord(value)) return {};
  const result: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === "string") result[key] = entry;
  }
  return result;
}

function parseDraft(value: unknown): ShenlunTemplateDraft | null {
  if (!isRecord(value)) return null;
  const templateId = asString(value.templateId);
  if (!templateId) return null;
  return {
    templateId,
    questionKey:
      typeof value.questionKey === "string" && value.questionKey.length > 0
        ? value.questionKey
        : null,
    genre: asString(value.genre) as ShenlunTemplateGenre,
    values: parseValues(value.values),
    bases: parseBases(value.bases),
    updatedAt: asNumber(value.updatedAt),
  };
}

function parseSaved(value: unknown): ShenlunSavedTemplate | null {
  const draft = parseDraft(value);
  if (!draft || !isRecord(value)) return null;
  const id = asString(value.id);
  const name = asString(value.name);
  if (!id || !name) return null;
  return {
    ...draft,
    id,
    name,
    createdAt: asNumber(value.createdAt),
    useCount: asNumber(value.useCount),
  };
}

export function createEmptyShenlunTemplateStore(): ShenlunTemplateStoreV1 {
  return {
    schemaVersion: SHENLUN_TEMPLATE_SCHEMA_VERSION,
    drafts: {},
    saved: [],
  };
}

export function parseShenlunTemplateStore(
  raw: string | null,
): ShenlunTemplateStoreV1 {
  if (!raw) return createEmptyShenlunTemplateStore();
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return createEmptyShenlunTemplateStore();
  }
  if (!isRecord(parsed)) return createEmptyShenlunTemplateStore();
  if (parsed.schemaVersion !== SHENLUN_TEMPLATE_SCHEMA_VERSION) {
    return createEmptyShenlunTemplateStore();
  }
  const drafts: Record<string, ShenlunTemplateDraft> = {};
  if (isRecord(parsed.drafts)) {
    for (const [key, value] of Object.entries(parsed.drafts)) {
      const draft = parseDraft(value);
      if (draft && key) drafts[key] = draft;
    }
  }
  const saved: ShenlunSavedTemplate[] = [];
  if (Array.isArray(parsed.saved)) {
    for (const value of parsed.saved) {
      const template = parseSaved(value);
      if (template) saved.push(template);
    }
  }
  return {
    schemaVersion: SHENLUN_TEMPLATE_SCHEMA_VERSION,
    drafts,
    saved,
  };
}

export function serializeShenlunTemplateStore(
  store: ShenlunTemplateStoreV1,
): string {
  return JSON.stringify(store);
}

export function shenlunTemplateDraftKey(
  templateId: string,
  questionKey: string | null,
): string {
  return `${templateId}::${questionKey ?? "none"}`;
}

export function createShenlunTemplateDraft(
  template: ShenlunTemplate,
  questionKey: string | null,
  now = Date.now(),
): ShenlunTemplateDraft {
  return {
    templateId: template.templateId,
    questionKey,
    genre: "议论文",
    values: {},
    bases: ["", "", ""],
    updatedAt: now,
  };
}

export function upsertShenlunTemplateDraft(
  store: ShenlunTemplateStoreV1,
  draft: ShenlunTemplateDraft,
  now = Date.now(),
): ShenlunTemplateStoreV1 {
  const key = shenlunTemplateDraftKey(draft.templateId, draft.questionKey);
  return {
    ...store,
    drafts: {
      ...store.drafts,
      [key]: { ...draft, updatedAt: now },
    },
  };
}

export function saveShenlunTemplate(
  store: ShenlunTemplateStoreV1,
  draft: ShenlunTemplateDraft,
  name: string,
  options: { id?: string; now?: number } = {},
): { store: ShenlunTemplateStoreV1; saved: ShenlunSavedTemplate } {
  const now = options.now ?? Date.now();
  const trimmed = name.trim();
  const id =
    options.id ??
    `user-${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const existing = store.saved.find((item) => item.id === id);
  const saved: ShenlunSavedTemplate = {
    ...draft,
    id,
    name: trimmed || "未命名模板",
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    useCount: existing?.useCount ?? 0,
  };
  const next = existing
    ? store.saved.map((item) => (item.id === id ? saved : item))
    : [...store.saved, saved];
  return {
    store: { ...store, saved: next },
    saved,
  };
}

export function deleteShenlunSavedTemplate(
  store: ShenlunTemplateStoreV1,
  id: string,
): ShenlunTemplateStoreV1 {
  return { ...store, saved: store.saved.filter((item) => item.id !== id) };
}

export function incrementShenlunTemplateUsage(
  store: ShenlunTemplateStoreV1,
  id: string,
): ShenlunTemplateStoreV1 {
  return {
    ...store,
    saved: store.saved.map((item) =>
      item.id === id ? { ...item, useCount: item.useCount + 1 } : item,
    ),
  };
}

export function fillShenlunTemplateDraft(
  draft: ShenlunTemplateDraft,
  values: Record<string, string>,
): ShenlunTemplateDraft {
  return {
    ...draft,
    values: { ...draft.values, ...values },
    updatedAt: Date.now(),
  };
}

function normalize(text: string): string {
  return text.replace(/[\s，。；：、！？,.!?;:""''“”‘’（）()【】[\]-]/gu, "");
}

function bigrams(text: string): Set<string> {
  const normalized = normalize(text);
  const result = new Set<string>();
  for (let index = 0; index < normalized.length - 1; index += 1) {
    result.add(normalized.slice(index, index + 2));
  }
  return result;
}

function similarity(left: string, right: string): number {
  const a = bigrams(left);
  const b = bigrams(right);
  if (a.size === 0 || b.size === 0) return 0;
  let overlap = 0;
  for (const item of a) {
    if (b.has(item)) overlap += 1;
  }
  return overlap / (a.size + b.size - overlap);
}

const PACKAGING_SUFFIXES = [
  "下功夫",
  "谋突破",
  "见真章",
  "做文章",
  "动真格",
  "求实效",
] as const;

function packagingKinds(texts: readonly string[]): Set<string> {
  const result = new Set<string>();
  for (const text of texts) {
    for (const suffix of PACKAGING_SUFFIXES) {
      if (text.includes(suffix)) result.add(suffix);
    }
  }
  return result;
}

export function analyzeShenlunTemplateDraft(input: {
  template: ShenlunTemplate;
  draft: ShenlunTemplateDraft;
  keywords?: readonly string[];
}): ShenlunTemplateAnalysis {
  const { template, draft, keywords = [] } = input;
  const required = template.fields.filter((field) => field.required);
  const missingLabels = required
    .filter((field) => (draft.values[field.id] ?? "").trim().length === 0)
    .map((field) => field.label);
  const requiredFilled = required.length - missingLabels.length;
  const title = draft.values.title ?? "";
  const thesis = draft.values.thesis ?? "";
  const points = [
    draft.values["point-1"] ?? "",
    draft.values["point-2"] ?? "",
    draft.values["point-3"] ?? "",
  ];

  const keywordParts = Array.from(
    new Set(
      keywords
        .flatMap((keyword) => keyword.split("/"))
        .map((keyword) => keyword.trim())
        .filter((keyword) => keyword.length > 0),
    ),
  );
  const keywordMissing = keywordParts.filter(
    (keyword) => !`${title}${thesis}`.includes(keyword),
  );

  const duplicatePointPairs: Array<[number, number]> = [];
  for (let left = 0; left < points.length; left += 1) {
    for (let right = left + 1; right < points.length; right += 1) {
      if (similarity(points[left] ?? "", points[right] ?? "") >= 0.55) {
        duplicatePointPairs.push([left + 1, right + 1]);
      }
    }
  }

  const mixedPackaging = packagingKinds(points).size > 1;
  const basisMissing = points
    .map((point, index) => (point.trim().length > 0 && draft.bases[index]?.trim().length === 0 ? index + 1 : 0))
    .filter((index) => index > 0);

  const warnings: string[] = [];
  if (missingLabels.length > 0) {
    warnings.push(`还差 ${missingLabels.length} 个必填槽位：${missingLabels.join("、")}`);
  }
  if (keywordMissing.length > 0) {
    warnings.push(`标题/总论点可能漏了题干关键词：${keywordMissing.join("、")}`);
  }
  if (duplicatePointPairs.length > 0) {
    warnings.push(
      `分论点可能重复：第 ${duplicatePointPairs
        .map(([left, right]) => `${left} 与 ${right}`)
        .join("、")} 条`,
    );
  }
  if (mixedPackaging) {
    warnings.push("三条分论点用了不止一套包装（下功夫/谋突破/见真章…），建议统一。");
  }
  if (basisMissing.length > 0) {
    warnings.push(`第 ${basisMissing.join("、")} 条分论点还没有材料依据。`);
  }

  return {
    requiredTotal: required.length,
    requiredFilled,
    complete: requiredFilled === required.length,
    missingLabels,
    keywordMissing,
    duplicatePointPairs,
    mixedPackaging,
    basisMissing,
    warnings,
  };
}

export function shenlunTemplateDraftToOutline(
  template: ShenlunTemplate,
  draft: ShenlunTemplateDraft,
): {
  themeType: ShenlunTemplateThemeType;
  title: string;
  thesis: string;
  points: [string, string, string];
  bases: [string, string, string];
} {
  return {
    themeType: template.themeType,
    title: draft.values.title ?? "",
    thesis: draft.values.thesis ?? "",
    points: [
      draft.values["point-1"] ?? "",
      draft.values["point-2"] ?? "",
      draft.values["point-3"] ?? "",
    ],
    bases: draft.bases,
  };
}
