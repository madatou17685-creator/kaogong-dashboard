import {
  LEARNING_ERROR_TAGS,
  abandonQbankSession,
  createQbankSession,
  getActiveQbankSession,
  getCourseLearningSnapshot,
  getCourseSpeedBudgetSec,
  getQbankSessionById,
  getQuestionLearningState,
  loadActiveBlueprint,
  recordQuestionAttempt,
  redoQuestions,
  resolveExamPresetByName,
  saveQbankSessionProgress,
  saveQuestionDraft,
  saveUserAnnotation,
  saveUserNote,
  setQuestionErrorTagsWithSchedule,
  submitQbankMockSession,
  toggleQuestionFavorite,
  type ExamPreset,
  type LearningErrorTag,
  type QbankSessionMode,
} from "@kg/db";
import {
  extractRevealedQuestion,
  findQbankQuestion,
  getQbankDefinition,
  loadQbankSet,
  padSetNo,
  qbankCourseKey,
  type QbankRevealedQuestion,
} from "@kg/qbank";
import {
  NO_STORE,
  asNonEmptyString,
  asOptionalString,
  asStringArray,
  isRecord,
} from "@/lib/api-params";
import {
  parseOptionalNonNegativeFinite,
  parseOptionalTimestampMs,
} from "@/lib/api-validation";
import { withReader } from "@/lib/db";
import { withLearningWriter } from "@/lib/learning-db";

const SESSION_MODES = new Set<QbankSessionMode>([
  "mock",
  "material",
  "topic",
  "pitfall",
  "review",
]);
const ERROR_TAG_SET = new Set<string>(LEARNING_ERROR_TAGS);
const VALID_CHOICES = new Set<string>(["A", "B", "C", "D", "__GIVE_UP__"]);
const MAX_RECORD_KEYS = 200;
const MAX_NOTE_CHARS = 20_000;
const MAX_STROKES_JSON_CHARS = 512_000;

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

function sanitizeStringRecord(raw: unknown): Record<string, string> | undefined {
  if (!isRecord(raw)) return undefined;
  const out: Record<string, string> = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw)) {
    if (count >= MAX_RECORD_KEYS) break;
    if (typeof v === "string" && k.length > 0 && k.length <= 120) {
      out[k] = v.slice(0, 32);
      count += 1;
    }
  }
  return out;
}

function sanitizeStringArrayRecord(
  raw: unknown,
): Record<string, string[]> | undefined {
  if (!isRecord(raw)) return undefined;
  const out: Record<string, string[]> = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw)) {
    if (count >= MAX_RECORD_KEYS) break;
    if (Array.isArray(v) && k.length > 0 && k.length <= 120) {
      out[k] = asStringArray(v).slice(0, 8);
      count += 1;
    }
  }
  return out;
}

function sanitizeNumberRecord(raw: unknown): Record<string, number> | undefined {
  if (!isRecord(raw)) return undefined;
  const out: Record<string, number> = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw)) {
    if (count >= MAX_RECORD_KEYS) break;
    if (typeof v === "number" && Number.isFinite(v) && v >= 0 && k.length <= 120) {
      out[k] = Math.round(v);
      count += 1;
    }
  }
  return out;
}

