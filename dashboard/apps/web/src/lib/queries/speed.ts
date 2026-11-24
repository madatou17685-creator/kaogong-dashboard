import "server-only";

import type { DatabaseSync } from "node:sqlite";
import {
  getSlowAnswerCount,
  getSlowestAnswers,
  getSpeedSummary,
  getTimeOfDay,
  getWeekday,
  resolveExamPresetByName,
  type ExamPreset,
} from "@kg/db";
import type {
  SlowestAnswerRow,
  SpeedSummary,
  SpeedWindow,
  TimeOfDaySessionBucket,
  WeekdaySessionBucket,
} from "@kg/db";

export interface SpeedPageData {
  window: SpeedWindow;
  fallback: boolean;
  preset: ExamPreset;
  avgBudgetSeconds: number;
  summary: SpeedSummary;
  timeOfDay: TimeOfDaySessionBucket[];
  weekday: WeekdaySessionBucket[];
  slowest: SlowestAnswerRow[];
  slowCount: number;
}

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function parseSpeedWindow(
  raw: string | string[] | undefined,
): { window: SpeedWindow; fallback: boolean } {
  const value = firstParam(raw);
  if (value === "all" || value === "last60") {
    return { window: value, fallback: false };
  }
  return { window: "last60", fallback: value !== undefined };
}

/**
 * 速度与习惯页取数（T4.6）。
 *
 * 窗口只影响速度汇总、散点与慢题占比；时段/星期固定用全部 375 场，
 * 因为它们衡量的是学习时间习惯，不应随「最近 60 套」漂移。
 * 慢题 Top10 也固定全期（getSlowestAnswers 只过滤 time_sec>0）。
 */
export function readSpeed(
  db: DatabaseSync,
  rawWindow: string | string[] | undefined,
): SpeedPageData {
  const parsed = parseSpeedWindow(rawWindow);
  const bpRow = db
    .prepare(
      `SELECT name, total_questions, duration_min
         FROM blueprints
        WHERE is_active = 1
        ORDER BY id LIMIT 1`,
    )
    .get() as
    | { name?: string; total_questions?: number; duration_min?: number | null }
    | undefined;
  const preset = resolveExamPresetByName(bpRow?.name);
  const totalQ = bpRow?.total_questions ?? preset.totalQuestions;
  const mins = bpRow?.duration_min ?? preset.examMinutes;
  const avgBudgetSeconds =
    totalQ > 0 && mins > 0 ? Number(((mins * 60) / totalQ).toFixed(1)) : 53.3;

  return {
    window: parsed.window,
    fallback: parsed.fallback,
    preset,
    avgBudgetSeconds,
    summary: getSpeedSummary(db, parsed.window),
    timeOfDay: getTimeOfDay(db, { answeredOnly: true }),
    weekday: getWeekday(db, { answeredOnly: true }),
    slowest: getSlowestAnswers(db, 10),
    slowCount: getSlowAnswerCount(db, parsed.window),
  };
}
