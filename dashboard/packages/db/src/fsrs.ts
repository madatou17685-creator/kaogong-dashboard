/**
 * 共享纯函数 FSRS（Free Spaced Repetition Scheduler）调度模块
 *
 * 严格约束：
 *  - 零 Node / SQLite / DOM 依赖，可同时被 @kg/db 服务端与 @kg/web 客户端复用；
 *  - 基于开源权威库 `ts-fsrs`（v5.4.x / FSRS-6 参数），关闭 fuzz 以保证调度可复现、可预测；
 *  - 遵循 Node.js 24 `--experimental-strip-types` 规范（type-only import、无 enum、显式 .ts）。
 */

import {
  Rating,
  State,
  createEmptyCard,
  fsrs,
  generatorParameters,
  type Card,
  type Grade,
} from "ts-fsrs";
import {
  getModuleSpeedBudgetSec,
  type ExamPreset,
} from "./exam-presets-pure.ts";

export const FSRS_DAY_MS = 24 * 60 * 60 * 1000;
export const XINGCE_DEFAULT_MAX_INTERVAL_DAYS = 90;
export const SHENLUN_DEFAULT_MAX_INTERVAL_DAYS = 60;
export const XINGCE_LEECH_LAPSE_THRESHOLD = 3;
export const XINGCE_LEECH_CLEAR_STREAK = 3;
export const XINGCE_GRADUATION_STREAK = 4;
export const XINGCE_GRADUATION_MIN_STABILITY_DAYS = 14;

/** 答对但自标以下标签时，降档为 Rating.Hard 并防止虚假过关 */
export const XINGCE_DOWNGRADE_ERROR_TAGS: ReadonlySet<string> = new Set([
  "不会",
  "蒙对",
  "大类定偏",
  "方法不熟",
  "公式/题型误判",
  "力度/辨析",
  "推理方向",
]);

export type FsrsRatingName = "again" | "hard" | "good" | "easy";

export interface SerializedFsrsCard {
  due: number;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: number;
  last_review: number | null;
}

export interface XingceFsrsScheduleResult {
  streak: number;
  dueAt: number | null;
  lapses: number;
  leech: boolean;
  fsrsStateJson: string | null;
  stabilityDays: number | null;
  difficulty: number | null;
  fsrsState: number | null;
  intervalDays: number | null;
  rating: FsrsRatingName;
  graduated: boolean;
  examClamped: boolean;
}

export interface ExamAwareMaxIntervalResult {
  maxIntervalDays: number;
  daysUntilExam: number | null;
  clamped: boolean;
}

export const COURSE_MODULE_MAP: Readonly<Record<string, string>> = {
  ziliaofenxi: "资料分析",
  yanyu: "言语理解与表达",
  panduan: "判断推理",
  tuxing: "判断推理",
  ketui: "判断推理",
  shuliang: "数量关系",
  shutui: "数量关系",
};

const RATING_TO_GRADE: Readonly<Record<FsrsRatingName, Grade>> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
};

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function roundFsrsMetric(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 10) / 10;
}

export function serializeFsrsCard(card: Card): SerializedFsrsCard {
  const dueMs =
    card.due instanceof Date ? card.due.getTime() : Number(card.due);
  const lastReviewMs =
    card.last_review instanceof Date
      ? card.last_review.getTime()
      : typeof card.last_review === "number" && Number.isFinite(card.last_review)
        ? card.last_review
        : null;

  return {
    due: Number.isFinite(dueMs) ? Math.round(dueMs) : Date.now(),
    stability: Number.isFinite(card.stability)
      ? Math.round(card.stability * 10_000) / 10_000
      : 0,
    difficulty: Number.isFinite(card.difficulty)
      ? Math.round(card.difficulty * 10_000) / 10_000
      : 0,
    elapsed_days: Number.isFinite(card.elapsed_days)
      ? Math.max(0, Math.round(card.elapsed_days))
      : 0,
    scheduled_days: Number.isFinite(card.scheduled_days)
      ? Math.max(0, Math.round(card.scheduled_days))
      : 0,
    learning_steps:
      typeof card.learning_steps === "number" &&
      Number.isFinite(card.learning_steps)
        ? Math.max(0, Math.trunc(card.learning_steps))
        : 0,
    reps: Number.isFinite(card.reps) ? Math.max(0, Math.trunc(card.reps)) : 0,
    lapses: Number.isFinite(card.lapses)
      ? Math.max(0, Math.trunc(card.lapses))
      : 0,
    state: Number.isFinite(card.state) ? Math.trunc(card.state) : State.New,
    last_review:
      lastReviewMs !== null && Number.isFinite(lastReviewMs)
        ? Math.round(lastReviewMs)
        : null,
  };
}

