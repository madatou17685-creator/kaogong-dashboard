/**
 * 高频速算无限练本机与跨端存储契约（独立 key: kg:suansuan:infinite:v1）
 *
 * 与四海静库 `kg:suansuan:v1` 完全隔离，避免破坏既有 SS-08/09/10 门禁；
 * 同时提供 `combineSuansuanHomeStats` 在首页统一汇总 KPI / 14 天活跃 / 最近 5 组。
 */
import {
  INFINITE_DRILL_KINDS,
  INFINITE_DRILL_LABELS,
  type InfiniteDrillConfig,
  type InfiniteDrillKind,
  type InfiniteDrillQuestion,
  type InfiniteDrillSelection,
} from "./infinite-drill.ts";
import { localDateKey, medianOfPositive, suansuanAccuracy } from "./stats.ts";
import { SUANSUAN_TYPE_LABELS } from "./methods.ts";
import { suansuanAssignmentLabel } from "./session.ts";
import type {
  SuansuanDayBucket,
  SuansuanPracticeMode,
  SuansuanSession,
  SuansuanStats,
} from "./types.ts";

export const SUANSUAN_INFINITE_STORAGE_KEY = "kg:suansuan:infinite:v1";
const MAX_ATTEMPTS = 2000;
const MAX_SESSIONS = 50;
const MAX_WRONG = 100;

export interface InfiniteAttemptRecord {
  id: string;
  kind: InfiniteDrillKind;
  at: number;
  correct: boolean;
  elapsedMs: number;
  practiceMode: SuansuanPracticeMode;
  sessionId: string;
}

export interface InfiniteSessionRecord {
  id: string;
  at: number;
  mode: "practice" | "review";
  kind: InfiniteDrillSelection;
  practiceMode: SuansuanPracticeMode;
  itemCount: number;
  answeredCount: number;
  correctCount: number;
  skippedCount: number;
  activeMs: number;
}

export interface InfiniteWrongEntry {
  wrongKey: string;
  question: InfiniteDrillQuestion;
  wrongCount: number;
  firstWrongAt: number;
  lastWrongAt: number;
  lastUserText: string;
}

export interface SuansuanInfiniteStorageV1 {
  schemaVersion: 1;
  attempts: InfiniteAttemptRecord[];
  sessions: InfiniteSessionRecord[];
  wrong: Record<string, InfiniteWrongEntry>;
  lastConfig: InfiniteDrillConfig | null;
}

