/**
 * 申论学习中心 · 页面投影（M19.6）
 *
 * 纯函数：把 catalog / 教程进度 / 申论统计 / 两个新存储投影成 hub 需要的结构。
 * 组件只渲染这里的结果，不在 JSX 里重算分母或状态。
 */
import {
  shenlunErrorCodeLabel,
  type ShenlunPlanWeekDef,
} from "@kg/tutorial/shenlun-fangfa/checklists";
import type {
  ShenlunErrorCause,
  ShenlunTrainingStage,
} from "./shenlun-learning.ts";
import type { ShenlunHubSummary } from "./shenlun-hub-next-action.ts";
import {
  countShenlunHubPlanCompleted,
  getShenlunHubErrorSeverity,
  shenlunHubPlanKey,
  type ShenlunHubErrorsV1,
  type ShenlunHubErrorSeverity,
  type ShenlunHubPlanV1,
} from "./shenlun-hub-storage.ts";
import type {
  ShenlunCatalogQuestionMeta,
  TutorialLearningTutorial,
  TutorialProgress,
} from "./tutorial-learning.ts";
import type { ShenlunGuidedCatalogView } from "./shenlun-guided-learning.ts";
import type { ShenlunMethodProgress } from "./shenlun-method-progress.ts";

// ---------------------------------------------------------------------------
// 方法论 17 节
// ---------------------------------------------------------------------------

export interface HubMethodPageView {
  pageId: string;
  title: string;
  pageNumber: number;
  read: boolean;
}

export interface HubMethodSectionView {
  title: string;
  pages: HubMethodPageView[];
  readCount: number;
}

export function buildHubMethodSections(
  tutorial: TutorialLearningTutorial | null,
  progress: TutorialProgress | null,
): HubMethodSectionView[] {
  if (!tutorial?.available) return [];

  const sections: HubMethodSectionView[] = [];
  const byTitle = new Map<string, HubMethodSectionView>();
  for (const page of tutorial.pages) {
    const title = page.chapterTitle ?? "方法论";
    let section = byTitle.get(title);
    if (!section) {
      section = { title, pages: [], readCount: 0 };
      byTitle.set(title, section);
      sections.push(section);
    }
    const read = progress?.pages[page.pageId]?.readAt !== undefined;
    section.pages.push({
      pageId: page.pageId,
      title: page.title,
      pageNumber: page.pageNumber,
      read,
    });
    if (read) section.readCount += 1;
  }
  return sections;
}

// ---------------------------------------------------------------------------
// 方法论摘要（M24.5：Hub 只显示 4 章 + 三轴，不渲染 17 个链接）
// ---------------------------------------------------------------------------

export interface HubMethodChapterSummary {
  title: string;
  readCount: number;
  total: number;
  selfTestCount: number;
  guidedAvailable: number;
  guidedCompleted: number;
  guidedInProgress: number;
}

export interface HubMethodSummaryView {
  chapters: HubMethodChapterSummary[];
  read: { done: number; total: number };
  selfTest: { answered: number; total: number };
  guided: { completed: number; total: number; available: number };
  continuePage: { pageId: string; title: string; pageNumber: number } | null;
  nextUnread: { pageId: string; title: string; pageNumber: number } | null;
}

function isGuidedPageAvailable(
  flag: string | undefined,
): flag is "available" | "in-progress" | "completed" {
  return (
    flag === "available" || flag === "in-progress" || flag === "completed"
  );
}

