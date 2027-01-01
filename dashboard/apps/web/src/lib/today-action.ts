import { resolveKeypointTutorialLink } from "@kg/tutorial/keypoint-links";
import { filterExamRelevantKeypoints } from "./exam-course-filter.ts";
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
      kind: "qbank-mock";
      eyebrow: "续做模考";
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
      kind: "shenlun-arsenal";
      eyebrow: "规范词默写";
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
      kind: "suansuan-warmup";
      eyebrow: "速算热身";
      href: string;
      title: string;
      detail: string;
      cta: string;
    }
  | {
      kind: "tutorial-start";
      eyebrow: "课程推进";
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
  /** 独立题库已交卷到期复习题数（已排除 in_progress 模考） */
  qbankDueReviewCount?: number;
  /** 进行中的独立题库模考 bankKey */
  activeQbankMockBankKey?: string | null;
  /** 进行中的独立题库模考套号 */
  activeQbankMockSetNo?: number | null;
  /** 申论已作答但未自批诊断题数 */
  pendingShenlunDiagnosis?: number;
  /** 申论待红笔二稿精修题数（stage === needs-revision） */
  pendingShenlunRevision?: number;
  /** 申论高 ROI 规范词/素材 SRS 到期卡数 */
  shenlunArsenalSrsDue?: number;
  /** 申论规范词已背/已掌握卡数（0 表示零背卡新用户，避免直接抛「98 张到期」制造焦虑） */
  shenlunArsenalReviewedCount?: number;
  /** 距离上次申论作答或微训的天数 */
  daysSinceLastShenlun?: number | null;
  /** 速算近 7 天训练轮次 */
  suansuanLast7dRuns?: number;
  /** 速算待重练错题数 */
  suansuanWrongCount?: number;
  /** 最近一次学习的教程课程 key */
  lastTutorialCourseKey?: string | null;
  /** 最近一次学习的教程课节 ID */
  lastTutorialLessonId?: string | null;
  /** 活跃错题总数 */
  activeWrong?: number;
  /** 资料分析实测速度 / 预算速度 */
  dataAnalysisPaceRatio?: number | null;
  /** 当前考情预设不考查的教程 key（避免今日主推推非考区模块） */
  nonExamCourseKeys?: readonly string[];
}

