/**
 * 本机存储（M20 SS2）
 *
 * key：`kg:suansuan:v1`，schema v1；与 kg:tutorial / kg:shenlun / kg:shenlun-hub 隔离。
 * 本文件只做 schema、容错解析与不可变更新；不读 localStorage、不接 UI。
 *
 * 容错：坏 JSON / 坏 schema → 空态；坏字段逐条丢弃，不清空其他有效记录。
 */
import type {
  SuansuanAnswer,
  SuansuanAttempt,
  SuansuanConfig,
  SuansuanMode,
  SuansuanPracticeMode,
  SuansuanRecordAttemptInput,
  SuansuanSection,
  SuansuanSession,
  SuansuanSessionItemStats,
  SuansuanSettings,
  SuansuanStorageV1,
  SuansuanType,
  SuansuanWrongEntry,
} from "./types.ts";
import { parseSuansuanQuestionId } from "./session.ts";

export const SUANSUAN_STORAGE_KEY = "kg:suansuan:v1";
export const SUANSUAN_SCHEMA_VERSION = 1;
export const SUANSUAN_ATTEMPT_LIMIT = 20;
export const SUANSUAN_SESSION_LIMIT = 50;

const TYPES: readonly SuansuanType[] = [
  "sum",
  "subtract",
  "multiply",
  "divide",
  "compare",
  "assume",
];
const SECTIONS: readonly SuansuanSection[] = [
  "basic",
  "divide",
  "compare",
  "assume",
];
const MODES: readonly SuansuanMode[] = ["assignment", "type", "review"];
const PRACTICE_MODES: readonly SuansuanPracticeMode[] = ["practice", "timed"];