export function buildHubMethodSummary({
  tutorial,
  progress,
  method,
  guided,
}: {
  tutorial: TutorialLearningTutorial | null;
  progress: TutorialProgress | null;
  method: ShenlunMethodProgress | null;
  guided: ShenlunGuidedCatalogView | null;
}): HubMethodSummaryView | null {
  if (!tutorial?.available || !method) return null;

  const sections = buildHubMethodSections(tutorial, progress);
  const selfTestByPage = new Map(
    tutorial.pages.map((page) => [
      page.pageId,
      page.blocks.filter((block) => block.type === "example-reveal").length,
    ]),
  );

  const chapters = sections.map((section) => {
    let selfTestCount = 0;
    let guidedAvailable = 0;
    let guidedCompleted = 0;
    let guidedInProgress = 0;
    for (const page of section.pages) {
      selfTestCount += selfTestByPage.get(page.pageId) ?? 0;
      const flag = guided?.byPageId[page.pageId];
      if (!isGuidedPageAvailable(flag)) continue;
      guidedAvailable += 1;
      if (flag === "completed") guidedCompleted += 1;
      if (flag === "in-progress") guidedInProgress += 1;
    }
    return {
      title: section.title,
      readCount: section.readCount,
      total: section.pages.length,
      selfTestCount,
      guidedAvailable,
      guidedCompleted,
      guidedInProgress,
    };
  });

  const guidedAvailable = guided
    ? Object.values(guided.byPageId).filter(isGuidedPageAvailable).length
    : 0;

  return {
    chapters,
    read: method.read,
    selfTest: {
      answered: method.selfTest.answered,
      total: method.selfTest.total,
    },
    guided: {
      completed: method.guided.completed,
      total: method.guided.total,
      available: guidedAvailable,
    },
    continuePage: method.continuePage,
    nextUnread: method.nextUnread,
  };
}

// ---------------------------------------------------------------------------
// 真题 21 页
// ---------------------------------------------------------------------------

export type HubPaperPageKind =
  | "overview"
  | "material"
  | "method"
  | "practice"
  | "review-guide"
  | "review"
  | "other";

function classifyPaperPage(pageId: string): {
  kind: HubPaperPageKind;
  ordinal: number | null;
} {
  if (pageId === "c0-p0") return { kind: "overview", ordinal: null };
  if (pageId === "c3-p0") return { kind: "review", ordinal: null };
  const material = /^c1-p(\d+)$/u.exec(pageId);
  if (material) return { kind: "material", ordinal: Number(material[1]) };
  const method = /^m2-p(\d+)$/u.exec(pageId);
  if (method) return { kind: "method", ordinal: Number(method[1]) };
  const practice = /^c2-p(\d+)$/u.exec(pageId);
  if (practice) return { kind: "practice", ordinal: Number(practice[1]) };
  const reviewGuide = /^r2-p(\d+)$/u.exec(pageId);
  if (reviewGuide) {
    return { kind: "review-guide", ordinal: Number(reviewGuide[1]) };
  }
  return { kind: "other", ordinal: null };
}

export interface HubPaperPageView {
  pageId: string;
  title: string;
  pageNumber: number;
  kind: HubPaperPageKind;
  ordinal: number | null;
  read: boolean;
  questionId: string | null;
  stage: ShenlunTrainingStage | null;
  unreviewedCount: number;
  weakCount: number;
}

export interface HubPaperQuestionView {
  ordinal: number;
  questionId: string | null;
  title: string;
  method: HubPaperPageView | null;
  practice: HubPaperPageView | null;
  reviewGuide: HubPaperPageView | null;
}

export interface HubPaperSectionView {
  title: string;
  pages: HubPaperPageView[];
  questions: HubPaperQuestionView[];
}

export interface HubPaperView {
  sections: HubPaperSectionView[];
  pages: HubPaperPageView[];
  questionCount: number;
  supportPageCount: number;
  totalPages: number;
}

