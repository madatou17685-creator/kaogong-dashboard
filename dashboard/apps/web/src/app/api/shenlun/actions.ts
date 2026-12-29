import {
  SHENLUN_ANNOTATION_TAGS,
  batchUpsertShenlunReviews,
  deleteShenlunAiFeedback,
  deleteShenlunAnnotation,
  deleteShenlunAttempt,
  deleteShenlunEssayAsset,
  finishShenlunPaperSession,
  getShenlunPaperQuestionStages,
  getShenlunPaperSessionReport,
  migrateLegacyShenlunLocalStorage,
  recordShenlunMicroDrill,
  saveShenlunDraft,
  saveShenlunEssayWork,
  saveShenlunSmallWork,
  setShenlunPref,
  startShenlunPaperSession,
  submitShenlunAttempt,
  upsertShenlunAiFeedback,
  upsertShenlunAnnotation,
  upsertShenlunArsenalSrsCard,
  upsertShenlunEssayAsset,
  upsertShenlunEssayOutline,
  upsertShenlunExamPause,
  upsertShenlunReview,
  type ShenlunAiFeedbackStyle,
  type ShenlunAnnotationTag,
  type ShenlunAttemptMode,
  type ShenlunEssayAssetKind,
  type ShenlunInputMedium,
  type ShenlunMicroDrillSkillKind,
  type ShenlunReviewItemKind,
  type ShenlunReviewStatus,
} from "@kg/db";
import {
  NO_STORE,
  asFiniteNumber as num,
  asNonEmptyString as str,
  asStringArray as strArray,
  isRecord,
} from "@/lib/api-params";
import { validateShenlunPref } from "@/lib/api-validation";
import { withLearningWriter } from "@/lib/learning-db";
import { inferShenlunProvince } from "@/lib/shenlun2-types";

const POINT_REVIEW_STATUSES = new Set<string>(["covered", "partial", "missed"]);
const ESSAY_REVIEW_STATUSES = new Set<string>([
  "strong",
  "adequate",
  "needs-work",
]);
const VALID_ANNOTATION_TAGS = new Set<string>(SHENLUN_ANNOTATION_TAGS);

function isValidStatusForKind(
  kind: ShenlunReviewItemKind,
  status: string,
): status is ShenlunReviewStatus {
  return kind === "essay_criterion"
    ? ESSAY_REVIEW_STATUSES.has(status)
    : POINT_REVIEW_STATUSES.has(status);
}

function isValidJsonString(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  try {
    JSON.parse(raw);
    return true;
  } catch {
    return false;
  }
}

function badRequest(error: string): Response {
  return Response.json({ error }, { status: 400, headers: NO_STORE });
}

