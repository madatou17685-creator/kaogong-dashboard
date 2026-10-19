/**
 * sheetType 中文标签（任务书 §1.3）
 *
 * 接口原值不落中文到数据库，只在展示层翻译；未知类型必须回退成
 * 「类型 N」，不允许猜成「智能练习」。
 */
const SHEET_TYPE_LABELS: Record<number, string> = {
  1: "真题/模考",
  2: "整卷/模拟",
  3: "专项/智能练习",
  64: "举一反三",
  151: "背题模式",
  253: "考点练习",
  3122: "AI 刷题班",
  3253: "其他",
};

export function sheetTypeLabel(sheetType: number | null | undefined): string {
  if (sheetType === null || sheetType === undefined) return "未知类型";
  return SHEET_TYPE_LABELS[sheetType] ?? `类型 ${sheetType}`;
}
