import {
  LEARNING_ERROR_TAGS,
  clearInteractiveBlockStates,
  emptyCourseLearningSnapshot,
  exportAllLearningData,
  getAllCourseSummaries,
  getCourseLearningSnapshot,
  getDueReviewQueue,
  getSuansuanStateJson,
  importAllLearningData,
  importLegacyLocalStorage,
  listMigratedStorageKeys,
  recordDrillRun,
  recordLessonVisit,
  recordQuestionAttempt,
  recordRecognitionAttempt,
  recordSuansuanRun,
  redoQuestions,
  saveInteractiveBlockState,
  saveQuestionDraft,
  saveSuansuanStateJson,
  saveUserAnnotation,
  saveUserNote,
  setLessonStatus,
  setQuestionErrorTags,
  toggleLessonBookmark,
  toggleQuestionFavorite,
  type AttemptSource,
  type LearningErrorTag,
  type LegacyStorageEntry,
  type LessonStatus,
} from "@kg/db";
import { isLearningWriteBlocked } from "@/lib/readonly-site";
import { isSameOrigin } from "@/lib/same-origin";
import { withLearningReader, withLearningWriter } from "@/lib/learning-db";

const NO_STORE = { "Cache-Control": "no-store" };

const LESSON_STATUSES = new Set<LessonStatus>([
  "unstarted",
  "methods_read",
  "mastered",
]);
const ATTEMPT_SOURCES = new Set<AttemptSource>(["lesson", "practice", "drill"]);
const ERROR_TAG_SET = new Set<string>(LEARNING_ERROR_TAGS);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asNonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function asOptionalString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function asOptionalNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function emptySnapshot(courseKey: string) {
  return emptyCourseLearningSnapshot(courseKey);
}

/**
 * 读取本地学习进度（learning.db，只读无副作用）：
 * - GET /api/learning?mode=summary
 * - GET /api/learning?mode=snapshot&courseKey=ziliaofenxi
 * - GET /api/learning?mode=due[&courseKey=...][&includeScheduled=1]
 * - GET /api/learning?mode=export
 */
export async function GET(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);
    const courseKey = asOptionalString(url.searchParams.get("courseKey"));
    const mode =
      asOptionalString(url.searchParams.get("mode")) ??
      (courseKey ? "snapshot" : "summary");

    if (mode === "snapshot") {
      if (!courseKey) {
        return Response.json(
          { error: "缺少 courseKey" },
          { status: 400, headers: NO_STORE },
        );
      }
      const data = withLearningReader(
        (db) => ({
          snapshot: getCourseLearningSnapshot(db, courseKey),
          migratedKeys: listMigratedStorageKeys(db),
        }),
        {
          snapshot: emptySnapshot(courseKey),
          migratedKeys: [] as string[],
        },
      );
      return Response.json(data, { headers: NO_STORE });
    }

    if (mode === "due") {
      const includeScheduled =
        url.searchParams.get("includeScheduled") === "1" ||
        url.searchParams.get("includeScheduled") === "true";
      const items = withLearningReader(
        (db) =>
          getDueReviewQueue(db, {
            courseKey: courseKey ?? undefined,
            includeScheduled,
          }),
        [],
      );
      return Response.json({ items }, { headers: NO_STORE });
    }

    if (mode === "suansuan") {
      const stored = withLearningReader(
        (db) => getSuansuanStateJson(db),
        null,
      );
      let state: unknown = null;
      if (stored) {
        try {
          state = JSON.parse(stored.valueJson);
        } catch {
          state = null;
        }
      }
      return Response.json(
        { state, updatedAt: stored?.updatedAt ?? null },
        { headers: NO_STORE },
      );
    }

    if (mode === "export") {
      const payload = withLearningReader(
        (db) => exportAllLearningData(db),
        {
          schemaVersion: 3,
          exportedAt: new Date().toISOString(),
          courseMeta: [],
          lessonProgress: [],
          questionStates: [],
          questionAttempts: [],
          userNotes: [],
          userAnnotations: [],
          drillRuns: [],
          suansuanRuns: [],
          suansuanState: [],
          shenlunAttempts: [],
          shenlunReviews: [],
          shenlunAnnotations: [],
          shenlunPaperSessions: [],
          shenlunPrefs: [],
          shenlunEssayWork: [],
          shenlunEssayAssets: [],
          shenlunSmallWork: [],
          shenlunMicroDrills: [],
          interactiveBlockStates: [],
        },
      );
      return Response.json(payload, { headers: NO_STORE });
    }

    const summary = withLearningReader(
      (db) => ({
        summaries: getAllCourseSummaries(db),
        migratedKeys: listMigratedStorageKeys(db),
      }),
      {
        summaries: {},
        migratedKeys: [] as string[],
      },
    );
    return Response.json(summary, { headers: NO_STORE });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 500, headers: NO_STORE },
    );
  }
}

