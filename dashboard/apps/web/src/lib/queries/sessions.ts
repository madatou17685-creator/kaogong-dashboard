import "server-only";

import type { DatabaseSync } from "node:sqlite";
import {
  getExamSessionSummary,
  listSessions,
  parseSessionListParams,
} from "@kg/db";
import type {
  ExamStats,
  SessionListParams,
  SessionListRow,
  SessionOverview,
} from "@kg/db";
import { formatDate } from "@/lib/format";
import type { SessionScorePoint } from "@/components/charts/session-score-chart";

export interface SessionsPageData {
  overview: SessionOverview;
  validStats: ExamStats | null;
  validTrend: SessionScorePoint[];
  rows: SessionListRow[];
  total: number;
  totalPages: number;
  params: SessionListParams;
  fallback: boolean;
}

/**
 * 套卷列表（T4.5）。
 *
 * 顶部 5 个数字来自 getExamSessionSummary（与 M2/M4 同一口径）；
 * 表格来自 listSessions：视图过滤、白名单排序、分页都在 SQL 层做，
 * 页面只负责把 URL 参数传进去。
 */
export function readSessions(
  db: DatabaseSync,
  rawParams: {
    view?: string | string[];
    sort?: string | string[];
    dir?: string | string[];
    page?: string | string[];
  },
): SessionsPageData {
  const parsed = parseSessionListParams(rawParams);
  const result = listSessions(db, parsed);
  const summary = getExamSessionSummary(db);
  const validTrend: SessionScorePoint[] = [...summary.valid.sessions]
    .sort((a, b) => a.updatedTime - b.updatedTime || a.exerciseId - b.exerciseId)
    .map((s) => ({
      exerciseId: s.exerciseId,
      date: formatDate(s.updatedTime),
      name: s.name,
      score: s.score,
      paperAvgScore: s.paperAvgScore,
      paperRankPct: s.paperRankPct,
    }));

  return {
    overview: summary.overview,
    validStats: summary.valid.stats,
    validTrend,
    rows: result.rows,
    total: result.total,
    totalPages: result.totalPages,
    params: { ...parsed, page: result.page },
    fallback: parsed.fallback,
  };
}