export function emptyInfiniteStorage(): SuansuanInfiniteStorageV1 {
  return {
    schemaVersion: 1,
    attempts: [],
    sessions: [],
    wrong: {},
    lastConfig: null,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isInfiniteKind(value: unknown): value is InfiniteDrillKind {
  return (
    typeof value === "string" &&
    (INFINITE_DRILL_KINDS as readonly string[]).includes(value)
  );
}

function isInfiniteSelection(value: unknown): value is InfiniteDrillSelection {
  return value === "mixed" || isInfiniteKind(value);
}

function isPracticeMode(value: unknown): value is SuansuanPracticeMode {
  return value === "practice" || value === "timed";
}

function toFiniteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function parseQuestionSnapshot(raw: unknown): InfiniteDrillQuestion | null {
  if (!isRecord(raw)) return null;
  if (
    typeof raw.id !== "string" ||
    !isInfiniteKind(raw.kind) ||
    typeof raw.title !== "string" ||
    typeof raw.prompt !== "string" ||
    typeof raw.subHint !== "string" ||
    typeof raw.unit !== "string" ||
    typeof raw.explanation !== "string"
  ) {
    return null;
  }
  const expected = toFiniteNumber(raw.expected);
  if (expected === null || !isRecord(raw.tolerance)) return null;
  const tolMode = raw.tolerance.mode;
  const tolVal = toFiniteNumber(raw.tolerance.value);
  if (
    (tolMode !== "relative" && tolMode !== "absolute") ||
    tolVal === null
  ) {
    return null;
  }
  const answerMode =
    raw.answerMode === "pair" ||
    raw.answerMode === "route_pair" ||
    raw.answerMode === "fraction" ||
    raw.answerMode === "number"
      ? raw.answerMode
      : "number";

  const q: InfiniteDrillQuestion = {
    id: raw.id,
    kind: raw.kind,
    answerMode,
    title: raw.title,
    prompt: raw.prompt,
    subHint: raw.subHint,
    unit: raw.unit,
    expected,
    tolerance: { mode: tolMode, value: tolVal },
    explanation: raw.explanation,
  };
  if (toFiniteNumber(raw.current) !== null) q.current = raw.current as number;
  if (toFiniteNumber(raw.ratePct) !== null) q.ratePct = raw.ratePct as number;
  if (toFiniteNumber(raw.expectedA) !== null)
    q.expectedA = raw.expectedA as number;
  if (toFiniteNumber(raw.expectedX) !== null)
    q.expectedX = raw.expectedX as number;
  if (toFiniteNumber(raw.aTolerance) !== null)
    q.aTolerance = raw.aTolerance as number;
  if (toFiniteNumber(raw.xTolerance) !== null)
    q.xTolerance = raw.xTolerance as number;
  if (
    raw.recommendedMethod === "div_to_mul" ||
    raw.recommendedMethod === "method_415" ||
    raw.recommendedMethod === "assume"
  ) {
    q.recommendedMethod = raw.recommendedMethod;
  }
  if (typeof raw.methodReason === "string") q.methodReason = raw.methodReason;
  if (
    isRecord(raw.expectedFraction) &&
    toFiniteNumber(raw.expectedFraction.num) !== null &&
    toFiniteNumber(raw.expectedFraction.den) !== null
  ) {
    q.expectedFraction = {
      num: raw.expectedFraction.num as number,
      den: raw.expectedFraction.den as number,
    };
  }
  return q;
}

export function parseInfiniteStorage(
  raw: string | unknown | null | undefined,
): SuansuanInfiniteStorageV1 {
  if (raw === null || raw === undefined) return emptyInfiniteStorage();
  let parsed: unknown = raw;
  if (typeof raw === "string") {
    if (raw.trim().length === 0) return emptyInfiniteStorage();
    try {
      parsed = JSON.parse(raw);
    } catch {
      return emptyInfiniteStorage();
    }
  }
  if (!isRecord(parsed) || parsed.schemaVersion !== 1) {
    return emptyInfiniteStorage();
  }

  const attempts: InfiniteAttemptRecord[] = [];
  if (Array.isArray(parsed.attempts)) {
    for (const item of parsed.attempts) {
      if (!isRecord(item)) continue;
      const at = toFiniteNumber(item.at);
      const elapsedMs = toFiniteNumber(item.elapsedMs);
      if (
        typeof item.id !== "string" ||
        !isInfiniteKind(item.kind) ||
        at === null ||
        typeof item.correct !== "boolean" ||
        elapsedMs === null ||
        !isPracticeMode(item.practiceMode) ||
        typeof item.sessionId !== "string"
      ) {
        continue;
      }
      attempts.push({
        id: item.id,
        kind: item.kind,
        at,
        correct: item.correct,
        elapsedMs: Math.max(0, Math.round(elapsedMs)),
        practiceMode: item.practiceMode,
        sessionId: item.sessionId,
      });
    }
  }

  const sessions: InfiniteSessionRecord[] = [];
  if (Array.isArray(parsed.sessions)) {
    for (const item of parsed.sessions) {
      if (!isRecord(item)) continue;
      const at = toFiniteNumber(item.at);
      const itemCount = toFiniteNumber(item.itemCount);
      const answeredCount = toFiniteNumber(item.answeredCount);
      const correctCount = toFiniteNumber(item.correctCount);
      const skippedCount = toFiniteNumber(item.skippedCount);
      const activeMs = toFiniteNumber(item.activeMs);
      if (
        typeof item.id !== "string" ||
        at === null ||
        (item.mode !== "practice" && item.mode !== "review") ||
        !isInfiniteSelection(item.kind) ||
        !isPracticeMode(item.practiceMode) ||
        itemCount === null ||
        answeredCount === null ||
        correctCount === null ||
        skippedCount === null ||
        activeMs === null
      ) {
        continue;
      }
      sessions.push({
        id: item.id,
        at,
        mode: item.mode,
        kind: item.kind,
        practiceMode: item.practiceMode,
        itemCount: Math.max(0, Math.trunc(itemCount)),
        answeredCount: Math.max(0, Math.trunc(answeredCount)),
        correctCount: Math.max(0, Math.trunc(correctCount)),
        skippedCount: Math.max(0, Math.trunc(skippedCount)),
        activeMs: Math.max(0, Math.round(activeMs)),
      });
    }
  }

  const wrong: Record<string, InfiniteWrongEntry> = {};
  if (isRecord(parsed.wrong)) {
    for (const [key, item] of Object.entries(parsed.wrong)) {
      if (!isRecord(item)) continue;
      const question = parseQuestionSnapshot(item.question);
      const wrongCount = toFiniteNumber(item.wrongCount);
      const firstWrongAt = toFiniteNumber(item.firstWrongAt);
      const lastWrongAt = toFiniteNumber(item.lastWrongAt);
      if (
        !question ||
        wrongCount === null ||
        firstWrongAt === null ||
        lastWrongAt === null
      ) {
        continue;
      }
      const wrongKey =
        typeof item.wrongKey === "string" && item.wrongKey.length > 0
          ? item.wrongKey
          : key;
      wrong[wrongKey] = {
        wrongKey,
        question,
        wrongCount: Math.max(1, Math.trunc(wrongCount)),
        firstWrongAt,
        lastWrongAt,
        lastUserText:
          typeof item.lastUserText === "string" ? item.lastUserText : "",
      };
    }
  }

  let lastConfig: InfiniteDrillConfig | null = null;
  if (isRecord(parsed.lastConfig)) {
    const cfg = parsed.lastConfig;
    const count = toFiniteNumber(cfg.count);
    if (
      (cfg.mode === "practice" || cfg.mode === "review") &&
      isInfiniteSelection(cfg.kind) &&
      isPracticeMode(cfg.practiceMode) &&
      count !== null &&
      typeof cfg.seed === "string"
    ) {
      lastConfig = {
        mode: cfg.mode,
        kind: cfg.kind,
        practiceMode: cfg.practiceMode,
        count: Math.min(50, Math.max(1, Math.trunc(count))),
        seed: cfg.seed,
      };
    }
  }

  return {
    schemaVersion: 1,
    attempts: attempts
      .sort((a, b) => a.at - b.at)
      .slice(-MAX_ATTEMPTS),
    sessions: sessions
      .sort((a, b) => b.at - a.at)
      .slice(0, MAX_SESSIONS),
    wrong: trimWrongMap(wrong),
    lastConfig,
  };
}

function trimWrongMap(
  wrong: Record<string, InfiniteWrongEntry>,
): Record<string, InfiniteWrongEntry> {
  const entries = Object.values(wrong).sort(
    (a, b) => b.lastWrongAt - a.lastWrongAt,
  );
  if (entries.length <= MAX_WRONG) return wrong;
  const trimmed: Record<string, InfiniteWrongEntry> = {};
  for (const entry of entries.slice(0, MAX_WRONG)) {
    trimmed[entry.wrongKey] = entry;
  }
  return trimmed;
}

export function infiniteWrongKey(question: InfiniteDrillQuestion): string {
  return `${question.kind}:${question.prompt}`;
}

export interface RecordInfiniteAttemptInput {
  id?: string;
  question: InfiniteDrillQuestion;
  at: number;
  correct: boolean;
  elapsedMs: number;
  practiceMode: SuansuanPracticeMode;
  sessionId: string;
  userText: string;
  /** 若来自错题重练，显式传原 wrongKey，确保答对后精准移出 */
  wrongKeyOverride?: string;
}

export function recordInfiniteAttempt(
  storage: SuansuanInfiniteStorageV1,
  input: RecordInfiniteAttemptInput,
): SuansuanInfiniteStorageV1 {
  const id =
    input.id ??
    `${input.sessionId}:${input.question.id}:${input.at.toString(36)}`;
  const nextAttempt: InfiniteAttemptRecord = {
    id,
    kind: input.question.kind,
    at: Math.trunc(input.at),
    correct: input.correct,
    elapsedMs: Math.max(0, Math.round(input.elapsedMs)),
    practiceMode: input.practiceMode,
    sessionId: input.sessionId,
  };
  const nextAttempts = [...storage.attempts, nextAttempt].slice(-MAX_ATTEMPTS);

  const key = input.wrongKeyOverride ?? infiniteWrongKey(input.question);
  const nextWrong: Record<string, InfiniteWrongEntry> = { ...storage.wrong };
  if (input.correct) {
    delete nextWrong[key];
  } else {
    const prev = nextWrong[key];
    nextWrong[key] = {
      wrongKey: key,
      question: prev?.question ?? input.question,
      wrongCount: (prev?.wrongCount ?? 0) + 1,
      firstWrongAt: prev?.firstWrongAt ?? Math.trunc(input.at),
      lastWrongAt: Math.trunc(input.at),
      lastUserText: input.userText,
    };
  }

  return {
    ...storage,
    attempts: nextAttempts,
    wrong: trimWrongMap(nextWrong),
  };
}

export function recordInfiniteSession(
  storage: SuansuanInfiniteStorageV1,
  session: InfiniteSessionRecord,
): SuansuanInfiniteStorageV1 {
  if (storage.sessions.some((s) => s.id === session.id)) return storage;
  const nextSessions = [session, ...storage.sessions]
    .sort((a, b) => b.at - a.at)
    .slice(0, MAX_SESSIONS);
  return {
    ...storage,
    sessions: nextSessions,
  };
}

export function setInfiniteLastConfig(
  storage: SuansuanInfiniteStorageV1,
  config: InfiniteDrillConfig | null,
): SuansuanInfiniteStorageV1 {
  if (config !== null && config.mode === "review") return storage;
  return { ...storage, lastConfig: config };
}

export function mergeInfiniteStorage(
  local: SuansuanInfiniteStorageV1,
  server: SuansuanInfiniteStorageV1,
): SuansuanInfiniteStorageV1 {
  const attemptMap = new Map<string, InfiniteAttemptRecord>();
  for (const item of [...server.attempts, ...local.attempts]) {
    attemptMap.set(item.id, item);
  }
  const attempts = Array.from(attemptMap.values())
    .sort((a, b) => a.at - b.at)
    .slice(-MAX_ATTEMPTS);

  const sessionMap = new Map<string, InfiniteSessionRecord>();
  for (const item of [...server.sessions, ...local.sessions]) {
    sessionMap.set(item.id, item);
  }
  const sessions = Array.from(sessionMap.values())
    .sort((a, b) => b.at - a.at)
    .slice(0, MAX_SESSIONS);

  const wrong: Record<string, InfiniteWrongEntry> = {};
  for (const [key, entry] of Object.entries(server.wrong)) {
    wrong[key] = entry;
  }
  for (const [key, entry] of Object.entries(local.wrong)) {
    const existing = wrong[key];
    if (!existing || entry.lastWrongAt >= existing.lastWrongAt) {
      wrong[key] = entry;
    }
  }

  return {
    schemaVersion: 1,
    attempts,
    sessions,
    wrong: trimWrongMap(wrong),
    lastConfig: local.lastConfig ?? server.lastConfig,
  };
}

// ---------------------------------------------------------------------------
// 统计与首页合并
// ---------------------------------------------------------------------------

export interface InfiniteKindStats {
  kind: InfiniteDrillKind;
  attempts: number;
  correct: number;
  accuracy: number | null;
  medianElapsedMs: number | null;
  wrongCount: number;
}

export interface InfiniteStats {
  todayCount: number;
  totalAttempts: number;
  correctCount: number;
  accuracy: number | null;
  wrongCount: number;
  medianElapsedMs: number | null;
  streakDays: number;
  last14Days: SuansuanDayBucket[];
  byKind: Record<InfiniteDrillKind, InfiniteKindStats>;
  wrongList: InfiniteWrongEntry[];
  activeDates: string[];
}

function shiftLocalDays(timestamp: number, days: number): number {
  const date = new Date(timestamp);
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + days,
  ).getTime();
}

function localDayStart(timestamp: number): number {
  const date = new Date(timestamp);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function computeStreakFromDates(
  dates: ReadonlySet<string>,
  now: number,
): number {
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

export function buildInfiniteStats(
  storage: SuansuanInfiniteStorageV1,
  now: number = Date.now(),
): InfiniteStats {
  const todayKey = localDateKey(now);
  const byKind = {} as Record<InfiniteDrillKind, InfiniteKindStats>;
  const elapsedByKind = new Map<InfiniteDrillKind, number[]>();
  for (const kind of INFINITE_DRILL_KINDS) {
    byKind[kind] = {
      kind,
      attempts: 0,
      correct: 0,
      accuracy: null,
      medianElapsedMs: null,
      wrongCount: 0,
    };
    elapsedByKind.set(kind, []);
  }

  let todayCount = 0;
  let correctCount = 0;
  const dayCounts = new Map<string, number>();
  const dateSet = new Set<string>();

  for (const attempt of storage.attempts) {
    const dk = localDateKey(attempt.at);
    dateSet.add(dk);
    dayCounts.set(dk, (dayCounts.get(dk) ?? 0) + 1);
    if (dk === todayKey) todayCount += 1;
    if (attempt.correct) correctCount += 1;

    const entry = byKind[attempt.kind];
    entry.attempts += 1;
    if (attempt.correct) entry.correct += 1;
    if (attempt.elapsedMs > 0) elapsedByKind.get(attempt.kind)?.push(attempt.elapsedMs);
  }

  for (const kind of INFINITE_DRILL_KINDS) {
    const entry = byKind[kind];
    entry.accuracy = suansuanAccuracy(entry.correct, entry.attempts);
    entry.medianElapsedMs = medianOfPositive(elapsedByKind.get(kind) ?? []);
  }

  const wrongList = Object.values(storage.wrong).sort(
    (a, b) => b.lastWrongAt - a.lastWrongAt,
  );
  for (const item of wrongList) {
    byKind[item.question.kind].wrongCount += 1;
  }

  const last14Days: SuansuanDayBucket[] = [];
  for (let offset = 13; offset >= 0; offset -= 1) {
    const key = localDateKey(shiftLocalDays(now, -offset));
    last14Days.push({ date: key, count: dayCounts.get(key) ?? 0 });
  }

  return {
    todayCount,
    totalAttempts: storage.attempts.length,
    correctCount,
    accuracy: suansuanAccuracy(correctCount, storage.attempts.length),
    wrongCount: wrongList.length,
    medianElapsedMs: medianOfPositive(
      storage.attempts.map((a) => a.elapsedMs),
    ),
    streakDays: computeStreakFromDates(dateSet, now),
    last14Days,
    byKind,
    wrongList,
    activeDates: Array.from(dateSet),
  };
}

export interface UnifiedRecentSession {
  id: string;
  source: "bank" | "infinite";
  at: number;
  modeLabel: string;
  itemCount: number;
  answeredCount: number;
  correctCount: number;
  activeMs: number;
}

export interface CombinedSuansuanHomeStats {
  todayCount: number;
  totalAttempts: number;
  correctCount: number;
  accuracy: number | null;
  wrongCount: number;
  streakDays: number;
  last14Days: SuansuanDayBucket[];
  recentSessions: UnifiedRecentSession[];
}

function staticSessionModeLabel(session: SuansuanSession): string {
  const practice = session.practiceMode === "timed" ? "计时" : "练习";
  if (session.mode === "assignment") {
    const cohort = session.cohort === "mixed" ? "混合" : `${session.cohort}期`;
    const assignment =
      session.assignment === null
        ? ""
        : suansuanAssignmentLabel(session.assignment);
    return `${cohort}${assignment} · 整套 · ${practice}`;
  }
  if (session.mode === "type") {
    const cohort = session.cohort === "mixed" ? "混合" : `${session.cohort}期`;
    const type =
      session.type === null ? "单题型" : SUANSUAN_TYPE_LABELS[session.type];
    return `${cohort} · ${type} · ${practice}`;
  }
  return `错题重练 · ${practice}`;
}

function infiniteSessionModeLabel(session: InfiniteSessionRecord): string {
  const practice = session.practiceMode === "timed" ? "计时" : "练习";
  if (session.mode === "review") {
    const scope =
      session.kind === "mixed" ? "" : ` · ${INFINITE_DRILL_LABELS[session.kind]}`;
    return `高频无限练 · 错题重练${scope} · ${practice}`;
  }
  return `高频无限练 · ${INFINITE_DRILL_LABELS[session.kind]} · ${practice}`;
}

export function combineSuansuanHomeStats(
  staticStats: SuansuanStats,
  infiniteStats: InfiniteStats,
  staticSessions: readonly SuansuanSession[],
  infiniteSessions: readonly InfiniteSessionRecord[],
  now: number = Date.now(),
  staticAttemptDates: readonly string[] = [],
): CombinedSuansuanHomeStats {
  const todayCount = staticStats.todayCount + infiniteStats.todayCount;
  const totalAttempts = staticStats.totalAttempts + infiniteStats.totalAttempts;
  const correctCount = staticStats.correctCount + infiniteStats.correctCount;
  const wrongCount = staticStats.wrongCount + infiniteStats.wrongCount;

  const infMap = new Map(infiniteStats.last14Days.map((b) => [b.date, b.count]));
  const last14Days = staticStats.last14Days.map((bucket) => ({
    date: bucket.date,
    count: bucket.count + (infMap.get(bucket.date) ?? 0),
  }));

  const activeDateSet = new Set<string>(staticAttemptDates);
  for (const bucket of staticStats.last14Days) {
    if (bucket.count > 0) activeDateSet.add(bucket.date);
  }
  for (const dk of infiniteStats.activeDates) {
    activeDateSet.add(dk);
  }

  const streakDays =
    staticAttemptDates.length === 0 && infiniteStats.activeDates.length === 0
      ? staticStats.streakDays
      : Math.max(
          staticStats.streakDays,
          infiniteStats.streakDays,
          computeStreakFromDates(activeDateSet, now),
        );

  const recentSessions: UnifiedRecentSession[] = [
    ...staticSessions.map((s) => ({
      id: `bank:${s.id}`,
      source: "bank" as const,
      at: s.at,
      modeLabel: staticSessionModeLabel(s),
      itemCount: s.itemCount,
      answeredCount: s.answeredCount,
      correctCount: s.correctCount,
      activeMs: s.activeMs,
    })),
    ...infiniteSessions.map((s) => ({
      id: `inf:${s.id}`,
      source: "infinite" as const,
      at: s.at,
      modeLabel: infiniteSessionModeLabel(s),
      itemCount: s.itemCount,
      answeredCount: s.answeredCount,
      correctCount: s.correctCount,
      activeMs: s.activeMs,
    })),
  ]
    .sort((a, b) => b.at - a.at)
    .slice(0, 5);

  return {
    todayCount,
    totalAttempts,
    correctCount,
    accuracy: suansuanAccuracy(correctCount, totalAttempts),
    wrongCount,
    streakDays,
    last14Days,
    recentSessions,
  };
}
