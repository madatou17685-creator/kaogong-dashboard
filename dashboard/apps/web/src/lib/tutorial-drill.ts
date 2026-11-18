/**
 * 训练场独立记录（M56.3）
 *
 * 与页内答题严格分开：
 *  - 页内：kg:tutorial:v1:{tutorialKey}（answers/attempts，计入正确率与答题卡）
 *  - 训练场：kg:tutorial-drill:v1:{tutorialKey}（只用于训练记录）
 *
 * 不写 DB、不写粉笔错题库；M61.3 起纳入进度导出/导入信封
 * （envelope schemaVersion 2 的 drills 字段；v1 旧文件无此字段，导入端兼容为空）。
 */
export const DRILL_SCHEMA_VERSION = 1;
export const DRILL_ATTEMPT_LIMIT = 500;
export const DRILL_RUN_LIMIT = 50;

export type DrillKind = "recognize" | "timed" | "rehab";

export interface DrillAttempt {
  itemId: string;
  kind: DrillKind;
  chapter: number;
  correct: boolean;
  at: number;
  durationMs?: number;
  runId?: string;
}

export interface DrillRun {
  id: string;
  kind: DrillKind;
  chapter: number | null;
  size: number;
  correct: number;
  durationMs: number;
  at: number;
}

export interface DrillProgress {
  schemaVersion: 1;
  attempts: DrillAttempt[];
  runs: DrillRun[];
}

export interface DrillChapterAccuracy {
  chapter: number;
  total: number;
  correct: number;
  pct: number;
}

export function drillStorageKey(tutorialKey: string): string {
  return `kg:tutorial-drill:v1:${tutorialKey}`;
}

export function emptyDrillProgress(): DrillProgress {
  return { schemaVersion: DRILL_SCHEMA_VERSION, attempts: [], runs: [] };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isKind(value: unknown): value is DrillKind {
  return value === "recognize" || value === "timed" || value === "rehab";
}

function parseAttempt(value: unknown): DrillAttempt | null {
  if (!isRecord(value)) return null;
  if (typeof value.itemId !== "string" || value.itemId.length === 0) {
    return null;
  }
  if (!isKind(value.kind)) return null;
  if (typeof value.chapter !== "number" || !Number.isInteger(value.chapter)) {
    return null;
  }
  if (typeof value.correct !== "boolean") return null;
  if (typeof value.at !== "number" || !Number.isFinite(value.at)) return null;
  return {
    itemId: value.itemId,
    kind: value.kind,
    chapter: value.chapter,
    correct: value.correct,
    at: value.at,
    ...(typeof value.durationMs === "number" &&
    Number.isFinite(value.durationMs)
      ? { durationMs: value.durationMs }
      : {}),
    ...(typeof value.runId === "string" ? { runId: value.runId } : {}),
  };
}

function parseRun(value: unknown): DrillRun | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== "string" || value.id.length === 0) return null;
  if (!isKind(value.kind)) return null;
  if (
    value.chapter !== null &&
    (typeof value.chapter !== "number" || !Number.isInteger(value.chapter))
  ) {
    return null;
  }
  if (typeof value.size !== "number" || value.size <= 0) return null;
  if (typeof value.correct !== "number" || value.correct < 0) return null;
  if (
    typeof value.durationMs !== "number" ||
    !Number.isFinite(value.durationMs)
  ) {
    return null;
  }
  if (typeof value.at !== "number" || !Number.isFinite(value.at)) return null;
  return {
    id: value.id,
    kind: value.kind,
    chapter: value.chapter,
    size: value.size,
    correct: value.correct,
    durationMs: value.durationMs,
    at: value.at,
  };
}

