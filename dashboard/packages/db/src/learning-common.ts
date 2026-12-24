import type { DatabaseSync } from "node:sqlite";

export type LessonStatus = "unstarted" | "methods_read" | "mastered";
export type AttemptSource = "lesson" | "practice" | "drill";

export const LEARNING_REVIEW_INTERVAL_DAYS = [3, 7, 14] as const;
export const LEARNING_MAX_DURATION_MS = 30 * 60 * 1000;
export const LEARNING_DAY_MS = 24 * 60 * 60 * 1000;

export const LEARNING_ERROR_TAGS = [
  "不会",
  "蒙对",
  "方法不熟",
  "审题",
  "推理方向",
  "力度/辨析",
  "计算",
  "大类定偏",
  "细化漏看",
  "数错/漏数",
  "空间想象",
  "找数/读图",
  "时间/单位坑",
  "公式/题型误判",
  "估算精度",
  "方法选慢",
  "综合分析漏判",
  "粗心",
] as const;
export type LearningErrorTag = (typeof LEARNING_ERROR_TAGS)[number];
const ERROR_TAG_SET = new Set<string>(LEARNING_ERROR_TAGS);

export function clampDurationMs(value: number | null | undefined): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return null;
  }
  if (value > LEARNING_MAX_DURATION_MS) return null;
  return Math.round(value);
}

export function normalizeErrorTags(tags: readonly string[]): LearningErrorTag[] {
  const out: LearningErrorTag[] = [];
  for (const tag of tags) {
    if (ERROR_TAG_SET.has(tag) && !out.includes(tag as LearningErrorTag)) {
      out.push(tag as LearningErrorTag);
    }
  }
  return out;
}

export function computeNextReviewSchedule(
  prevStreak: number,
  prevDueAt: number | null,
  correct: boolean,
  at: number,
): { streak: number; dueAt: number | null } {
  if (!correct) {
    // 答错安排次日（24h 后）进入复习，避免 0 秒立即到期破坏间隔提取效应
    return { streak: 0, dueAt: at + LEARNING_DAY_MS };
  }
  const inReviewQueue = prevDueAt !== null || prevStreak > 0;
  if (!inReviewQueue) {
    // 首答一次做对，不进入间隔复习队列
    return { streak: 0, dueAt: null };
  }
  const streak = prevStreak + 1;
  if (streak > LEARNING_REVIEW_INTERVAL_DAYS.length) {
    // 连续答对走完 3→7→14 天共 3 轮复习后正式毕业，清出队列
    return { streak, dueAt: null };
  }
  const days = LEARNING_REVIEW_INTERVAL_DAYS[streak - 1] ?? 14;
  return { streak, dueAt: at + days * LEARNING_DAY_MS };
}

export function hasTable(db: DatabaseSync, tableName: string): boolean {
  const row = db
    .prepare("SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name=?")
    .get(tableName) as { ok: number } | undefined;
  return Boolean(row);
}

export function hasColumn(
  db: DatabaseSync,
  tableName: string,
  columnName: string,
): boolean {
  if (!hasTable(db, tableName)) return false;
  const rows = db.prepare(`PRAGMA table_info(${tableName})`).all() as Array<{
    name: string;
  }>;
  return rows.some((row) => row.name === columnName);
}