/**
 * 写入本地学习记录（仅允许同源请求，只写入 data/learning.db，绝不接触 data/fenbi.db）。
 */
export async function POST(request: Request): Promise<Response> {
  if (isLearningWriteBlocked()) {
    return Response.json(
      { ok: false, error: "只读展示模式已禁用写入" },
      { status: 403, headers: NO_STORE },
    );
  }

  if (!isSameOrigin(request)) {
    return Response.json(
      { ok: false, error: "仅允许同源请求写入学习记录" },
      { status: 403, headers: NO_STORE },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { ok: false, error: "请求体不是合法 JSON" },
      { status: 400, headers: NO_STORE },
    );
  }

  if (!isRecord(body)) {
    return Response.json(
      { ok: false, error: "请求体必须为 JSON 对象" },
      { status: 400, headers: NO_STORE },
    );
  }

  const action = asNonEmptyString(body.action);
  if (!action) {
    return Response.json(
      { ok: false, error: "缺少 action" },
      { status: 400, headers: NO_STORE },
    );
  }

  try {
    switch (action) {
      case "migrate-legacy": {
        if (!Array.isArray(body.entries)) {
          return Response.json(
            { ok: false, error: "entries 必须为数组" },
            { status: 400, headers: NO_STORE },
          );
        }
        const entries: LegacyStorageEntry[] = [];
        for (const item of body.entries) {
          if (!isRecord(item)) continue;
          const storageKey = asNonEmptyString(item.storageKey);
          const rawJson = typeof item.rawJson === "string" ? item.rawJson : null;
          if (storageKey && rawJson !== null) {
            entries.push({ storageKey, rawJson });
          }
        }
        const result = withLearningWriter((db) =>
          importLegacyLocalStorage(db, entries),
        );
        return Response.json({ ok: true, ...result }, { headers: NO_STORE });
      }

      case "visit": {
        const courseKey = asNonEmptyString(body.courseKey);
        const lessonId = asNonEmptyString(body.lessonId);
        if (!courseKey || !lessonId) {
          return Response.json(
            { ok: false, error: "缺少 courseKey 或 lessonId" },
            { status: 400, headers: NO_STORE },
          );
        }
        withLearningWriter((db) =>
          recordLessonVisit(db, {
            courseKey,
            lessonId,
            at: asOptionalNumber(body.at),
          }),
        );
        return Response.json({ ok: true }, { headers: NO_STORE });
      }

      case "lesson-status": {
        const courseKey = asNonEmptyString(body.courseKey);
        const lessonId = asNonEmptyString(body.lessonId);
        if (!courseKey || !lessonId) {
          return Response.json(
            { ok: false, error: "缺少 courseKey 或 lessonId" },
            { status: 400, headers: NO_STORE },
          );
        }
        const rawStatus = asOptionalString(body.status);
        const status =
          rawStatus && LESSON_STATUSES.has(rawStatus as LessonStatus)
            ? (rawStatus as LessonStatus)
            : undefined;
        withLearningWriter((db) =>
          setLessonStatus(db, {
            courseKey,
            lessonId,
            status,
            readPercent: asOptionalNumber(body.readPercent),
            at: asOptionalNumber(body.at),
          }),
        );
        return Response.json({ ok: true }, { headers: NO_STORE });
      }

      case "bookmark": {
        const courseKey = asNonEmptyString(body.courseKey);
        const lessonId = asNonEmptyString(body.lessonId);
        if (!courseKey || !lessonId) {
          return Response.json(
            { ok: false, error: "缺少 courseKey 或 lessonId" },
            { status: 400, headers: NO_STORE },
          );
        }
        const bookmarked = withLearningWriter((db) =>
          toggleLessonBookmark(db, { courseKey, lessonId }),
        );
        return Response.json({ ok: true, bookmarked }, { headers: NO_STORE });
      }

      case "answer": {
        const courseKey = asNonEmptyString(body.courseKey);
        const questionId = asNonEmptyString(body.questionId);
        const choice = asNonEmptyString(body.choice);
        const correct =
          typeof body.correct === "boolean" ? body.correct : null;
        if (!courseKey || !questionId || !choice || correct === null) {
          return Response.json(
            { ok: false, error: "answer 缺少必要字段" },
            { status: 400, headers: NO_STORE },
          );
        }
        const rawSource = asOptionalString(body.source);
        const source =
          rawSource && ATTEMPT_SOURCES.has(rawSource as AttemptSource)
            ? (rawSource as AttemptSource)
            : undefined;
        const result = withLearningWriter((db) =>
          recordQuestionAttempt(db, {
            courseKey,
            questionId,
            lessonId: asOptionalString(body.lessonId),
            source,
            choice,
            correct,
            durationMs: asOptionalNumber(body.durationMs) ?? null,
            at: asOptionalNumber(body.at),
          }),
        );
        return Response.json({ ok: true, ...result }, { headers: NO_STORE });
      }

      case "recognition-attempt": {
        const courseKey = asNonEmptyString(body.courseKey);
        const questionId = asNonEmptyString(body.questionId);
        const choice = asNonEmptyString(body.choice);
        const correct =
          typeof body.correct === "boolean" ? body.correct : null;
        if (!courseKey || !questionId || !choice || correct === null) {
          return Response.json(
            { ok: false, error: "recognition-attempt 缺少必要字段" },
            { status: 400, headers: NO_STORE },
          );
        }
        const result = withLearningWriter((db) =>
          recordRecognitionAttempt(db, {
            courseKey,
            questionId,
            lessonId: asOptionalString(body.lessonId),
            choice,
            correct,
            durationMs: asOptionalNumber(body.durationMs) ?? null,
            at: asOptionalNumber(body.at),
          }),
        );
        return Response.json({ ok: true, ...result }, { headers: NO_STORE });
      }

      case "interactive-block": {
        const courseKey = asNonEmptyString(body.courseKey);
        const mode = asOptionalString(body.mode) ?? "save";
        if (!courseKey) {
          return Response.json(
            { ok: false, error: "interactive-block 缺少 courseKey" },
            { status: 400, headers: NO_STORE },
          );
        }
        if (mode === "clear") {
          const blockIds = asStringArray(body.blockIds);
          if (blockIds.length === 0) {
            return Response.json(
              { ok: false, error: "interactive-block clear 缺少 blockIds" },
              { status: 400, headers: NO_STORE },
            );
          }
          withLearningWriter((db) =>
            clearInteractiveBlockStates(db, { courseKey, blockIds }),
          );
          return Response.json({ ok: true }, { headers: NO_STORE });
        }
        const blockId = asNonEmptyString(body.blockId);
        const choice = asNonEmptyString(body.choice);
        const correct =
          typeof body.correct === "boolean" ? body.correct : null;
        if (!blockId || !choice || correct === null) {
          return Response.json(
            { ok: false, error: "interactive-block 缺少必要字段" },
            { status: 400, headers: NO_STORE },
          );
        }
        const saved = withLearningWriter((db) =>
          saveInteractiveBlockState(db, {
            courseKey,
            blockId,
            lessonId: asOptionalString(body.lessonId),
            choice,
            correct,
            payloadJson:
              typeof body.payloadJson === "string" ? body.payloadJson : null,
            at: asOptionalNumber(body.at),
          }),
        );
        return Response.json({ ok: true, block: saved }, { headers: NO_STORE });
      }

      case "draft": {
        const courseKey = asNonEmptyString(body.courseKey);
        const questionId = asNonEmptyString(body.questionId);
        if (!courseKey || !questionId) {
          return Response.json(
            { ok: false, error: "draft 缺少 courseKey 或 questionId" },
            { status: 400, headers: NO_STORE },
          );
        }
        withLearningWriter((db) =>
          saveQuestionDraft(db, {
            courseKey,
            questionId,
            lessonId: asOptionalString(body.lessonId),
            choice: asOptionalString(body.choice),
            excludedKeys: asStringArray(body.excludedKeys),
            payload: typeof body.payload === "string" ? body.payload : null,
            at: asOptionalNumber(body.at),
          }),
        );
        return Response.json({ ok: true }, { headers: NO_STORE });
      }

      case "redo": {
        const courseKey = asNonEmptyString(body.courseKey);
        const questionIds = asStringArray(body.questionIds);
        if (!courseKey || questionIds.length === 0) {
          return Response.json(
            { ok: false, error: "redo 缺少 courseKey 或 questionIds" },
            { status: 400, headers: NO_STORE },
          );
        }
        withLearningWriter((db) =>
          redoQuestions(db, { courseKey, questionIds }),
        );
        return Response.json({ ok: true }, { headers: NO_STORE });
      }

      case "error-tags": {
        const courseKey = asNonEmptyString(body.courseKey);
        const questionId = asNonEmptyString(body.questionId);
        if (!courseKey || !questionId || !Array.isArray(body.tags)) {
          return Response.json(
            { ok: false, error: "error-tags 缺少必要字段" },
            { status: 400, headers: NO_STORE },
          );
        }
        const tags = asStringArray(body.tags).filter((tag): tag is LearningErrorTag =>
          ERROR_TAG_SET.has(tag),
        );
        const saved = withLearningWriter((db) =>
          setQuestionErrorTags(db, {
            courseKey,
            questionId,
            tags,
            at: asOptionalNumber(body.at),
          }),
        );
        return Response.json({ ok: true, tags: saved }, { headers: NO_STORE });
      }

      case "favorite": {
        const courseKey = asNonEmptyString(body.courseKey);
        const questionId = asNonEmptyString(body.questionId);
        if (!courseKey || !questionId) {
          return Response.json(
            { ok: false, error: "favorite 缺少 courseKey 或 questionId" },
            { status: 400, headers: NO_STORE },
          );
        }
        const favorite = withLearningWriter((db) =>
          toggleQuestionFavorite(db, {
            courseKey,
            questionId,
            lessonId: asOptionalString(body.lessonId),
          }),
        );
        return Response.json({ ok: true, favorite }, { headers: NO_STORE });
      }

      case "note": {
        const courseKey = asNonEmptyString(body.courseKey);
        const targetId = asNonEmptyString(body.targetId);
        const text = typeof body.text === "string" ? body.text : null;
        if (!courseKey || !targetId || text === null) {
          return Response.json(
            { ok: false, error: "note 缺少必要字段" },
            { status: 400, headers: NO_STORE },
          );
        }
        withLearningWriter((db) =>
          saveUserNote(db, {
            courseKey,
            targetId,
            lessonId: asOptionalString(body.lessonId),
            text,
            at: asOptionalNumber(body.at),
          }),
        );
        return Response.json({ ok: true }, { headers: NO_STORE });
      }

      case "annotation": {
        const courseKey = asNonEmptyString(body.courseKey);
        const targetId = asNonEmptyString(body.targetId);
        const strokesJson =
          typeof body.strokesJson === "string" ? body.strokesJson : null;
        if (!courseKey || !targetId || strokesJson === null) {
          return Response.json(
            { ok: false, error: "annotation 缺少必要字段" },
            { status: 400, headers: NO_STORE },
          );
        }
        withLearningWriter((db) =>
          saveUserAnnotation(db, {
            courseKey,
            targetId,
            strokesJson,
            aspect: asOptionalNumber(body.aspect) ?? null,
            at: asOptionalNumber(body.at),
          }),
        );
        return Response.json({ ok: true }, { headers: NO_STORE });
      }

      case "drill-run": {
        const rawRun = isRecord(body.run) ? body.run : body;
        const id = asNonEmptyString(rawRun.id);
        const courseKey = asNonEmptyString(rawRun.courseKey);
        const kind = asNonEmptyString(rawRun.kind);
        const size = asOptionalNumber(rawRun.size);
        const correct = asOptionalNumber(rawRun.correct);
        const durationMs = asOptionalNumber(rawRun.durationMs);
        if (
          !id ||
          !courseKey ||
          !kind ||
          size === undefined ||
          correct === undefined ||
          durationMs === undefined
        ) {
          return Response.json(
            { ok: false, error: "drill-run 缺少必要字段" },
            { status: 400, headers: NO_STORE },
          );
        }
        withLearningWriter((db) =>
          recordDrillRun(db, {
            id,
            courseKey,
            kind,
            chapter: asOptionalNumber(rawRun.chapter) ?? null,
            size,
            correct,
            durationMs,
            at: asOptionalNumber(rawRun.at) ?? Date.now(),
          }),
        );
        return Response.json({ ok: true }, { headers: NO_STORE });
      }

      case "import-backup": {
        if (!isRecord(body.payload)) {
          return Response.json(
            { ok: false, error: "payload 必须为合法备份 JSON 对象" },
            { status: 400, headers: NO_STORE },
          );
        }
        const result = withLearningWriter((db) =>
          importAllLearningData(db, body.payload),
        );
        return Response.json({ ok: true, ...result }, { headers: NO_STORE });
      }

      case "suansuan-run": {
        const rawRun = isRecord(body.run) ? body.run : body;
        const id = asNonEmptyString(rawRun.id);
        const mode = asNonEmptyString(rawRun.mode);
        const practiceMode = asNonEmptyString(rawRun.practiceMode);
        const label = asNonEmptyString(rawRun.label);
        const itemCount = asOptionalNumber(rawRun.itemCount);
        const answeredCount = asOptionalNumber(rawRun.answeredCount);
        const correctCount = asOptionalNumber(rawRun.correctCount);
        const activeMs = asOptionalNumber(rawRun.activeMs);
        if (
          !id ||
          !mode ||
          !practiceMode ||
          !label ||
          itemCount === undefined ||
          answeredCount === undefined ||
          correctCount === undefined ||
          activeMs === undefined
        ) {
          return Response.json(
            { ok: false, error: "suansuan-run 缺少必要字段" },
            { status: 400, headers: NO_STORE },
          );
        }
        withLearningWriter((db) =>
          recordSuansuanRun(db, {
            id,
            mode,
            practiceMode,
            label,
            itemCount,
            answeredCount,
            correctCount,
            activeMs,
            at: asOptionalNumber(rawRun.at) ?? Date.now(),
          }),
        );
        return Response.json({ ok: true }, { headers: NO_STORE });
      }

      case "suansuan-state": {
        if (!isRecord(body.state)) {
          return Response.json(
            { ok: false, error: "suansuan-state 缺少合法 state 对象" },
            { status: 400, headers: NO_STORE },
          );
        }
        const serialized = JSON.stringify(body.state);
        if (serialized.length > 2 * 1024 * 1024) {
          return Response.json(
            { ok: false, error: "速算状态体积超出限制（最大 2MB）" },
            { status: 413, headers: NO_STORE },
          );
        }
        const saved = withLearningWriter((db) =>
          saveSuansuanStateJson(db, serialized, asOptionalNumber(body.at)),
        );
        return Response.json({ ok: true, ...saved }, { headers: NO_STORE });
      }

      default:
        return Response.json(
          { ok: false, error: `未知 action：${action}` },
          { status: 400, headers: NO_STORE },
        );
    }
  } catch (error) {
    return Response.json(
      { ok: false, error: error instanceof Error ? error.message : String(error) },
      { status: 500, headers: NO_STORE },
    );
  }
}