/** 坏 JSON / 坏结构一律降级为空记录，不抛错 */
export function parseDrillProgress(raw: string | null): DrillProgress {
  if (!raw) return emptyDrillProgress();
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    return emptyDrillProgress();
  }
  if (!isRecord(parsed) || !Array.isArray(parsed.attempts)) {
    return emptyDrillProgress();
  }
  const attempts = parsed.attempts
    .map(parseAttempt)
    .filter((item): item is DrillAttempt => item !== null)
    .slice(-DRILL_ATTEMPT_LIMIT);
  const runs = Array.isArray(parsed.runs)
    ? parsed.runs
        .map(parseRun)
        .filter((item): item is DrillRun => item !== null)
        .slice(-DRILL_RUN_LIMIT)
    : [];
  return { schemaVersion: DRILL_SCHEMA_VERSION, attempts, runs };
}

export function recordDrillAttempts(
  progress: DrillProgress,
  attempts: readonly DrillAttempt[],
): DrillProgress {
  if (attempts.length === 0) return progress;
  return {
    ...progress,
    attempts: [...progress.attempts, ...attempts].slice(-DRILL_ATTEMPT_LIMIT),
  };
}

export function recordDrillRun(
  progress: DrillProgress,
  run: DrillRun,
): DrillProgress {
  return {
    ...progress,
    runs: [...progress.runs, run].slice(-DRILL_RUN_LIMIT),
  };
}

export function drillChapterAccuracy(
  progress: DrillProgress,
): DrillChapterAccuracy[] {
  const byChapter = new Map<number, { total: number; correct: number }>();
  for (const attempt of progress.attempts) {
    const current = byChapter.get(attempt.chapter) ?? {
      total: 0,
      correct: 0,
    };
    current.total += 1;
    if (attempt.correct) current.correct += 1;
    byChapter.set(attempt.chapter, current);
  }
  return [...byChapter.entries()]
    .map(([chapter, value]) => ({
      chapter,
      total: value.total,
      correct: value.correct,
      pct:
        value.total > 0
          ? Math.round((value.correct / value.total) * 1000) / 10
          : 0,
    }))
    .sort((a, b) => a.chapter - b.chapter);
}

export function formatDrillDuration(durationMs: number): string {
  const totalSeconds = Math.max(0, Math.round(durationMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/** 有训练场的教程（drills 路由与导出信封 drills 字段共用这份清单） */
export const DRILL_TUTORIAL_KEYS = ["tuxing", "shuliang"] as const;

/**
 * 合并两份训练场记录（M61.3，进度导入用）：
 *  - attempts 按 (itemId, kind, at) 去重并集（相同取本地）→ 按 at 升序 → 保尾 DRILL_ATTEMPT_LIMIT 条
 *  - runs 按 id 去重并集（相同取本地）→ 按 at 升序 → 保尾 DRILL_RUN_LIMIT 条
 * 与主进度同哲学：只 merge 不 replace；结果再走一次 parseDrillProgress 校验。
 */
export function mergeDrillProgress(
  local: DrillProgress,
  imported: DrillProgress,
): DrillProgress {
  const attemptKeys = new Set<string>();
  const attempts: DrillAttempt[] = [];
  for (const attempt of [...local.attempts, ...imported.attempts]) {
    const key = `${attempt.itemId}|${attempt.kind}|${attempt.at}`;
    if (attemptKeys.has(key)) continue;
    attemptKeys.add(key);
    attempts.push(attempt);
  }
  attempts.sort((left, right) => left.at - right.at);

  const runIds = new Set<string>();
  const runs: DrillRun[] = [];
  for (const run of [...local.runs, ...imported.runs]) {
    if (runIds.has(run.id)) continue;
    runIds.add(run.id);
    runs.push(run);
  }
  runs.sort((left, right) => left.at - right.at);

  return parseDrillProgress(
    JSON.stringify({
      schemaVersion: DRILL_SCHEMA_VERSION,
      attempts: attempts.slice(-DRILL_ATTEMPT_LIMIT),
      runs: runs.slice(-DRILL_RUN_LIMIT),
    }),
  );
}
