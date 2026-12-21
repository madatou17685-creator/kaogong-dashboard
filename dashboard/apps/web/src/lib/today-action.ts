import { resolveKeypointTutorialLink } from "@kg/tutorial/keypoint-links";
import { formatDateTime, formatInt, formatPercent } from "./format.ts";

export interface TodayActionIncomplete {
  exerciseId: number;
  name: string;
  updatedTime: number;
}

export interface TodayActionKeypoint {
  keypointId?: number;
  module?: string;
  name: string;
  gap: number;
  n: number;
  rawAccuracy: number | null;
  path?: string;
}

export type TodayAction =
  | {
      kind: "keypoint";
      eyebrow: "今天先做";
      href: string;
      title: string;
      detail: string;
      cta: string;
      tutorialHref?: string;
      tutorialLabel?: string;
    }
  | {
      kind: "incomplete-session";
      eyebrow: "下一步";
      href: string;
      title: string;
      detail: string;
      cta: string;
    }
  | {
      kind: "due-reviews";
      eyebrow: "今日建议";
      href: string;
      title: string;
      detail: string;
      cta: string;
    }
  | {
      kind: "shenlun-diagnosis";
      eyebrow: "申论闭环";
      href: string;
      title: string;
      detail: string;
      cta: string;
    }
  | {
      kind: "shenlun-revision";
      eyebrow: "申论二稿";
      href: string;
      title: string;
      detail: string;
      cta: string;
    }
  | {
      kind: "shenlun-rhythm";
      eyebrow: "申论节奏";
      href: string;
      title: string;
      detail: string;
      cta: string;
    }
  | {
      kind: "suansuan-speed";
      eyebrow: "配速提醒";
      href: string;
      title: string;
      detail: string;
      cta: string;
    }
  | {
      kind: "error-backlog";
      eyebrow: "错题清零";
      href: string;
      title: string;
      detail: string;
      cta: string;
    };

export interface TodayActionInput {
  topRoi: readonly TodayActionKeypoint[];
  latestIncomplete: TodayActionIncomplete | null;
  /** 距考期天数（<=14 进入冲刺排序） */
  daysLeft?: number | null;
  /** 教程到期复习题数 */
  dueReviewCount?: number;
  /** 申论已作答但未自批诊断题数 */
  pendingShenlunDiagnosis?: number;
  /** 申论待红笔二稿精修题数（stage === needs-revision） */
  pendingShenlunRevision?: number;
  /** 距离上次申论作答或微训的天数 */
  daysSinceLastShenlun?: number | null;
  /** 活跃错题总数 */
  activeWrong?: number;
  /** 资料分析实测速度 / 预算速度 */
  dataAnalysisPaceRatio?: number | null;
  /** 当前考情预设不考查的教程 key（避免今日主推推非考区模块） */
  nonExamCourseKeys?: readonly string[];
}

function keypointHref(top: TodayActionKeypoint): string {
  if (top.module && typeof top.keypointId === "number") {
    return `/modules/${encodeURIComponent(top.module)}?kp=${top.keypointId}`;
  }
  return "/modules#keypoints";
}

function buildKeypointAction(top: TodayActionKeypoint): TodayAction {
  const tutorial = top.path ? resolveKeypointTutorialLink(top.path) : null;
  return {
    kind: "keypoint",
    eyebrow: "今天先做",
    href: keypointHref(top),
    title: `先补 ${top.name}`,
    detail: `缺口 ${(top.gap * 100).toFixed(1)}pt · n ${top.n} · 正确率 ${formatPercent(
      top.rawAccuracy,
      1,
    )}`,
    cta: "看考点",
    ...(tutorial
      ? { tutorialHref: tutorial.href, tutorialLabel: tutorial.label }
      : {}),
  };
}

function buildIncompleteAction(
  incomplete: TodayActionIncomplete,
): TodayAction {
  return {
    kind: "incomplete-session",
    eyebrow: "下一步",
    href: `/sessions/${incomplete.exerciseId}`,
    title: "查看未完成场次",
    detail: `${incomplete.name} · 最后更新 ${formatDateTime(incomplete.updatedTime)}`,
    cta: "查看场次",
  };
}

function filterExamRelevantTopRoi(
  topRoi: readonly TodayActionKeypoint[],
  nonExamCourseKeys?: readonly string[],
): readonly TodayActionKeypoint[] {
  if (!nonExamCourseKeys || nonExamCourseKeys.length === 0) return topRoi;
  const excluded = new Set(nonExamCourseKeys);
  return topRoi.filter((row) => {
    if (!row.path) return true;
    const link = resolveKeypointTutorialLink(row.path);
    return !link || !excluded.has(link.courseKey);
  });
}

/**
 * 生成多信号行动列表（最多 3 条），供总览今日建议卡片主推 + 备选入口。
 */