export function handleQbankAction(
  action: string,
  body: Record<string, unknown>,
): Response {
  switch (action) {
    case "start-session": {
      const bankKey = asNonEmptyString(body.bankKey);
      const setNo = Number(body.setNo);
      const rawMode = asOptionalString(body.mode) ?? "mock";
      if (!bankKey || !getQbankDefinition(bankKey)) {
        return badRequest("无效的 bankKey");
      }
      if (!Number.isInteger(setNo) || setNo < 1) {
        return badRequest("无效的 setNo");
      }
      if (!SESSION_MODES.has(rawMode as QbankSessionMode)) {
        return badRequest("无效的 mode");
      }
      const fullSet = loadQbankSet(bankKey, setNo);
      if (!fullSet) {
        return badRequest("套卷不存在或未提取", 404);
      }
      const totalQuestions = fullSet.materials.reduce(
        (sum, m) => sum + m.questions.length,
        0,
      );
      const rawLimit = body.timeLimitSec;
      const timeLimitSec =
        rawLimit === null
          ? null
          : typeof rawLimit === "number" && Number.isFinite(rawLimit) && rawLimit > 0
            ? Math.min(7200, Math.round(rawLimit))
            : fullSet.recommendedMinutes * 60;

      const session = withLearningWriter((db) =>
        createQbankSession(db, {
          bankKey,
          setNo,
          mode: rawMode as QbankSessionMode,
          materialNo:
            typeof body.materialNo === "number" && Number.isInteger(body.materialNo)
              ? body.materialNo
              : null,
          timeLimitSec,
          totalQuestions,
          resumeIfActive: body.forceNew !== true,
          forceNew: body.forceNew === true,
        }),
      );
      return Response.json({ ok: true, session }, { headers: NO_STORE });
    }

    case "save-session": {
      const sessionId = asNonEmptyString(body.sessionId);
      if (!sessionId) return badRequest("缺少 sessionId");
      const elapsedSec = parseOptionalNonNegativeFinite(
        body.elapsedSec,
        "elapsedSec",
      );
      if (!elapsedSec.ok) return badRequest(elapsedSec.error);
      const currentIndex =
        typeof body.currentIndex === "number" &&
        Number.isInteger(body.currentIndex) &&
        body.currentIndex >= 0
          ? body.currentIndex
          : undefined;

      const session = withLearningWriter((db) =>
        saveQbankSessionProgress(db, {
          sessionId,
          elapsedSec: elapsedSec.value,
          currentIndex,
          answers: sanitizeStringRecord(body.answers),
          excluded: sanitizeStringArrayRecord(body.excluded),
          materialDurationsSec: sanitizeNumberRecord(body.materialDurationsSec),
          questionDurationsMs: sanitizeNumberRecord(body.questionDurationsMs),
        }),
      );
      if (!session) return badRequest("会话不存在", 404);
      return Response.json({ ok: true, session }, { headers: NO_STORE });
    }

    case "abandon-session": {
      const sessionId = asNonEmptyString(body.sessionId);
      if (!sessionId) return badRequest("缺少 sessionId");
      const session = withLearningWriter((db) =>
        abandonQbankSession(db, sessionId),
      );
      if (!session) return badRequest("会话不存在", 404);
      return Response.json({ ok: true, session }, { headers: NO_STORE });
    }

    case "submit-mock-session": {
      const sessionId = asNonEmptyString(body.sessionId);
      const bankKey = asNonEmptyString(body.bankKey);
      const setNo = Number(body.setNo);
      if (!sessionId || !bankKey || !getQbankDefinition(bankKey)) {
        return badRequest("缺少有效的 sessionId 或 bankKey");
      }
      if (!Number.isInteger(setNo) || setNo < 1) {
        return badRequest("无效的 setNo");
      }
      const fullSet = loadQbankSet(bankKey, setNo);
      if (!fullSet) return badRequest("套卷不存在", 404);

      const answers = sanitizeStringRecord(body.answers) ?? {};
      const materialDurationsSec =
        sanitizeNumberRecord(body.materialDurationsSec) ?? {};
      const questionDurationsMs =
        sanitizeNumberRecord(body.questionDurationsMs) ?? {};
      const parsedElapsed = parseOptionalNonNegativeFinite(
        body.elapsedSec,
        "elapsedSec",
      );
      if (!parsedElapsed.ok) return badRequest(parsedElapsed.error);
      const elapsedSec = Math.round(parsedElapsed.value ?? 0);

      // 严格服务端判分：完全不信任客户端传来的 correct
      const gradedQuestions: Array<{
        questionId: string;
        choice: string | null;
        correct: boolean;
        durationMs: number | null;
      }> = [];
      const revealedByQuestionId: Record<string, QbankRevealedQuestion> = {};

      for (const mat of fullSet.materials) {
        for (const q of mat.questions) {
          const picked = answers[q.id] ?? null;
          const correct = picked !== null && picked === q.answer;
          gradedQuestions.push({
            questionId: q.id,
            choice: picked,
            correct,
            durationMs: questionDurationsMs[q.id] ?? null,
          });
          revealedByQuestionId[q.id] = extractRevealedQuestion(q, mat);
        }
      }

      const courseKey = qbankCourseKey(bankKey);
      const { examDate, preset } = readActiveExamContextSafe();
      const speedBudgetSec = getCourseSpeedBudgetSec(courseKey, preset);

      const result = withLearningWriter((db) => {
        const existing = getQbankSessionById(db, sessionId);
        if (!existing || existing.bankKey !== bankKey || existing.setNo !== setNo) {
          return null;
        }
        const submitted = submitQbankMockSession(db, {
          sessionId,
          bankKey,
          setNo,
          gradedQuestions,
          elapsedSec,
          materialDurationsSec,
          questionDurationsMs,
          examDate,
          speedBudgetSec,
        });
        const snapshot = getCourseLearningSnapshot(db, courseKey);
        return { ...submitted, snapshot };
      });

      if (!result) return badRequest("模考会话不存在或与当前套卷不匹配", 404);

      return Response.json(
        {
          ok: true,
          session: result.session,
          schedulesByQuestionId: result.schedulesByQuestionId,
          revealedByQuestionId,
          snapshot: result.snapshot,
        },
        { headers: NO_STORE },
      );
    }

    case "submit-question": {
      const bankKey = asNonEmptyString(body.bankKey);
      const questionId = asNonEmptyString(body.questionId);
      const choice = asNonEmptyString(body.choice);
      if (!bankKey || !getQbankDefinition(bankKey) || !questionId || !choice) {
        return badRequest("submit-question 缺少必要参数");
      }
      if (!VALID_CHOICES.has(choice)) {
        return badRequest("无效的选项 choice（仅允许 A/B/C/D 或 __GIVE_UP__）");
      }
      const found = findQbankQuestion(bankKey, questionId);
      if (!found) {
        return badRequest("题目不存在", 404);
      }
      const durationMs = parseOptionalNonNegativeFinite(
        body.durationMs,
        "durationMs",
      );
      if (!durationMs.ok) return badRequest(durationMs.error);
      const at = parseOptionalTimestampMs(body.at);
      if (!at.ok) return badRequest(at.error);

      // 服务端核验判分（绝不信任前端传入的 correct）
      const correct = choice !== "__GIVE_UP__" && choice === found.question.answer;
      const courseKey = qbankCourseKey(bankKey);
      const lessonId = `set-${padSetNo(found.set.setNo)}`;
      const { examDate, preset } = readActiveExamContextSafe();
      const speedBudgetSec = getCourseSpeedBudgetSec(courseKey, preset);

      const writeOutcome = withLearningWriter((db) => {
        const activeMock = getActiveQbankSession(db, {
          bankKey,
          setNo: found.set.setNo,
          mode: "mock",
        });
        if (activeMock) {
          return {
            blocked: true as const,
            setNo: found.set.setNo,
            sessionId: activeMock.id,
          };
        }
        const sched = recordQuestionAttempt(db, {
          courseKey,
          questionId,
          lessonId,
          source: "practice",
          choice,
          correct,
          durationMs: durationMs.value ?? null,
          at: at.value,
          examDate,
          speedBudgetSec,
        });
        return {
          blocked: false as const,
          schedule: sched,
          questionState: getQuestionLearningState(db, courseKey, questionId),
        };
      });

      if (writeOutcome.blocked) {
        return Response.json(
          {
            ok: false,
            code: "MOCK_IN_PROGRESS",
            setNo: writeOutcome.setNo,
            sessionId: writeOutcome.sessionId,
            error: `第 ${padSetNo(writeOutcome.setNo)} 套整套模考正在进行中，为防剧透请先交卷或放弃当前模考后再单题判分。`,
          },
          { status: 409, headers: NO_STORE },
        );
      }

      return Response.json(
        {
          ok: true,
          choice,
          correct,
          schedule: writeOutcome.schedule,
          revealed: extractRevealedQuestion(found.question, found.material),
          questionState: writeOutcome.questionState,
        },
        { headers: NO_STORE },
      );
    }

    case "save-draft": {
      const bankKey = asNonEmptyString(body.bankKey);
      const questionId = asNonEmptyString(body.questionId);
      if (!bankKey || !getQbankDefinition(bankKey) || !questionId) {
        return badRequest("缺少 bankKey 或 questionId");
      }
      const courseKey = qbankCourseKey(bankKey);
      withLearningWriter((db) =>
        saveQuestionDraft(db, {
          courseKey,
          questionId,
          lessonId: asOptionalString(body.lessonId),
          choice:
            typeof body.choice === "string" || body.choice === null
              ? body.choice
              : null,
          excludedKeys: asStringArray(body.excludedKeys),
          payload:
            typeof body.payload === "string" || body.payload === null
              ? body.payload
              : null,
        }),
      );
      return Response.json({ ok: true }, { headers: NO_STORE });
    }

    case "redo-questions": {
      const bankKey = asNonEmptyString(body.bankKey);
      const questionIds = asStringArray(body.questionIds);
      if (!bankKey || !getQbankDefinition(bankKey) || questionIds.length === 0) {
        return badRequest("缺少 bankKey 或 questionIds");
      }
      const courseKey = qbankCourseKey(bankKey);
      withLearningWriter((db) =>
        redoQuestions(db, { courseKey, questionIds }),
      );
      return Response.json({ ok: true }, { headers: NO_STORE });
    }

    case "set-error-tags": {
      const bankKey = asNonEmptyString(body.bankKey);
      const questionId = asNonEmptyString(body.questionId);
      if (!bankKey || !getQbankDefinition(bankKey) || !questionId) {
        return badRequest("缺少 bankKey 或 questionId");
      }
      const tags = asStringArray(body.tags).filter(
        (t): t is LearningErrorTag => ERROR_TAG_SET.has(t),
      );
      const courseKey = qbankCourseKey(bankKey);
      const { examDate } = readActiveExamContextSafe();
      const result = withLearningWriter((db) =>
        setQuestionErrorTagsWithSchedule(db, {
          courseKey,
          questionId,
          tags,
          examDate,
        }),
      );
      return Response.json({ ok: true, ...result }, { headers: NO_STORE });
    }

    case "toggle-favorite": {
      const bankKey = asNonEmptyString(body.bankKey);
      const questionId = asNonEmptyString(body.questionId);
      if (!bankKey || !getQbankDefinition(bankKey) || !questionId) {
        return badRequest("缺少 bankKey 或 questionId");
      }
      const courseKey = qbankCourseKey(bankKey);
      const favorite = withLearningWriter((db) =>
        toggleQuestionFavorite(db, {
          courseKey,
          questionId,
          lessonId: asOptionalString(body.lessonId),
        }),
      );
      return Response.json({ ok: true, favorite }, { headers: NO_STORE });
    }

    case "save-note": {
      const bankKey = asNonEmptyString(body.bankKey);
      const targetId = asNonEmptyString(body.targetId);
      if (!bankKey || !getQbankDefinition(bankKey) || !targetId) {
        return badRequest("缺少 bankKey 或 targetId");
      }
      const noteText = typeof body.noteText === "string" ? body.noteText : "";
      if (noteText.length > MAX_NOTE_CHARS) {
        return badRequest(`笔记长度不能超过 ${MAX_NOTE_CHARS} 字`);
      }
      const courseKey = qbankCourseKey(bankKey);
      withLearningWriter((db) =>
        saveUserNote(db, {
          courseKey,
          targetId,
          lessonId: asOptionalString(body.lessonId),
          text: noteText,
        }),
      );
      return Response.json({ ok: true }, { headers: NO_STORE });
    }

    case "save-annotation": {
      const bankKey = asNonEmptyString(body.bankKey);
      const targetId = asNonEmptyString(body.targetId);
      if (!bankKey || !getQbankDefinition(bankKey) || !targetId) {
        return badRequest("缺少 bankKey 或 targetId");
      }
      const strokesJson =
        typeof body.strokesJson === "string" ? body.strokesJson : "[]";
      if (strokesJson.length > MAX_STROKES_JSON_CHARS) {
        return badRequest("手写草稿数据过大");
      }
      try {
        const parsed: unknown = JSON.parse(strokesJson);
        if (!Array.isArray(parsed)) {
          return badRequest("strokesJson 必须为合法的 JSON 数组");
        }
      } catch {
        return badRequest("strokesJson 不是合法的 JSON");
      }
      const aspect =
        typeof body.aspect === "number" && Number.isFinite(body.aspect)
          ? body.aspect
          : null;
      const courseKey = qbankCourseKey(bankKey);
      withLearningWriter((db) =>
        saveUserAnnotation(db, {
          courseKey,
          targetId,
          strokesJson,
          aspect,
        }),
      );
      return Response.json({ ok: true }, { headers: NO_STORE });
    }

    default:
      return badRequest(`不支持的 action: ${action}`);
  }
}