export function deserializeFsrsCard(raw: SerializedFsrsCard): Card {
  return {
    due: new Date(raw.due),
    stability: raw.stability,
    difficulty: raw.difficulty,
    elapsed_days: raw.elapsed_days,
    scheduled_days: raw.scheduled_days,
    learning_steps: raw.learning_steps,
    reps: raw.reps,
    lapses: raw.lapses,
    state: raw.state as State,
    last_review: raw.last_review !== null ? new Date(raw.last_review) : undefined,
  };
}

export function parseFsrsCardJson(
  rawJson: string | null | undefined,
): SerializedFsrsCard | null {
  if (typeof rawJson !== "string" || rawJson.trim().length === 0) {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return null;
  }
  const obj = parsed as Record<string, unknown>;
  if (
    !isFiniteNumber(obj.due) ||
    !isFiniteNumber(obj.stability) ||
    !isFiniteNumber(obj.difficulty) ||
    !isFiniteNumber(obj.scheduled_days) ||
    !isFiniteNumber(obj.reps) ||
    !isFiniteNumber(obj.lapses) ||
    !isFiniteNumber(obj.state)
  ) {
    return null;
  }
  const stateInt = Math.trunc(obj.state);
  if (stateInt < 0 || stateInt > 3) return null;

  return {
    due: Math.round(obj.due),
    stability: Math.max(0, obj.stability),
    difficulty: Math.max(0, obj.difficulty),
    elapsed_days: isFiniteNumber(obj.elapsed_days)
      ? Math.max(0, Math.round(obj.elapsed_days))
      : 0,
    scheduled_days: Math.max(0, Math.round(obj.scheduled_days)),
    learning_steps: isFiniteNumber(obj.learning_steps)
      ? Math.max(0, Math.trunc(obj.learning_steps))
      : 0,
    reps: Math.max(0, Math.trunc(obj.reps)),
    lapses: Math.max(0, Math.trunc(obj.lapses)),
    state: stateInt,
    last_review: isFiniteNumber(obj.last_review)
      ? Math.round(obj.last_review)
      : null,
  };
}

export function stringifyFsrsCard(card: SerializedFsrsCard): string {
  return JSON.stringify(card);
}

export function getCourseSpeedBudgetSec(
  courseKey: string,
  preset?: ExamPreset,
): number {
  if (courseKey.startsWith("qbank:")) {
    const bankKey = courseKey.slice("qbank:".length);
    const subjectPrefix = bankKey.split("-")[0] ?? "";
    if (subjectPrefix === "shutui") {
      if (preset?.moduleSpeedBudgetsSec?.["数量关系"]) {
        return Math.min(60, getModuleSpeedBudgetSec("数量关系", preset));
      }
      return 60;
    }
    const mapped = COURSE_MODULE_MAP[subjectPrefix];
    if (mapped) {
      return getModuleSpeedBudgetSec(mapped, preset);
    }
  }
  if (courseKey === "shutui") {
    if (preset?.moduleSpeedBudgetsSec?.["数量关系"]) {
      return Math.min(60, getModuleSpeedBudgetSec("数量关系", preset));
    }
    return 60;
  }
  const moduleName = COURSE_MODULE_MAP[courseKey];
  if (moduleName) {
    return getModuleSpeedBudgetSec(moduleName, preset);
  }
  return 60;
}

export function computeDaysUntilExam(
  examDate: string | null | undefined,
  nowMs: number,
): number | null {
  if (typeof examDate !== "string") return null;
  const trimmed = examDate.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(trimmed)) return null;
  const utcCheck = Date.parse(`${trimmed}T00:00:00Z`);
  if (!Number.isFinite(utcCheck)) return null;
  if (new Date(utcCheck).toISOString().slice(0, 10) !== trimmed) return null;
  const examMs = Date.parse(`${trimmed}T00:00:00+08:00`);
  if (!Number.isFinite(examMs)) return null;
  return Math.ceil((examMs - nowMs) / FSRS_DAY_MS);
}