export function emptySuansuanStorage(): SuansuanStorageV1 {
  return {
    schemaVersion: SUANSUAN_SCHEMA_VERSION,
    attempts: {},
    sessions: [],
    wrong: {},
    lastConfig: null,
    settings: { practiceMode: "practice" },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function nonNegativeNumber(value: unknown): number | null {
  const parsed = finiteNumber(value);
  return parsed !== null && parsed >= 0 ? parsed : null;
}

function nonNegativeInteger(value: unknown): number | null {
  const parsed = nonNegativeNumber(value);
  return parsed !== null && Number.isInteger(parsed) ? parsed : null;
}

function isType(value: unknown): value is SuansuanType {
  return typeof value === "string" && (TYPES as readonly string[]).includes(value);
}

function isSection(value: unknown): value is SuansuanSection {
  return (
    typeof value === "string" && (SECTIONS as readonly string[]).includes(value)
  );
}

function isMode(value: unknown): value is SuansuanMode {
  return typeof value === "string" && (MODES as readonly string[]).includes(value);
}

function isPracticeMode(value: unknown): value is SuansuanPracticeMode {
  return (
    typeof value === "string" &&
    (PRACTICE_MODES as readonly string[]).includes(value)
  );
}

export function parseSuansuanAnswer(value: unknown): SuansuanAnswer | null {
  if (!isRecord(value)) return null;
  const kind = value["kind"];
  if (kind === "number") {
    const parsed = finiteNumber(value["value"]);
    return parsed === null ? null : { kind: "number", value: parsed };
  }
  if (kind === "compare") {
    const symbol = value["value"];
    return symbol === "<" || symbol === ">" ? { kind: "compare", value: symbol } : null;
  }
  if (kind === "pair") {
    const a = finiteNumber(value["a"]);
    const x = finiteNumber(value["x"]);
    if (a === null || x === null) return null;
    return { kind: "pair", a, x };
  }
  return null;
}

function parseAttempt(value: unknown): SuansuanAttempt | null {
  if (!isRecord(value)) return null;
  const at = finiteNumber(value["at"]);
  const elapsedMs = nonNegativeNumber(value["elapsedMs"]);
  const correct = value["correct"];
  const practiceMode = value["practiceMode"];
  const sessionId = value["sessionId"];
  const answer = parseSuansuanAnswer(value["answer"]);
  if (
    at === null ||
    elapsedMs === null ||
    typeof correct !== "boolean" ||
    !isPracticeMode(practiceMode) ||
    typeof sessionId !== "string" ||
    sessionId.length === 0 ||
    answer === null
  ) {
    return null;
  }
  return { at, answer, correct, elapsedMs, practiceMode, sessionId };
}

function parseWrongEntry(value: unknown): SuansuanWrongEntry | null {
  if (!isRecord(value)) return null;
  const questionId = value["questionId"];
  const wrongCount = nonNegativeInteger(value["wrongCount"]);
  const firstWrongAt = finiteNumber(value["firstWrongAt"]);
  const lastWrongAt = finiteNumber(value["lastWrongAt"]);
  const lastAnswer = parseSuansuanAnswer(value["lastAnswer"]);
  if (
    typeof questionId !== "string" ||
    parseSuansuanQuestionId(questionId) === null ||
    wrongCount === null ||
    wrongCount < 1 ||
    firstWrongAt === null ||
    lastWrongAt === null ||
    firstWrongAt > lastWrongAt ||
    lastAnswer === null
  ) {
    return null;
  }
  return { questionId, wrongCount, firstWrongAt, lastWrongAt, lastAnswer };
}

function parseItemStats(
  value: unknown,
): SuansuanSessionItemStats | null {
  if (!isRecord(value)) return null;
  const count = nonNegativeInteger(value["count"]);
  const answered = nonNegativeInteger(value["answered"]);
  const correct = nonNegativeInteger(value["correct"]);
  const activeMs = nonNegativeNumber(value["activeMs"]);
  if (count === null || answered === null || correct === null || activeMs === null) {
    return null;
  }
  if (correct > answered || answered > count) return null;
  return { count, answered, correct, activeMs };
}

function parseSession(value: unknown): SuansuanSession | null {
  if (!isRecord(value)) return null;
  const id = value["id"];
  const at = finiteNumber(value["at"]);
  const mode = value["mode"];
  const practiceMode = value["practiceMode"];
  const cohort = value["cohort"];
  const assignmentRaw = value["assignment"];
  const typeRaw = value["type"];
  const itemCount = nonNegativeInteger(value["itemCount"]);
  const answeredCount = nonNegativeInteger(value["answeredCount"]);
  const correctCount = nonNegativeInteger(value["correctCount"]);
  const skippedCount = nonNegativeInteger(value["skippedCount"]);
  const activeMs = nonNegativeNumber(value["activeMs"]);
  if (
    typeof id !== "string" ||
    id.length === 0 ||
    at === null ||
    !isMode(mode) ||
    !isPracticeMode(practiceMode) ||
    (cohort !== 61 && cohort !== 62 && cohort !== "mixed") ||
    (assignmentRaw !== null &&
      (typeof assignmentRaw !== "number" ||
        !Number.isInteger(assignmentRaw) ||
        assignmentRaw < 1 ||
        assignmentRaw > 14)) ||
    (typeRaw !== null && !isType(typeRaw)) ||
    itemCount === null ||
    answeredCount === null ||
    correctCount === null ||
    skippedCount === null ||
    activeMs === null
  ) {
    return null;
  }
  if (correctCount > answeredCount || answeredCount > itemCount) return null;
  if (skippedCount > itemCount) return null;
  const perTypeRaw = value["perType"];
  const perSectionRaw = value["perSection"];
  if (!isRecord(perTypeRaw) || !isRecord(perSectionRaw)) return null;

  const perType = {} as Record<SuansuanType, SuansuanSessionItemStats>;
  for (const type of TYPES) {
    const parsed = parseItemStats(perTypeRaw[type]);
    if (parsed === null) return null;
    perType[type] = parsed;
  }
  const perSection = {} as Record<SuansuanSection, SuansuanSessionItemStats>;
  for (const section of SECTIONS) {
    const parsed = parseItemStats(perSectionRaw[section]);
    if (parsed === null) return null;
    perSection[section] = parsed;
  }

  return {
    id,
    at,
    mode,
    practiceMode,
    cohort,
    assignment: assignmentRaw as number | null,
    type: typeRaw as SuansuanType | null,
    itemCount,
    answeredCount,
    correctCount,
    skippedCount,
    activeMs,
    perType,
    perSection,
  };
}

function parseConfig(value: unknown): SuansuanConfig | null {
  if (!isRecord(value)) return null;
  const mode = value["mode"];
  const practiceMode = value["practiceMode"];
  const cohort = value["cohort"];
  const assignmentRaw = value["assignment"];
  const typeRaw = value["type"];
  const count = nonNegativeInteger(value["count"]);
  const seed = value["seed"];
  const idsRaw = value["ids"];
  if (
    !isMode(mode) ||
    !isPracticeMode(practiceMode) ||
    (cohort !== 61 && cohort !== 62 && cohort !== "mixed") ||
    (assignmentRaw !== null &&
      (typeof assignmentRaw !== "number" ||
        !Number.isInteger(assignmentRaw) ||
        assignmentRaw < 1 ||
        assignmentRaw > 14)) ||
    (typeRaw !== null && !isType(typeRaw)) ||
    count === null ||
    typeof seed !== "string" ||
    seed.length === 0 ||
    !Array.isArray(idsRaw) ||
    idsRaw.length > 50
  ) {
    return null;
  }
  const ids: string[] = [];
  for (const id of idsRaw) {
    if (typeof id !== "string" || parseSuansuanQuestionId(id) === null) return null;
    ids.push(id);
  }
  return {
    mode,
    practiceMode,
    cohort,
    assignment: assignmentRaw as number | null,
    type: typeRaw as SuansuanType | null,
    count,
    seed,
    ids,
  };
}

/** 解析 localStorage 值（字符串或已解析对象）；任何坏数据回退到可用字段 */
export function parseSuansuanStorage(raw: unknown): SuansuanStorageV1 {
  let value = raw;
  if (typeof raw === "string") {
    if (raw.trim().length === 0) return emptySuansuanStorage();
    try {
      value = JSON.parse(raw);
    } catch {
      return emptySuansuanStorage();
    }
  }
  if (!isRecord(value) || value["schemaVersion"] !== SUANSUAN_SCHEMA_VERSION) {
    return emptySuansuanStorage();
  }

  const attempts: Record<string, SuansuanAttempt[]> = {};
  const attemptsRaw = value["attempts"];
  if (isRecord(attemptsRaw)) {
    for (const [questionId, list] of Object.entries(attemptsRaw)) {
      if (parseSuansuanQuestionId(questionId) === null) continue;
      if (!Array.isArray(list)) continue;
      const parsed = list
        .map((entry) => parseAttempt(entry))
        .filter((entry): entry is SuansuanAttempt => entry !== null)
        .slice(-SUANSUAN_ATTEMPT_LIMIT);
      if (parsed.length > 0) attempts[questionId] = parsed;
    }
  }

  const sessions: SuansuanSession[] = [];
  const sessionsRaw = value["sessions"];
  if (Array.isArray(sessionsRaw)) {
    for (const entry of sessionsRaw) {
      const parsed = parseSession(entry);
      if (parsed !== null) sessions.push(parsed);
      if (sessions.length >= SUANSUAN_SESSION_LIMIT) break;
    }
  }

  const wrong: Record<string, SuansuanWrongEntry> = {};
  const wrongRaw = value["wrong"];
  if (isRecord(wrongRaw)) {
    for (const [questionId, entry] of Object.entries(wrongRaw)) {
      const parsed = parseWrongEntry(entry);
      if (parsed === null || parsed.questionId !== questionId) continue;
      wrong[questionId] = parsed;
    }
  }

  const settingsRaw = value["settings"];
  const settings: SuansuanSettings = { practiceMode: "practice" };
  if (isRecord(settingsRaw) && isPracticeMode(settingsRaw["practiceMode"])) {
    settings.practiceMode = settingsRaw["practiceMode"];
  }

  return {
    schemaVersion: SUANSUAN_SCHEMA_VERSION,
    attempts,
    sessions,
    wrong,
    lastConfig: parseConfig(value["lastConfig"]),
    settings,
  };
}

/** 追加一次作答；同一题最多保留最近 20 条；答对移出错题 */
export function recordSuansuanAttempt(
  storage: SuansuanStorageV1,
  input: SuansuanRecordAttemptInput,
): SuansuanStorageV1 {
  if (parseSuansuanQuestionId(input.questionId) === null) return storage;
  const attempt: SuansuanAttempt = {
    at: input.at,
    answer: input.answer,
    correct: input.correct,
    elapsedMs: input.elapsedMs,
    practiceMode: input.practiceMode,
    sessionId: input.sessionId,
  };
  const previousAttempts = storage.attempts[input.questionId] ?? [];
  const attempts: Record<string, SuansuanAttempt[]> = {
    ...storage.attempts,
    [input.questionId]: [...previousAttempts, attempt].slice(
      -SUANSUAN_ATTEMPT_LIMIT,
    ),
  };

  let wrong = storage.wrong;
  if (input.correct) {
    if (Object.prototype.hasOwnProperty.call(storage.wrong, input.questionId)) {
      wrong = { ...storage.wrong };
      delete wrong[input.questionId];
    }
  } else {
    const previous = storage.wrong[input.questionId];
    wrong = {
      ...storage.wrong,
      [input.questionId]: {
        questionId: input.questionId,
        wrongCount: (previous?.wrongCount ?? 0) + 1,
        firstWrongAt: previous?.firstWrongAt ?? input.at,
        lastWrongAt: input.at,
        lastAnswer: input.answer,
      },
    };
  }

  return { ...storage, attempts, wrong };
}

/** 完成一组后写 session；重复 id 忽略 */
export function recordSuansuanSession(
  storage: SuansuanStorageV1,
  session: SuansuanSession,
): SuansuanStorageV1 {
  if (storage.sessions.some((item) => item.id === session.id)) return storage;
  return {
    ...storage,
    sessions: [session, ...storage.sessions].slice(0, SUANSUAN_SESSION_LIMIT),
  };
}

export function setSuansuanSettings(
  storage: SuansuanStorageV1,
  settings: SuansuanSettings,
): SuansuanStorageV1 {
  return { ...storage, settings: { practiceMode: settings.practiceMode } };
}

export function setSuansuanLastConfig(
  storage: SuansuanStorageV1,
  config: SuansuanConfig | null,
): SuansuanStorageV1 {
  return { ...storage, lastConfig: config };
}

/** 题 id → 题型；非法 id 返回 null */
export function typeFromQuestionId(id: string): SuansuanType | null {
  return parseSuansuanQuestionId(id)?.type ?? null;
}

function hasAnySuansuanData(storage: SuansuanStorageV1): boolean {
  return (
    storage.sessions.length > 0 ||
    Object.keys(storage.attempts).length > 0 ||
    Object.keys(storage.wrong).length > 0 ||
    storage.lastConfig !== null
  );
}

/**
 * 合并服务端（learning.db）与本机（localStorage）速算进度（跨设备同步无损合并）。
 * - attempts 按 (sessionId, at) 去重、升序保留最近 20 条；
 * - sessions 按 id 去重（服务端优先）、降序保留最近 50 轮；
 * - wrong 按最新尝试纠偏：若另一端已有更新的答对记录（at >= lastWrongAt），则移出错题；
 * - lastConfig 取较新 session 所属端；settings 优先有记录的服务端。
 */
export function mergeSuansuanStorage(
  server: SuansuanStorageV1,
  local: SuansuanStorageV1,
): SuansuanStorageV1 {
  const attempts: Record<string, SuansuanAttempt[]> = {};
  const questionIds = new Set([
    ...Object.keys(server.attempts),
    ...Object.keys(local.attempts),
  ]);

  for (const qid of questionIds) {
    if (parseSuansuanQuestionId(qid) === null) continue;
    const combined = [
      ...(server.attempts[qid] ?? []),
      ...(local.attempts[qid] ?? []),
    ];
    const deduped = new Map<string, SuansuanAttempt>();
    for (const item of combined) {
      const key = `${item.sessionId}::${item.at}`;
      if (!deduped.has(key)) deduped.set(key, item);
    }
    const sorted = [...deduped.values()]
      .sort((a, b) => a.at - b.at)
      .slice(-SUANSUAN_ATTEMPT_LIMIT);
    if (sorted.length > 0) attempts[qid] = sorted;
  }

  const sessionMap = new Map<string, SuansuanSession>();
  for (const s of local.sessions) {
    sessionMap.set(s.id, s);
  }
  for (const s of server.sessions) {
    sessionMap.set(s.id, s);
  }
  const sessions = [...sessionMap.values()]
    .sort((a, b) => b.at - a.at)
    .slice(0, SUANSUAN_SESSION_LIMIT);

  const wrong: Record<string, SuansuanWrongEntry> = {};
  const wrongIds = new Set([
    ...Object.keys(server.wrong),
    ...Object.keys(local.wrong),
  ]);
  for (const qid of wrongIds) {
    const sEntry = server.wrong[qid];
    const lEntry = local.wrong[qid];
    if (!sEntry && !lEntry) continue;
    const latestWrongAt = Math.max(
      sEntry?.lastWrongAt ?? -1,
      lEntry?.lastWrongAt ?? -1,
    );
    const qAttempts = attempts[qid] ?? [];
    const latestAttempt = qAttempts[qAttempts.length - 1];
    if (
      latestAttempt &&
      latestAttempt.correct &&
      latestAttempt.at >= latestWrongAt
    ) {
      continue;
    }
    const newer =
      (sEntry?.lastWrongAt ?? -1) >= (lEntry?.lastWrongAt ?? -1)
        ? (sEntry ?? lEntry!)
        : (lEntry ?? sEntry!);
    const firstWrongAt = Math.min(
      sEntry?.firstWrongAt ?? Number.POSITIVE_INFINITY,
      lEntry?.firstWrongAt ?? Number.POSITIVE_INFINITY,
    );
    wrong[qid] = {
      questionId: qid,
      wrongCount: Math.max(sEntry?.wrongCount ?? 0, lEntry?.wrongCount ?? 0),
      firstWrongAt: Number.isFinite(firstWrongAt)
        ? firstWrongAt
        : newer.firstWrongAt,
      lastWrongAt: latestWrongAt,
      lastAnswer: newer.lastAnswer,
    };
  }

  const serverLatestAt = server.sessions[0]?.at ?? -1;
  const localLatestAt = local.sessions[0]?.at ?? -1;
  const lastConfig =
    localLatestAt > serverLatestAt
      ? (local.lastConfig ?? server.lastConfig)
      : (server.lastConfig ?? local.lastConfig);

  const settings = hasAnySuansuanData(server)
    ? server.settings
    : local.settings;

  return {
    schemaVersion: SUANSUAN_SCHEMA_VERSION,
    attempts,
    sessions,
    wrong,
    lastConfig,
    settings,
  };
}
