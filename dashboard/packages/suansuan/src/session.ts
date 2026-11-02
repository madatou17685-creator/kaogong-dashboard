/**
 * 会话选择（M20 SS2）
 *
 * - URL 参数 → SuansuanConfig；坏参数返回 error
 * - 整套固定 47 题（按库序）；单题型 count 1–50；错题 ids 1–50
 * - 种子洗牌（xmur3 + mulberry32）：同 seed 同序
 * - 未知题 id 在 review 模式过滤并回报
 */
import type {
  SuansuanBankIndex,
  SuansuanCohort,
  SuansuanConfig,
  SuansuanConfigParseResult,
  SuansuanMode,
  SuansuanPracticeMode,
  SuansuanSelectionResult,
  SuansuanType,
} from "./types.ts";
import { SUANSUAN_TYPE_LABELS } from "./methods.ts";

export const SUANSUAN_ASSIGNMENT_COUNT = 47;
export const SUANSUAN_MAX_TYPE_COUNT = 50;
export const SUANSUAN_MAX_REVIEW_IDS = 50;
export const SUANSUAN_DEFAULT_TYPE_COUNT = 10;
export const SUANSUAN_DEFAULT_SEED = "default";

const MODES: readonly SuansuanMode[] = ["assignment", "type", "review"];
const PRACTICE_MODES: readonly SuansuanPracticeMode[] = ["practice", "timed"];
const TYPES: readonly SuansuanType[] = [
  "sum",
  "subtract",
  "multiply",
  "divide",
  "compare",
  "assume",
];
const ID_PATTERN =
  /^ss-(61|62)-(\d{2})-(sum|subtract|multiply|divide|compare|assume)-(\d{2})$/;
const SEED_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const POSITIVE_INT = /^\d+$/;

export type SuansuanSearchParams =
  | URLSearchParams
  | Record<string, string | string[] | undefined>;

export interface SuansuanQuestionIdParts {
  cohort: SuansuanCohort;
  assignment: number;
  type: SuansuanType;
  index: number;
}

export function parseSuansuanQuestionId(
  id: string,
): SuansuanQuestionIdParts | null {
  const match = ID_PATTERN.exec(id);
  if (match === null) return null;
  const cohort = match[1] === "61" ? 61 : 62;
  const assignment = Number(match[2]);
  const type = match[3] as SuansuanType;
  const index = Number(match[4]);
  if (!Number.isInteger(assignment) || !Number.isInteger(index)) return null;
  return { cohort, assignment, type, index };
}

