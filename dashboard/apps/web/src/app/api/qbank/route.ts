/**
 * 独立题库刷题 API 路由
 *
 * GET /api/qbank（严格只读不建库，数据层防剧透剥离）：
 *  - ?mode=overview[&bankKey=ziliaofenxi-600]
 *  - ?mode=set&bankKey=ziliaofenxi-600&setNo=1
 *  - ?mode=session&sessionId=...
 *  - ?mode=drill&bankKey=ziliaofenxi-600&filter=category|pitfall|due|wrong|favorite[&category=...]
 *
 * POST /api/qbank（同源校验 + 服务端判分 + 事务写入 learning.db）
 */
import {
  DEFAULT_MAX_JSON_BYTES,
  readJsonBodyWithLimit,
  safeErrorMessage,
} from "@/lib/api-body";
import { NO_STORE, asNonEmptyString, asOptionalString, isRecord } from "@/lib/api-params";
import {
  loadQbankAttemptedQuestionReveal,
  loadQbankCompletedSessionReport,
  loadQbankDrillPageData,
  loadQbankHomeData,
  loadQbankSetPageData,
  type QbankDrillMode,
  type QbankReviewTab,
} from "@/lib/queries/qbank";
import { isSameOrigin } from "@/lib/same-origin";
import { handleQbankAction } from "./actions";

export async function GET(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);
    const mode = asOptionalString(url.searchParams.get("mode")) ?? "overview";
    const bankKey =
      asOptionalString(url.searchParams.get("bankKey")) ?? "ziliaofenxi-600";

    if (mode === "overview") {
      const data = loadQbankHomeData();
      return Response.json(data, { headers: NO_STORE });
    }

    if (mode === "set") {
      const setNo = Number(url.searchParams.get("setNo") ?? "0");
      if (!Number.isInteger(setNo) || setNo < 1) {
        return Response.json(
          { error: "无效的 setNo" },
          { status: 400, headers: NO_STORE },
        );
      }
      const data = loadQbankSetPageData(bankKey, setNo);
      if (!data) {
        return Response.json(
          { error: "套卷不存在或尚未提取" },
          { status: 404, headers: NO_STORE },
        );
      }
      return Response.json(data, { headers: NO_STORE });
    }

    if (mode === "session") {
      const sessionId = asOptionalString(url.searchParams.get("sessionId"));
      if (!sessionId) {
        return Response.json(
          { error: "缺少 sessionId" },
          { status: 400, headers: NO_STORE },
        );
      }
      const report = loadQbankCompletedSessionReport(sessionId);
      if (!report) {
        return Response.json(
          { error: "已完成战报不存在或会话尚未交卷" },
          { status: 404, headers: NO_STORE },
        );
      }
      return Response.json(report, { headers: NO_STORE });
    }

    if (mode === "reveal-attempted") {
      const questionId = asOptionalString(url.searchParams.get("questionId"));
      if (!questionId) {
        return Response.json(
          { error: "缺少 questionId" },
          { status: 400, headers: NO_STORE },
        );
      }
      const res = loadQbankAttemptedQuestionReveal(bankKey, questionId);
      if (res.status === "not_found") {
        return Response.json(
          { error: "题目不存在" },
          { status: 404, headers: NO_STORE },
        );
      }
      if (res.status === "mock_in_progress") {
        return Response.json(
          {
            ok: false,
            code: "MOCK_IN_PROGRESS",
            setNo: res.setNo,
            sessionId: res.sessionId,
            error: `第 ${String(res.setNo).padStart(2, "0")} 套整套模考正在进行中，为防剧透暂不可查看历史解析，请先交卷或放弃模考。`,
          },
          { status: 409, headers: NO_STORE },
        );
      }
      if (res.status === "not_attempted") {
        return Response.json(
          { error: "尚未作答该题，暂不可查看解析" },
          { status: 403, headers: NO_STORE },
        );
      }
      return Response.json(
        {
          ok: true,
          revealed: res.revealed,
          questionState: res.questionState,
          noteText: res.noteText,
        },
        { headers: NO_STORE },
      );
    }

    if (mode === "drill") {
      const filter = asOptionalString(url.searchParams.get("filter")) ?? "pitfall";
      let drillMode: QbankDrillMode = "pitfall";
      let reviewTab: QbankReviewTab = "due";
      if (filter === "category") drillMode = "category";
      else if (filter === "pitfall") drillMode = "pitfall";
      else if (filter === "due" || filter === "wrong" || filter === "favorite") {
        drillMode = "review";
        reviewTab = filter;
      } else {
        return Response.json(
          { error: `不支持的 filter: ${filter}` },
          { status: 400, headers: NO_STORE },
        );
      }
      const data = loadQbankDrillPageData(bankKey, {
        mode: drillMode,
        category: asOptionalString(url.searchParams.get("category")),
        reviewTab,
      });
      if (!data) {
        return Response.json(
          { error: "题库不存在或未激活" },
          { status: 404, headers: NO_STORE },
        );
      }
      return Response.json(data, { headers: NO_STORE });
    }

    return Response.json(
      { error: `不支持的 mode: ${mode}` },
      { status: 400, headers: NO_STORE },
    );
  } catch (error) {
    return Response.json(
      { error: safeErrorMessage(error, "读取题库数据失败") },
      { status: 500, headers: NO_STORE },
    );
  }
}

export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) {
    return Response.json(
      { ok: false, error: "仅允许同源请求写入题库学习记录" },
      { status: 403, headers: NO_STORE },
    );
  }

  const parsed = await readJsonBodyWithLimit(request, DEFAULT_MAX_JSON_BYTES);
  if (!parsed.ok) {
    return Response.json(
      { ok: false, error: parsed.error },
      { status: parsed.status, headers: NO_STORE },
    );
  }
  const body = parsed.body;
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
    return handleQbankAction(action, body);
  } catch (error) {
    return Response.json(
      { ok: false, error: safeErrorMessage(error, "写入题库记录失败") },
      { status: 500, headers: NO_STORE },
    );
  }
}
