import { HOSTS } from "./config.ts";
import { fenbiGet } from "./http.ts";

const { tiku, login, ke } = HOSTS;

// ---------------------------------------------------------------------------
// 数据类型（按实测响应结构定义）
// ---------------------------------------------------------------------------

export interface FenbiAccessory {
  type?: number;
  options?: string[];
  [k: string]: unknown;
}

export interface FenbiQuestion {
  id: number;
  globalId?: string;
  content?: string;
  material?: unknown | null;
  materialIndexes?: number[] | null;
  type?: number;
  difficulty?: number;
  accessories?: FenbiAccessory[] | null;
  correctAnswer?: { choice?: string; type?: number } | null;
  solution?: string | null;
  hasVideo?: number;
  source?: string | null;
  shortSource?: string | null;
  solutionAccessories?: FenbiAccessory[] | null;
  [k: string]: unknown;
}

export interface FenbiMaterial {
  id: number;
  content?: string;
  accessories?: FenbiAccessory[] | null;
  [k: string]: unknown;
}

/** universal/auth 系列接口的响应 */
export interface UniversalPayload {
  materials?: FenbiMaterial[] | null;
  solutions?: FenbiQuestion[] | null;
  questions?: FenbiQuestion[] | null;
  q2subQuestionIds?: unknown;
  cdnUrls?: string[] | null;
}

export interface PaperMeta {
  id?: number;
  exerciseCount?: number;
  averageScore?: number;
  difficulty?: number;
  highestScore?: number;
}

export interface PaperItem {
  id: number;
  name: string;
  date?: string;
  status?: number;
  encodeCheckInfo?: string;
  paperMeta?: PaperMeta;
  hasVideo?: number;
  [k: string]: unknown;
}

export interface PaperListPayload {
  pageInfo?: { totalItem?: number; totalPage?: number; pageSize?: number; currentPage?: number };
  list?: PaperItem[];
}

export interface PaperDetail extends PaperItem {
  combineKey?: string;
  exercise?: { key?: string; id?: number; status?: number } | null;
}

export interface SubLabel {
  id: number;
  name: string;
  labelMeta?: { id?: number; paperCount?: number; difficulty?: number };
  [k: string]: unknown;
}

export interface KeypointNode {
  id: number;
  name: string;
  questionIds?: number[] | null;
  children?: KeypointNode[] | null;
  hidden?: boolean;
  optional?: boolean;
  [k: string]: unknown;
}

export interface HistoryItem {
  exerciseId: number;
  exerciseKey: string;
  sheetName: string;
  sheetType?: number;
  difficulty?: number;
  status?: number;
  updatedTime?: number;
  questionCount?: number;
  correctCount?: number;
  score?: number;
  fullScore?: number;
  hasVideo?: number;
  miniTitle?: string | null;
  [k: string]: unknown;
}

export interface HistoryPage {
  cursor?: string;
  historyItems?: HistoryItem[];
}

export interface UserInfo {
  id: number;
  phone?: string | null;
  email?: string | null;
  createdTime?: number;
  identity?: string;
  hasLayOff?: boolean;
  [k: string]: unknown;
}

export interface ReportKeypoint {
  id: number;
  name: string;
  answerCount?: number;
  questionCount?: number;
  correctRatio?: number;
  score?: number;
  targetCorrectRatio?: number;
  keypoints?: ReportKeypoint[] | null;
  [k: string]: unknown;
}

export interface ReportTrendPoint {
  time: number;
  score: number;
  type: number;
}

export interface TikuReport {
  userId?: number;
  answerCount?: number;
  exerciseCount?: number;
  correctCount?: number;
  forecastScore?: number;
  avgForecastScore?: number;
  maxForecastScore?: number;
  exerciseDay?: number;
  userQuiz?: { id?: number; name?: string; quizFullMark?: number } | null;
  totalUserCount?: number;
  scoreRankIndex?: number;
  fullMark?: number;
  answerCountRankIndex?: number;
  maxAnswerCount?: number;
  trends?: ReportTrendPoint[] | null;
  keypoints?: ReportKeypoint[] | null;
  [k: string]: unknown;
}

export interface UserReportPayload {
  tikuReport?: TikuReport | null;
  keypointAnalysis?: unknown;
  userCouponReceive?: unknown;
}

