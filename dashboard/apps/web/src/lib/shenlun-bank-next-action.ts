/**
 * 申论题库「下一步」纯函数（M22.4）
 *
 * 优先级（用户 2026-11-05 拍板）：
 *   方法未读完 → 有草稿 → 有未自评 → 有待改进 →
 *   有未做专项 → 有未做整卷 → 全部完成闭卷重做。
 *
 * 只读 manifest / bankStats / method progress，不读 localStorage、不写文件；
 * 组件只渲染返回的 label/detail/href，不另写分支。
 */
import { SHENLUN_BANK_PROVINCE_META } from "@kg/tutorial/shenlun-bank-meta";
import type {
  ShenlunBankManifest,
  ShenlunBankManifestQuestion,
  ShenlunBankProvince,
} from "@kg/tutorial/shenlun-bank";
import type { ShenlunBankStats } from "./shenlun-bank-stats.ts";

export interface ShenlunBankMethodProgress {
  available: boolean;
  totalPages: number;
  readPages: number;
  basePath: string;
  defaultPageId: string | null;
  lastPageId: string | null;
  lastPageNumber: number | null;
  /** 可选：M24.7 起用于自测/带做分支；旧调用不传时保持旧行为。 */
  selfTest?: {
    answered: number;
    total: number;
    pageId: string | null;
    pageNumber?: number | null;
  };
  guided?: {
    completed: number;
    total: number;
    inProgress: number;
    nextPageId: string | null;
  };
}

export interface ShenlunBankPaperProgress {
  activePaperId: string | null;
  activeQuestionId: string | null;
  activeCovered: number;
  activeTotal: number;
}

export type ShenlunBankNextActionKind =
  | "method-start"
  | "method-continue"
  | "method-guided"
  | "method-selftest"
  | "shenlun-draft"
  | "shenlun-review"
  | "shenlun-revise"
  | "shenlun-rework"
  | "shenlun-start"
  | "start-paper"
  | "paper-start"
  | "paper-continue"
  | "coverage-start"
  | "shenlun-retest"
  | "empty";

export interface ShenlunBankNextAction {
  kind: ShenlunBankNextActionKind;
  label: string;
  detail: string;
  href: string | null;
}

export interface ShenlunBankNextActionInput {
  manifest: ShenlunBankManifest;
  stats: ShenlunBankStats;
  method: ShenlunBankMethodProgress;
  /** 可选：传了才启用 M24.7 新优先级；不传保持旧 9 分支。 */
  paper?: ShenlunBankPaperProgress;
  /** 目标卷；下一套整卷优先它（若尚未完成）。 */
  targetPaperId?: string | null;
}

const ORDINALS = ["一", "二", "三", "四", "五", "六"];

function ordinalLabel(ordinal: number): string {
  return ORDINALS[ordinal - 1] ?? String(ordinal);
}

function provinceLabel(province: ShenlunBankProvince): string {
  return SHENLUN_BANK_PROVINCE_META[province].label;
}

function questionHref(question: ShenlunBankManifestQuestion): string {
  const questionId = question.questionKey.split("/")[1] ?? "";
  return `/shenlun/q/${question.paperId}/${questionId}`;
}

function questionDetail(question: ShenlunBankManifestQuestion): string {
  return `${question.year} ${provinceLabel(question.province)} · 第${ordinalLabel(question.ordinal)}题 · ${question.questionType}`;
}

function findQuestion(
  manifest: ShenlunBankManifest,
  stats: ShenlunBankStats,
  predicate: (state: ShenlunBankStats["questionStates"][string] | undefined) => boolean,
): ShenlunBankManifestQuestion | undefined {
  return manifest.questions.find((question) =>
    predicate(stats.questionStates[question.questionKey]),
  );
}

export function buildShenlunBankNextAction(
  input: ShenlunBankNextActionInput,
): ShenlunBankNextAction {
  if (!input.paper) return buildLegacyNextAction(input);
  return buildPaperAwareNextAction(input);
}