function readParam(params: SuansuanSearchParams, key: string): string | null {
  if (params instanceof URLSearchParams) return params.get(key);
  const value = params[key];
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

function isMode(value: string | null): value is SuansuanMode {
  return value !== null && (MODES as readonly string[]).includes(value);
}

function isPracticeMode(value: string | null): value is SuansuanPracticeMode {
  return (
    value !== null && (PRACTICE_MODES as readonly string[]).includes(value)
  );
}

function isType(value: string | null): value is SuansuanType {
  return value !== null && (TYPES as readonly string[]).includes(value);
}

function parseIntParam(
  raw: string | null,
  fallback: number | null,
): number | null {
  if (raw === null) return fallback;
  if (!POSITIVE_INT.test(raw)) return null;
  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : null;
}

/**
 * 解析 drill URL 参数。
 *
 * - `mode` 必填：assignment / type / review
 * - `practice` 缺省 practice；非法值报错
 * - assignment：cohort 61/62 + assignment 1..14；count 固定 47
 * - type：type 必填；cohort 缺省 mixed；count 缺省 10、范围 1..50
 * - review：ids 逗号分隔、1..50 个；未知格式的 id 直接丢弃
 * - seed 缺省 "default"；只允许字母数字/下划线/连字符，最长 64
 */
export function parseSuansuanConfig(
  params: SuansuanSearchParams,
): SuansuanConfigParseResult {
  const modeRaw = readParam(params, "mode");
  if (!isMode(modeRaw)) {
    return { ok: false, error: "mode 必须是 assignment / type / review" };
  }

  const practiceRaw = readParam(params, "practice");
  if (practiceRaw !== null && !isPracticeMode(practiceRaw)) {
    return { ok: false, error: "practice 必须是 practice 或 timed" };
  }
  const practiceMode: SuansuanPracticeMode = practiceRaw ?? "practice";

  const seedRaw = readParam(params, "seed");
  const seed = seedRaw === null || seedRaw.length === 0 ? SUANSUAN_DEFAULT_SEED : seedRaw;
  if (!SEED_PATTERN.test(seed)) {
    return { ok: false, error: "seed 只允许 1–64 位字母、数字、下划线或连字符" };
  }

  if (modeRaw === "assignment") {
    const cohortRaw = readParam(params, "cohort");
    if (cohortRaw !== "61" && cohortRaw !== "62") {
      return { ok: false, error: "整套练习的 cohort 必须是 61 或 62" };
    }
    const assignment = parseIntParam(readParam(params, "assignment"), null);
    if (assignment === null || assignment < 1 || assignment > 14) {
      return { ok: false, error: "assignment 必须是 1–14 的整数" };
    }
    return {
      ok: true,
      config: {
        mode: modeRaw,
        practiceMode,
        cohort: cohortRaw === "61" ? 61 : 62,
        assignment,
        type: null,
        count: SUANSUAN_ASSIGNMENT_COUNT,
        seed,
        ids: [],
      },
    };
  }

  if (modeRaw === "type") {
    const typeRaw = readParam(params, "type");
    if (!isType(typeRaw)) {
      return {
        ok: false,
        error: "type 必须是 sum / subtract / multiply / divide / compare / assume",
      };
    }
    const cohortRaw = readParam(params, "cohort");
    if (
      cohortRaw !== null &&
      cohortRaw !== "61" &&
      cohortRaw !== "62" &&
      cohortRaw !== "mixed"
    ) {
      return { ok: false, error: "cohort 必须是 61 / 62 / mixed" };
    }
    const assignment = parseIntParam(readParam(params, "assignment"), null);
    if (assignment !== null && (assignment < 1 || assignment > 14)) {
      return { ok: false, error: "assignment 必须是 1–14 的整数" };
    }
    const count = parseIntParam(
      readParam(params, "count"),
      SUANSUAN_DEFAULT_TYPE_COUNT,
    );
    if (count === null || count < 1 || count > SUANSUAN_MAX_TYPE_COUNT) {
      return {
        ok: false,
        error: `count 必须是 1–${SUANSUAN_MAX_TYPE_COUNT} 的整数`,
      };
    }
    return {
      ok: true,
      config: {
        mode: modeRaw,
        practiceMode,
        cohort:
          cohortRaw === "61" ? 61 : cohortRaw === "62" ? 62 : "mixed",
        assignment,
        type: typeRaw,
        count,
        seed,
        ids: [],
      },
    };
  }

  const idsRaw = readParam(params, "ids");
  if (idsRaw === null || idsRaw.trim().length === 0) {
    return { ok: false, error: "错题重练需要 ids" };
  }
  const tokens = idsRaw
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const token of tokens) {
    if (seen.has(token)) continue;
    seen.add(token);
    unique.push(token);
  }
  if (unique.length > SUANSUAN_MAX_REVIEW_IDS) {
    return { ok: false, error: `错题重练最多 ${SUANSUAN_MAX_REVIEW_IDS} 题` };
  }
  const ids = unique.filter((id) => parseSuansuanQuestionId(id) !== null);
  if (ids.length === 0) {
    return { ok: false, error: "ids 里没有可用的题 id" };
  }
  return {
    ok: true,
    config: {
      mode: modeRaw,
      practiceMode,
      cohort: "mixed",
      assignment: null,
      type: null,
      count: ids.length,
      seed,
      ids,
    },
  };
}

// ---------------------------------------------------------------------------
// 种子洗牌
// ---------------------------------------------------------------------------

/** xmur3：把字符串种子散列为 32 位整数 */
export function xmur3Seed(seed: string): () => number {
  let hash = 1779033703 ^ seed.length;
  for (let index = 0; index < seed.length; index += 1) {
    hash = Math.imul(hash ^ seed.charCodeAt(index), 3432918353);
    hash = (hash << 13) | (hash >>> 19);
  }
  return () => {
    hash = Math.imul(hash ^ (hash >>> 16), 2246822507);
    hash = Math.imul(hash ^ (hash >>> 13), 3266489909);
    hash ^= hash >>> 16;
    return hash >>> 0;
  };
}