export function handleShenlunAction(
  action: string,
  body: Record<string, unknown>,
): Response {
  if (action === "saveDraft") {
    const questionKey = str(body.questionKey);
    const paperId = str(body.paperId) ?? questionKey?.split("/")[0] ?? null;
    if (!questionKey || !paperId) {
      return badRequest("缺少 questionKey");
    }
    if (
      body.scaffoldJson !== undefined &&
      body.scaffoldJson !== null &&
      !isValidJsonString(body.scaffoldJson)
    ) {
      return badRequest("scaffoldJson 必须为合法 JSON");
    }
    const draft = withLearningWriter((db) =>
      saveShenlunDraft(db, {
        questionKey,
        paperId,
        paperSessionId: str(body.paperSessionId),
        inputMedium:
          body.inputMedium === "paper" ? "paper" : ("keyboard" as ShenlunInputMedium),
        answerText: typeof body.answerText === "string" ? body.answerText : "",
        charCount: num(body.charCount),
        gridCells: num(body.gridCells),
        elapsedSec: num(body.elapsedSec),
        scaffoldJson:
          typeof body.scaffoldJson === "string" ? body.scaffoldJson : null,
        questionHash: str(body.questionHash),
        rubricVersion: str(body.rubricVersion),
      }),
    );
    return Response.json({ ok: true, draft }, { headers: NO_STORE });
  }

  if (action === "submitAttempt") {
    const questionKey = str(body.questionKey);
    const paperId = str(body.paperId) ?? questionKey?.split("/")[0] ?? null;
    if (!questionKey || !paperId) {
      return badRequest("缺少 questionKey");
    }
    const rawMode = str(body.mode);
    const mode: Exclude<ShenlunAttemptMode, "draft"> =
      rawMode === "revision" || rawMode === "retest" ? rawMode : "initial";
    const inputMedium: ShenlunInputMedium =
      body.inputMedium === "paper" ? "paper" : "keyboard";
    const answerText =
      typeof body.answerText === "string" ? body.answerText : "";
    if (inputMedium === "keyboard" && answerText.trim().length === 0) {
      return badRequest("键盘作答模式提交内容不能为空");
    }
    if (
      body.scaffoldJson !== undefined &&
      body.scaffoldJson !== null &&
      !isValidJsonString(body.scaffoldJson)
    ) {
      return badRequest("scaffoldJson 必须为合法 JSON");
    }
    const attempt = withLearningWriter((db) =>
      submitShenlunAttempt(db, {
        questionKey,
        paperId,
        paperSessionId: str(body.paperSessionId),
        mode,
        inputMedium,
        answerText,
        charCount: num(body.charCount),
        gridCells: num(body.gridCells),
        elapsedSec: num(body.elapsedSec),
        scaffoldJson:
          typeof body.scaffoldJson === "string" ? body.scaffoldJson : null,
        questionHash: str(body.questionHash),
        rubricVersion: str(body.rubricVersion),
      }),
    );
    return Response.json({ ok: true, attempt }, { headers: NO_STORE });
  }

  if (action === "deleteAttempt") {
    const attemptId = str(body.attemptId);
    const questionKey = str(body.questionKey);
    if (!attemptId || !questionKey) {
      return badRequest("缺少 attemptId 或 questionKey");
    }
    const outcome = withLearningWriter((db) => {
      const att = db
        .prepare(`SELECT question_key, mode FROM shenlun_attempts WHERE id = ?`)
        .get(attemptId) as { question_key?: string; mode?: string } | undefined;
      if (!att || att.question_key !== questionKey) {
        return { error: "attemptId 与 questionKey 不匹配" as const };
      }
      if (att.mode === "draft") {
        return { error: "草稿不可通过作废提交接口删除" as const };
      }
      const deleted = deleteShenlunAttempt(db, attemptId);
      return { deleted };
    });
    if ("error" in outcome && outcome.error) {
      return badRequest(outcome.error);
    }
    return Response.json(
      { ok: true, deleted: outcome.deleted },
      { headers: NO_STORE },
    );
  }

  if (action === "upsertReview") {
    const attemptId = str(body.attemptId);
    const questionKey = str(body.questionKey);
    const itemId = str(body.itemId);
    const rawStatus = str(body.status);
    const itemKind: ShenlunReviewItemKind =
      body.itemKind === "essay_criterion" ? "essay_criterion" : "point";
    if (
      !attemptId ||
      !questionKey ||
      !itemId ||
      !rawStatus ||
      !isValidStatusForKind(itemKind, rawStatus)
    ) {
      return badRequest("缺少或非法的自评必填字段");
    }
    const status = rawStatus as ShenlunReviewStatus;
    const outcome = withLearningWriter((db) => {
      const att = db
        .prepare(`SELECT question_key FROM shenlun_attempts WHERE id = ?`)
        .get(attemptId) as { question_key?: string } | undefined;
      if (!att || att.question_key !== questionKey) {
        return { error: "attemptId 与 questionKey 不匹配" as const };
      }
      const review = upsertShenlunReview(db, {
        attemptId,
        questionKey,
        itemKind,
        itemId,
        status,
        errorCauses: strArray(body.errorCauses),
        matchedQuote:
          typeof body.matchedQuote === "string" ? body.matchedQuote : null,
        note: typeof body.note === "string" ? body.note : null,
      });
      return { review };
    });
    if ("error" in outcome && outcome.error) {
      return badRequest(outcome.error);
    }
    return Response.json({ ok: true, review: outcome.review }, { headers: NO_STORE });
  }

  if (action === "batchUpsertReviews") {
    const attemptId = str(body.attemptId);
    const questionKey = str(body.questionKey);
    if (!attemptId || !questionKey || !Array.isArray(body.items)) {
      return badRequest("缺少批量自评必填字段");
    }
    const normalizedItems: Array<{
      attemptId: string;
      questionKey: string;
      itemKind: ShenlunReviewItemKind;
      itemId: string;
      status: ShenlunReviewStatus;
      errorCauses?: readonly string[];
      matchedQuote?: string | null;
      note?: string | null;
    }> = [];
    for (const rawItem of body.items) {
      if (!isRecord(rawItem)) {
        return badRequest("批量自评条目格式无效");
      }
      const itemId = str(rawItem.itemId);
      const rawStatus = str(rawItem.status);
      const itemKind: ShenlunReviewItemKind =
        rawItem.itemKind === "essay_criterion" ? "essay_criterion" : "point";
      if (
        !itemId ||
        !rawStatus ||
        !isValidStatusForKind(itemKind, rawStatus)
      ) {
        return badRequest("批量自评包含非法字段或状态");
      }
      normalizedItems.push({
        attemptId,
        questionKey,
        itemKind,
        itemId,
        status: rawStatus as ShenlunReviewStatus,
        errorCauses: strArray(rawItem.errorCauses),
        matchedQuote:
          typeof rawItem.matchedQuote === "string"
            ? rawItem.matchedQuote
            : null,
        note: typeof rawItem.note === "string" ? rawItem.note : null,
      });
    }
    const outcome = withLearningWriter((db) => {
      const att = db
        .prepare(`SELECT question_key FROM shenlun_attempts WHERE id = ?`)
        .get(attemptId) as { question_key?: string } | undefined;
      if (!att || att.question_key !== questionKey) {
        return { error: "attemptId 与 questionKey 不匹配" as const };
      }
      const reviews = batchUpsertShenlunReviews(db, normalizedItems);
      return { reviews };
    });
    if ("error" in outcome && outcome.error) {
      return badRequest(outcome.error);
    }
    return Response.json(
      { ok: true, reviews: outcome.reviews },
      { headers: NO_STORE },
    );
  }

  if (action === "saveAiFeedback") {
    const attemptId = str(body.attemptId);
    const questionKey = str(body.questionKey);
    const rawText = typeof body.rawText === "string" ? body.rawText : "";
    if (!attemptId || !questionKey || rawText.trim().length === 0) {
      return badRequest("缺少 AI 精批反馈必填字段");
    }
    if (body.parsedJson !== undefined && body.parsedJson !== null && !isValidJsonString(body.parsedJson)) {
      return badRequest("parsedJson 必须为合法 JSON");
    }
    const style: ShenlunAiFeedbackStyle =
      body.style === "upgrade" ? "upgrade" : "standard";
    const estimatedScore =
      typeof body.estimatedScore === "number" &&
      Number.isFinite(body.estimatedScore)
        ? body.estimatedScore
        : null;
    const outcome = withLearningWriter((db) => {
      const att = db
        .prepare(`SELECT question_key FROM shenlun_attempts WHERE id = ?`)
        .get(attemptId) as { question_key?: string } | undefined;
      if (!att || att.question_key !== questionKey) {
        return { error: "attemptId 与 questionKey 不匹配" as const };
      }
      const feedback = upsertShenlunAiFeedback(db, {
        attemptId,
        questionKey,
        style,
        rawText,
        estimatedScore,
        tier: str(body.tier),
        summary: str(body.summary),
        topActions: strArray(body.topActions),
        parsedJson:
          typeof body.parsedJson === "string" ? body.parsedJson : null,
      });
      return { feedback };
    });
    if ("error" in outcome && outcome.error) {
      return badRequest(outcome.error);
    }
    return Response.json(
      { ok: true, feedback: outcome.feedback },
      { headers: NO_STORE },
    );
  }

  if (action === "deleteAiFeedback") {
    const attemptId = str(body.attemptId);
    if (!attemptId) {
      return badRequest("缺少 attemptId");
    }
    const deleted = withLearningWriter((db) =>
      deleteShenlunAiFeedback(db, attemptId),
    );
    return Response.json({ ok: true, deleted }, { headers: NO_STORE });
  }

  if (action === "upsertAnnotation") {
    const questionKey = str(body.questionKey);
    const paperId = str(body.paperId) ?? questionKey?.split("/")[0] ?? null;
    const materialId = str(body.materialId);
    const paragraphId = str(body.paragraphId);
    const quote = str(body.quote);
    if (!questionKey || !paperId || !materialId || !paragraphId || !quote) {
      return badRequest("缺少批注必填字段");
    }
    const rawTag = str(body.tag) ?? "quote";
    if (!VALID_ANNOTATION_TAGS.has(rawTag)) {
      return badRequest(`不支持的批注标签: ${rawTag}`);
    }
    if (
      body.startOffset !== undefined &&
      body.startOffset !== null &&
      (typeof body.startOffset !== "number" || !Number.isFinite(body.startOffset))
    ) {
      return badRequest("批注起止偏移必须满足 0 <= startOffset <= endOffset");
    }
    if (
      body.endOffset !== undefined &&
      body.endOffset !== null &&
      (typeof body.endOffset !== "number" || !Number.isFinite(body.endOffset))
    ) {
      return badRequest("批注起止偏移必须满足 0 <= startOffset <= endOffset");
    }
    const startOffset =
      body.startOffset === undefined || body.startOffset === null
        ? 0
        : Math.round(body.startOffset);
    const endOffset =
      body.endOffset === undefined || body.endOffset === null
        ? startOffset + quote.length
        : Math.round(body.endOffset);
    if (
      !Number.isFinite(startOffset) ||
      !Number.isFinite(endOffset) ||
      startOffset < 0 ||
      endOffset < startOffset
    ) {
      return badRequest("批注起止偏移必须满足 0 <= startOffset <= endOffset");
    }
    const annotation = withLearningWriter((db) =>
      upsertShenlunAnnotation(db, {
        id: str(body.id) ?? undefined,
        questionKey,
        paperId,
        materialId,
        paragraphId,
        startOffset,
        endOffset,
        quote,
        tag: rawTag as ShenlunAnnotationTag,
        refinedPhrase:
          typeof body.refinedPhrase === "string" ? body.refinedPhrase : null,
        starred: body.starred === true,
      }),
    );
    return Response.json({ ok: true, annotation }, { headers: NO_STORE });
  }

  if (action === "deleteAnnotation") {
    const id = str(body.id);
    if (!id) {
      return badRequest("缺少批注 id");
    }
    const deleted = withLearningWriter((db) =>
      deleteShenlunAnnotation(db, id),
    );
    return Response.json({ ok: true, deleted }, { headers: NO_STORE });
  }

  if (action === "startPaperSession") {
    const paperId = str(body.paperId);
    if (!paperId) {
      return badRequest("缺少 paperId");
    }
    let durationLimitSec = 9000;
    if (body.durationLimitSec !== undefined && body.durationLimitSec !== null) {
      if (
        typeof body.durationLimitSec !== "number" ||
        !Number.isFinite(body.durationLimitSec) ||
        body.durationLimitSec < 600 ||
        body.durationLimitSec > 18000
      ) {
        return badRequest("durationLimitSec 必须在 600–18000 秒范围内");
      }
      durationLimitSec = Math.round(body.durationLimitSec);
    }
    const province = str(body.province) ?? inferShenlunProvince(paperId);
    const session = withLearningWriter((db) =>
      startShenlunPaperSession(db, {
        paperId,
        province,
        examMode: body.examMode !== false,
        durationLimitSec,
      }),
    );
    return Response.json({ ok: true, session }, { headers: NO_STORE });
  }

  if (action === "finishPaperSession") {
    const sessionId = str(body.sessionId);
    const outcome = body.outcome === "abandon" ? "abandon" : "complete";
    if (!sessionId) {
      return badRequest("缺少 sessionId");
    }
    const { session, paperQuestionStages, report } = withLearningWriter((db) => {
      const finished = finishShenlunPaperSession(db, sessionId, outcome);
      const stages = finished
        ? getShenlunPaperQuestionStages(db, finished.paperId, {
            paperSessionId: finished.id,
          })
        : {};
      const sessionReport =
        finished && outcome === "complete"
          ? getShenlunPaperSessionReport(db, finished.id)
          : null;
      return {
        session: finished,
        paperQuestionStages: stages,
        report: sessionReport,
      };
    });
    return Response.json(
      { ok: true, session, paperQuestionStages, report },
      { headers: NO_STORE },
    );
  }

  if (action === "setPref") {
    const key = str(body.key);
    const checked = validateShenlunPref(key, body.value);
    if (!checked.ok || !key) {
      return badRequest(checked.ok ? "无效或未允许的 pref key" : checked.error);
    }
    withLearningWriter((db) => setShenlunPref(db, key, checked.value));
    return Response.json({ ok: true }, { headers: NO_STORE });
  }

  if (action === "upsertArsenalSrsCard") {
    const cardId = str(body.cardId);
    if (!cardId || cardId.length > 160 || !isRecord(body.entry)) {
      return badRequest("缺少或非法的 cardId / entry");
    }
    const e = body.entry;
    const isNonNegFinite = (v: unknown): v is number =>
      typeof v === "number" && Number.isFinite(v) && v >= 0;
    const isNonNegInt = (v: unknown): v is number =>
      typeof v === "number" && Number.isInteger(v) && v >= 0;
    const isFsrsShape =
      isNonNegFinite(e.dueAt) &&
      isNonNegFinite(e.intervalDays) &&
      isNonNegInt(e.level);
    const isLegacyShape =
      isNonNegFinite(e.due) &&
      isNonNegFinite(e.lastReviewedAt) &&
      isNonNegInt(e.level) &&
      isNonNegInt(e.reps) &&
      isNonNegInt(e.lapses);
    if (!isFsrsShape && !isLegacyShape) {
      return badRequest("SRS entry 数值字段不合法");
    }
    if (
      e.stabilityDays !== undefined &&
      e.stabilityDays !== null &&
      !isNonNegFinite(e.stabilityDays)
    ) {
      return badRequest("SRS entry.stabilityDays 必须为非负有限数值");
    }
    if (
      e.difficulty !== undefined &&
      e.difficulty !== null &&
      !isNonNegFinite(e.difficulty)
    ) {
      return badRequest("SRS entry.difficulty 必须为非负有限数值");
    }
    if (
      e.lapses !== undefined &&
      e.lapses !== null &&
      !isNonNegInt(e.lapses)
    ) {
      return badRequest("SRS entry.lapses 必须为非负整数");
    }
    if (e.fsrs !== undefined && e.fsrs !== null && !isRecord(e.fsrs)) {
      return badRequest("SRS entry.fsrs 必须为对象");
    }
    if (body.mastered !== undefined && typeof body.mastered !== "boolean") {
      return badRequest("mastered 必须为布尔值");
    }
    const saved = withLearningWriter((db) =>
      upsertShenlunArsenalSrsCard(db, {
        cardId,
        entry: e,
        mastered:
          typeof body.mastered === "boolean" ? body.mastered : undefined,
      }),
    );
    return Response.json({ ok: true, ...saved }, { headers: NO_STORE });
  }

  if (action === "upsertEssayOutline") {
    const drillId = str(body.drillId);
    if (!drillId || drillId.length > 120 || !isRecord(body.outline)) {
      return badRequest("缺少或非法的 drillId / outline");
    }
    const o = body.outline;
    if (
      typeof o.title !== "string" ||
      typeof o.thesis !== "string" ||
      typeof o.pickedTheme !== "string" ||
      !Array.isArray(o.pts) ||
      o.pts.length !== 3 ||
      !o.pts.every((p) => typeof p === "string") ||
      typeof o.updatedAt !== "number" ||
      !Number.isFinite(o.updatedAt) ||
      o.updatedAt < 0
    ) {
      return badRequest("outline 字段格式不合法");
    }
    if (o.pickedGenre !== undefined && typeof o.pickedGenre !== "string") {
      return badRequest("outline.pickedGenre 必须为字符串");
    }
    if (
      o.elapsedSec !== undefined &&
      (typeof o.elapsedSec !== "number" ||
        !Number.isFinite(o.elapsedSec) ||
        o.elapsedSec < 0)
    ) {
      return badRequest("outline.elapsedSec 必须为非负有限数值");
    }
    const saved = withLearningWriter((db) =>
      upsertShenlunEssayOutline(db, {
        drillId,
        outline: o,
      }),
    );
    return Response.json({ ok: true, ...saved }, { headers: NO_STORE });
  }

  if (action === "upsertExamPause") {
    const sessionId = str(body.sessionId);
    if (!sessionId || sessionId.length > 120 || !isRecord(body.pauseState)) {
      return badRequest("缺少或非法的 sessionId / pauseState");
    }
    const { pauseCount, pausedTotalSec, pausedAt } = body.pauseState;
    if (
      typeof pauseCount !== "number" ||
      !Number.isInteger(pauseCount) ||
      pauseCount < 0 ||
      typeof pausedTotalSec !== "number" ||
      !Number.isFinite(pausedTotalSec) ||
      pausedTotalSec < 0 ||
      (pausedAt !== null &&
        (typeof pausedAt !== "number" ||
          !Number.isFinite(pausedAt) ||
          pausedAt <= 0))
    ) {
      return badRequest("pauseState 字段格式不合法");
    }
    const saved = withLearningWriter((db) =>
      upsertShenlunExamPause(db, {
        sessionId,
        pauseState: {
          pauseCount,
          pausedTotalSec,
          pausedAt,
        },
      }),
    );
    return Response.json({ ok: true, ...saved }, { headers: NO_STORE });
  }

  if (action === "saveEssayWork") {
    const questionKey = str(body.questionKey);
    if (!questionKey) {
      return badRequest("缺少 questionKey");
    }
    if (
      (body.drillJson !== undefined &&
        body.drillJson !== null &&
        !isValidJsonString(body.drillJson)) ||
      (body.slotsJson !== undefined &&
        body.slotsJson !== null &&
        !isValidJsonString(body.slotsJson))
    ) {
      return badRequest("大作文工坊 JSON 字段格式无效");
    }
    const work = withLearningWriter((db) =>
      saveShenlunEssayWork(db, {
        questionKey,
        drillJson:
          body.drillJson === undefined
            ? undefined
            : typeof body.drillJson === "string"
              ? body.drillJson
              : null,
        templateId:
          body.templateId === undefined ? undefined : str(body.templateId),
        genre: body.genre === undefined ? undefined : str(body.genre),
        slotsJson:
          body.slotsJson === undefined
            ? undefined
            : typeof body.slotsJson === "string"
              ? body.slotsJson
              : null,
      }),
    );
    return Response.json({ ok: true, work }, { headers: NO_STORE });
  }

  if (action === "upsertEssayAsset") {
    const title = str(body.title);
    const kind: ShenlunEssayAssetKind =
      body.kind === "custom_material" ? "custom_material" : "saved_template";
    const payloadJson =
      typeof body.payloadJson === "string" ? body.payloadJson : "{}";
    if (!title) {
      return badRequest("缺少素材或母版标题");
    }
    if (!isValidJsonString(payloadJson)) {
      return badRequest("payloadJson 必须为合法 JSON");
    }
    const asset = withLearningWriter((db) =>
      upsertShenlunEssayAsset(db, {
        id: str(body.id) ?? undefined,
        kind,
        title,
        theme: str(body.theme),
        payloadJson,
      }),
    );
    return Response.json({ ok: true, asset }, { headers: NO_STORE });
  }

  if (action === "deleteEssayAsset") {
    const id = str(body.id);
    if (!id) {
      return badRequest("缺少 asset id");
    }
    const deleted = withLearningWriter((db) =>
      deleteShenlunEssayAsset(db, id),
    );
    return Response.json({ ok: true, deleted }, { headers: NO_STORE });
  }

  if (action === "saveSmallWork") {
    const questionKey = str(body.questionKey);
    if (!questionKey) {
      return badRequest("缺少 questionKey");
    }
    if (
      (body.auditJson !== undefined &&
        body.auditJson !== null &&
        !isValidJsonString(body.auditJson)) ||
      (body.findJson !== undefined &&
        body.findJson !== null &&
        !isValidJsonString(body.findJson)) ||
      (body.bucketsJson !== undefined &&
        body.bucketsJson !== null &&
        !isValidJsonString(body.bucketsJson))
    ) {
      return badRequest("小题工坊 JSON 字段格式无效");
    }
    const work = withLearningWriter((db) =>
      saveShenlunSmallWork(db, {
        questionKey,
        auditJson:
          body.auditJson === undefined
            ? undefined
            : typeof body.auditJson === "string"
              ? body.auditJson
              : null,
        findJson:
          body.findJson === undefined
            ? undefined
            : typeof body.findJson === "string"
              ? body.findJson
              : null,
        bucketsJson:
          body.bucketsJson === undefined
            ? undefined
            : typeof body.bucketsJson === "string"
              ? body.bucketsJson
              : null,
      }),
    );
    return Response.json({ ok: true, work }, { headers: NO_STORE });
  }

  if (action === "recordMicroDrill") {
    const skillKind = str(body.skillKind);
    if (
      skillKind !== "trap-hunt" &&
      skillKind !== "compress" &&
      skillKind !== "grouping" &&
      skillKind !== "gongwen-format"
    ) {
      return badRequest("无效的 skillKind");
    }
    const totalCount = Math.max(1, Math.round(num(body.totalCount, 1)));
    const correctCount = Math.max(
      0,
      Math.min(totalCount, Math.round(num(body.correctCount, 0))),
    );
    if (
      body.payloadJson !== undefined &&
      body.payloadJson !== null &&
      !isValidJsonString(body.payloadJson)
    ) {
      return badRequest("微练 payloadJson 必须为合法 JSON");
    }
    const record = withLearningWriter((db) =>
      recordShenlunMicroDrill(db, {
        skillKind: skillKind as ShenlunMicroDrillSkillKind,
        totalCount,
        correctCount,
        payloadJson:
          typeof body.payloadJson === "string" ? body.payloadJson : null,
      }),
    );
    return Response.json({ ok: true, record }, { headers: NO_STORE });
  }

  if (action === "migrateLegacy") {
    if (!isRecord(body.stores)) {
      return badRequest("缺少 stores 映射");
    }
    const stores: Record<string, string> = {};
    for (const [k, v] of Object.entries(body.stores)) {
      if (typeof v === "string") stores[k] = v;
    }
    const result = withLearningWriter((db) =>
      migrateLegacyShenlunLocalStorage(db, stores),
    );
    return Response.json({ ok: true, result }, { headers: NO_STORE });
  }

  return badRequest(`不支持的 action: ${action}`);
}
