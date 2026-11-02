/**
 * 统计口径（M20 SS2）
 *
 * 纯函数，`now` 由调用方注入；组件不得各算一套。
 * - 今日已练：本地日 attempt 数（含重复作答）
 * - 累计正确率：correct / attempts；0 显示 —
 * - 待重练：wrong 中最近一次作答为错、且仍在当前题库的题数
 * - 中位用时：只取 elapsedMs > 0
 * - 连续天数：从今天/昨天回溯
 * - 14 天活跃：本地日切桶
 */
import type {
  SuansuanBankIndex,
  SuansuanDayBucket,
  SuansuanNextAction,
  SuansuanStats,
  SuansuanStorageV1,
  SuansuanType,
  SuansuanTypeStats,
} from "./types.ts";
import { SUANSUAN_TYPES } from "./bank-index.ts";
import {
  SUANSUAN_MAX_REVIEW_IDS,
  suansuanConfigLabel,
  suansuanDrillHref,
} from "./session.ts";
import { SUANSUAN_TYPE_LABELS } from "./methods.ts";
import { typeFromQuestionId } from "./storage.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
const MIN_TYPE_SAMPLE = 5;

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

export function localDateKey(timestamp: number): string {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function localDayStart(timestamp: number): number {
  const date = new Date(timestamp);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function shiftLocalDays(timestamp: number, days: number): number {
  const date = new Date(timestamp);
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + days,
  ).getTime();
}

export function medianOfPositive(values: readonly number[]): number | null {
  const positive = values.filter((value) => value > 0).sort((a, b) => a - b);
  if (positive.length === 0) return null;
  const middle = Math.floor(positive.length / 2);
  if (positive.length % 2 === 1) return positive[middle] ?? null;
  const left = positive[middle - 1];
  const right = positive[middle];
  if (left === undefined || right === undefined) return null;
  return Math.round((left + right) / 2);
}

export function suansuanAccuracy(
  correct: number,
  attempts: number,
): number | null {
  return attempts === 0 ? null : correct / attempts;
}

export function suansuanPercentText(accuracy: number | null): string {
  return accuracy === null ? "—" : `${(accuracy * 100).toFixed(1)}%`;
}

interface FlatAttempt {
  questionId: string;
  at: number;
  correct: boolean;
  elapsedMs: number;
}

function flattenAttempts(storage: SuansuanStorageV1): FlatAttempt[] {
  const flat: FlatAttempt[] = [];
  for (const [questionId, attempts] of Object.entries(storage.attempts)) {
    for (const attempt of attempts) {
      flat.push({
        questionId,
        at: attempt.at,
        correct: attempt.correct,
        elapsedMs: attempt.elapsedMs,
      });
    }
  }
  return flat;
}

function emptyTypeStats(): Record<SuansuanType, SuansuanTypeStats> {
  const result = {} as Record<SuansuanType, SuansuanTypeStats>;
  for (const type of SUANSUAN_TYPES) {
    result[type] = {
      type,
      attempts: 0,
      correct: 0,
      accuracy: null,
      medianElapsedMs: null,
      wrongCount: 0,
    };
  }
  return result;
}

function computeStreak(dates: ReadonlySet<string>, now: number): number {
  const todayKey = localDateKey(now);
  let cursor: number;
  if (dates.has(todayKey)) {
    cursor = localDayStart(now);
  } else {
    const yesterdayKey = localDateKey(shiftLocalDays(now, -1));
    if (!dates.has(yesterdayKey)) return 0;
    cursor = shiftLocalDays(now, -1);
  }
  let streak = 0;
  while (dates.has(localDateKey(cursor))) {
    streak += 1;
    cursor = shiftLocalDays(cursor, -1);
  }
  return streak;
}

function last14Days(flat: readonly FlatAttempt[], now: number): SuansuanDayBucket[] {
  const counts = new Map<string, number>();
  for (const attempt of flat) {
    const key = localDateKey(attempt.at);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const buckets: SuansuanDayBucket[] = [];
  for (let offset = 13; offset >= 0; offset -= 1) {
    const date = shiftLocalDays(now, -offset);
    const key = localDateKey(date);
    buckets.push({ date: key, count: counts.get(key) ?? 0 });
  }
  return buckets;
}

function pickStartType(
  stats: Record<SuansuanType, SuansuanTypeStats>,
  totalAttempts: number,
): { type: SuansuanType; reason: string } {
  if (totalAttempts === 0) {
    return { type: "sum", reason: "还没有练习记录（n=0），先练求和" };
  }
  const candidates = SUANSUAN_TYPES.map((type) => stats[type])
    .filter((entry) => entry.attempts >= MIN_TYPE_SAMPLE)
    .sort((left, right) => {
      const leftAccuracy = left.accuracy ?? 0;
      const rightAccuracy = right.accuracy ?? 0;
      if (leftAccuracy !== rightAccuracy) return leftAccuracy - rightAccuracy;
      return SUANSUAN_TYPES.indexOf(left.type) - SUANSUAN_TYPES.indexOf(right.type);
    });
  const best = candidates[0];
  if (best === undefined) {
    return { type: "sum", reason: "样本不足（n<5），先练求和" };
  }
  return {
    type: best.type,
    reason: `${SUANSUAN_TYPE_LABELS[best.type]}：n=${best.attempts}、正确率 ${suansuanPercentText(
      best.accuracy,
    )}`,
  };
}

function nextActionFor(
  storage: SuansuanStorageV1,
  knownIds: ReadonlySet<string>,
  stats: Record<SuansuanType, SuansuanTypeStats>,
  totalAttempts: number,
): SuansuanNextAction {
  const wrongEntries = Object.values(storage.wrong).sort(
    (left, right) => right.lastWrongAt - left.lastWrongAt,
  );
  const knownWrongEntries = wrongEntries.filter((entry) =>
    knownIds.has(entry.questionId),
  );
  const reviewIds = knownWrongEntries
    .slice(0, SUANSUAN_MAX_REVIEW_IDS)
    .map((entry) => entry.questionId);
  const unknownCount = wrongEntries.length - knownWrongEntries.length;

  if (reviewIds.length > 0) {
    const config = {
      mode: "review" as const,
      practiceMode: storage.settings.practiceMode,
      cohort: "mixed" as const,
      assignment: null,
      type: null,
      count: reviewIds.length,
      seed: "review",
      ids: reviewIds,
    };
    const unknownNote =
      unknownCount > 0 ? `（另有 ${unknownCount} 题不在当前题库，已跳过）` : "";
    return {
      kind: "review",
      ids: reviewIds,
      href: suansuanDrillHref(config),
      reason: `待重练 ${reviewIds.length} 题${unknownNote}`,
      wrongCount: reviewIds.length,
      unknownCount,
    };
  }

  const lastConfig = storage.lastConfig;
  if (lastConfig !== null && lastConfig.mode !== "review") {
    return {
      kind: "continue",
      config: lastConfig,
      href: suansuanDrillHref(lastConfig),
      reason: `上次：${suansuanConfigLabel(lastConfig)}`,
    };
  }

  const start = pickStartType(stats, totalAttempts);
  const config = {
    mode: "type" as const,
    practiceMode: storage.settings.practiceMode,
    cohort: "mixed" as const,
    assignment: null,
    type: start.type,
    count: 10,
    seed: "start",
    ids: [],
  };
  return {
    kind: "start",
    type: start.type,
    href: suansuanDrillHref(config),
    reason: start.reason,
  };
}

export function buildSuansuanStats(
  storage: SuansuanStorageV1,
  index: Pick<SuansuanBankIndex, "questionIds">,
  now: number = Date.now(),
): SuansuanStats {
  const knownIds = new Set(index.questionIds);
  const flat = flattenAttempts(storage);
  const todayKey = localDateKey(now);
  const todayCount = flat.filter(
    (attempt) => localDateKey(attempt.at) === todayKey,
  ).length;
  const totalAttempts = flat.length;
  const correctCount = flat.filter((attempt) => attempt.correct).length;

  const byType = emptyTypeStats();
  const elapsedByType = new Map<SuansuanType, number[]>();
  for (const type of SUANSUAN_TYPES) elapsedByType.set(type, []);
  for (const attempt of flat) {
    const type = typeFromQuestionId(attempt.questionId);
    if (type === null) continue;
    const entry = byType[type];
    entry.attempts += 1;
    if (attempt.correct) entry.correct += 1;
    if (attempt.elapsedMs > 0) {
      elapsedByType.get(type)?.push(attempt.elapsedMs);
    }
  }
  for (const type of SUANSUAN_TYPES) {
    const entry = byType[type];
    entry.accuracy = suansuanAccuracy(entry.correct, entry.attempts);
    entry.medianElapsedMs = medianOfPositive(elapsedByType.get(type) ?? []);
  }

  let wrongCount = 0;
  let unknownWrongCount = 0;
  for (const entry of Object.values(storage.wrong)) {
    if (knownIds.has(entry.questionId)) {
      wrongCount += 1;
      const type = typeFromQuestionId(entry.questionId);
      if (type !== null) byType[type].wrongCount += 1;
    } else {
      unknownWrongCount += 1;
    }
  }

  const dates = new Set(flat.map((attempt) => localDateKey(attempt.at)));

  return {
    todayCount,
    totalAttempts,
    correctCount,
    accuracy: suansuanAccuracy(correctCount, totalAttempts),
    wrongCount,
    unknownWrongCount,
    medianElapsedMs: medianOfPositive(flat.map((attempt) => attempt.elapsedMs)),
    streakDays: computeStreak(dates, now),
    last14Days: last14Days(flat, now),
    byType,
    nextAction: nextActionFor(storage, knownIds, byType, totalAttempts),
  };
}

/** 仅供测试/调试：本地日差（ms） */
export function localDayDiff(from: number, to: number): number {
  return Math.round((localDayStart(to) - localDayStart(from)) / DAY_MS);
}