export interface TodayStudyFlowStep {
  stepNo: number;
  id: string;
  tag: string;
  title: string;
  detail: string;
  href: string;
  cta: string;
  durationHint: string;
  priority: "urgent" | "core" | "warmup";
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

function buildQbankMockAction(bankKey: string, setNo: number): TodayAction {
  const setPad = String(setNo).padStart(2, "0");
  const bankLabel =
    bankKey === "tuxing-700"
      ? "图形推理 700 题"
      : bankKey === "ziliaofenxi-600"
        ? "资料分析 600 题"
        : bankKey;
  return {
    kind: "qbank-mock",
    eyebrow: "续做模考",
    href: `/qbank/${encodeURIComponent(bankKey)}/set/${setNo}?mode=mock`,
    title: `续做${bankLabel}第 ${setPad} 套模考`,
    detail: "本套模考尚在进行中，交卷后自动结算配速、对标参考分并排入错题复习。",
    cta: "继续模考",
  };
}

/**
 * 生成多信号行动列表（最多 3 条），供总览今日建议卡片主推 + 备选入口。
 */
export function pickTodayActions(input: TodayActionInput): TodayAction[] {
  const actions: TodayAction[] = [];
  const eligibleTopRoi = filterExamRelevantKeypoints(
    input.topRoi,
    input.nonExamCourseKeys,
  );
  const sprintMode =
    input.daysLeft !== undefined &&
    input.daysLeft !== null &&
    input.daysLeft >= 0 &&
    input.daysLeft <= 14;
  const tutorialDue = input.dueReviewCount ?? 0;
  const qbankDue = input.qbankDueReviewCount ?? 0;
  const totalDue = tutorialDue + qbankDue;

  if (
    input.activeQbankMockBankKey &&
    typeof input.activeQbankMockSetNo === "number" &&
    input.activeQbankMockSetNo > 0
  ) {
    actions.push(
      buildQbankMockAction(
        input.activeQbankMockBankKey,
        input.activeQbankMockSetNo,
      ),
    );
  }

  if (totalDue >= 8 || (sprintMode && totalDue > 0)) {
    const breakdown =
      tutorialDue > 0 && qbankDue > 0
        ? `（教程 ${formatInt(tutorialDue)} + 题库 ${formatInt(qbankDue)}）`
        : qbankDue > 0
          ? "（含独立题库已交卷错题）"
          : "";
    actions.push({
      kind: "due-reviews",
      eyebrow: "今日建议",
      href: "/tutorials/practice?mode=due",
      title: `清零 ${formatInt(totalDue)} 道到期复习题`,
      detail: sprintMode
        ? `距考仅 ${input.daysLeft} 天${breakdown}：先盲测到期错题再学新内容，提分最稳。`
        : `行测统一复习队列已有到期题${breakdown}，先盲测巩固再开新题。`,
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
  } else if ((input.shenlunArsenalSrsDue ?? 0) >= 5) {
    const due = input.shenlunArsenalSrsDue ?? 0;
    const isColdArsenal =
      (input.shenlunArsenalReviewedCount ?? 0) === 0 && due >= 20;
    actions.push({
      kind: "shenlun-arsenal",
      eyebrow: "规范词默写",
      href: "/shenlun/arsenal?mode=flashcard",
      title: isColdArsenal
        ? "入门默写 10 张申论规范词"
        : `默写 ${formatInt(due)} 张到期申论规范词`,
      detail: isColdArsenal
        ? `共 ${formatInt(due)} 张精选素材库，每天 5 分钟快刷 10 张即可建立采分表达语感。`
        : "高 ROI 漏点与星标规范表达已到期，5 分钟快刷强化采分敏感度。",
      cta: "开始默写",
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
 * 编排 3–5 步「今日备考任务流」（有数态与冷态均可一键按步开练）：
 * 1. 续做未完成模考（如有）
 * 2. 统一行测到期复习（教程 + 题库合流，已排除进行中模考）
 * 3. 申论待自批 / 待二稿 / 到期规范词默写 / 申论入门
 * 4. 5 分钟速算热身（或资料提速/速算错题清零）
 * 5. 薄弱考点突破 / 续学上次课程 / 冷启动推荐第一课
 */
export function buildTodayStudyFlow(
  input: TodayActionInput,
): TodayStudyFlowStep[] {
  const steps: Omit<TodayStudyFlowStep, "stepNo">[] = [];
  const eligibleTopRoi = filterExamRelevantKeypoints(
    input.topRoi,
    input.nonExamCourseKeys,
  );
  const tutorialDue = input.dueReviewCount ?? 0;
  const qbankDue = input.qbankDueReviewCount ?? 0;
  const totalDue = tutorialDue + qbankDue;

  // Step 1: 续做进行中题库模考（如有）
  if (
    input.activeQbankMockBankKey &&
    typeof input.activeQbankMockSetNo === "number" &&
    input.activeQbankMockSetNo > 0
  ) {
    const mockAct = buildQbankMockAction(
      input.activeQbankMockBankKey,
      input.activeQbankMockSetNo,
    );
    steps.push({
      id: "qbank-mock",
      tag: "续做模考",
      title: mockAct.title,
      detail: mockAct.detail,
      href: mockAct.href,
      cta: mockAct.cta,
      durationHint: "剩余套题",
      priority: "urgent",
    });
  }

  // Step 2: 统一行测到期复习（教程 + 已交卷题库合流）
  if (totalDue > 0) {
    const parts: string[] = [];
    if (tutorialDue > 0) parts.push(`教程 ${formatInt(tutorialDue)} 题`);
    if (qbankDue > 0) parts.push(`题库 ${formatInt(qbankDue)} 题`);
    steps.push({
      id: "unified-due",
      tag: "统一复习",
      title: `清零 ${formatInt(totalDue)} 道行测到期复习`,
      detail: `已自动合流 ${parts.join(" + ")}，先盲测推进记忆周期，再开新题。`,
      href: "/tutorials/practice?mode=due",
      cta: "开始复习",
      durationHint: `${Math.min(20, Math.max(5, totalDue * 2))} 分钟`,
      priority: totalDue >= 5 ? "urgent" : "core",
    });
  }

  // Step 3: 申论闭环（待自批 → 待二稿 → 到期规范词默写 → 申论入门）
  if ((input.pendingShenlunDiagnosis ?? 0) > 0) {
    steps.push({
      id: "shenlun-diagnosis",
      tag: "申论闭环",
      title: `完成 ${formatInt(input.pendingShenlunDiagnosis ?? 0)} 题申论自批`,
      detail: "已交卷作答待逐点核对采分点，补齐自批才能沉淀错因档案。",
      href: "/shenlun/review?tab=pending",
      cta: "去自批",
      durationHint: "10 分钟",
      priority: "urgent",
    });
  } else if ((input.pendingShenlunRevision ?? 0) > 0) {
    steps.push({
      id: "shenlun-revision",
      tag: "申论二稿",
      title: `精修 ${formatInt(input.pendingShenlunRevision ?? 0)} 题申论二稿`,
      detail: "趁一稿漏点印象清晰完成红笔重写，把语言凝练度落到纸面。",
      href: "/shenlun/review?tab=pending",
      cta: "改二稿",
      durationHint: "15 分钟",
      priority: "core",
    });
  } else if ((input.shenlunArsenalSrsDue ?? 0) > 0) {
    const due = input.shenlunArsenalSrsDue ?? 0;
    const isColdArsenal =
      (input.shenlunArsenalReviewedCount ?? 0) === 0 && due >= 20;
    steps.push({
      id: "shenlun-arsenal",
      tag: isColdArsenal ? "申论入门" : "规范词默写",
      title: isColdArsenal
        ? "入门默写 10 张申论规范词"
        : `快刷 ${formatInt(due)} 张申论规范词`,
      detail: isColdArsenal
        ? `共 ${formatInt(due)} 张素材库，每次快刷 10 张即可稳步积累申论规范表达。`
        : "高频规范表达与错因漏点已到复习节点，用闪卡保持申论语感。",
      href: "/shenlun/arsenal?mode=flashcard",
      cta: "去默写",
      durationHint: "5 分钟",
      priority: isColdArsenal ? "warmup" : "core",
    });
  } else {
    steps.push({
      id: "shenlun-start",
      tag: "申论入门",
      title: "刷 10 分钟申论规范词或微练",
      detail: "从规范词压字默写或小题找点微练起步，避免行测申论失衡。",
      href: "/shenlun/arsenal?mode=flashcard",
      cta: "进入申论",
      durationHint: "10 分钟",
      priority: "warmup",
    });
  }

  // Step 4: 5 分钟速算热身（偏慢/有速算错题优先提醒）
  const paceSlow =
    input.dataAnalysisPaceRatio !== undefined &&
    input.dataAnalysisPaceRatio !== null &&
    input.dataAnalysisPaceRatio > 1.15;
  const ssWrong = input.suansuanWrongCount ?? 0;
  steps.push({
    id: "suansuan-warmup",
    tag: paceSlow ? "资料提速" : ssWrong > 0 ? "速算清错" : "速算热身",
    title: paceSlow
      ? "资料配速偏慢 · 练 1 组高频速算"
      : ssWrong > 0
        ? `重练 ${formatInt(ssWrong)} 道速算错题热身`
        : "5 分钟资料速算热身",
    detail: paceSlow
      ? `近 60 场资料用时为预算的 ${input.dataAnalysisPaceRatio!.toFixed(2)}×，截位直除与估算提速立竿见影。`
      : ssWrong > 0
        ? "先清零速算错题池再开套题，减少低级计算丢分。"
        : "每天 1 组截位直除 / 增长率估算，保持考场数字敏感度。",
    href: ssWrong > 0 ? "/suansuan/infinite?mode=review" : "/suansuan",
    cta: "练一组",
    durationHint: "5 分钟",
    priority: paceSlow ? "core" : "warmup",
  });

  // Step 5: 薄弱考点 / 续学课程 / 冷启动主课推荐
  const top = eligibleTopRoi[0];
  if (top) {
    const tutorial = top.path ? resolveKeypointTutorialLink(top.path) : null;
    steps.push({
      id: "weak-keypoint",
      tag: "薄弱突破",
      title: `攻克薄弱考点：${top.name}`,
      detail: `当前缺口 ${(top.gap * 100).toFixed(1)}pt（正确率 ${formatPercent(top.rawAccuracy, 1)}），先学方法再盲测验证。`,
      href: tutorial ? tutorial.href : keypointHref(top),
      cta: tutorial ? "学方法" : "看考点",
      durationHint: "20 分钟",
      priority: "core",
    });
  } else if (input.lastTutorialCourseKey && input.lastTutorialLessonId) {
    steps.push({
      id: "continue-lesson",
      tag: "续学课程",
      title: "继续上次未完的行测课时",
      detail: "回到上次学习进度，完成方法精讲与课后盲测闭环。",
      href: `/tutorials/${encodeURIComponent(input.lastTutorialCourseKey)}/${encodeURIComponent(input.lastTutorialLessonId)}`,
      cta: "继续学习",
      durationHint: "20 分钟",
      priority: "core",
    });
  } else {
    steps.push({
      id: "starter-course",
      tag: "推荐起步",
      title: "从资料分析第 1 讲起步（提分最快）",
      detail: "零基础友好：先吃透基期/增长率核心模型，再配合独立题库 600 题套刷。",
      href: "/tutorials/ziliaofenxi",
      cta: "开始第 1 讲",
      durationHint: "20 分钟",
      priority: "core",
    });
  }

  // 若仅有 3 步且存在独立题库但无进行中模考，补充一步套题实战，保证 4–5 步完整闭环
  if (steps.length < 4 && !input.activeQbankMockSetNo) {
    steps.push({
      id: "qbank-practice",
      tag: "套题实战",
      title: "刷 1 套独立题库限时模考",
      detail: "20 题整套计时模考（资料 600 / 图推 700），交卷后自动入队复习。",
      href: "/qbank",
      cta: "选题开考",
      durationHint: "25 分钟",
      priority: "core",
    });
  }

  return steps.slice(0, 5).map((step, index) => ({
    ...step,
    stepNo: index + 1,
  }));
}

/**
 * 总览「今天先做」的主推荐选择函数（保持单条调用与旧基线兼容）。
 */
export function pickTodayAction(input: TodayActionInput): TodayAction | null {
  const eligibleTopRoi = filterExamRelevantKeypoints(
    input.topRoi,
    input.nonExamCourseKeys,
  );
  const sprintMode =
    input.daysLeft !== undefined &&
    input.daysLeft !== null &&
    input.daysLeft >= 0 &&
    input.daysLeft <= 14;
  const dueCount = (input.dueReviewCount ?? 0) + (input.qbankDueReviewCount ?? 0);

  if (
    input.activeQbankMockBankKey &&
    typeof input.activeQbankMockSetNo === "number" &&
    input.activeQbankMockSetNo > 0
  ) {
    return buildQbankMockAction(
      input.activeQbankMockBankKey,
      input.activeQbankMockSetNo,
    );
  }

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
    (input.shenlunArsenalSrsDue ?? 0) >= 5 ||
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
