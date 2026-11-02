/**
 * 申论学习中心：跨方法论 / 真题两套本机进度的汇总与下一步动作（M19.1）
 *
 * 纯函数，不读 localStorage、不读文件：
 *  - 方法进度直接消费 useTutorialLearning 的 TutorialLearningStats
 *  - 真题进度直接消费 buildShenlunStats
 *  - 真题分支统一委托 pickShenlunNextAction，不另写一套统计口径
 */
import {
  buildShenlunStats,
  listShenlunOrphanAttempts,
  pickShenlunNextAction,
  type ShenlunLearningStats,
  type ShenlunNextAction,
  type ShenlunPaperMeta,
  type ShenlunProgressV1,
} from "./shenlun-learning.ts";
import type {
  TutorialLearningStats,
  TutorialLearningTutorial,
} from "./tutorial-learning.ts";

export interface ShenlunHubMethodProgress {
  available: boolean;
  basePath: string;
  totalPages: number;
  readPages: number;
  defaultPageId: string | null;
  lastPageId: string | null;
  lastPageTitle: string | null;
  lastPageNumber: number | null;
}

export interface ShenlunHubShenlunProgress {
  available: boolean;
  basePath: string;
  stats: ShenlunLearningStats | null;
  /** questionId → 题号；来自 catalog，不参与统计 */
  questionOrdinals: Record<string, number>;
}

export type ShenlunHubNextActionKind =
  | "method-start"
  | "method-continue"
  | "shenlun-start"
  | "shenlun-review"
  | "shenlun-revise"
  | "shenlun-draft"
  | "shenlun-rework"
  | "shenlun-retest"
  | "empty";

export interface ShenlunHubNextAction {
  kind: ShenlunHubNextActionKind;
  label: string;
  detail: string;
  href: string | null;
}

export interface ShenlunHubNextActionInput {
  method: ShenlunHubMethodProgress;
  shenlun: ShenlunHubShenlunProgress;
}

function practiceHref(basePath: string, ordinal: number | null): string | null {
  return ordinal === null ? null : `${basePath}/c2-p${ordinal}`;
}

function questionLabel(ordinal: number | null): string {
  return ordinal === null ? "当前题" : `第 ${ordinal} 题`;
}

function mapShenlunAction(
  action: ShenlunNextAction,
  shenlun: ShenlunHubShenlunProgress,
): ShenlunHubNextAction {
  const ordinal = shenlun.questionOrdinals[action.questionId] ?? null;
  const label = questionLabel(ordinal);
  const href = practiceHref(shenlun.basePath, ordinal);

  if (action.kind === "start") {
    return {
      kind: "shenlun-start",
      label: "开始作答",
      detail: `方法已读完，开始${label}`,
      href,
    };
  }
  if (action.kind === "review") {
    return {
      kind: "shenlun-review",
      label: "去完成自评",
      detail: `${label}还有 ${action.count} 项未自评`,
      href,
    };
  }
  if (action.kind === "revise") {
    return {
      kind: "shenlun-revise",
      label: "去针对性改写",
      detail: `${label}有 ${action.count} 项待改进`,
      href,
    };
  }
  if (action.kind === "draft") {
    return {
      kind: "shenlun-draft",
      label: "继续草稿",
      detail: `${label}有未提交草稿`,
      href,
    };
  }
  if (action.kind === "rework") {
    return {
      kind: "shenlun-rework",
      label: "去重做",
      detail: `${label}内容已更新，按当前题面重做`,
      href,
    };
  }
  return {
    kind: "shenlun-retest",
    label: "去闭卷重做",
    detail: "全卷已复盘，挑一题闭卷重做",
    href,
  };
}

/**
 * 优先级：方法未读完 → 方法；方法读完/不可用 → 真题；两边都不可用 → 空态。
 * 真题分支只调用 pickShenlunNextAction，不重复实现「未自评/待改进/草稿」判断。
 */
export function buildShenlunHubNextAction(
  input: ShenlunHubNextActionInput,
): ShenlunHubNextAction {
  const { method, shenlun } = input;

  if (method.available && method.readPages < method.totalPages) {
    const started = method.readPages > 0;
    const targetPageId = started
      ? (method.lastPageId ?? method.defaultPageId)
      : method.defaultPageId;
    return {
      kind: started ? "method-continue" : "method-start",
      label: started ? "继续读方法" : "开始读方法",
      detail: started
        ? `方法读到第 ${method.lastPageNumber ?? "—"} 节，继续读完再进真题`
        : "方法还没开始：先读第 1 节",
      href: targetPageId ? `${method.basePath}/${targetPageId}` : null,
    };
  }

  if (shenlun.available && shenlun.stats) {
    const action = pickShenlunNextAction(shenlun.stats);
    if (action) return mapShenlunAction(action, shenlun);
    return {
      kind: "empty",
      label: "暂无动作",
      detail: "真题卷没有可推荐的动作",
      href: null,
    };
  }

  if (method.available) {
    return {
      kind: "empty",
      label: "暂无动作",
      detail: "方法已读完；真题卷尚未导入",
      href: null,
    };
  }

  return {
    kind: "empty",
    label: "暂无动作",
    detail: "还没有可学习的申论内容",
    href: null,
  };
}

