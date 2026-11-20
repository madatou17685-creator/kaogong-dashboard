/**
 * 工作台目录与进度（M64，纯函数）
 *
 * - 目录元数据：method-model manifest × 题库 manifest，按 questionKey join；
 * - 进度：一次 parse 工作台 store，按 questionKey + methodVersion 读取；
 * - 只输出阶段/完成/覆盖点，不输出得分、正确率、掌握度、预测分。
 */

import type { ShenlunBankProvince } from "@kg/tutorial/shenlun-bank";
import type { ShenlunBankManifestQuestion } from "@kg/tutorial/shenlun-bank-meta";
import type {
  ShenlunMethodModelManifestEntry,
  ShenlunMethodQuestionType,
} from "@kg/tutorial/shenlun-method-model";
import {
  getShenlunWorkbenchFromStore,
  isShenlunWorkbenchComplete,
  SHENLUN_WORKBENCH_STAGES,
  SHENLUN_WORKBENCH_STAGE_LABELS,
  isShenlunWorkbenchStageComplete,
  type ShenlunWorkbenchState,
  type ShenlunWorkbenchStoreV1,
} from "./shenlun-method-workbench-learning.ts";
import { summarizeShenlunWorkbenchIndependence } from "./shenlun-workbench-coaching.ts";
import { shenlunProvinceLabel } from "./shenlun-province.ts";

export const SHENLUN_METHOD_QUESTION_TYPE_ORDER: readonly ShenlunMethodQuestionType[] = [
  "归纳概括",
  "综合分析",
  "提出对策",
  "公文写作",
];

export interface ShenlunWorkbenchCatalogEntry {
  questionKey: string;
  paperId: string;
  questionId: string;
  ordinal: number;
  title: string;
  year: number;
  province: ShenlunBankProvince;
  questionType: ShenlunMethodQuestionType;
  pointCount: number;
  maxScore: number | null;
  wordLimitLabel: string | null;
  referenceCount: number;
  methodVersion: string;
  rubricVersion: string;
  /** 模型里登记的同题型迁移题；已 join 题库标题 */
  nextQuestions: Array<{ questionKey: string; label: string }>;
}

export interface ShenlunWorkbenchCatalogResult {
  entries: ShenlunWorkbenchCatalogEntry[];
  /** 模型引用了题库里不存在的 questionKey */
  missing: string[];
}

export type ShenlunWorkbenchDirectoryStatus =
  | "completed"
  | "in-progress"
  | "not-started";

export interface ShenlunWorkbenchDirectoryEntry
  extends ShenlunWorkbenchCatalogEntry {
  status: ShenlunWorkbenchDirectoryStatus;
  stageIndex: number;
  stageLabel: string;
  completedStages: number;
  /** 本机进度来自旧 methodVersion，已忽略 */
  stale: boolean;
  updatedAt: number | null;
  /** 首次提交复盘的时间；只作记录，不作完成依据 */
  completedAt: number | null;
  /** 找点/归并都没看提示 */
  independent: boolean;
  hintLevels: { find: number; group: number };
}

export interface ShenlunWorkbenchHubSummary {
  total: number;
  completed: number;
  inProgress: number;
  notStarted: number;
  /** 已完成且没用提示的模型数 */
  independentCompleted: number;
  next: {
    questionKey: string;
    label: string;
    href: string;
  } | null;
}

export interface ShenlunWorkbenchProgressSummary {
  total: number;
  completed: number;
  inProgress: number;
  /** 有本机进度（完成或进行中）的模型数 */
  touched: number;
}

const SHENLUN_WORKBENCH_SMALL_TYPES: ReadonlySet<string> = new Set([
  "归纳概括",
  "综合分析",
  "提出对策",
  "公文写作",
]);

export interface ShenlunWorkbenchCoverageTypeCount {
  total: number;
  modeled: number;
}

export interface ShenlunWorkbenchCoverage {
  totalQuestions: number;
  /** 工作台可覆盖的小题：归纳/分析/对策/公文 */
  smallQuestions: number;
  /** 工作台不覆盖的大作文 */
  essayQuestions: number;
  modeledSmallQuestions: number;
  unmodeledSmallQuestions: number;
  byType: Record<string, ShenlunWorkbenchCoverageTypeCount>;
}

export type ShenlunWorkbenchCoverageMap = Record<
  "all" | ShenlunBankProvince,
  ShenlunWorkbenchCoverage
>;

