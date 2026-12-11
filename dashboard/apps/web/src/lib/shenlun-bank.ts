import "server-only";

import { cache } from "react";
import type {
  ShenlunBankManifest,
  ShenlunBankPaper,
  ShenlunBankQuestion,
} from "@kg/tutorial";
import {
  readShenlunBankManifest,
  readShenlunBankPaper,
  readShenlunBankPaperQuestions,
  readShenlunBankQuestion,
  type ShenlunBankReadResult,
} from "@kg/tutorial/shenlun-bank-io";

export { SHENLUN_BANK_BUILD_COMMAND } from "./shenlun-bank-command.ts";

/**
 * 申论题库读取（M22.2，server-only）
 *
 * - 只读 `content/shenlun/bank/**`，不写库、不请求粉笔；
 * - 任何缺失/损坏都返回中文错误，页面渲染空态 + 构建命令；
 * - `./shenlun-bank-io` 含 node:fs，禁止从 client 组件引用。
 */

export const getShenlunBankManifest = cache(
  async (): Promise<ShenlunBankReadResult<ShenlunBankManifest>> =>
    readShenlunBankManifest(),
);

export const getShenlunBankPaper = cache(
  async (paperId: string): Promise<ShenlunBankReadResult<ShenlunBankPaper>> =>
    readShenlunBankPaper(paperId),
);

export const getShenlunBankQuestion = cache(
  async (
    paperId: string,
    questionId: string,
  ): Promise<ShenlunBankReadResult<ShenlunBankQuestion>> =>
    readShenlunBankQuestion(paperId, questionId),
);

export const getShenlunBankPaperQuestions = cache(
  async (paperId: string): Promise<ShenlunBankReadResult<ShenlunBankQuestion[]>> =>
    readShenlunBankPaperQuestions(paperId),
);

export interface ShenlunBankNeighbors {
  previousQuestionId: string | null;
  nextQuestionId: string | null;
  index: number;
  total: number;
}

/** 按卷题序取上一题/下一题；跨卷不跳 */
export function getShenlunBankNeighbors(
  paper: ShenlunBankPaper,
  questionId: string,
): ShenlunBankNeighbors {
  const ids = paper.questionKeys.map((key) => key.split("/")[1] ?? "");
  const index = ids.indexOf(questionId);
  return {
    previousQuestionId: index > 0 ? (ids[index - 1] ?? null) : null,
    nextQuestionId:
      index >= 0 && index < ids.length - 1 ? (ids[index + 1] ?? null) : null,
    index: index >= 0 ? index + 1 : 0,
    total: ids.length,
  };
}