function buildLegacyNextAction(
  input: ShenlunBankNextActionInput,
): ShenlunBankNextAction {
  const { manifest, stats, method } = input;

  // 1. 方法未读完
  if (method.available && method.readPages < method.totalPages) {
    const started = method.readPages > 0;
    const pageId = started
      ? (method.lastPageId ?? method.defaultPageId)
      : method.defaultPageId;
    return {
      kind: started ? "method-continue" : "method-start",
      label: started ? "继续读方法" : "开始读方法",
      detail: started
        ? `已读 ${method.readPages}/${method.totalPages} 节；先读完方法，再进题库`
        : `方法共 ${method.totalPages} 节，从第 1 节开始`,
      href: pageId ? `${method.basePath}/${pageId}` : null,
    };
  }

  // 2. 有草稿
  const drafting = findQuestion(
    manifest,
    stats,
    (state) => state?.stage === "drafting",
  );
  if (drafting) {
    return {
      kind: "shenlun-draft",
      label: "继续草稿",
      detail: `${questionDetail(drafting)} · 有未提交草稿`,
      href: questionHref(drafting),
    };
  }

  // 3. 有未自评
  const reviewing = findQuestion(
    manifest,
    stats,
    (state) => state?.stage === "reviewing",
  );
  if (reviewing) {
    return {
      kind: "shenlun-review",
      label: "完成自评",
      detail: `${questionDetail(reviewing)} · 还有未评条目`,
      href: questionHref(reviewing),
    };
  }

  // 4. 有待改进
  const revise = findQuestion(
    manifest,
    stats,
    (state) => state?.stage === "ready-to-revise",
  );
  if (revise) {
    return {
      kind: "shenlun-revise",
      label: "改写薄弱点",
      detail: `${questionDetail(revise)} · 上一稿有 partial / missed`,
      href: questionHref(revise),
    };
  }

  // 5. 有未做专项
  const fresh = findQuestion(
    manifest,
    stats,
    (state) => state === undefined || state.stage === "not-started",
  );
  if (fresh) {
    return {
      kind: "shenlun-start",
      label: "开始下一题",
      detail: `${questionDetail(fresh)} · 还没做过`,
      href: questionHref(fresh),
    };
  }

  // 6. 有未做整卷（完整卷里还有未做题；通常在前面已被专项分支吸收）
  const paper = manifest.papers.find((item) => {
    if (!item.complete) return false;
    const paperStats = stats.byPaper[item.paperId];
    return paperStats !== undefined && paperStats.answered < paperStats.total;
  });
  if (paper) {
    return {
      kind: "start-paper",
      label: "开始下一卷",
      detail: `${paper.year} ${provinceLabel(paper.province)} · 已做 ${stats.byPaper[paper.paperId]?.answered ?? 0}/${paper.questionKeys.length} 题`,
      href: `/shenlun/papers/${paper.paperId}`,
    };
  }

  // 6.5 内容更新后需重做
  const stale = findQuestion(
    manifest,
    stats,
    (state) => state?.stage === "stale",
  );
  if (stale) {
    return {
      kind: "shenlun-rework",
      label: "重做内容已更新的题",
      detail: `${questionDetail(stale)} · 题目内容更新过，旧作答仍保留`,
      href: questionHref(stale),
    };
  }

  // 7. 全部完成闭卷重做
  const reviewed = findQuestion(
    manifest,
    stats,
    (state) => state?.stage === "reviewed",
  );
  if (reviewed) {
    return {
      kind: "shenlun-retest",
      label: "闭卷重做",
      detail: `${questionDetail(reviewed)} · 当前版本已复盘`,
      href: questionHref(reviewed),
    };
  }

  return {
    kind: "empty",
    label: "暂无动作",
    detail: "题库里没有可推荐的动作",
    href: null,
  };
}

/**
 * M24.7 新优先级（只有传入 paper 时启用）：
 *   active paper > 草稿 > 未自评 > 待改进 > 方法未读 > 带做进行中 >
 *   没有完成过整卷 → 第一套整卷 > 自测未答完 → 自测 >
 *   完成过整卷但完整卷未全做 → 下一套整卷 > 题型覆盖未完成 → 题库 > 闭卷重做。
 */