/**
 * 题库覆盖：工作台目录只显示已建模型的题，这里补一份“题库有多少、
 * 小题已建多少、大作文多少不在工作台”的动态说明。
 */
export function buildShenlunWorkbenchCoverage(
  questions: readonly ShenlunBankManifestQuestion[],
  models: readonly { questionKey: string; questionType: string }[],
  province: "all" | ShenlunBankProvince,
): ShenlunWorkbenchCoverage {
  const modelKeys = new Set(models.map((model) => model.questionKey));
  const scoped = questions.filter(
    (question) => province === "all" || question.province === province,
  );
  const byType: Record<string, ShenlunWorkbenchCoverageTypeCount> = {};
  for (const question of scoped) {
    const entry = byType[question.questionType] ?? { total: 0, modeled: 0 };
    entry.total += 1;
    if (modelKeys.has(question.questionKey)) entry.modeled += 1;
    byType[question.questionType] = entry;
  }
  const small = scoped.filter((question) =>
    SHENLUN_WORKBENCH_SMALL_TYPES.has(question.questionType),
  );
  const modeledSmall = small.filter((question) =>
    modelKeys.has(question.questionKey),
  ).length;
  return {
    totalQuestions: scoped.length,
    smallQuestions: small.length,
    essayQuestions: scoped.filter(
      (question) => question.questionType === "综合写作",
    ).length,
    modeledSmallQuestions: modeledSmall,
    unmodeledSmallQuestions: small.length - modeledSmall,
    byType,
  };
}

export function buildShenlunWorkbenchCoverageMap(
  questions: readonly ShenlunBankManifestQuestion[],
  models: readonly { questionKey: string; questionType: string }[],
): ShenlunWorkbenchCoverageMap {
  return {
    all: buildShenlunWorkbenchCoverage(questions, models, "all"),
    "jiangsu-a": buildShenlunWorkbenchCoverage(
      questions,
      models,
      "jiangsu-a",
    ),
    "zhejiang-a": buildShenlunWorkbenchCoverage(
      questions,
      models,
      "zhejiang-a",
    ),
  };
}

export function formatShenlunWorkbenchQuestionLabel(
  entry: Pick<
    ShenlunWorkbenchCatalogEntry,
    "year" | "province" | "ordinal"
  > & { questionType: string },
): string {
  return `${entry.year} ${shenlunProvinceLabel(entry.province)} Q${entry.ordinal} · ${entry.questionType}`;
}

export function shenlunWorkbenchHref(questionKey: string): string {
  return `/shenlun/workbench/${questionKey}`;
}

function typeRank(type: ShenlunMethodQuestionType): number {
  const index = SHENLUN_METHOD_QUESTION_TYPE_ORDER.indexOf(type);
  return index < 0 ? SHENLUN_METHOD_QUESTION_TYPE_ORDER.length : index;
}

export function buildShenlunWorkbenchCatalog({
  models,
  questions,
}: {
  models: readonly (ShenlunMethodModelManifestEntry & {
    nextQuestions?: readonly string[];
  })[];
  questions: readonly ShenlunBankManifestQuestion[];
}): ShenlunWorkbenchCatalogResult {
  const byKey = new Map(questions.map((question) => [question.questionKey, question]));
  const entries: ShenlunWorkbenchCatalogEntry[] = [];
  const missing: string[] = [];
  for (const model of models) {
    const question = byKey.get(model.questionKey);
    if (!question) {
      missing.push(model.questionKey);
      continue;
    }
    const nextQuestions = (model.nextQuestions ?? []).map((questionKey) => {
      const next = byKey.get(questionKey);
      return {
        questionKey,
        label: next
          ? formatShenlunWorkbenchQuestionLabel({
              year: next.year,
              province: next.province,
              ordinal: next.ordinal,
              questionType: next.questionType,
            })
          : questionKey,
      };
    });
    entries.push({
      questionKey: model.questionKey,
      paperId: model.paperId,
      questionId: model.questionId,
      ordinal: question.ordinal,
      title: question.title,
      year: question.year,
      province: question.province,
      questionType: model.questionType,
      pointCount: question.pointIds.length,
      maxScore: question.maxScore,
      wordLimitLabel: question.wordLimitLabel,
      referenceCount: question.referenceCount,
      methodVersion: model.methodVersion,
      rubricVersion: model.rubricVersion,
      nextQuestions,
    });
  }
  entries.sort((left, right) => {
    const typeDelta = typeRank(left.questionType) - typeRank(right.questionType);
    if (typeDelta !== 0) return typeDelta;
    if (left.year !== right.year) return right.year - left.year;
    return left.ordinal - right.ordinal;
  });
  return { entries, missing };
}

