import type {
  ShenlunBankManifest,
  ShenlunBankManifestQuestion,
} from "@kg/tutorial";
import type { ShenlunBankStats } from "./shenlun-bank-stats.ts";

export const SHENLUN_BANK_STATE_FILTERS = [
  "all",
  "not-started",
  "drafting",
  "pending",
  "weak",
  "reviewed",
] as const;
export type ShenlunBankStateFilter =
  (typeof SHENLUN_BANK_STATE_FILTERS)[number];

export const SHENLUN_BANK_SORTS = ["default", "weak", "recent"] as const;
export type ShenlunBankSort = (typeof SHENLUN_BANK_SORTS)[number];

export const SHENLUN_BANK_STATE_LABELS: Record<
  ShenlunBankStateFilter,
  string
> = {
  all: "全部",
  "not-started": "未做",
  drafting: "有草稿",
  pending: "待自评",
  weak: "待改进",
  reviewed: "已复盘",
};

export const SHENLUN_BANK_SORT_LABELS: Record<ShenlunBankSort, string> = {
  default: "默认顺序",
  weak: "待改进优先",
  recent: "最近活动",
};

function matchesState(
  filter: ShenlunBankStateFilter,
  questionKey: string,
  stats: ShenlunBankStats,
): boolean {
  if (filter === "all") return true;
  const state = stats.questionStates[questionKey];
  if (!state) return filter === "not-started";
  if (filter === "not-started") return state.stage === "not-started";
  if (filter === "drafting") {
    return state.stage === "drafting" || state.hasDraft;
  }
  if (filter === "pending") return state.unreviewedPointIds.length > 0;
  if (filter === "weak") return state.weakPointIds.length > 0;
  return state.stage === "reviewed" || state.stage === "ready-to-revise";
}

function activityAt(
  questionKey: string,
  stats: ShenlunBankStats,
): number {
  const latest = stats.questionStates[questionKey]?.latest;
  if (!latest) return -1;
  return latest.reviewCompletedAt ?? latest.submittedAt;
}

/**
 * 题库筛选 / 排序（M64.2，纯函数）
 *
 * 只读 buildShenlunBankStats 的逐题状态；不改变 manifest 顺序以外的口径。
 * state：
 *  - drafting 包含「已有 attempt 的改写/重做草稿」；
 *  - pending 只看最新一稿未自评要点；
 *  - weak 只看最新一稿 partial/missed 要点。
 */
export function filterShenlunBankQuestions({
  questions,
  stats,
  type = null,
  year = null,
  state = "all",
  sort = "default",
}: {
  questions: readonly ShenlunBankManifestQuestion[];
  stats: ShenlunBankStats;
  type?: string | null;
  year?: number | null;
  state?: ShenlunBankStateFilter;
  sort?: ShenlunBankSort;
}): ShenlunBankManifestQuestion[] {
  const filtered = questions.filter((question) => {
    if (type !== null && question.questionType !== type) return false;
    if (year !== null && question.year !== year) return false;
    return matchesState(state, question.questionKey, stats);
  });

  if (sort === "default") return filtered;

  return [...filtered].sort((left, right) => {
    if (sort === "recent") {
      const delta =
        activityAt(right.questionKey, stats) -
        activityAt(left.questionKey, stats);
      if (delta !== 0) return delta;
    } else {
      const leftWeak =
        stats.questionStates[left.questionKey]?.weakPointIds.length ?? 0;
      const rightWeak =
        stats.questionStates[right.questionKey]?.weakPointIds.length ?? 0;
      if (rightWeak !== leftWeak) return rightWeak - leftWeak;
      const delta =
        activityAt(right.questionKey, stats) -
        activityAt(left.questionKey, stats);
      if (delta !== 0) return delta;
    }
    if (left.year !== right.year) return right.year - left.year;
    return left.ordinal - right.ordinal;
  });
}

/** 逐题行动优先级：待改进 > 待自评 > 草稿 > 未做 > 其他可续 > 已复盘。 */
function questionPriority(
  questionKey: string,
  stats: ShenlunBankStats,
): number {
  const state = stats.questionStates[questionKey];
  if (!state) return 3;
  if (state.weakPointIds.length > 0) return 0;
  if (state.unreviewedPointIds.length > 0) return 1;
  if (state.stage === "drafting" || state.hasDraft) return 2;
  if (state.stage === "not-started") return 3;
  if (state.stage === "reviewed" || state.stage === "ready-to-revise") {
    return 5;
  }
  return 4;
}

/** 题库「下一题」：按行动优先级取第一题。 */
export function pickShenlunBankNextQuestion(
  questions: readonly ShenlunBankManifestQuestion[],
  stats: ShenlunBankStats,
): ShenlunBankManifestQuestion | null {
  if (questions.length === 0) return null;
  return questions.reduce((best, question) =>
    questionPriority(question.questionKey, stats) <
    questionPriority(best.questionKey, stats)
      ? question
      : best,
  );
}

/**
 * 连续训练队列：跨卷、跨题型，取当前筛选内行动优先级最高的一批。
 * 同一优先级保持当前筛选顺序（稳定排序）。
 */
export function orderShenlunQueue(
  questions: readonly ShenlunBankManifestQuestion[],
  stats: ShenlunBankStats,
  limit = 10,
): ShenlunBankManifestQuestion[] {
  return [...questions]
    .sort(
      (left, right) =>
        questionPriority(left.questionKey, stats) -
        questionPriority(right.questionKey, stats),
    )
    .slice(0, Math.max(0, limit));
}

export function isShenlunBankStateFilter(
  value: unknown,
): value is ShenlunBankStateFilter {
  return (
    typeof value === "string" &&
    (SHENLUN_BANK_STATE_FILTERS as readonly string[]).includes(value)
  );
}

export function isShenlunBankSort(value: unknown): value is ShenlunBankSort {
  return (
    typeof value === "string" &&
    (SHENLUN_BANK_SORTS as readonly string[]).includes(value)
  );
}
