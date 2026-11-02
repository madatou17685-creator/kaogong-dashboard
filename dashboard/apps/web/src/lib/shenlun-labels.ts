import type { ShenlunErrorCause } from "@/lib/shenlun-learning";

/** 与作答页归因下拉一致的中文标签；只映射既有 ShenlunErrorCause。 */
export const SHENLUN_ERROR_CAUSE_LABELS: Record<ShenlunErrorCause, string> = {
  "material-reading": "材料没读到位",
  method: "方法 / 思路",
  "missing-point": "漏点",
  structure: "结构",
  expression: "表达",
  time: "时间",
  other: "其他",
};
