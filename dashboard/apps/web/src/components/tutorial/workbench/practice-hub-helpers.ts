import {
  Clock,
  Filter,
  Flame,
  RotateCcw,
  Target,
  Zap,
} from "lucide-react";
import type { LearningErrorTag, LearningQuestionState } from "@kg/db";
import type { PracticeMode, PracticeQueueItem } from "@/lib/practice-engine";

export const MODE_OPTIONS: Array<{
  mode: PracticeMode;
  label: string;
  desc: string;
  icon: typeof RotateCcw;
}> = [
  {
    mode: "due",
    label: "到期复习",
    desc: "原地盲测今日到期题；答对按 3/7/14 天推进，答错继续留队",
    icon: Flame,
  },
  {
    mode: "recognize",
    label: "题型秒判",
    desc: "隐去选项，15 秒内锁定全行测互斥解题模型，专治考场想不到方法",
    icon: Zap,
  },
  {
    mode: "weak",
    label: "薄弱诊断",
    desc: "联动粉笔报告 ROI 缺口，优先抽取最高失分率考点对症组卷",
    icon: Target,
  },
  {
    mode: "timed",
    label: "专项小测",
    desc: "自选课程/章节/题量/仅 4 选项与计时节拍，考场真实手感连刷",
    icon: Clock,
  },
  {
    mode: "error-tag",
    label: "错因清零",
    desc: "按「审题/推理方向/力度/计算/方法不熟」定向回炉清零",
    icon: Filter,
  },
];

export function createEmptyQuestionState(
  item: PracticeQueueItem,
): LearningQuestionState {
  const p = item.progress;
  return {
    courseKey: item.question.courseKey,
    questionId: item.question.id,
    lessonId: item.question.lessonId,
    // 统一刷题台一律开启盲测待作答态，防止历史选项剧透
    currentChoice: null,
    currentCorrect: null,
    currentAt: null,
    draftChoice: null,
    draftExcludedKeys: [],
    draftPayload: null,
    favorite: p?.favorite ?? false,
    errorTags: (p?.errorTags ?? []) as LearningErrorTag[],
    dueAt: p?.dueAt ?? null,
    streak: p?.streak ?? 0,
    firstAttemptUntraceable: false,
    attemptCount: p?.attemptCount ?? 0,
    firstAttemptCorrect: p?.firstAttemptCorrect ?? null,
    latestAttemptCorrect: p?.latestAttemptCorrect ?? null,
    latestAttemptAt: p?.latestAttemptAt ?? null,
  };
}

export function formatScheduleText(
  streak: number,
  dueAt: number | null,
  correct: boolean,
): string {
  if (!correct) {
    return "答错已加入明日复习队列（24 小时后到期，streak 清零）";
  }
  if (dueAt !== null) {
    const days = Math.max(
      1,
      Math.round((dueAt - Date.now()) / (24 * 60 * 60 * 1000)),
    );
    return `答对（连续第 ${Math.max(1, streak)} 次）· 下次复习：${days} 天后`;
  }
  if (streak > 0) {
    return "复习连续达标，已从复习队列毕业";
  }
  return "首答掌握，不重复排期";
}

export function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
