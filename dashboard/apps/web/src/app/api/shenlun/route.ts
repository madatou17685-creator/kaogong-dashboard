import {
  SHENLUN_ANNOTATION_TAGS,
  deleteShenlunAnnotation,
  deleteShenlunEssayAsset,
  emptyShenlunEssayStudioSnapshot,
  emptyShenlunOverviewSnapshot,
  emptyShenlunSmallStudioSnapshot,
  finishShenlunPaperSession,
  getShenlunEssayStudioSnapshot,
  getShenlunOverviewSnapshot,
  getShenlunQuestionWorkspaceData,
  getShenlunSmallStudioSnapshot,
  listShenlunAnnotations,
  listShenlunErrorArchive,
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
import { findShenlunEssayDrill } from "@kg/tutorial/shenlun-essay-drills";
import { isLearningWriteBlocked } from "@/lib/readonly-site";
import { isSameOrigin } from "@/lib/same-origin";
import { withLearningReader, withLearningWriter } from "@/lib/learning-db";
import { loadShenlunUnifiedQuestion } from "@/lib/shenlun2-projection";

const NO_STORE = { "Cache-Control": "no-store" };

const VALID_REVIEW_STATUSES = new Set<string>([
  "covered",
  "partial",
  "missed",
  "strong",
  "adequate",
  "needs-work",
]);
const VALID_ANNOTATION_TAGS = new Set<string>(SHENLUN_ANNOTATION_TAGS);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function str(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function num(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function strArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

/**
 * 申论 2.0 本地持久化接口（GET 严格只读不建库；POST 事务写入 learning.db）
 *
 * GET:
 *  - ?mode=overview
 *  - ?mode=workspace&questionKey=jiangsu-a-2025/q1&paperId=jiangsu-a-2025
 *  - ?mode=annotations[&questionKey=...][&starred=1]
 *  - ?mode=errors
 */
export async function GET(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);
    const mode = str(url.searchParams.get("mode")) ?? "overview";

    if (mode === "overview") {
      const data = withLearningReader(
        (db) => getShenlunOverviewSnapshot(db),
        emptyShenlunOverviewSnapshot(),
      );
      return Response.json(data, { headers: NO_STORE });
    }

    if (mode === "workspace") {
      const questionKey = str(url.searchParams.get("questionKey"));
      const paperId =
        str(url.searchParams.get("paperId")) ??
        questionKey?.split("/")[0] ??
        null;
      if (!questionKey || !paperId) {
        return Response.json(
          { error: "缺少 questionKey 或 paperId" },
          { status: 400, headers: NO_STORE },
        );
      }
      const data = withLearningReader(
        (db) => getShenlunQuestionWorkspaceData(db, questionKey, paperId),
        {
          questionKey,
          draft: null,
          attempts: [],
          reviewsByAttempt: {},
          annotations: [],
          activePaperSession: null,
        },
      );
      return Response.json(data, { headers: NO_STORE });
    }

    if (mode === "annotations") {
      const questionKey = str(url.searchParams.get("questionKey")) ?? undefined;
      const starredOnly = url.searchParams.get("starred") === "1";
      const items = withLearningReader(
        (db) => listShenlunAnnotations(db, { questionKey, starredOnly }),
        [],
      );
      return Response.json({ items }, { headers: NO_STORE });
    }

    if (mode === "errors") {
      const items = withLearningReader(
        (db) => listShenlunErrorArchive(db),
        [],
      );
      return Response.json({ items }, { headers: NO_STORE });
    }

    if (mode === "essay") {
      const data = withLearningReader(
        (db) => getShenlunEssayStudioSnapshot(db),
        emptyShenlunEssayStudioSnapshot(),
      );
      return Response.json(data, { headers: NO_STORE });
    }

    if (mode === "essay-item") {
      const questionKey = str(url.searchParams.get("questionKey"));
      const drill = questionKey ? findShenlunEssayDrill(questionKey) : null;
      const [paperId, questionId] = questionKey ? questionKey.split("/") : [];
      if (!questionKey || !drill || !paperId || !questionId) {
        return Response.json(
          { error: "无效的大作文 questionKey" },
          { status: 400, headers: NO_STORE },
        );
      }

      const loaded = await loadShenlunUnifiedQuestion(paperId, questionId);
      if (!loaded.data) {
        return Response.json(
          { error: loaded.error ?? "大作文题目未就绪" },
          { status: 404, headers: NO_STORE },
        );
      }

      const workspace = withLearningReader(
        (db) => getShenlunQuestionWorkspaceData(db, questionKey, paperId),
        {
          questionKey,
          draft: null,
          attempts: [],
          reviewsByAttempt: {},
          annotations: [],
          activePaperSession: null,
        },
      );

      return Response.json(
        {
          question: loaded.data,
          drill,
          workspace,
        },
        { headers: NO_STORE },
      );
    }

    if (mode === "small") {
      const data = withLearningReader(
        (db) => getShenlunSmallStudioSnapshot(db),
        emptyShenlunSmallStudioSnapshot(),
      );
      return Response.json(data, { headers: NO_STORE });
    }

    if (mode === "small-item") {
      const questionKey = str(url.searchParams.get("questionKey"));
      const [paperId, questionId] = questionKey ? questionKey.split("/") : [];
      if (!questionKey || !paperId || !questionId) {
        return Response.json(
          { error: "无效的小题 questionKey" },
          { status: 400, headers: NO_STORE },
        );
      }
      const loaded = await loadShenlunUnifiedQuestion(paperId, questionId);
      if (!loaded.data || loaded.data.isEssay) {
        return Response.json(
          { error: loaded.error ?? "小题不存在或未就绪" },
          { status: 404, headers: NO_STORE },
        );
      }
      const workspace = withLearningReader(
        (db) => getShenlunQuestionWorkspaceData(db, questionKey, paperId),
        {
          questionKey,
          draft: null,
          attempts: [],
          reviewsByAttempt: {},
          annotations: [],
          activePaperSession: null,
        },
      );
      return Response.json(
        {
          question: loaded.data,
          workspace,
        },
        { headers: NO_STORE },
      );
    }

    return Response.json(
      { error: `不支持的 mode: ${mode}` },
      { status: 400, headers: NO_STORE },
    );
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error ? error.message : "读取申论数据失败",
      },
      { status: 500, headers: NO_STORE },
    );
  }
}

