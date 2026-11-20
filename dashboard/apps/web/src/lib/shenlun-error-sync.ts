/**
 * 工作台复盘错因 → 错题本（M63.7，纯函数）
 *
 * 只读汇总 + 显式同步：
 *  - 只取 partial/missed 且已选 A–H 错因的点；
 *  - 同一 code 命中多个点时只同步一次；
 *  - 只新增未收录的 key，不覆盖已有 cause/note，不累加 occurrences；
 *  - 不自动同步，必须由用户点击。
 */

import { isActiveShenlunErrorCode } from "@kg/tutorial/shenlun-fangfa/checklists";
import {
  getShenlunHubErrorSeverity,
  recordShenlunHubError,
  shenlunHubErrorKey,
  type ShenlunHubErrorsV1,
} from "./shenlun-hub-storage.ts";
import type { ShenlunWorkbenchState } from "./shenlun-method-workbench-learning.ts";

export interface ShenlunWorkbenchErrorSyncExisting {
  code: string;
  occurrences: number;
  severity: ReturnType<typeof getShenlunHubErrorSeverity>;
  lastAt: number;
}

export interface ShenlunWorkbenchErrorSyncSummary {
  /** partial/missed 且选了有效 A–H 错因的点数 */
  weakPoints: number;
  /** 去重后的错因代码 */
  uniqueCodes: string[];
  /** 错题本已收录的代码 */
  recordedCodes: string[];
  /** 错题本尚未收录的代码 */
  missingCodes: string[];
  /** 已收录代码的当前次数/等级；只读展示，累加需用户显式确认 */
  existing: ShenlunWorkbenchErrorSyncExisting[];
  /** 已收录且次数 ≥2 的代码 */
  recurringCodes: string[];
  /** 每个错因命中几个点 */
  perCodePointCount: Record<string, number>;
}

export function summarizeShenlunWorkbenchErrorSync({
  state,
  pointIds,
  paperId,
  questionId,
  errors,
}: {
  state: ShenlunWorkbenchState;
  pointIds: readonly string[];
  paperId: string;
  questionId: string;
  errors: ShenlunHubErrorsV1;
}): ShenlunWorkbenchErrorSyncSummary {
  const perCodePointCount: Record<string, number> = {};
  let weakPoints = 0;
  for (const pointId of pointIds) {
    const status = state.review.statuses[pointId] ?? "unverified";
    if (status !== "partial" && status !== "missed") continue;
    const cause = state.review.causes[pointId]?.trim() ?? "";
    if (!isActiveShenlunErrorCode(cause)) continue;
    weakPoints += 1;
    perCodePointCount[cause] = (perCodePointCount[cause] ?? 0) + 1;
  }
  const uniqueCodes = Object.keys(perCodePointCount).sort();
  const existing: ShenlunWorkbenchErrorSyncExisting[] = [];
  for (const code of uniqueCodes) {
    const entry = errors.entries[shenlunHubErrorKey(paperId, questionId, code)];
    if (!entry) continue;
    existing.push({
      code,
      occurrences: entry.occurrences,
      severity: getShenlunHubErrorSeverity(entry.occurrences),
      lastAt: entry.lastAt,
    });
  }
  const recordedCodes = existing.map((entry) => entry.code);
  const missingCodes = uniqueCodes.filter(
    (code) => !recordedCodes.includes(code),
  );
  return {
    weakPoints,
    uniqueCodes,
    recordedCodes,
    missingCodes,
    existing,
    recurringCodes: existing
      .filter((entry) => entry.occurrences >= 2)
      .map((entry) => entry.code),
    perCodePointCount,
  };
}

/** 只新增未收录的 code；已有记录原样保留，不累加、不覆盖。 */
export function recordShenlunHubErrorCodes(
  store: ShenlunHubErrorsV1,
  paperId: string,
  questionId: string,
  codes: readonly string[],
  at: number = Date.now(),
): ShenlunHubErrorsV1 {
  const unique = [
    ...new Set(codes.map((code) => code.trim()).filter(Boolean)),
  ].filter(isActiveShenlunErrorCode);
  let next = store;
  for (const code of unique) {
    const key = shenlunHubErrorKey(paperId, questionId, code);
    if (next.entries[key]) continue;
    next = recordShenlunHubError(next, key, { errorCode: code }, at);
  }
  return next;
}