export interface CollectNoteErrorCount {
  allCount: number;
  name: string;
  type: number;
}

export interface CollectNoteErrorPayload {
  userCollectNoteErrorDatas?: CollectNoteErrorCount[];
}

// ---------------------------------------------------------------------------
// 接口定义（全部按浏览器抓包实测）
// ---------------------------------------------------------------------------

/** 当前登录用户（用于校验 cookie 有效性） */
export function getUserInfo() {
  return fenbiGet<UserInfo>(`${login}/api/users/current`);
}

/** 用户报告：预测分 / 排名 / 答题统计 / 趋势 / 考点掌握度 */
export function getReport() {
  return fenbiGet<UserReportPayload>(`${ke}/api/v3/user/analysis`, {
    params: { tiku_prefix: "xingce" },
  });
}

/** 练习历史（游标分页） */
export function getHistory(params: { cursor?: string; limit?: number; categoryId?: number }) {
  return fenbiGet<HistoryPage>(`${tiku}/combine/exercise/getExerciseBriefHistory`, {
    params: {
      categoryId: params.categoryId ?? 4,
      limit: params.limit ?? 10,
      cursor: params.cursor,
      routecs: "xingce",
      noCacheTag: Date.now(),
    },
  });
}

/** 题库分类标签（国考 / 省考 / 各省…） */
export function getSubLabels() {
  return fenbiGet<SubLabel[]>(`${tiku}/api/xingce/subLabels`);
}

/** 分类下的试卷列表 */
export function getPapers(params: { labelId: number; toPage?: number; pageSize?: number }) {
  return fenbiGet<PaperListPayload>(`${tiku}/api/xingce/papers/v2`, {
    params: {
      labelId: params.labelId,
      toPage: params.toPage ?? 0,
      pageSize: params.pageSize ?? 15,
    },
  });
}

/** 试卷详情（含 encodeCheckInfo / combineKey / 用户练习 key） */
export function getPaperDetail(paperId: number) {
  return fenbiGet<PaperDetail>(`${tiku}/api/xingce/papers/${paperId}`);
}

function getKeypointTree(resource: "errors" | "collects" | "notes") {
  return fenbiGet<KeypointNode[]>(`${tiku}/api/xingce/${resource}/keypoint-tree`, {
    params: { timeRange: 0, order: "desc" },
  });
}

/** 错题 / 收藏 / 笔记 的考点树（节点内含 questionIds） */
export function getWrongTree() {
  return getKeypointTree("errors");
}
export function getCollectTree() {
  return getKeypointTree("collects");
}
export function getNoteTree() {
  return getKeypointTree("notes");
}

/** 错题 / 收藏 / 笔记 的总数 */
export function getCollectNoteErrorCounts() {
  return fenbiGet<CollectNoteErrorPayload>(`${tiku}/api/xingce/userCollectNoteError`, {
    params: { type: "u_error,u_note,u_collect" },
  });
}

/** 指定题目的笔记内容 */
export function getNotesForQuestions(questionIds: Array<number | string>) {
  return fenbiGet<unknown[]>(`${tiku}/api/xingce/notes`, {
    params: { questionIds: questionIds.join(",") },
  });
}

/**
 * universal/auth 系列：
 *  - type: 1=错题 2=收藏 3=笔记 5=试卷（id=paperId + checkId） 6=题目搜索
 *  - questionIds 与 id 二选一
 */
export function getUniversalSolutions(params: {
  type: number;
  questionIds?: string;
  id?: number;
  checkId?: string;
}) {
  const key = params.id !== undefined ? "id" : "questionIds";
  const value = params.id !== undefined ? params.id : params.questionIds;
  return fenbiGet<UniversalPayload>(`${tiku}/api/xingce/universal/auth/solutions`, {
    params: { type: params.type, [key]: value, checkId: params.checkId },
  });
}

export function getUniversalQuestions(params: {
  type: number;
  questionIds?: string;
  id?: number;
  checkId?: string;
}) {
  const key = params.id !== undefined ? "id" : "questionIds";
  const value = params.id !== undefined ? params.id : params.questionIds;
  return fenbiGet<UniversalPayload>(`${tiku}/api/xingce/universal/auth/questions`, {
    params: { type: params.type, [key]: value, checkId: params.checkId },
  });
}