/** mulberry32：确定性 PRNG，返回 [0, 1) */
export function mulberry32(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleSuansuanIds(
  ids: readonly string[],
  seed: string,
): string[] {
  const random = mulberry32(xmur3Seed(seed)());
  const output = [...ids];
  for (let index = output.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    const current = output[index];
    const other = output[swapIndex];
    if (current === undefined || other === undefined) continue;
    output[index] = other;
    output[swapIndex] = current;
  }
  return output;
}

// ---------------------------------------------------------------------------
// 选题
// ---------------------------------------------------------------------------

export type SuansuanIndexLike = Pick<SuansuanBankIndex, "questionIds">;

export function selectSuansuanSession(
  index: SuansuanIndexLike,
  config: SuansuanConfig,
): SuansuanSelectionResult {
  if (config.mode === "review") {
    const known = new Set(index.questionIds);
    const ids = config.ids
      .filter((id) => known.has(id))
      .slice(0, SUANSUAN_MAX_REVIEW_IDS);
    const droppedUnknown = config.ids.filter((id) => !known.has(id));
    if (ids.length === 0) {
      return { ok: false, error: "没有可重练的题（题库已更新）" };
    }
    return { ok: true, ids, droppedUnknown };
  }

  const candidates = index.questionIds.filter((id) => {
    const parts = parseSuansuanQuestionId(id);
    if (parts === null) return false;
    if (config.mode === "assignment") {
      return parts.cohort === config.cohort && parts.assignment === config.assignment;
    }
    if (config.type !== null && parts.type !== config.type) return false;
    if (config.cohort !== "mixed" && parts.cohort !== config.cohort) return false;
    if (config.assignment !== null && parts.assignment !== config.assignment) {
      return false;
    }
    return true;
  });

  if (candidates.length === 0) {
    return { ok: false, error: "没有匹配的题目" };
  }
  if (config.mode === "assignment") {
    return { ok: true, ids: candidates, droppedUnknown: [] };
  }
  const shuffled = shuffleSuansuanIds(candidates, config.seed);
  return {
    ok: true,
    ids: shuffled.slice(0, config.count),
    droppedUnknown: [],
  };
}

// ---------------------------------------------------------------------------
// URL 与标签
// ---------------------------------------------------------------------------

export function suansuanDrillHref(config: SuansuanConfig): string {
  const params = new URLSearchParams();
  params.set("mode", config.mode);
  params.set("practice", config.practiceMode);
  if (config.mode === "assignment") {
    params.set("cohort", String(config.cohort));
    params.set("assignment", String(config.assignment ?? 1));
  } else if (config.mode === "type") {
    params.set("cohort", String(config.cohort));
    if (config.type !== null) params.set("type", config.type);
    params.set("count", String(config.count));
    if (config.assignment !== null) {
      params.set("assignment", String(config.assignment));
    }
  } else {
    params.set("ids", config.ids.join(","));
  }
  params.set("seed", config.seed);
  return `/suansuan/drill?${params.toString()}`;
}

const CHINESE_NUMBERS = [
  "一",
  "二",
  "三",
  "四",
  "五",
  "六",
  "七",
  "八",
  "九",
  "十",
  "十一",
  "十二",
  "十三",
  "十四",
] as const;

export function suansuanAssignmentLabel(assignment: number): string {
  return `作业${CHINESE_NUMBERS[assignment - 1] ?? String(assignment)}`;
}

export function suansuanConfigLabel(config: SuansuanConfig): string {
  const suffix = config.practiceMode === "timed" ? " · 计时" : "";
  if (config.mode === "assignment") {
    return `${config.cohort}期${suansuanAssignmentLabel(
      config.assignment ?? 1,
    )} · 整套${suffix}`;
  }
  if (config.mode === "type") {
    const cohort = config.cohort === "mixed" ? "混合" : `${config.cohort}期`;
    const type = config.type === null ? "单题型" : SUANSUAN_TYPE_LABELS[config.type];
    return `${cohort} · ${type} · ${config.count} 题${suffix}`;
  }
  return `错题重练 · ${config.count} 题${suffix}`;
}