export function buildHubPaperView(
  tutorial: TutorialLearningTutorial | null,
  summary: ShenlunHubSummary,
  progress: TutorialProgress | null,
): HubPaperView {
  if (!tutorial?.available) {
    return {
      sections: [],
      pages: [],
      questionCount: 0,
      supportPageCount: 0,
      totalPages: 0,
    };
  }

  const questionMeta = tutorial.shenlunCounts?.questions ?? [];
  const stateByQuestionId = new Map(
    (summary.shenlunStats?.questionStates ?? []).map((state) => [
      state.questionId,
      state,
    ]),
  );
  const pages: HubPaperPageView[] = tutorial.pages.map((page) => {
    const classified = classifyPaperPage(page.pageId);
    const meta =
      classified.ordinal === null
        ? null
        : (questionMeta.find(
            (question) => question.ordinal === classified.ordinal,
          ) ?? null);
    const state = meta ? stateByQuestionId.get(meta.questionId) : undefined;
    const practice = classified.kind === "practice";
    return {
      pageId: page.pageId,
      title: page.title,
      pageNumber: page.pageNumber,
      kind: classified.kind,
      ordinal: classified.ordinal,
      read: progress?.pages[page.pageId]?.readAt !== undefined,
      questionId: meta?.questionId ?? null,
      stage: practice ? (state?.stage ?? null) : null,
      unreviewedCount: practice ? (state?.unreviewedPointIds.length ?? 0) : 0,
      weakCount: practice ? (state?.weakPointIds.length ?? 0) : 0,
    };
  });

  const pageById = new Map(pages.map((page) => [page.pageId, page]));
  const sections: HubPaperSectionView[] = [];
  const byTitle = new Map<string, HubPaperSectionView>();
  for (const page of tutorial.pages) {
    const title = page.chapterTitle ?? "真题卷";
    let section = byTitle.get(title);
    if (!section) {
      section = { title, pages: [], questions: [] };
      byTitle.set(title, section);
      sections.push(section);
    }
    const view = pageById.get(page.pageId);
    if (view) section.pages.push(view);
  }

  for (const section of sections) {
    const practices = section.pages.filter((page) => page.kind === "practice");
    for (const practice of practices) {
      if (practice.ordinal === null) continue;
      const method = section.pages.find(
        (page) => page.kind === "method" && page.ordinal === practice.ordinal,
      );
      const reviewGuide = section.pages.find(
        (page) =>
          page.kind === "review-guide" && page.ordinal === practice.ordinal,
      );
      section.questions.push({
        ordinal: practice.ordinal,
        questionId: practice.questionId,
        title: practice.title,
        method: method ?? null,
        practice,
        reviewGuide: reviewGuide ?? null,
      });
    }
  }

  const questionCount = pages.filter((page) => page.kind === "practice").length;
  const supportPageCount = pages.filter(
    (page) => page.kind === "method" || page.kind === "review-guide",
  ).length;

  return {
    sections,
    pages,
    questionCount,
    supportPageCount,
    totalPages: pages.length,
  };
}

// ---------------------------------------------------------------------------
// 错题本
// ---------------------------------------------------------------------------

export interface HubErrorRowView {
  key: string;
  questionId: string;
  questionLabel: string;
  errorCode: string;
  errorLabel: string;
  severity: ShenlunHubErrorSeverity;
  severityLabel: string;
  occurrences: number;
  cause: ShenlunErrorCause | null;
  note: string;
  firstAt: number;
  lastAt: number;
}

export interface HubErrorCodeGroupView {
  errorCode: string;
  errorLabel: string;
  entryCount: number;
  questionCount: number;
  totalOccurrences: number;
}

export interface HubErrorView {
  rows: HubErrorRowView[];
  groups: HubErrorCodeGroupView[];
  entryCount: number;
  codeCount: number;
  recurringCount: number;
  stubbornCount: number;
}

function questionLabelFromKey(
  key: string,
  questions: readonly ShenlunCatalogQuestionMeta[],
): { questionId: string; label: string } {
  const parts = key.split("/");
  const questionId = parts.length >= 2 ? (parts[1] ?? "") : "";
  const meta = questions.find((question) => question.questionId === questionId);
  return {
    questionId,
    label: meta ? `第 ${meta.ordinal} 题` : questionId || "未知题目",
  };
}