export function computeExamAwareMaxInterval(options: {
  examDate?: string | null;
  nowMs: number;
  baseMaxInterval?: number;
  isLeech?: boolean;
}): ExamAwareMaxIntervalResult {
  const base = Math.max(
    1,
    Math.round(options.baseMaxInterval ?? XINGCE_DEFAULT_MAX_INTERVAL_DAYS),
  );
  const daysUntilExam = computeDaysUntilExam(options.examDate, options.nowMs);
  if (daysUntilExam !== null && daysUntilExam >= 1 && daysUntilExam <= 30) {
    let tightened = Math.max(
      1,
      Math.min(daysUntilExam - 1, Math.floor(daysUntilExam * 0.45)),
    );
    if (options.isLeech) {
      tightened = Math.max(1, Math.min(tightened, Math.ceil(daysUntilExam / 4)));
    }
    const maxIntervalDays = Math.min(base, tightened);
    return {
      maxIntervalDays,
      daysUntilExam,
      clamped: maxIntervalDays < base,
    };
  }
  return {
    maxIntervalDays: base,
    daysUntilExam,
    clamped: false,
  };
}

export function createFsrsInstance(options: {
  maxIntervalDays: number;
  requestRetention?: number;
  enableShortTerm?: boolean;
  enableFuzz?: boolean;
}) {
  return fsrs(
    generatorParameters({
      request_retention: options.requestRetention ?? 0.9,
      maximum_interval: Math.max(1, Math.round(options.maxIntervalDays)),
      enable_fuzz: options.enableFuzz ?? false,
      enable_short_term: options.enableShortTerm ?? false,
    }),
  );
}

export function migrateLegacyXingceToFsrsCard(input: {
  dueAt: number;
  streak: number;
  lastReviewAt?: number | null;
  lapses?: number;
}): SerializedFsrsCard {
  const defaultDays =
    input.streak <= 0
      ? 1
      : input.streak === 1
        ? 3
        : input.streak === 2
          ? 7
          : 14;
  const inferredDays =
    typeof input.lastReviewAt === "number" &&
    Number.isFinite(input.lastReviewAt) &&
    input.dueAt > input.lastReviewAt
      ? Math.max(1, Math.round((input.dueAt - input.lastReviewAt) / FSRS_DAY_MS))
      : defaultDays;
  const lastReview =
    typeof input.lastReviewAt === "number" && Number.isFinite(input.lastReviewAt)
      ? Math.round(input.lastReviewAt)
      : Math.round(input.dueAt - inferredDays * FSRS_DAY_MS);
  const isRelearning = input.streak <= 0;
  const difficulty = isRelearning
    ? 6.0
    : input.streak === 1
      ? 5.5
      : input.streak === 2
        ? 5.0
        : 4.5;

  return {
    due: Math.round(input.dueAt),
    stability: isRelearning ? 1 : Math.max(1, inferredDays),
    difficulty,
    elapsed_days: inferredDays,
    scheduled_days: inferredDays,
    learning_steps: 0,
    reps: Math.max(1, input.streak + 1),
    lapses: Math.max(isRelearning ? 1 : 0, input.lapses ?? 0),
    state: isRelearning ? State.Relearning : State.Review,
    last_review: lastReview,
  };
}

export function extractXingceStabilityDays(input: {
  fsrsStateJson?: string | null;
  dueAt: number | null;
  streak: number;
  lastReviewAt?: number | null;
  lapses?: number;
}): {
  stabilityDays: number | null;
  difficulty: number | null;
  state: number | null;
} {
  const parsed = parseFsrsCardJson(input.fsrsStateJson);
  if (parsed) {
    return {
      stabilityDays: roundFsrsMetric(parsed.stability),
      difficulty: roundFsrsMetric(parsed.difficulty),
      state: parsed.state,
    };
  }
  if (input.dueAt !== null) {
    const inferred = migrateLegacyXingceToFsrsCard({
      dueAt: input.dueAt,
      streak: input.streak,
      lastReviewAt: input.lastReviewAt,
      lapses: input.lapses,
    });
    return {
      stabilityDays: roundFsrsMetric(inferred.stability),
      difficulty: roundFsrsMetric(inferred.difficulty),
      state: inferred.state,
    };
  }
  return { stabilityDays: null, difficulty: null, state: null };
}