export interface ShenlunHubSummary {
  methodAvailable: boolean;
  methodReadPages: number;
  methodTotalPages: number;
  shenlunAvailable: boolean;
  shenlunStats: ShenlunLearningStats | null;
  answeredQuestions: number;
  reviewedQuestions: number;
  pendingReviewPoints: number;
  unreviewedPointCount: number;
  coveredPointCount: number;
  reviewedPointCount: number;
  totalQuestions: number;
  rubricPointCount: number;
  criterionCount: number;
  orphanCount: number;
  nextAction: ShenlunHubNextAction;
}

export interface ShenlunHubSummaryInput {
  shenlunTutorial: TutorialLearningTutorial | null;
  methodTutorial: TutorialLearningTutorial | null;
  methodTutorialStats: TutorialLearningStats | null;
  shenlunProgress: ShenlunProgressV1;
}

function tutorialPaperMeta(
  tutorial: TutorialLearningTutorial | null,
): ShenlunPaperMeta | null {
  const counts = tutorial?.shenlunCounts;
  if (!counts) return null;
  return {
    paperId: counts.paperId,
    questions: counts.questions,
    referenceGroups: counts.referenceGroups,
  };
}

/** 首页合并卡与 hub 共用：只在这里组合两套进度，组件不另算统计 */
export function buildShenlunHubSummary(
  input: ShenlunHubSummaryInput,
): ShenlunHubSummary {
  const {
    shenlunTutorial,
    methodTutorial,
    methodTutorialStats,
    shenlunProgress,
  } = input;

  const meta = tutorialPaperMeta(shenlunTutorial);
  const shenlunStats = meta ? buildShenlunStats(meta, shenlunProgress) : null;
  const orphans = meta ? listShenlunOrphanAttempts(shenlunProgress, meta) : [];
  const counts = shenlunTutorial?.shenlunCounts ?? null;

  const methodAvailable = methodTutorial?.available === true;
  const methodTotalPages = methodAvailable
    ? methodTutorial.importedPages > 0
      ? methodTutorial.importedPages
      : methodTutorial.totalPages
    : 0;
  const methodReadPages = methodTutorialStats?.readPages ?? 0;
  const shenlunAvailable = shenlunTutorial?.available === true && meta !== null;

  const questionOrdinals: Record<string, number> = {};
  for (const question of counts?.questions ?? []) {
    questionOrdinals[question.questionId] = question.ordinal;
  }

  const nextAction = buildShenlunHubNextAction({
    method: {
      available: methodAvailable,
      basePath: methodTutorial?.basePath ?? "/tutorials/shenlun-fangfa",
      totalPages: methodTotalPages,
      readPages: methodReadPages,
      defaultPageId: methodTutorial?.defaultPageId ?? null,
      lastPageId: methodTutorialStats?.lastPageId ?? null,
      lastPageTitle: methodTutorialStats?.lastPageTitle ?? null,
      lastPageNumber: methodTutorialStats?.lastPageNumber ?? null,
    },
    shenlun: {
      available: shenlunAvailable,
      basePath: shenlunTutorial?.basePath ?? "/tutorials/shenlun",
      stats: shenlunStats,
      questionOrdinals,
    },
  });

  return {
    methodAvailable,
    methodReadPages,
    methodTotalPages,
    shenlunAvailable,
    shenlunStats,
    answeredQuestions: shenlunStats?.answeredQuestions ?? 0,
    reviewedQuestions: shenlunStats?.reviewedQuestions ?? 0,
    pendingReviewPoints: shenlunStats?.pendingReviewPoints ?? 0,
    unreviewedPointCount: shenlunStats?.unreviewedPointCount ?? 0,
    coveredPointCount: shenlunStats?.coveredPointCount ?? 0,
    reviewedPointCount: shenlunStats?.reviewedPointCount ?? 0,
    totalQuestions:
      shenlunStats?.totalQuestions ?? counts?.questionCount ?? 0,
    rubricPointCount: counts?.rubricPointCount ?? 0,
    criterionCount:
      counts?.questions.reduce(
        (sum, question) => sum + question.criterionIds.length,
        0,
      ) ?? 0,
    orphanCount: orphans.length,
    nextAction,
  };
}
