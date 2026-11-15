/**
 * 数据库行类型与常量（T1.1）
 *
 * 注意（strip-only 模式）：不使用 enum / namespace / 参数属性 / 装饰器。
 * 所有「枚举」一律用 `as const` 对象 + `typeof ... [number]` 联合类型。
 */

// ---------------------------------------------------------------------------
// 口径常量
// ---------------------------------------------------------------------------

/** history.sheetType 实测取值（375 条历史） */
export const SHEET_TYPE = {
  EXAM: 1, // 真题 / 模考
  PAPER: 2, // 整卷 / 模拟
  PRACTICE: 3, // 专项 / 快速智能练习
  VARIANT: 64, // 举一反三
  RECITE: 151, // 背题模式
  KEYPOINT: 253, // 考点练习 / AI 系统班
  AI_CLASS: 3122, // AI 刷题班
  UNKNOWN: 3253, // 待确认
} as const;

/** 真题 / 整卷：history 的 questionCount/correctCount 恒为 0，必须拉 report */
export const PAPER_SHEET_TYPES: readonly number[] = [SHEET_TYPE.EXAM, SHEET_TYPE.PAPER];

/** 分析口径：报告（国考行政执法，掌握度）与单场（智能练习，速度）永不混算 */
export const METRIC_SOURCE = {
  REPORT: "report",
  SESSION: "session",
} as const;
export type MetricSource = (typeof METRIC_SOURCE)[keyof typeof METRIC_SOURCE];

/** 单场 report 的采集结果分类 */
export const REPORT_STATUS = {
  OK: "ok",
  ABSENT: "absent", // 接口显式返回 {code:1, data:null}（M36.4 起 200 空 body 归 retryable）
  INVALID: "invalid", // 有 data 但结构不合法
  ERROR: "error", // 网络 / 429 / 5xx（重试后仍失败）
} as const;
export type ReportStatus = (typeof REPORT_STATUS)[keyof typeof REPORT_STATUS];

/** 迁移中 report_status 的 CHECK 约束与上面保持一致 */
export const REPORT_STATUS_VALUES: readonly ReportStatus[] = [
  REPORT_STATUS.OK,
  REPORT_STATUS.ABSENT,
  REPORT_STATUS.INVALID,
  REPORT_STATUS.ERROR,
];

/** 章节名的来源标记 */
export const NAME_SOURCE = {
  CHAPTER: "chapter", // 直接用 chapters[i].name
  KEYPOINT: "keypoint", // name 为 NULL，且严格对齐时才用 keypoints[i].name 兜底
  MISSING: "missing", // 兜底条件不满足，存 NULL
} as const;
export type NameSource = (typeof NAME_SOURCE)[keyof typeof NAME_SOURCE];

/**
 * 章节名兜底的严格条件（T1.4）。
 *
 * 「chapters 与 keypoints 同序」**只对 125 场 name IS NULL 的练习成立**
 * （125/125 可对齐）。26 场真题里：长度相同仅 19 场，逐项 questionCount
 * 相等仅 8 场 —— 所以 `ordinal` 只是**表内序号**，不得跨表映射。
 *
 * 因此兜底必须同时满足：
 *   1. chapters.length === keypoints.length
 *   2. ∀i: chapters[i].questionCount === keypoints[i].questionCount
 * 任一不满足 → name 存 NULL、name_source = 'missing'。
 */
export interface ChapterAlignment {
  aligned: boolean;
  /** 逐项不匹配的 ordinal，便于排查（最多保留 10 条） */
  mismatches: number[];
}

// ---------------------------------------------------------------------------
// 行类型
// ---------------------------------------------------------------------------

export interface SessionRow {
  exercise_id: number;
  exercise_key: string | null;
  name: string;
  sheet_type: number | null;
  status: number | null;
  difficulty: number | null;
  created_time: number | null;
  updated_time: number | null;
  client: string | null;
  quiz_id: number | null;
  question_count: number;
  answer_count: number;
  correct_count: number;
  score: number;
  full_mark: number;
  elapsed_time: number;
  preset_time: number;
  paper_id: number | null;
  paper_avg_score: number | null;
  paper_rank_pct: number | null;
  paper_highest: number | null;
  report_fetched_at: number | null;
  detail_fetched_at: number | null;
  report_status: ReportStatus | null;
  report_attempts: number;
  report_last_tried_at: number | null;
  report_last_error: string | null;
}

export interface ChapterRow {
  session_id: number;
  ordinal: number;
  name: string | null;
  name_source: NameSource;
  question_count: number;
  correct_count: number;
  score: number;
  accurate_score: number | null;
  preset_score: number | null;
  preset_time: number | null;
  elapsed_time: number | null;
  description: string | null;
}

export interface KeypointRow {
  session_id: number;
  keypoint_id: number;
  parent_id: number | null;
  name: string;
  path: string;
  depth: number;
  question_count: number | null;
  correct_count: number | null;
  time_sec: number | null;
  score: number | null;
  total_score: number | null;
  ordinal: number | null;
}