export function determineXingceFsrsRating(input: {
  correct: boolean;
  choice?: string | null;
  durationMs?: number | null;
  speedBudgetSec?: number | null;
  errorTags?: readonly string[];
  prevStreak: number;
  prevLeech?: boolean;
}): FsrsRatingName {
  if (!input.correct || input.choice === "__GIVE_UP__") {
    return "again";
  }
  const hasWeakTag = (input.errorTags ?? []).some((tag) =>
    XINGCE_DOWNGRADE_ERROR_TAGS.has(tag),
  );
  const budgetMs =
    (typeof input.speedBudgetSec === "number" && input.speedBudgetSec > 0
      ? input.speedBudgetSec
      : 60) * 1000;
  const isSevereOvertime =
    typeof input.durationMs === "number" &&
    Number.isFinite(input.durationMs) &&
    input.durationMs > budgetMs * 1.5;

  if (hasWeakTag || isSevereOvertime) {
    return "hard";
  }
  const isFastSolid =
    typeof input.durationMs === "number" &&
    Number.isFinite(input.durationMs) &&
    input.durationMs > 0 &&
    input.durationMs <= budgetMs * 0.75;
  if (input.prevStreak >= 1 && !input.prevLeech && isFastSolid) {
    return "easy";
  }
  return "good";
}

export function scheduleXingceFsrsReview(input: {
  prevStreak: number;
  prevDueAt: number | null;
  prevFsrsStateJson?: string | null;
  prevLapses?: number;
  prevLeech?: boolean;
  prevLastReviewAt?: number | null;
  correct: boolean;
  choice?: string | null;
  durationMs?: number | null;
  speedBudgetSec?: number | null;
  errorTags?: readonly string[];
  examDate?: string | null;
  at: number;
}): XingceFsrsScheduleResult {
  const prevLapses = Math.max(0, Math.trunc(input.prevLapses ?? 0));
  const rating = determineXingceFsrsRating({
    correct: input.correct,
    choice: input.choice,
    durationMs: input.durationMs,
    speedBudgetSec: input.speedBudgetSec,
    errorTags: input.errorTags,
    prevStreak: input.prevStreak,
    prevLeech: input.prevLeech,
  });

  const prevCardParsed = parseFsrsCardJson(input.prevFsrsStateJson);
  const inReviewQueue =
    input.prevDueAt !== null || prevCardParsed !== null || input.prevStreak > 0;

  if (!inReviewQueue && (rating === "good" || rating === "easy")) {
    return {
      streak: 0,
      dueAt: null,
      lapses: prevLapses,
      leech: false,
      fsrsStateJson: null,
      stabilityDays: null,
      difficulty: null,
      fsrsState: null,
      intervalDays: null,
      rating,
      graduated: false,
      examClamped: false,
    };
  }

  const baseCard: Card = prevCardParsed
    ? deserializeFsrsCard(prevCardParsed)
    : input.prevDueAt !== null
      ? deserializeFsrsCard(
          migrateLegacyXingceToFsrsCard({
            dueAt: input.prevDueAt,
            streak: input.prevStreak,
            lastReviewAt: input.prevLastReviewAt,
            lapses: prevLapses,
          }),
        )
      : createEmptyCard(new Date(input.at));

  const nextLapses = rating === "again" ? prevLapses + 1 : prevLapses;
  const isSameDayImmediateRedo =
    rating !== "again" &&
    inReviewQueue &&
    prevLapses > 0 &&
    input.prevStreak === 0 &&
    typeof input.prevLastReviewAt === "number" &&
    Number.isFinite(input.prevLastReviewAt) &&
    input.at >= input.prevLastReviewAt &&
    input.at - input.prevLastReviewAt < 12 * 60 * 60 * 1000;
  const nextStreak =
    rating === "again" || isSameDayImmediateRedo
      ? 0
      : rating === "hard"
        ? input.prevStreak
        : input.prevStreak + 1;
  const nextLeech =
    rating === "again"
      ? nextLapses >= XINGCE_LEECH_LAPSE_THRESHOLD || Boolean(input.prevLeech)
      : Boolean(input.prevLeech) && nextStreak < XINGCE_LEECH_CLEAR_STREAK;

  const examClamp = computeExamAwareMaxInterval({
    examDate: input.examDate,
    nowMs: input.at,
    baseMaxInterval: XINGCE_DEFAULT_MAX_INTERVAL_DAYS,
    isLeech: nextLeech,
  });
  const f = createFsrsInstance({
    maxIntervalDays: examClamp.maxIntervalDays,
    requestRetention: 0.9,
    enableShortTerm: false,
    enableFuzz: false,
  });
  const scheduled = f.next(baseCard, new Date(input.at), RATING_TO_GRADE[rating]);
  const nextCard = scheduled.card;

  let intervalDays: number | null;
  let dueAt: number | null;
  let graduated = false;

  if (rating === "again" || isSameDayImmediateRedo) {
    intervalDays = 1;
    dueAt = input.at + FSRS_DAY_MS;
    nextCard.due = new Date(dueAt);
  } else {
    let rawDays =
      Math.round(nextCard.scheduled_days) ||
      Math.round((nextCard.due.getTime() - input.at) / FSRS_DAY_MS) ||
      1;
    rawDays = Math.max(1, Math.min(examClamp.maxIntervalDays, rawDays));
    if (rating === "hard" && prevCardParsed === null && input.prevDueAt === null) {
      rawDays = Math.max(1, Math.min(rawDays, 2));
    }
    intervalDays = rawDays;
    nextCard.due = new Date(input.at + intervalDays * FSRS_DAY_MS);
    dueAt = nextCard.due.getTime();

    graduated =
      (rating === "good" || rating === "easy") &&
      !nextLeech &&
      nextStreak >= XINGCE_GRADUATION_STREAK &&
      nextCard.stability >= XINGCE_GRADUATION_MIN_STABILITY_DAYS;

    if (graduated) {
      dueAt = null;
      intervalDays = null;
    }
  }

  const serialized = serializeFsrsCard(nextCard);
  serialized.lapses = Math.max(serialized.lapses, nextLapses);

  return {
    streak: nextStreak,
    dueAt,
    lapses: nextLapses,
    leech: nextLeech,
    fsrsStateJson: stringifyFsrsCard(serialized),
    stabilityDays: roundFsrsMetric(serialized.stability),
    difficulty: roundFsrsMetric(serialized.difficulty),
    fsrsState: serialized.state,
    intervalDays,
    rating,
    graduated,
    examClamped: examClamp.clamped,
  };
}

