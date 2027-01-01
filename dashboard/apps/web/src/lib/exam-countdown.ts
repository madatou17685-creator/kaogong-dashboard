export type ExamCountdownStatus = "unset" | "upcoming" | "today" | "passed";

export interface ExamCountdownView {
  status: ExamCountdownStatus;
  /** 简短标签，适用于侧栏 / 总览标题右侧 */
  label: string;
  /** 卡片大字主值（用于 /plan 倒计时卡片） */
  headline: string;
  /** 卡片主值单位（如「天」），未设或已过时不显示 */
  unit?: string;
  /** 详细说明 */
  note: string;
  /** 引导设置或更新考期的链接文案 */
  actionLabel: string;
}

/**
 * 统一考期倒计时口径：
 * - 未设置考期 → 「设置考期」
 * - 考期已过（daysLeft < 0）→ 「考期已过 · 更新下一考期」（不再显示负数或误显未设置）
 * - 今日开考（daysLeft === 0）→ 「今日开考」
 * - 倒计时中（daysLeft > 0）→ 「距考 N 天」
 */
export function formatExamCountdown(
  examDate: string | null,
  daysLeft: number | null,
): ExamCountdownView {
  if (!examDate || daysLeft === null || !Number.isFinite(daysLeft)) {
    return {
      status: "unset",
      label: "设置考期",
      headline: "未设考期",
      note: "考期未设置",
      actionLabel: "设置考期",
    };
  }

  if (daysLeft < 0) {
    const passedDays = Math.abs(Math.trunc(daysLeft));
    return {
      status: "passed",
      label: "考期已过 · 更新下一考期",
      headline: "考期已过",
      note: `考期 ${examDate} 已过 ${passedDays} 天`,
      actionLabel: "更新下一考期",
    };
  }

  const wholeDays = Math.trunc(daysLeft);
  if (wholeDays === 0) {
    return {
      status: "today",
      label: "今日开考",
      headline: "0",
      unit: "天",
      note: `今日（${examDate}）开考`,
      actionLabel: "修改考期",
    };
  }

  return {
    status: "upcoming",
    label: `距考 ${wholeDays} 天`,
    headline: String(wholeDays),
    unit: "天",
    note: `距 ${examDate} 还有 ${wholeDays} 天`,
    actionLabel: "修改考期",
  };
}
