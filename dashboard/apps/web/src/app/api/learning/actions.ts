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
  asOptionalString,
  asStringArray,
  isRecord,
} from "@/lib/api-params";
import {
  parseOptionalBoundedFinite,
  parseOptionalNonNegativeFinite,
  parseOptionalPositiveFinite,
  parseOptionalTimestampMs,
  validateDrillRunMetrics,
  validateSuansuanRunMetrics,
} from "@/lib/api-validation";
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
      const at = parseOptionalTimestampMs(body.at);
      if (!at.ok) return badRequest(at.error);
      withLearningWriter((db) =>
        recordLessonVisit(db, {
          courseKey,
          lessonId,
          at: at.value,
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
      const readPercent = parseOptionalBoundedFinite(
        body.readPercent,
        "readPercent",
        0,
        100,
      );
      if (!readPercent.ok) return badRequest(readPercent.error);
      const at = parseOptionalTimestampMs(body.at);
      if (!at.ok) return badRequest(at.error);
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
          readPercent: readPercent.value,
          allowDowngrade: body.allowDowngrade === true,
          at: at.value,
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
      const durationMs = parseOptionalNonNegativeFinite(
        body.durationMs,
        "durationMs",
      );
      if (!durationMs.ok) return badRequest(durationMs.error);
      const at = parseOptionalTimestampMs(body.at);
      if (!at.ok) return badRequest(at.error);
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
          durationMs: durationMs.value ?? null,
          at: at.value,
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
      const durationMs = parseOptionalNonNegativeFinite(
        body.durationMs,
        "durationMs",
      );
      if (!durationMs.ok) return badRequest(durationMs.error);
      const at = parseOptionalTimestampMs(body.at);
      if (!at.ok) return badRequest(at.error);
      const { examDate } = readActiveExamContextSafe();
      const result = withLearningWriter((db) =>
        recordRecognitionAttempt(db, {
          courseKey,
          questionId,
          lessonId: asOptionalString(body.lessonId),
          choice,
          correct,
          durationMs: durationMs.value ?? null,
          at: at.value,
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
      const at = parseOptionalTimestampMs(body.at);
      if (!at.ok) return badRequest(at.error);
      const saved = withLearningWriter((db) =>
        saveInteractiveBlockState(db, {
          courseKey,
          blockId,
          lessonId: asOptionalString(body.lessonId),
          choice,
          correct,
          payloadJson:
            typeof body.payloadJson === "string" ? body.payloadJson : null,
          at: at.value,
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
      const at = parseOptionalTimestampMs(body.at);
      if (!at.ok) return badRequest(at.error);
      withLearningWriter((db) =>
        saveQuestionDraft(db, {
          courseKey,
          questionId,
          lessonId: asOptionalString(body.lessonId),
          choice: asOptionalString(body.choice),
          excludedKeys: asStringArray(body.excludedKeys),
          payload: typeof body.payload === "string" ? body.payload : null,
          at: at.value,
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
      const at = parseOptionalTimestampMs(body.at);
      if (!at.ok) return badRequest(at.error);
      const tags = asStringArray(body.tags).filter((tag): tag is LearningErrorTag =>
        ERROR_TAG_SET.has(tag),
      );
      const { examDate } = readActiveExamContextSafe();
      const saved = withLearningWriter((db) =>
        setQuestionErrorTagsWithSchedule(db, {
          courseKey,
          questionId,
          tags,
          at: at.value,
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
      const at = parseOptionalTimestampMs(body.at);
      if (!at.ok) return badRequest(at.error);
      withLearningWriter((db) =>
        saveUserNote(db, {
          courseKey,
          targetId,
          lessonId: asOptionalString(body.lessonId),
          text,
          at: at.value,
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
      const aspect = parseOptionalPositiveFinite(body.aspect, "aspect");
      if (!aspect.ok) return badRequest(aspect.error);
      const at = parseOptionalTimestampMs(body.at);
      if (!at.ok) return badRequest(at.error);
      withLearningWriter((db) =>
        saveUserAnnotation(db, {
          courseKey,
          targetId,
          strokesJson,
          aspect: aspect.value ?? null,
          at: at.value,
        }),
      );
      return Response.json({ ok: true }, { headers: NO_STORE });
    }

    case "drill-run": {
      const rawRun = isRecord(body.run) ? body.run : body;
      const id = asNonEmptyString(rawRun.id);
      const courseKey = asNonEmptyString(rawRun.courseKey);
      const kind = asNonEmptyString(rawRun.kind);
      if (!id || !courseKey || !kind) {
        return badRequest("drill-run 缺少必要字段");
      }
      const metrics = validateDrillRunMetrics(rawRun);
      if (!metrics.ok) {
        return badRequest(metrics.error);
      }
      withLearningWriter((db) =>
        recordDrillRun(db, {
          id,
          courseKey,
          kind,
          chapter: metrics.value.chapter,
          size: metrics.value.size,
          correct: metrics.value.correct,
          durationMs: metrics.value.durationMs,
          at: metrics.value.at,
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
      if (!id || !mode || !practiceMode || !label) {
        return badRequest("suansuan-run 缺少必要字段");
      }
      const metrics = validateSuansuanRunMetrics(rawRun);
      if (!metrics.ok) {
        return badRequest(metrics.error);
      }
      withLearningWriter((db) =>
        recordSuansuanRun(db, {
          id,
          mode,
          practiceMode,
          label,
          itemCount: metrics.value.itemCount,
          answeredCount: metrics.value.answeredCount,
          correctCount: metrics.value.correctCount,
          activeMs: metrics.value.activeMs,
          at: metrics.value.at,
        }),
      );
      return Response.json({ ok: true }, { headers: NO_STORE });
    }

    case "suansuan-state": {
      if (!isRecord(body.state)) {
        return badRequest("suansuan-state 缺少合法 state 对象");
      }
      const at = parseOptionalTimestampMs(body.at);
      if (!at.ok) return badRequest(at.error);
      const serialized = JSON.stringify(body.state);
      if (serialized.length > 2 * 1024 * 1024) {
        return badRequest("速算状态体积超出限制（最大 2MB）", 413);
      }
      const saved = withLearningWriter((db) =>
        saveSuansuanStateJson(db, serialized, at.value),
      );
      return Response.json({ ok: true, ...saved }, { headers: NO_STORE });
    }

    case "suansuan-infinite-state": {
      if (!isRecord(body.state)) {
        return badRequest("suansuan-infinite-state 缺少合法 state 对象");
      }
      const at = parseOptionalTimestampMs(body.at);
      if (!at.ok) return badRequest(at.error);
      const serialized = JSON.stringify(body.state);
      if (serialized.length > 2 * 1024 * 1024) {
        return badRequest("高频速算状态体积超出限制（最大 2MB）", 413);
      }
      const saved = withLearningWriter((db) =>
        saveSuansuanStateJson(db, serialized, at.value, "infinite_v1"),
      );
      return Response.json({ ok: true, ...saved }, { headers: NO_STORE });
    }

    default:
      return badRequest(`未知 action：${action}`);
  }
}
