import {
  SHENLUN_ANNOTATION_TAGS,
  deleteShenlunAnnotation,
  deleteShenlunEssayAsset,
  finishShenlunPaperSession,
  migrateLegacyShenlunLocalStorage,
  recordShenlunMicroDrill,
  saveShenlunDraft,
  saveShenlunEssayWork,
  saveShenlunSmallWork,
  setShenlunPref,
  startShenlunPaperSession,
  submitShenlunAttempt,
  upsertShenlunAnnotation,
  upsertShenlunEssayAsset,
  upsertShenlunReview,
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
import { withLearningWriter } from "@/lib/learning-db";

const VALID_REVIEW_STATUSES = new Set<string>([
  "covered",
  "partial",
  "missed",
  "strong",
  "adequate",
  "needs-work",
]);
const VALID_ANNOTATION_TAGS = new Set<string>(SHENLUN_ANNOTATION_TAGS);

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

  if (action === "upsertReview") {
    const attemptId = str(body.attemptId);
    const questionKey = str(body.questionKey);
    const itemId = str(body.itemId);
    const rawStatus = str(body.status);
    if (
      !attemptId ||
      !questionKey ||
      !itemId ||
      !rawStatus ||
      !VALID_REVIEW_STATUSES.has(rawStatus)
    ) {
      return badRequest("缺少或非法的自评必填字段");
    }
    const status = rawStatus as ShenlunReviewStatus;
    const itemKind: ShenlunReviewItemKind =
      body.itemKind === "essay_criterion" ? "essay_criterion" : "point";
    const review = withLearningWriter((db) =>
      upsertShenlunReview(db, {
        attemptId,
        questionKey,
        itemKind,
        itemId,
        status,
        errorCauses: strArray(body.errorCauses),
        matchedQuote:
          typeof body.matchedQuote === "string" ? body.matchedQuote : null,
        note: typeof body.note === "string" ? body.note : null,
      }),
    );
    return Response.json({ ok: true, review }, { headers: NO_STORE });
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
    const annotation = withLearningWriter((db) =>
      upsertShenlunAnnotation(db, {
        id: str(body.id) ?? undefined,
        questionKey,
        paperId,
        materialId,
        paragraphId,
        startOffset: num(body.startOffset),
        endOffset: num(body.endOffset, quote.length),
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
    const province =
      str(body.province) ??
      (paperId?.startsWith("zhejiang")
        ? "zhejiang-a"
        : paperId?.startsWith("guangdong")
          ? "guangdong"
          : "jiangsu-a");
    if (!paperId) {
      return badRequest("缺少 paperId");
    }
    const session = withLearningWriter((db) =>
      startShenlunPaperSession(db, {
        paperId,
        province,
        examMode: body.examMode !== false,
        durationLimitSec: num(body.durationLimitSec, 9000),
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
    const session = withLearningWriter((db) =>
      finishShenlunPaperSession(db, sessionId, outcome),
    );
    return Response.json({ ok: true, session }, { headers: NO_STORE });
  }

  if (action === "setPref") {
    const key = str(body.key);
    if (!key) {
      return badRequest("缺少 pref key");
    }
    withLearningWriter((db) => setShenlunPref(db, key, body.value));
    return Response.json({ ok: true }, { headers: NO_STORE });
  }

  if (action === "saveEssayWork") {
    const questionKey = str(body.questionKey);
    if (!questionKey) {
      return badRequest("缺少 questionKey");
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
