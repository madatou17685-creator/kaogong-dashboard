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
import type { ShenlunBankManifest, ShenlunBankManifestQuestion } from "@kg/tutorial";
import type { ShenlunBankStats } from "./shenlun-bank-stats.ts";

export interface ShenlunBankMethodProgress {
  available: boolean;
  totalPages: number;
  readPages: number;
  basePath: string;
  defaultPageId: string | null;
  lastPageId: string | null;
  lastPageNumber: number | null;
}

export type ShenlunBankNextActionKind =
  | "method-start"
  | "method-continue"
  | "shenlun-draft"
  | "shenlun-review"
  | "shenlun-revise"
  | "shenlun-rework"
  | "shenlun-start"
  | "start-paper"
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
}

const ORDINALS = ["一", "二", "三", "四", "五", "六"];

function ordinalLabel(ordinal: number): string {
  return ORDINALS[ordinal - 1] ?? String(ordinal);
}

function questionHref(question: ShenlunBankManifestQuestion): string {
  const questionId = question.questionKey.split("/")[1] ?? "";
  return `/shenlun/q/${question.paperId}/${questionId}`;
}

function questionDetail(question: ShenlunBankManifestQuestion): string {
  return `${question.year} 江苏 A · 第${ordinalLabel(question.ordinal)}题 · ${question.questionType}`;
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
      detail: `${paper.year} 江苏 A · 已做 ${stats.byPaper[paper.paperId]?.answered ?? 0}/${paper.questionKeys.length} 题`,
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
