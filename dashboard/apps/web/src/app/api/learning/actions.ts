import {
  LEARNING_ERROR_TAGS,
  clearInteractiveBlockStates,
  getCourseSpeedBudgetSec,
  importAllLearningData,
  importLegacyLocalStorage,
  loadActiveBlueprint,
  recordDrillRun,
  recordLessonVisit,
  recordQuestionAttempt,
  recordRecognitionAttempt,
  recordSuansuanRun,
  redoQuestions,
  resolveExamPresetByName,
  saveInteractiveBlockState,
  saveQuestionDraft,
  saveSuansuanStateJson,
  saveUserAnnotation,
  saveUserNote,
  setLessonStatus,
  setQuestionErrorTagsWithSchedule,
  toggleLessonBookmark,
  toggleQuestionFavorite,
  type AttemptSource,
  type ExamPreset,
  type LearningErrorTag,
  type LegacyStorageEntry,
  type LessonStatus,
} from "@kg/db";
import {
  NO_STORE,
  asNonEmptyString,
  asOptionalNumber,
  asOptionalString,
  asStringArray,
  isRecord,
} from "@/lib/api-params";
import { withReader } from "@/lib/db";
import { withLearningWriter } from "@/lib/learning-db";

const LESSON_STATUSES = new Set<LessonStatus>([
  "unstarted",
  "methods_read",
  "mastered",
]);
const ATTEMPT_SOURCES = new Set<AttemptSource>(["lesson", "practice", "drill"]);
const ERROR_TAG_SET = new Set<string>(LEARNING_ERROR_TAGS);

function readActiveExamContextSafe(): {
  examDate: string | null;
  preset: ExamPreset | undefined;
} {
  try {
    return withReader((db) => {
      const bp = loadActiveBlueprint(db);
      return {
        examDate: bp.examDate ?? null,
        preset: resolveExamPresetByName(bp.name),
      };
    });
  } catch {
    return { examDate: null, preset: undefined };
  }
}

function badRequest(error: string, status = 400): Response {
  return Response.json({ ok: false, error }, { status, headers: NO_STORE });
}

export function handleLearningAction(
  action: string,
  body: Record<string, unknown>,
): Response {
  switch (action) {
    case "migrate-legacy": {
      if (!Array.isArray(body.entries)) {
        return badRequest("entries 必须为数组");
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
        return badRequest("缺少 courseKey 或 lessonId");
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
        return badRequest("缺少 courseKey 或 lessonId");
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
          allowDowngrade: body.allowDowngrade === true,
          at: asOptionalNumber(body.at),
        }),
      );
      return Response.json({ ok: true }, { headers: NO_STORE });
    }

    case "bookmark": {
      const courseKey = asNonEmptyString(body.courseKey);
      const lessonId = asNonEmptyString(body.lessonId);
      if (!courseKey || !lessonId) {
        return badRequest("缺少 courseKey 或 lessonId");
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
      const correct = typeof body.correct === "boolean" ? body.correct : null;
      if (!courseKey || !questionId || !choice || correct === null) {
        return badRequest("answer 缺少必要字段");
      }
      const rawSource = asOptionalString(body.source);
      const source =
        rawSource && ATTEMPT_SOURCES.has(rawSource as AttemptSource)
          ? (rawSource as AttemptSource)
          : undefined;
      const errorTags = Array.isArray(body.errorTags)
        ? asStringArray(body.errorTags).filter((tag): tag is LearningErrorTag =>
            ERROR_TAG_SET.has(tag),
          )
        : undefined;
      const { examDate, preset } = readActiveExamContextSafe();
      const speedBudgetSec = getCourseSpeedBudgetSec(courseKey, preset);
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
          examDate,
          speedBudgetSec,
          errorTags,
        }),
      );
      return Response.json({ ok: true, ...result }, { headers: NO_STORE });
    }

    case "recognition-attempt": {
      const courseKey = asNonEmptyString(body.courseKey);
      const questionId = asNonEmptyString(body.questionId);
      const choice = asNonEmptyString(body.choice);
      const correct = typeof body.correct === "boolean" ? body.correct : null;
      if (!courseKey || !questionId || !choice || correct === null) {
        return badRequest("recognition-attempt 缺少必要字段");
      }
      const { examDate } = readActiveExamContextSafe();
      const result = withLearningWriter((db) =>
        recordRecognitionAttempt(db, {
          courseKey,
          questionId,
          lessonId: asOptionalString(body.lessonId),
          choice,
          correct,
          durationMs: asOptionalNumber(body.durationMs) ?? null,
          at: asOptionalNumber(body.at),
          examDate,
        }),
      );
      return Response.json({ ok: true, ...result }, { headers: NO_STORE });
    }

    case "interactive-block": {
      const courseKey = asNonEmptyString(body.courseKey);
      const mode = asOptionalString(body.mode) ?? "save";
      if (!courseKey) {
        return badRequest("interactive-block 缺少 courseKey");
      }
      if (mode === "clear") {
        const blockIds = asStringArray(body.blockIds);
        if (blockIds.length === 0) {
          return badRequest("interactive-block clear 缺少 blockIds");
        }
        withLearningWriter((db) =>
          clearInteractiveBlockStates(db, { courseKey, blockIds }),
        );
        return Response.json({ ok: true }, { headers: NO_STORE });
      }
      const blockId = asNonEmptyString(body.blockId);
      const choice = asNonEmptyString(body.choice);
      const correct = typeof body.correct === "boolean" ? body.correct : null;
      if (!blockId || !choice || correct === null) {
        return badRequest("interactive-block 缺少必要字段");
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
        return badRequest("draft 缺少 courseKey 或 questionId");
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
        return badRequest("redo 缺少 courseKey 或 questionIds");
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
        return badRequest("error-tags 缺少必要字段");
      }
      const tags = asStringArray(body.tags).filter((tag): tag is LearningErrorTag =>
        ERROR_TAG_SET.has(tag),
      );
      const { examDate } = readActiveExamContextSafe();
      const saved = withLearningWriter((db) =>
        setQuestionErrorTagsWithSchedule(db, {
          courseKey,
          questionId,
          tags,
          at: asOptionalNumber(body.at),
          examDate,
        }),
      );
      return Response.json(
        { ok: true, tags: saved.tags, schedule: saved.schedule },
        { headers: NO_STORE },
      );
    }

    case "favorite": {
      const courseKey = asNonEmptyString(body.courseKey);
      const questionId = asNonEmptyString(body.questionId);
      if (!courseKey || !questionId) {
        return badRequest("favorite 缺少 courseKey 或 questionId");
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
        return badRequest("note 缺少必要字段");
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
        return badRequest("annotation 缺少必要字段");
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
        return badRequest("drill-run 缺少必要字段");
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
        return badRequest("payload 必须为合法备份 JSON 对象");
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
        return badRequest("suansuan-run 缺少必要字段");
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
        return badRequest("suansuan-state 缺少合法 state 对象");
      }
      const serialized = JSON.stringify(body.state);
      if (serialized.length > 2 * 1024 * 1024) {
        return badRequest("速算状态体积超出限制（最大 2MB）", 413);
      }
      const saved = withLearningWriter((db) =>
        saveSuansuanStateJson(db, serialized, asOptionalNumber(body.at)),
      );
      return Response.json({ ok: true, ...saved }, { headers: NO_STORE });
    }

    default:
      return badRequest(`未知 action：${action}`);
  }
}
