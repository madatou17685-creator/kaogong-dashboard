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
    desc: "基于 FSRS 遗忘曲线原地盲测；按作答质量与用时动态排期，顽固错题自动预警",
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
    desc: "按「不会/蒙对/方法不熟/审题/计算」等错因定向回炉清零",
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
    lapses: p?.lapses ?? 0,
    leech: p?.leech ?? false,
    fsrsStabilityDays: p?.fsrsStabilityDays ?? null,
    fsrsDifficulty: null,
    fsrsState: null,
    attemptCount: p?.attemptCount ?? 0,
    firstAttemptCorrect: p?.firstAttemptCorrect ?? null,
    latestAttemptCorrect: p?.latestAttemptCorrect ?? null,
    latestAttemptAt: p?.latestAttemptAt ?? null,
  };
}

export interface ScheduleFeedbackInput {
  streak: number;
  dueAt: number | null;
  correct: boolean;
  rating?: string;
  intervalDays?: number | null;
  stabilityDays?: number | null;
  leech?: boolean;
  lapses?: number;
  examClamped?: boolean;
  graduated?: boolean;
}

const RATING_LABEL: Readonly<Record<string, string>> = {
  again: "Again·答错重测",
  hard: "Hard·偏难降档",
  good: "Good·稳步掌握",
  easy: "Easy·快速稳过",
};

export function formatScheduleText(input: ScheduleFeedbackInput): string {
  const parts: string[] = [];
  const ratingLabel = input.rating ? RATING_LABEL[input.rating] : undefined;

  if (!input.correct) {
    parts.push(
      ratingLabel
        ? `FSRS ${ratingLabel} · 已排入明日重测队列`
        : "答错已加入明日复习队列（24 小时后到期，streak 清零）",
    );
  } else if (input.graduated || (input.dueAt === null && input.streak > 0)) {
    parts.push(
      ratingLabel
        ? `FSRS ${ratingLabel} · 记忆稳定达标，已从复习队列毕业`
        : "复习连续达标，已从复习队列毕业",
    );
  } else if (input.dueAt !== null) {
    const days =
      typeof input.intervalDays === "number" && input.intervalDays > 0
        ? input.intervalDays
        : Math.max(
            1,
            Math.round((input.dueAt - Date.now()) / (24 * 60 * 60 * 1000)),
          );
    const label =
      ratingLabel ??
      `答对（连续第 ${Math.max(1, input.streak)} 次）`;
    parts.push(
      `FSRS ${label} · 下次复习：${days} 天后${input.examClamped ? "（已按考期收紧）" : ""}`,
    );
  } else {
    parts.push("首答掌握，不重复排期");
  }

  if (
    typeof input.stabilityDays === "number" &&
    Number.isFinite(input.stabilityDays)
  ) {
    parts.push(`稳定度 ${input.stabilityDays} 天`);
  }

  if (input.leech) {
    const lapseText =
      typeof input.lapses === "number" && input.lapses > 0
        ? `（累计错 ${input.lapses} 次）`
        : "";
    parts.push(`顽固错题${lapseText}，建议回原课重学方法`);
  }

  return parts.join(" · ");
}

export function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