// ---------------------------------------------------------------------------
// 仪表盘新增接口（任务书 T0.2）
// ---------------------------------------------------------------------------

/** 单场练习报告：得分、全站百分位、章节、考点树、逐题对错 */
export interface ExerciseReportKeypoint {
  id: number;
  name: string;
  correctCount: number;
  questionCount: number;
  score: number;
  totalScore: number;
  time: number;
  optional?: boolean;
  keypoints?: ExerciseReportKeypoint[] | null;
  [k: string]: unknown;
}

export interface ExerciseReportChapter {
  name: string | null;
  questionCount: number;
  correctCount: number;
  score: number;
  accurateScore: number;
  presetScore: number;
  presetTime: number;
  elapsedTime: number;
  desc?: string | null;
}

export interface ExerciseReportAnswer {
  questionId: number;
  correct: boolean;
  status?: number | null;
}

export interface ExerciseReport {
  paperId?: number;
  paperAverageScore?: number;
  /** 全站百分位（0-100），不是名次 */
  paperScoreRank?: number;
  paperScoreSigma?: number;
  paperHighestScore?: number;
  exerciseId: number;
  name: string;
  type?: number;
  fullMark?: number;
  answerableScore?: number;
  score?: number;
  qualifiedScore?: number;
  questionCount?: number;
  answerCount?: number;
  correctCount?: number;
  elapsedTime?: number;
  presetTime?: number;
  createdTime?: number;
  difficulty?: number;
  client?: string;
  quizId?: number;
  correctRate?: number;
  chapters?: ExerciseReportChapter[] | null;
  keypoints?: ExerciseReportKeypoint[] | null;
  answers?: ExerciseReportAnswer[] | null;
  [k: string]: unknown;
}

/**
 * 单场报告（含章节 / 考点 / 逐题）
 *
 * 返回 Promise<ExerciseReport | null>：
 *  - `null` 只表示接口**显式**返回 `{ code: 1, data: null }`（`.then(v => v ?? null)`）。
 *  - **HTTP 200 + 空 body / 非 JSON 已不再是 `null`**：M36.4 起 `http.ts` 把它归为
 *    `retryable`，重试 3 次后抛 `FenbiApiError`，走调用方的 error 分支。
 *  - 「未完成会话（`status=0`）不重试」这个业务事实不变，但保证点已从本函数
 *    移到调用方：`syncSession` 在发请求**之前**就按 `status=0` 跳过（`skipped_incomplete`），
 *    所以不会把 200 空 body 当成一场「失败」。
 */
export function getExerciseReport(exerciseId: number): Promise<ExerciseReport | null> {
  return fenbiGet<ExerciseReport | null>(
    `${tiku}/api/xingce/exercises/${exerciseId}/report`,
  ).then((v) => v ?? null);
}

/** 单场作答明细（含每题耗时 time、标记 flag） */
export interface ExerciseAnswerEntry {
  questionId: number;
  answer?: { choice?: string; type?: number } | null;
  questionIndex?: number;
  time?: number;
  flag?: number;
}

export interface ExerciseDetail {
  key?: string;
  id: number;
  userId?: number;
  createdTime?: number;
  updatedTime?: number;
  status?: number;
  quizId?: number;
  client?: string;
  elapsedTime?: number;
  currentTime?: number;
  questionCount?: number;
  correctCount?: number;
  score?: number;
  userAnswers?: Record<string, ExerciseAnswerEntry> | null;
  sheet?: {
    id?: number;
    keypointId?: number;
    type?: number;
    name?: string;
    paperId?: number;
    questionCount?: number;
    time?: number;
    questionIds?: number[];
    difficulty?: number;
    features?: Record<string, unknown>;
    chapters?: Array<Record<string, unknown>>;
  } | null;
  [k: string]: unknown;
}

/** 单场作答明细 */
export function getExerciseDetail(exerciseId: number) {
  return fenbiGet<ExerciseDetail>(`${tiku}/api/xingce/exercises/${exerciseId}`);
}

/** 可选考试类型（quizId 仅用于前端展示与蓝图绑定，服务端报告接口不认这个参数） */
export interface QuizItem {
  id: number;
  name: string;
}

export function getQuizzes() {
  return fenbiGet<QuizItem[]>(`${tiku}/api/xingce/quizzes`);
}