export async function POST(request: Request): Promise<Response> {
  if (isLearningWriteBlocked()) {
    return Response.json(
      { error: "只读展示模式已禁用写入" },
      { status: 403, headers: NO_STORE },
    );
  }

  if (!isSameOrigin(request)) {
    return Response.json(
      { error: "仅允许同源请求" },
      { status: 403, headers: NO_STORE },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "请求体不是有效 JSON" },
      { status: 400, headers: NO_STORE },
    );
  }

  if (!isRecord(body)) {
    return Response.json(
      { error: "请求体格式无效" },
      { status: 400, headers: NO_STORE },
    );
  }

  const action = str(body.action);
  if (!action) {
    return Response.json(
      { error: "缺少 action" },
      { status: 400, headers: NO_STORE },
    );
  }

  try {
    if (action === "saveDraft") {
      const questionKey = str(body.questionKey);
      const paperId = str(body.paperId) ?? questionKey?.split("/")[0] ?? null;
      if (!questionKey || !paperId) {
        return Response.json(
          { error: "缺少 questionKey" },
          { status: 400, headers: NO_STORE },
        );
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
        return Response.json(
          { error: "缺少 questionKey" },
          { status: 400, headers: NO_STORE },
        );
      }
      const rawMode = str(body.mode);
      const mode: Exclude<ShenlunAttemptMode, "draft"> =
        rawMode === "revision" || rawMode === "retest" ? rawMode : "initial";
      const inputMedium: ShenlunInputMedium =
        body.inputMedium === "paper" ? "paper" : "keyboard";
      const answerText =
        typeof body.answerText === "string" ? body.answerText : "";
      if (inputMedium === "keyboard" && answerText.trim().length === 0) {
        return Response.json(
          { error: "键盘作答模式提交内容不能为空" },
          { status: 400, headers: NO_STORE },
        );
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
        return Response.json(
          { error: "缺少或非法的自评必填字段" },
          { status: 400, headers: NO_STORE },
        );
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
        return Response.json(
          { error: "缺少批注必填字段" },
          { status: 400, headers: NO_STORE },
        );
      }
      const rawTag = str(body.tag) ?? "quote";
      if (!VALID_ANNOTATION_TAGS.has(rawTag)) {
        return Response.json(
          { error: `不支持的批注标签: ${rawTag}` },
          { status: 400, headers: NO_STORE },
        );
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
            typeof body.refinedPhrase === "string"
              ? body.refinedPhrase
              : null,
          starred: body.starred === true,
        }),
      );
      return Response.json({ ok: true, annotation }, { headers: NO_STORE });
    }

    if (action === "deleteAnnotation") {
      const id = str(body.id);
      if (!id) {
        return Response.json(
          { error: "缺少批注 id" },
          { status: 400, headers: NO_STORE },
        );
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
        return Response.json(
          { error: "缺少 paperId" },
          { status: 400, headers: NO_STORE },
        );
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
        return Response.json(
          { error: "缺少 sessionId" },
          { status: 400, headers: NO_STORE },
        );
      }
      const session = withLearningWriter((db) =>
        finishShenlunPaperSession(db, sessionId, outcome),
      );
      return Response.json({ ok: true, session }, { headers: NO_STORE });
    }

    if (action === "setPref") {
      const key = str(body.key);
      if (!key) {
        return Response.json(
          { error: "缺少 pref key" },
          { status: 400, headers: NO_STORE },
        );
      }
      withLearningWriter((db) => setShenlunPref(db, key, body.value));
      return Response.json({ ok: true }, { headers: NO_STORE });
    }

    if (action === "saveEssayWork") {
      const questionKey = str(body.questionKey);
      if (!questionKey) {
        return Response.json(
          { error: "缺少 questionKey" },
          { status: 400, headers: NO_STORE },
        );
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
        return Response.json(
          { error: "缺少素材或母版标题" },
          { status: 400, headers: NO_STORE },
        );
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
        return Response.json(
          { error: "缺少 asset id" },
          { status: 400, headers: NO_STORE },
        );
      }
      const deleted = withLearningWriter((db) =>
        deleteShenlunEssayAsset(db, id),
      );
      return Response.json({ ok: true, deleted }, { headers: NO_STORE });
    }

    if (action === "saveSmallWork") {
      const questionKey = str(body.questionKey);
      if (!questionKey) {
        return Response.json(
          { error: "缺少 questionKey" },
          { status: 400, headers: NO_STORE },
        );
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
        return Response.json(
          { error: "无效的 skillKind" },
          { status: 400, headers: NO_STORE },
        );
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
        return Response.json(
          { error: "缺少 stores 映射" },
          { status: 400, headers: NO_STORE },
        );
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

    return Response.json(
      { error: `不支持的 action: ${action}` },
      { status: 400, headers: NO_STORE },
    );
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error ? error.message : "写入申论数据失败",
      },
      { status: 500, headers: NO_STORE },
    );
  }
}
