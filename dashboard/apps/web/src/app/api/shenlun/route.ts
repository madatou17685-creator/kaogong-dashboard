import {
  emptyShenlunEssayStudioSnapshot,
  emptyShenlunOverviewSnapshot,
  emptyShenlunSmallStudioSnapshot,
  getShenlunEssayStudioSnapshot,
  getShenlunOverviewSnapshot,
  getShenlunQuestionWorkspaceData,
  getShenlunSmallStudioSnapshot,
  listShenlunAnnotations,
  listShenlunErrorArchive,
} from "@kg/db";
import { readShenlunBankManifest } from "@kg/tutorial/shenlun-bank-io";
import { findShenlunEssayDrill } from "@kg/tutorial/shenlun-essay-drills";
import {
  DEFAULT_MAX_JSON_BYTES,
  readJsonBodyWithLimit,
  safeErrorMessage,
} from "@/lib/api-body";
import { NO_STORE, asNonEmptyString as str, isRecord } from "@/lib/api-params";
import { isSameOrigin } from "@/lib/same-origin";
import { withLearningReader } from "@/lib/learning-db";
import { loadShenlunUnifiedQuestion } from "@/lib/shenlun2-projection";
import { buildShenlunExpectedItemCounts } from "@/lib/shenlun2-types";
import { handleShenlunAction } from "./actions";

function emptyWorkspaceFallback(questionKey: string) {
  return {
    questionKey,
    draft: null,
    attempts: [],
    reviewsByAttempt: {},
    aiFeedbackByAttempt: {},
    annotations: [],
    paperAnnotations: [],
    smallWork: null,
    essayWork: null,
    activePaperSession: null,
  };
}

/**
 * 申论工坊本地持久化接口（GET 严格只读不建库；POST 事务写入 learning.db）
 */
export async function GET(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);
    const mode = str(url.searchParams.get("mode")) ?? "overview";

    if (mode === "overview") {
      const manifest = readShenlunBankManifest().data;
      const expectedItemCounts = manifest
        ? buildShenlunExpectedItemCounts(manifest)
        : undefined;
      const data = withLearningReader(
        (db) => getShenlunOverviewSnapshot(db, { expectedItemCounts }),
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
        emptyWorkspaceFallback(questionKey),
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
        emptyWorkspaceFallback(questionKey),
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
        emptyWorkspaceFallback(questionKey),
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
        error: safeErrorMessage(error, "读取申论数据失败"),
      },
      { status: 500, headers: NO_STORE },
    );
  }
}

export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) {
    return Response.json(
      { error: "仅允许同源请求" },
      { status: 403, headers: NO_STORE },
    );
  }

  const parsed = await readJsonBodyWithLimit(request, DEFAULT_MAX_JSON_BYTES);
  if (!parsed.ok) {
    return Response.json(
      { error: parsed.error },
      { status: parsed.status, headers: NO_STORE },
    );
  }
  const body = parsed.body;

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
    return handleShenlunAction(action, body);
  } catch (error) {
    return Response.json(
      {
        error: safeErrorMessage(error, "写入申论数据失败"),
      },
      { status: 500, headers: NO_STORE },
    );
  }
}