export function pickTodayActions(input: TodayActionInput): TodayAction[] {
  const actions: TodayAction[] = [];
  const eligibleTopRoi = filterExamRelevantTopRoi(
    input.topRoi,
    input.nonExamCourseKeys,
  );
  const sprintMode =
    input.daysLeft !== undefined &&
    input.daysLeft !== null &&
    input.daysLeft >= 0 &&
    input.daysLeft <= 14;
  const dueCount = input.dueReviewCount ?? 0;

  if (dueCount >= 8 || (sprintMode && dueCount > 0)) {
    actions.push({
      kind: "due-reviews",
      eyebrow: "今日建议",
      href: "/tutorials/practice?mode=due",
      title: `清零 ${formatInt(dueCount)} 道到期复习题`,
      detail: sprintMode
        ? `距考仅 ${input.daysLeft} 天：先盲测到期错题再学新内容，提分最稳。`
        : "教程间隔复习队列已有到期题，先盲测推进 3/7/14 天记忆梯级。",
      cta: "去复习",
    });
  }

  const top = eligibleTopRoi[0];
  if (top) {
    actions.push(buildKeypointAction(top));
  }

  if ((input.pendingShenlunDiagnosis ?? 0) > 0) {
    const n = input.pendingShenlunDiagnosis ?? 0;
    actions.push({
      kind: "shenlun-diagnosis",
      eyebrow: "申论闭环",
      href: "/shenlun/review?tab=pending",
      title: `完成 ${formatInt(n)} 题申论逐点诊断`,
      detail: "已提交作答但尚未对照采分点自批，补齐复盘才能沉淀错因。",
      cta: "去诊断",
    });
  } else if ((input.pendingShenlunRevision ?? 0) > 0) {
    const n = input.pendingShenlunRevision ?? 0;
    actions.push({
      kind: "shenlun-revision",
      eyebrow: "申论二稿",
      href: "/shenlun/review?tab=pending",
      title: `精修 ${formatInt(n)} 道申论红笔二稿`,
      detail: "一稿已标出漏点/错因，趁记忆清晰完成红笔重写才能真正把分落袋。",
      cta: "去改二稿",
    });
  } else if (
    input.daysSinceLastShenlun !== undefined &&
    input.daysSinceLastShenlun !== null &&
    input.daysSinceLastShenlun >= 5
  ) {
    actions.push({
      kind: "shenlun-rhythm",
      eyebrow: "申论节奏",
      href: "/shenlun/arsenal?mode=flashcard",
      title: `申论已 ${formatInt(input.daysSinceLastShenlun)} 天未动笔`,
      detail: "行测之外别让申论断档：先刷 10 分钟规范词压字默写或写 1 道真题找回手感。",
      cta: "去规范词默写",
    });
  }

  if (
    input.dataAnalysisPaceRatio !== undefined &&
    input.dataAnalysisPaceRatio !== null &&
    input.dataAnalysisPaceRatio > 1.15
  ) {
    actions.push({
      kind: "suansuan-speed",
      eyebrow: "配速提醒",
      href: "/suansuan",
      title: "资料分析偏慢，练一组高频速算",
      detail: `近 60 场耗时为考场预算的 ${input.dataAnalysisPaceRatio.toFixed(2)}×，用截位直除/增长率估算提速。`,
      cta: "去练速算",
    });
  }

  if (input.latestIncomplete) {
    actions.push(buildIncompleteAction(input.latestIncomplete));
  }

  if ((input.activeWrong ?? 0) >= 20 && actions.length < 3) {
    actions.push({
      kind: "error-backlog",
      eyebrow: "错题清零",
      href: "/errors",
      title: `清理活跃错题（${formatInt(input.activeWrong ?? 0)} 道）`,
      detail: "从 Top 聚类挑高频失分点定点突破，压降错题负债。",
      cta: "看错题聚类",
    });
  }

  return actions.slice(0, 3);
}

/**
 * 总览「今天先做」的主推荐选择函数（保持单条调用与旧基线兼容）。
 */
export function pickTodayAction(input: TodayActionInput): TodayAction | null {
  const eligibleTopRoi = filterExamRelevantTopRoi(
    input.topRoi,
    input.nonExamCourseKeys,
  );
  const sprintMode =
    input.daysLeft !== undefined &&
    input.daysLeft !== null &&
    input.daysLeft >= 0 &&
    input.daysLeft <= 14;
  const dueCount = input.dueReviewCount ?? 0;

  if (sprintMode && dueCount >= 5) {
    return pickTodayActions(input)[0] ?? null;
  }

  const top = eligibleTopRoi[0];
  if (top) {
    return buildKeypointAction(top);
  }

  if (
    dueCount > 0 ||
    (input.pendingShenlunDiagnosis ?? 0) > 0 ||
    (input.pendingShenlunRevision ?? 0) > 0 ||
    (input.daysSinceLastShenlun !== undefined &&
      input.daysSinceLastShenlun !== null &&
      input.daysSinceLastShenlun >= 5)
  ) {
    return pickTodayActions(input)[0] ?? null;
  }

  const incomplete = input.latestIncomplete;
  if (incomplete) {
    return buildIncompleteAction(incomplete);
  }

  return null;
}