function stageIndex(state: ShenlunWorkbenchState | null): number {
  if (!state) return 0;
  const index = SHENLUN_WORKBENCH_STAGES.indexOf(state.stage);
  return index < 0 ? 0 : index;
}

export function buildShenlunWorkbenchDirectory(
  entries: readonly ShenlunWorkbenchCatalogEntry[],
  store: ShenlunWorkbenchStoreV1,
): ShenlunWorkbenchDirectoryEntry[] {
  return entries.map((entry) => {
    const derived = getShenlunWorkbenchFromStore(
      store,
      entry.questionKey,
      entry.methodVersion,
    );
    if (derived.status !== "ok" || !derived.state) {
      return {
        ...entry,
        status: "not-started",
        stageIndex: 0,
        stageLabel: SHENLUN_WORKBENCH_STAGE_LABELS.audit,
        completedStages: 0,
        stale: derived.status === "version-mismatch",
        updatedAt: null,
        completedAt: null,
        independent: false,
        hintLevels: { find: 0, group: 0 },
      };
    }
    const state = derived.state;
    // 完成 = 五个阶段都完成；review.submitted 或历史 completedAt 单独出现
    // 都不能把「2/5 阶段」的进度标成已完成。
    const completed = isShenlunWorkbenchComplete(state);
    const independence = summarizeShenlunWorkbenchIndependence(state);
    return {
      ...entry,
      status: completed ? "completed" : "in-progress",
      stageIndex: stageIndex(state),
      stageLabel: SHENLUN_WORKBENCH_STAGE_LABELS[state.stage],
      completedStages: SHENLUN_WORKBENCH_STAGES.filter((stage) =>
        isShenlunWorkbenchStageComplete(state, stage),
      ).length,
      stale: false,
      updatedAt: state.updatedAt,
      completedAt: state.completedAt,
      independent: independence.independent,
      hintLevels: {
        find: independence.findHintLevel,
        group: independence.groupHintLevel,
      },
    };
  });
}

export function buildShenlunWorkbenchHubSummary(
  directory: readonly ShenlunWorkbenchDirectoryEntry[],
): ShenlunWorkbenchHubSummary {
  const completed = directory.filter((entry) => entry.status === "completed");
  const inProgress = directory.filter((entry) => entry.status === "in-progress");
  const notStarted = directory.filter((entry) => entry.status === "not-started");
  const recent = inProgress
    .slice()
    .sort((left, right) => (right.updatedAt ?? 0) - (left.updatedAt ?? 0))[0];
  const fallback = notStarted[0];
  const nextEntry = recent ?? fallback ?? null;
  return {
    total: directory.length,
    completed: completed.length,
    inProgress: inProgress.length,
    notStarted: notStarted.length,
    independentCompleted: completed.filter((entry) => entry.independent).length,
    next: nextEntry
      ? {
          questionKey: nextEntry.questionKey,
          label: `${recent ? "继续" : "开始"} ${formatShenlunWorkbenchQuestionLabel(nextEntry)}`,
          href: shenlunWorkbenchHref(nextEntry.questionKey),
        }
      : null,
  };
}

/**
 * Hub 用的轻量进度：只查 model manifest 的 key/version，不构造完整目录卡片。
 * 口径与目录页一致：五个阶段全部完成才算 completed。
 */
export function summarizeShenlunWorkbenchProgress(
  models: readonly { questionKey: string; methodVersion: string }[],
  store: ShenlunWorkbenchStoreV1,
): ShenlunWorkbenchProgressSummary {
  let completed = 0;
  let inProgress = 0;
  for (const model of models) {
    const derived = getShenlunWorkbenchFromStore(
      store,
      model.questionKey,
      model.methodVersion,
    );
    if (derived.status !== "ok" || !derived.state) continue;
    const state = derived.state;
    if (
      SHENLUN_WORKBENCH_STAGES.every((stage) =>
        isShenlunWorkbenchStageComplete(state, stage),
      )
    ) {
      completed += 1;
    } else {
      inProgress += 1;
    }
  }
  return {
    total: models.length,
    completed,
    inProgress,
    touched: completed + inProgress,
  };
}
