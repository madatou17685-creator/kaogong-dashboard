import { resolveKeypointTutorialLink } from "@kg/tutorial";
import { formatDateTime, formatPercent } from "./format.ts";

export interface TodayActionIncomplete {
  exerciseId: number;
  name: string;
  updatedTime: number;
}

export interface TodayActionKeypoint {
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
    };

export interface TodayActionInput {
  topRoi: readonly TodayActionKeypoint[];
  latestIncomplete: TodayActionIncomplete | null;
}

/**
 * 总览「今天先做」的唯一选择函数。
 *
 * 优先级（2026-11-13 审阅修订）：Top1 考点 > 未完成场次 > 不渲染。
 * 未完成场次只作回退入口，文案必须写「查看」而不是「继续做」：
 * 当前 status=0 的详情页没有逐题明细，不能承诺继续作答。
 */
export function pickTodayAction(input: TodayActionInput): TodayAction | null {
  const top = input.topRoi[0];
  if (top) {
    const tutorial = top.path ? resolveKeypointTutorialLink(top.path) : null;
    return {
      kind: "keypoint",
      eyebrow: "今天先做",
      href: "/modules#keypoints",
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

  const incomplete = input.latestIncomplete;
  if (incomplete) {
    return {
      kind: "incomplete-session",
      eyebrow: "下一步",
      href: `/sessions/${incomplete.exerciseId}`,
      title: "查看未完成场次",
      detail: `${incomplete.name} · 最后更新 ${formatDateTime(incomplete.updatedTime)}`,
      cta: "查看场次",
    };
  }

  return null;
}