export function buildHubErrorView(
  errors: ShenlunHubErrorsV1,
  questions: readonly ShenlunCatalogQuestionMeta[],
  limit = 10,
): HubErrorView {
  const rows: HubErrorRowView[] = Object.entries(errors.entries).map(
    ([key, entry]) => {
      const question = questionLabelFromKey(key, questions);
      const severity = getShenlunHubErrorSeverity(entry.occurrences);
      return {
        key,
        questionId: question.questionId,
        questionLabel: question.label,
        errorCode: entry.errorCode,
        errorLabel: shenlunErrorCodeLabel(entry.errorCode) ?? entry.errorCode,
        severity,
        severityLabel:
          severity === "initial"
            ? "初现"
            : severity === "recurring"
              ? "复发"
              : "顽固",
        occurrences: entry.occurrences,
        cause: entry.cause,
        note: entry.note,
        firstAt: entry.firstAt,
        lastAt: entry.lastAt,
      };
    },
  );

  rows.sort(
    (a, b) =>
      b.lastAt - a.lastAt ||
      a.questionId.localeCompare(b.questionId) ||
      a.errorCode.localeCompare(b.errorCode),
  );

  const groupMap = new Map<string, HubErrorCodeGroupView & { questions: Set<string> }>();
  for (const row of rows) {
    let group = groupMap.get(row.errorCode);
    if (!group) {
      group = {
        errorCode: row.errorCode,
        errorLabel: row.errorLabel,
        entryCount: 0,
        questionCount: 0,
        totalOccurrences: 0,
        questions: new Set<string>(),
      };
      groupMap.set(row.errorCode, group);
    }
    group.entryCount += 1;
    group.totalOccurrences += row.occurrences;
    group.questions.add(row.questionId);
    group.questionCount = group.questions.size;
  }

  const groups = [...groupMap.values()]
    .map(({ questions: _questions, ...group }) => group)
    .sort(
      (a, b) =>
        b.totalOccurrences - a.totalOccurrences ||
        a.errorCode.localeCompare(b.errorCode),
    );

  return {
    rows: rows.slice(0, Math.max(0, limit)),
    groups,
    entryCount: rows.length,
    codeCount: groups.length,
    recurringCount: rows.filter((row) => row.severity === "recurring").length,
    stubbornCount: rows.filter((row) => row.severity === "stubborn").length,
  };
}

// ---------------------------------------------------------------------------
// 4 周计划
// ---------------------------------------------------------------------------

export interface HubPlanItemView {
  itemId: string;
  label: string;
  targetPageId?: string;
  href?: string;
  completed: boolean;
  completedAt: number | null;
}

export interface HubPlanWeekView {
  week: number;
  title: string;
  note: string;
  items: HubPlanItemView[];
  completed: number;
  total: number;
}

export interface HubPlanView {
  weeks: HubPlanWeekView[];
  completed: number;
  total: number;
}

export function buildHubPlanView(
  weeks: readonly ShenlunPlanWeekDef[],
  plan: ShenlunHubPlanV1,
): HubPlanView {
  const viewWeeks = weeks.map((week) => {
    const items = week.items.map((item) => {
      const key = shenlunHubPlanKey(week.week, item.itemId);
      const entry = plan.completed[key];
      return {
        itemId: item.itemId,
        label: item.label,
        ...(item.targetPageId ? { targetPageId: item.targetPageId } : {}),
        ...(item.href ? { href: item.href } : {}),
        completed: entry !== undefined,
        completedAt: entry?.completedAt ?? null,
      };
    });
    return {
      week: week.week,
      title: week.title,
      note: week.note,
      items,
      completed: countShenlunHubPlanCompleted(plan, week.week),
      total: items.length,
    };
  });

  return {
    weeks: viewWeeks,
    completed: countShenlunHubPlanCompleted(plan),
    total: weeks.reduce((sum, week) => sum + week.items.length, 0),
  };
}
