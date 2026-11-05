import "server-only";

import { cache } from "react";
import {
  buildShenlunGuidedProjection,
  getShenlunGuideForPage,
  isShenlunGuideAvailable,
  parseShenlunQuestionKey,
  type ShenlunGuidedProjection,
} from "@kg/tutorial/shenlun-fangfa/guided-practice";
import {
  getShenlunBankPaper,
  getShenlunBankQuestion,
} from "./shenlun-bank.ts";

/**
 * 真题带做 · 服务端投影（M23.1）
 *
 * 在服务端边界读取题库并解析 questionKey / paragraphId / pointId，
 * 客户端只接收可渲染数据，不 import `node:fs` 或题库读取器。
 * 缺题、引用失效、未接入都返回中文空态信息，不 500、不 mock。
 */

export interface ShenlunGuidedPageData {
  guideId: string | null;
  projection: ShenlunGuidedProjection | null;
  error: string | null;
  /** 已配置、但本会话未接入步骤 */
  planned: boolean;
}

const NO_GUIDE: ShenlunGuidedPageData = {
  guideId: null,
  projection: null,
  error: null,
  planned: false,
};

export const getShenlunGuidedPageData = cache(
  async (pageId: string): Promise<ShenlunGuidedPageData> => {
    const guide = getShenlunGuideForPage(pageId);
    if (!guide) return NO_GUIDE;
    if (!isShenlunGuideAvailable(guide)) {
      return {
        guideId: guide.guideId,
        projection: null,
        error: null,
        planned: true,
      };
    }

    const parsed = parseShenlunQuestionKey(guide.questionKey);
    if (!parsed) {
      return {
        guideId: guide.guideId,
        projection: null,
        error: `带做 ${guide.guideId} 的 questionKey 配置非法：${guide.questionKey}`,
        planned: false,
      };
    }

    const [paperResult, questionResult] = await Promise.all([
      getShenlunBankPaper(parsed.paperId),
      getShenlunBankQuestion(parsed.paperId, parsed.questionId),
    ]);
    if (paperResult.data === null || questionResult.data === null) {
      return {
        guideId: guide.guideId,
        projection: null,
        error:
          paperResult.error ??
          questionResult.error ??
          "题库读取失败，请重新构建。",
        planned: false,
      };
    }

    const built = buildShenlunGuidedProjection(
      guide,
      paperResult.data,
      questionResult.data,
    );
    return {
      guideId: guide.guideId,
      projection: built.projection,
      error: built.error,
      planned: false,
    };
  },
);
