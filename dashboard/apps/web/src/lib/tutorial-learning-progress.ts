import {
  ERROR_TAG_SET,
  TUTORIAL_ATTEMPT_LIMIT,
  TUTORIAL_MAX_DURATION_MS,
  TUTORIAL_PROGRESS_SCHEMA_VERSION,
  type ExcludeToggleResult,
  type TutorialAnswer,
  type TutorialAnswerInput,
  type TutorialAttempt,
  type TutorialDraft,
  type TutorialErrorTag,
  type TutorialProgress,
} from "./tutorial-learning-types.ts";

export function emptyProgress(): TutorialProgress {
  return {
    schemaVersion: TUTORIAL_PROGRESS_SCHEMA_VERSION,
    lastPageId: null,
    lastVisitedAt: null,
    pages: {},
    answers: {},
    attempts: {},
    drafts: {},
    bookmarks: [],
    favorites: [],
    notes: {},
    annotations: {},
    errorTags: {},
    firstAttemptUntraceable: {},
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function parseDurationMs(value: unknown): number | undefined {
  const duration = finiteNumber(value);
  if (duration === null || duration <= 0 || duration > TUTORIAL_MAX_DURATION_MS) {
    return undefined;
  }
  return Math.round(duration);
}

function parseAnswer(value: unknown): TutorialAnswer | null {
  if (!isRecord(value)) return null;
  if (typeof value.choice !== "string") return null;
  if (typeof value.correct !== "boolean") return null;
  return {
    choice: value.choice,
    correct: value.correct,
    at: finiteNumber(value.at) ?? 0,
  };
}

function parseAttempt(value: unknown): TutorialAttempt | null {
  const answer = parseAnswer(value);
  if (!answer || !isRecord(value)) return null;
  const attempt = finiteNumber(value.attempt);
  if (attempt === null || !Number.isInteger(attempt) || attempt < 1) {
    return null;
  }
  const durationMs = parseDurationMs(value.durationMs);
  return {
    ...answer,
    attempt,
    ...(durationMs === undefined ? {} : { durationMs }),
  };
}

function keepFirstAndRecent(
  attempts: readonly TutorialAttempt[],
): TutorialAttempt[] {
  if (attempts.length <= TUTORIAL_ATTEMPT_LIMIT) return [...attempts];
  return [attempts[0]!, ...attempts.slice(-(TUTORIAL_ATTEMPT_LIMIT - 1))];
}

/** 供导入合并复用：raw 输入应先按 at 升序；结果保留第 1 条 + 最近 19 条 */
export function trimTutorialAttempts(
  attempts: readonly TutorialAttempt[],
): TutorialAttempt[] {
  return keepFirstAndRecent(attempts);
}

function parseDraft(value: unknown): TutorialDraft | null {
  if (!isRecord(value)) return null;
  const choice = typeof value.choice === "string" ? value.choice : null;
  const excludedKeys = [...new Set(stringArray(value.excludedKeys))];
  const updatedAt = finiteNumber(value.updatedAt) ?? 0;
  const normalizedChoice =
    choice !== null && excludedKeys.includes(choice) ? null : choice;
  const payload =
    typeof value.payload === "string" && value.payload.length > 0
      ? value.payload.slice(0, 4096)
      : undefined;
  if (
    normalizedChoice === null &&
    excludedKeys.length === 0 &&
    payload === undefined
  ) {
    return null;
  }
  return {
    choice: normalizedChoice,
    excludedKeys,
    updatedAt,
    ...(payload === undefined ? {} : { payload }),
  };
}

function parsePages(value: unknown): TutorialProgress["pages"] {
  const pages: TutorialProgress["pages"] = {};
  if (!isRecord(value)) return pages;
  for (const [pageId, entry] of Object.entries(value)) {
    if (!isRecord(entry)) continue;
    const readAt = finiteNumber(entry.readAt);
    const percent = finiteNumber(entry.percent);
    if (readAt === null || percent === null) continue;
    pages[pageId] = { readAt, percent: clamp(percent, 0, 100) };
  }
  return pages;
}

function parseAnswers(value: unknown): TutorialProgress["answers"] {
  const answers: TutorialProgress["answers"] = {};
  if (!isRecord(value)) return answers;
  for (const [blockId, entry] of Object.entries(value)) {
    const answer = parseAnswer(entry);
    if (answer) answers[blockId] = answer;
  }
  return answers;
}

function parseAttempts(value: unknown): TutorialProgress["attempts"] {
  const attempts: TutorialProgress["attempts"] = {};
  if (!isRecord(value)) return attempts;
  for (const [blockId, entry] of Object.entries(value)) {
    if (!Array.isArray(entry)) continue;
    const byNumber = new Map<number, TutorialAttempt>();
    for (const item of entry) {
      const attempt = parseAttempt(item);
      if (attempt) byNumber.set(attempt.attempt, attempt);
    }
    const list = keepFirstAndRecent(
      [...byNumber.values()].sort(
        (a, b) => a.attempt - b.attempt || a.at - b.at,
      ),
    );
    if (list.length > 0) attempts[blockId] = list;
  }
  return attempts;
}

function parseErrorTags(value: unknown): TutorialProgress["errorTags"] {
  const errorTags: TutorialProgress["errorTags"] = {};
  if (!isRecord(value)) return errorTags;
  for (const [blockId, entry] of Object.entries(value)) {
    if (!isRecord(entry)) continue;
    const tags: TutorialErrorTag[] = [];
    if (Array.isArray(entry.tags)) {
      for (const tag of entry.tags) {
        if (typeof tag !== "string" || !ERROR_TAG_SET.has(tag)) continue;
        const typed = tag as TutorialErrorTag;
        if (!tags.includes(typed)) tags.push(typed);
      }
    }
    if (tags.length === 0) continue;
    const updatedAt = finiteNumber(entry.updatedAt);
    if (updatedAt === null) continue;
    errorTags[blockId] = { tags, updatedAt };
  }
  return errorTags;
}

function parseDrafts(value: unknown): TutorialProgress["drafts"] {
  const drafts: TutorialProgress["drafts"] = {};
  if (!isRecord(value)) return drafts;
  for (const [blockId, entry] of Object.entries(value)) {
    const draft = parseDraft(entry);
    if (draft) drafts[blockId] = draft;
  }
  return drafts;
}

function parseUntraceableMarks(value: unknown): Record<string, true> {
  const marks: Record<string, true> = {};
  if (!isRecord(value)) return marks;
  for (const [blockId, flag] of Object.entries(value)) {
    if (flag === true) marks[blockId] = true;
  }
  return marks;
}

function collectUntraceableMarks(
  attempts: TutorialProgress["attempts"],
  stored: unknown,
): Record<string, true> {
  const marks = parseUntraceableMarks(stored);
  for (const [blockId, list] of Object.entries(attempts)) {
    if (list[0] !== undefined && list[0].attempt > 1) marks[blockId] = true;
  }
  return marks;
}

function parseNotes(value: unknown): TutorialProgress["notes"] {
  const notes: TutorialProgress["notes"] = {};
  if (!isRecord(value)) return notes;
  for (const [blockId, entry] of Object.entries(value)) {
    if (!isRecord(entry) || typeof entry.text !== "string") continue;
    notes[blockId] = {
      text: entry.text,
      updatedAt: finiteNumber(entry.updatedAt) ?? 0,
    };
  }
  return notes;
}

export function parseProgress(raw: string | null): TutorialProgress {
  if (!raw) return emptyProgress();
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return emptyProgress();
  }
  if (!isRecord(parsed)) return emptyProgress();

  const version =
    typeof parsed.schemaVersion === "string"
      ? Number(parsed.schemaVersion)
      : parsed.schemaVersion;
  const hasAttemptHistory = version === 2 || version === 3;
  const base = emptyProgress();
  const lastPageId =
    typeof parsed.lastPageId === "string" ? parsed.lastPageId : null;
  const lastVisitedAt = finiteNumber(parsed.lastVisitedAt);
  const pages = parsePages(parsed.pages);
  const answers = parseAnswers(parsed.answers);
  const attempts = parseAttempts(parsed.attempts);
  const drafts = parseDrafts(parsed.drafts);

  if (!hasAttemptHistory) {
    for (const [blockId, answer] of Object.entries(answers)) {
      if ((attempts[blockId]?.length ?? 0) > 0) continue;
      attempts[blockId] = [{ ...answer, attempt: 1 }];
    }
  }

  return {
    schemaVersion: TUTORIAL_PROGRESS_SCHEMA_VERSION,
    lastPageId,
    lastVisitedAt,
    pages,
    answers,
    attempts,
    drafts,
    bookmarks: stringArray(parsed.bookmarks),
    favorites: stringArray(parsed.favorites),
    notes: parseNotes(parsed.notes),
    annotations: isRecord(parsed.annotations)
      ? (parsed.annotations as TutorialProgress["annotations"])
      : base.annotations,
    errorTags: parseErrorTags(parsed.errorTags),
    firstAttemptUntraceable: collectUntraceableMarks(
      attempts,
      parsed.firstAttemptUntraceable,
    ),
  };
}

export function recordPageVisit(
  progress: TutorialProgress,
  pageId: string,
  at: number = Date.now(),
): TutorialProgress {
  return {
    ...progress,
    lastPageId: pageId,
    lastVisitedAt: at,
  };
}

export function markPageReadInProgress(
  progress: TutorialProgress,
  pageId: string,
  percent: number = 100,
  at: number = Date.now(),
): TutorialProgress {
  const existing = progress.pages[pageId];
  if (existing && existing.percent >= percent) return progress;
  return {
    ...progress,
    pages: {
      ...progress.pages,
      [pageId]: { readAt: at, percent: clamp(percent, 0, 100) },
    },
  };
}

export function setAnswerInProgress(
  progress: TutorialProgress,
  blockId: string,
  answer: TutorialAnswerInput,
): TutorialProgress {
  const existing = progress.attempts[blockId] ?? [];
  const lastAttempt = existing[existing.length - 1];
  const nextAttempt = (lastAttempt?.attempt ?? 0) + 1;
  const { durationMs, ...answerFields } = answer;
  const parsedDuration = parseDurationMs(durationMs);
  const attempt: TutorialAttempt = {
    ...answerFields,
    attempt: nextAttempt,
    ...(parsedDuration === undefined ? {} : { durationMs: parsedDuration }),
  };
  const attemptsForBlock = keepFirstAndRecent([...existing, attempt]);
  const drafts = { ...progress.drafts };
  delete drafts[blockId];

  return {
    ...progress,
    answers: { ...progress.answers, [blockId]: answerFields },
    attempts: { ...progress.attempts, [blockId]: attemptsForBlock },
    drafts,
  };
}

function normalizeErrorTags(
  tags: readonly TutorialErrorTag[],
): TutorialErrorTag[] {
  const normalized: TutorialErrorTag[] = [];
  for (const tag of tags) {
    if (!ERROR_TAG_SET.has(tag) || normalized.includes(tag)) continue;
    normalized.push(tag);
  }
  return normalized;
}

export function setErrorTagsInProgress(
  progress: TutorialProgress,
  blockId: string,
  tags: readonly TutorialErrorTag[],
  at: number = Date.now(),
): TutorialProgress {
  const normalized = normalizeErrorTags(tags);
  if (normalized.length === 0) {
    return clearErrorTagsInProgress(progress, blockId);
  }
  return {
    ...progress,
    errorTags: {
      ...progress.errorTags,
      [blockId]: { tags: normalized, updatedAt: at },
    },
  };
}

export function clearErrorTagsInProgress(
  progress: TutorialProgress,
  blockId: string,
): TutorialProgress {
  if (!(blockId in progress.errorTags)) return progress;
  const errorTags = { ...progress.errorTags };
  delete errorTags[blockId];
  return { ...progress, errorTags };
}

export function clearAnswerInProgress(
  progress: TutorialProgress,
  blockId: string,
): TutorialProgress {
  const hasAnswer = blockId in progress.answers;
  const hasDraft = blockId in progress.drafts;
  if (!hasAnswer && !hasDraft) return progress;

  const answers = { ...progress.answers };
  delete answers[blockId];
  const drafts = { ...progress.drafts };
  delete drafts[blockId];
  return { ...progress, answers, drafts };
}

export function clearAnswersInProgress(
  progress: TutorialProgress,
  blockIds: readonly string[],
): TutorialProgress {
  let changed = false;
  const answers = { ...progress.answers };
  const drafts = { ...progress.drafts };
  for (const blockId of blockIds) {
    if (blockId in answers) {
      delete answers[blockId];
      changed = true;
    }
    if (blockId in drafts) {
      delete drafts[blockId];
      changed = true;
    }
  }
  return changed ? { ...progress, answers, drafts } : progress;
}

export function setDraftInProgress(
  progress: TutorialProgress,
  blockId: string,
  draft: Pick<TutorialDraft, "choice" | "excludedKeys"> & {
    payload?: string;
  },
  at: number = Date.now(),
): TutorialProgress {
  const excludedKeys = [...new Set(draft.excludedKeys)];
  const choice =
    draft.choice !== null && excludedKeys.includes(draft.choice)
      ? null
      : draft.choice;
  const payload =
    typeof draft.payload === "string" && draft.payload.length > 0
      ? draft.payload.slice(0, 4096)
      : undefined;
  const drafts = { ...progress.drafts };
  if (
    choice === null &&
    excludedKeys.length === 0 &&
    payload === undefined
  ) {
    delete drafts[blockId];
  } else {
    drafts[blockId] = {
      choice,
      excludedKeys,
      updatedAt: at,
      ...(payload === undefined ? {} : { payload }),
    };
  }
  return { ...progress, drafts };
}

export function normalizeExcludedKeys(
  keys: readonly string[],
  optionKeys: readonly string[],
): string[] {
  const allowed = new Set(optionKeys);
  return [...new Set(keys)].filter((key) => allowed.has(key));
}

export function toggleExcludedKey(
  current: readonly string[],
  key: string,
  optionKeys: readonly string[],
): ExcludeToggleResult {
  if (!optionKeys.includes(key)) {
    return {
      excludedKeys: normalizeExcludedKeys(current, optionKeys),
      blocked: false,
    };
  }
  const normalized = normalizeExcludedKeys(current, optionKeys);
  if (normalized.includes(key)) {
    return {
      excludedKeys: normalized.filter((item) => item !== key),
      blocked: false,
    };
  }
  if (normalized.length >= optionKeys.length - 1) {
    return { excludedKeys: normalized, blocked: true };
  }
  return { excludedKeys: [...normalized, key], blocked: false };
}