function buildPaperAwareNextAction(
  input: ShenlunBankNextActionInput,
): ShenlunBankNextAction {
  const { manifest, stats, method, paper, targetPaperId } = input;
  if (!paper) return buildLegacyNextAction(input);

  const completePapers = manifest.papers.filter((item) => item.complete);
  const completedPaperIds = stats.paperSessions.completedPaperIds;
  const completedSet = new Set(completedPaperIds);
  const completedCount = stats.paperSessions.completedCount;

  if (paper.activePaperId) {
    const active = completePapers.find(
      (item) => item.paperId === paper.activePaperId,
    );
    if (active) {
      return {
        kind: "paper-continue",
        label: "继续整卷",
        detail: `${active.year} ${provinceLabel(active.province)} · 本次会话 ${paper.activeCovered}/${paper.activeTotal} 题`,
        href: `/shenlun/papers/${active.paperId}`,
      };
    }
  }

  const drafting = findQuestion(
    manifest,
    stats,
    (state) => state?.stage === "drafting",
  );
  if (drafting) {
    return {
      kind: "shenlun-draft",
      label: "继续草稿",
      detail: `${questionDetail(drafting)} · 有未提交草稿`,
      href: questionHref(drafting),
    };
  }

  const reviewing = findQuestion(
    manifest,
    stats,
    (state) => state?.stage === "reviewing",
  );
  if (reviewing) {
    return {
      kind: "shenlun-review",
      label: "完成自评",
      detail: `${questionDetail(reviewing)} · 还有未评条目`,
      href: questionHref(reviewing),
    };
  }

  const revise = findQuestion(
    manifest,
    stats,
    (state) => state?.stage === "ready-to-revise",
  );
  if (revise) {
    return {
      kind: "shenlun-revise",
      label: "改写薄弱点",
      detail: `${questionDetail(revise)} · 上一稿有 partial / missed`,
      href: questionHref(revise),
    };
  }

  if (method.available && method.readPages < method.totalPages) {
    const started = method.readPages > 0;
    const pageId = started
      ? (method.lastPageId ?? method.defaultPageId)
      : method.defaultPageId;
    return {
      kind: started ? "method-continue" : "method-start",
      label: started ? "继续读方法" : "开始读方法",
      detail: started
        ? `已读 ${method.readPages}/${method.totalPages} 节；先读完方法，再进题库`
        : `方法共 ${method.totalPages} 节，从第 1 节开始`,
      href: pageId ? `${method.basePath}/${pageId}` : null,
    };
  }

  if (method.guided && method.guided.inProgress > 0) {
    return {
      kind: "method-guided",
      label: "继续带做",
      detail: `带做进行中 ${method.guided.completed}/${method.guided.total} 节；先完成本节步骤`,
      href: method.guided.nextPageId
        ? `${method.basePath}/${method.guided.nextPageId}`
        : method.basePath,
    };
  }

  if (completePapers.length > 0 && completedCount === 0) {
    const first = completePapers[0];
    if (first) {
      return {
        kind: "paper-start",
        label: "开始第 1 套整卷",
        detail: `${first.year} ${provinceLabel(first.province)} · ${first.questionKeys.length} 题完整卷；从整卷概览开始`,
        href: `/shenlun/papers/${first.paperId}`,
      };
    }
  }

  if (
    method.selfTest &&
    method.selfTest.answered < method.selfTest.total
  ) {
    return {
      kind: "method-selftest",
      label: "做方法自测",
      detail: `已答 ${method.selfTest.answered}/${method.selfTest.total} 道${
        method.selfTest.pageNumber
          ? `；先做第 ${method.selfTest.pageNumber} 节自测`
          : ""
      }`,
      href: method.selfTest.pageId
        ? `${method.basePath}/${method.selfTest.pageId}`
        : method.basePath,
    };
  }

  if (completedCount > 0 && completedCount < completePapers.length) {
    const targetPaper =
      typeof targetPaperId === "string"
        ? completePapers.find(
            (item) =>
              item.paperId === targetPaperId &&
              !completedSet.has(item.paperId),
          )
        : null;
    const nextPaper =
      targetPaper ??
      completePapers.find((item) => !completedSet.has(item.paperId));
    if (nextPaper) {
      return {
        kind: "paper-start",
        label: "开始下一套整卷",
        detail: `已完成 ${completedCount}/${completePapers.length} 套；下一套 ${nextPaper.year} ${provinceLabel(nextPaper.province)}`,
        href: `/shenlun/papers/${nextPaper.paperId}`,
      };
    }
  }

  if (stats.answered < stats.total) {
    return {
      kind: "coverage-start",
      label: "去题库补题型覆盖",
      detail: `${stats.answered}/${stats.total} 题有当前版本作答；按题型逐题补齐`,
      href: "/shenlun/bank",
    };
  }

  const reviewed = findQuestion(
    manifest,
    stats,
    (state) => state?.stage === "reviewed",
  );
  if (reviewed) {
    return {
      kind: "shenlun-retest",
      label: "闭卷重做",
      detail: `${questionDetail(reviewed)} · 当前版本已复盘`,
      href: questionHref(reviewed),
    };
  }

  return {
    kind: "empty",
    label: "暂无动作",
    detail: "题库里没有可推荐的动作",
    href: null,
  };
}

export type ShenlunBankPhase = "method" | "bank" | "paper" | "review";

/** Hub 阶段条直接从 next-action kind 派生，避免另写一套 if。 */
export function resolveShenlunBankPhase(
  kind: ShenlunBankNextActionKind,
): ShenlunBankPhase {
  if (
    kind === "method-start" ||
    kind === "method-continue" ||
    kind === "method-guided" ||
    kind === "method-selftest"
  ) {
    return "method";
  }
  if (
    kind === "paper-start" ||
    kind === "paper-continue" ||
    kind === "start-paper"
  ) {
    return "paper";
  }
  if (
    kind === "shenlun-review" ||
    kind === "shenlun-revise" ||
    kind === "shenlun-rework" ||
    kind === "shenlun-retest"
  ) {
    return "review";
  }
  return "bank";
}