export function downgradeCorrectQuestionToHard(input: {
  prevStreak: number;
  prevDueAt: number | null;
  prevFsrsStateJson?: string | null;
  prevLapses?: number;
  prevLeech?: boolean;
  prevLastReviewAt?: number | null;
  examDate?: string | null;
  at: number;
}): XingceFsrsScheduleResult {
  const recentAnswer =
    typeof input.prevLastReviewAt === "number" &&
    Number.isFinite(input.prevLastReviewAt) &&
    Math.abs(input.at - input.prevLastReviewAt) < 10 * 60 * 1000;
  const effectivePrevStreak =
    input.prevStreak > 0 && recentAnswer
      ? input.prevStreak - 1
      : input.prevStreak;

  const result = scheduleXingceFsrsReview({
    prevStreak: effectivePrevStreak,
    prevDueAt: input.prevDueAt,
    prevFsrsStateJson: input.prevFsrsStateJson,
    prevLapses: input.prevLapses,
    prevLeech: input.prevLeech,
    prevLastReviewAt: input.prevLastReviewAt,
    correct: true,
    errorTags: ["蒙对"],
    examDate: input.examDate,
    at: input.at,
  });

  const capTargets: number[] = [];
  if (input.prevDueAt !== null) {
    capTargets.push(input.prevDueAt);
  }
  if (recentAnswer || (input.prevDueAt !== null && input.prevDueAt > input.at + 2 * FSRS_DAY_MS)) {
    const examClamp = computeExamAwareMaxInterval({
      examDate: input.examDate,
      nowMs: input.at,
      baseMaxInterval: XINGCE_DEFAULT_MAX_INTERVAL_DAYS,
      isLeech: result.leech,
    });
    const hardCapDays = Math.min(1, examClamp.maxIntervalDays);
    capTargets.push(input.at + hardCapDays * FSRS_DAY_MS);
  }
  const maxAllowedDueAt =
    capTargets.length > 0 ? Math.min(...capTargets) : null;

  if (
    maxAllowedDueAt !== null &&
    result.dueAt !== null &&
    maxAllowedDueAt < result.dueAt
  ) {
    const clampedDays = Math.max(
      1,
      Math.round((maxAllowedDueAt - input.at) / FSRS_DAY_MS),
    );
    const parsed = parseFsrsCardJson(result.fsrsStateJson);
    if (parsed) {
      parsed.due = Math.round(maxAllowedDueAt);
      parsed.scheduled_days = Math.min(parsed.scheduled_days, clampedDays);
      return {
        ...result,
        dueAt: maxAllowedDueAt,
        intervalDays: clampedDays,
        fsrsStateJson: stringifyFsrsCard(parsed),
      };
    }
    return {
      ...result,
      dueAt: maxAllowedDueAt,
      intervalDays: clampedDays,
    };
  }

  return result;
}

export function migrateLegacyArsenalToFsrsCard(
  input: {
    dueAt: number;
    intervalDays: number;
    level: number;
    lapses?: number;
  },
  nowTs: number,
): SerializedFsrsCard {
  const isAgain = input.level === 0 || input.intervalDays <= 0;
  const inferredDays = isAgain ? 1 : Math.max(1, Math.round(input.intervalDays));
  const lastReview = Math.round(
    Math.min(nowTs, input.dueAt - inferredDays * FSRS_DAY_MS),
  );
  const difficulty = isAgain
    ? 6.0
    : input.level === 1
      ? 5.5
      : input.level === 2
        ? 5.0
        : 4.5;

  return {
    due: Math.round(input.dueAt),
    stability: isAgain ? 1 : Math.max(1, inferredDays),
    difficulty,
    elapsed_days: Math.max(0, Math.round((nowTs - lastReview) / FSRS_DAY_MS)),
    scheduled_days: inferredDays,
    learning_steps: 0,
    reps: Math.max(1, input.level + 1),
    lapses: Math.max(isAgain ? 1 : 0, input.lapses ?? 0),
    state: isAgain ? State.Relearning : State.Review,
    last_review: lastReview,
  };
}

export function scheduleArsenalFsrsCard(
  prev:
    | {
        dueAt: number;
        intervalDays: number;
        level: number;
        fsrs?: SerializedFsrsCard;
        lapses?: number;
      }
    | undefined,
  quality: FsrsRatingName,
  nowTs: number,
  options?: { examDate?: string | null },
): {
  dueAt: number;
  intervalDays: number;
  level: number;
  fsrs: SerializedFsrsCard;
  stabilityDays: number;
  difficulty: number;
  lapses: number;
  examClamped: boolean;
} {
  const examClamp = computeExamAwareMaxInterval({
    examDate: options?.examDate,
    nowMs: nowTs,
    baseMaxInterval: SHENLUN_DEFAULT_MAX_INTERVAL_DAYS,
    isLeech: (prev?.lapses ?? 0) >= XINGCE_LEECH_LAPSE_THRESHOLD,
  });
  const f = createFsrsInstance({
    maxIntervalDays: examClamp.maxIntervalDays,
    requestRetention: 0.9,
    enableShortTerm: false,
    enableFuzz: false,
  });

  const baseCard: Card = prev
    ? prev.fsrs
      ? deserializeFsrsCard(prev.fsrs)
      : deserializeFsrsCard(migrateLegacyArsenalToFsrsCard(prev, nowTs))
    : createEmptyCard(new Date(nowTs));

  const nextCard = f.next(baseCard, new Date(nowTs), RATING_TO_GRADE[quality]).card;
  const prevLapses = Math.max(0, Math.trunc(prev?.lapses ?? 0));

  if (quality === "again") {
    const nextLapses = prevLapses + 1;
    nextCard.due = new Date(nowTs);
    const serialized = serializeFsrsCard(nextCard);
    serialized.lapses = Math.max(serialized.lapses, nextLapses);
    return {
      dueAt: nowTs,
      intervalDays: 0,
      level: 0,
      fsrs: serialized,
      stabilityDays: roundFsrsMetric(serialized.stability),
      difficulty: roundFsrsMetric(serialized.difficulty),
      lapses: nextLapses,
      examClamped: examClamp.clamped,
    };
  }

  let intervalDays = Math.max(
    1,
    Math.min(
      examClamp.maxIntervalDays,
      Math.round(nextCard.scheduled_days) || 1,
    ),
  );
  if (quality === "easy") {
    intervalDays = Math.min(examClamp.maxIntervalDays, Math.max(2, intervalDays));
  }
  const dueAt = nowTs + intervalDays * FSRS_DAY_MS;
  nextCard.due = new Date(dueAt);
  const serialized = serializeFsrsCard(nextCard);
  serialized.lapses = Math.max(serialized.lapses, prevLapses);

  const level =
    quality === "hard" ? 1 : Math.max(2, (prev?.level ?? 0) + 1);

  return {
    dueAt,
    intervalDays,
    level,
    fsrs: serialized,
    stabilityDays: roundFsrsMetric(serialized.stability),
    difficulty: roundFsrsMetric(serialized.difficulty),
    lapses: prevLapses,
    examClamped: examClamp.clamped,
  };
}
