/**
 * 速算方法速查（M20 SS2）
 *
 * 内容按讲义/HTML 改写，不整段复制；未核实的规则（21/12 分段法、错位叠加细节）
 * 不写具体步骤。每张卡 3–5 条要点 + 一个标注「示例」的微例子 + 来源。
 */
import type {
  SuansuanMethodCard,
  SuansuanSection,
  SuansuanType,
} from "./types.ts";

export const SUANSUAN_METHOD_SOURCE =
  "四海速算讲义 61/62期；资料分析速算技巧笔记.html（个人学习整理）";

export const SUANSUAN_TYPE_LABELS: Record<SuansuanType, string> = {
  sum: "求和",
  subtract: "减法",
  multiply: "乘法",
  divide: "除法拆分",
  compare: "分数比较",
  assume: "假设分配/415",
};

export const SUANSUAN_SECTION_LABELS: Record<SuansuanSection, string> = {
  basic: "练习一 基础运算",
  divide: "练习二 除法拆分",
  compare: "练习二 分数比较",
  assume: "练习三 假设分配/415",
};

/** 错题提示：每题提交后展示一句方法提示，不复述完整步骤 */
export const SUANSUAN_METHOD_TIPS: Record<SuansuanType, string> = {
  sum: "先用尾数法锁定末两位，再用高位叠加核对量级。",
  subtract: "把减数补成整数基准，先减整数，再补回多减的部分。",
  multiply: "百分数先百化分或拆成整数部分 + 百分数部分，分别算积再相加。",
  divide: "先凑 1，或把分子拆成 50%/10%/5%/1% 分段；按百分数保留 2 位。",
  compare: "交叉相乘比大小：a/b 与 c/d 比较 ad 与 bc。",
  assume: "A=B/(1+R)，X=B−A；A、X 分别按 ±1% 判分，按整数作答。",
};

export const SUANSUAN_METHOD_CARDS: readonly SuansuanMethodCard[] = [
  {
    type: "sum",
    title: "求和",
    whenToUse: "多个整数相加，需要快速锁定末位或总量时。",
    steps: [
      "先看末两位，用尾数法锁定个位、十位的进位。",
      "数字多时按高位分段叠加，先算千位以上。",
      "削峰填谷：把接近整百/整千的数先凑整，再补差额。",
      "最后用估算核对量级，避免进位漏加。",
    ],
    example: {
      prompt: "6914+7111+7858+8334+9036+9775",
      answer: "49028（末两位 28）",
      note: "示例：尾数 4+1+8+4+6+5=28，先锁末两位。",
    },
    source: SUANSUAN_METHOD_SOURCE,
  },
  {
    type: "subtract",
    title: "减法",
    whenToUse: "两个整数相减，减数接近整百/整千时。",
    steps: [
      "把减数补成整数基准（如 794→800）。",
      "先减整数，再补回多减的部分。",
      "多位数可分段减：千位、百位分开算。",
      "用加法回验：差 + 减数 = 被减数。",
    ],
    example: {
      prompt: "851−794",
      answer: "57",
      note: "示例：(851−800)+(800−794)=51+6=57。",
    },
    source: SUANSUAN_METHOD_SOURCE,
  },
  {
    type: "multiply",
    title: "乘法（求增量）",
    whenToUse: "求「本期量 × 增长率」的增量时。",
    steps: [
      "百分数先百化分：25%=1/4、50%=1/2、12.5%=1/8。",
      "不能直接化的拆成整数部分 + 百分数部分（如 22.4%=20%+2.4%）。",
      "分别算积再相加。",
      "结果保留 1 位小数，用估算核对量级。",
    ],
    example: {
      prompt: "421×22.4%",
      answer: "94.3",
      note: "示例：421×20%=84.2；421×2.4%=10.104；合计 94.304，保留 1 位 94.3。",
    },
    source: SUANSUAN_METHOD_SOURCE,
  },
  {
    type: "divide",
    title: "除法拆分",
    whenToUse: "求两个量的百分比，或比值接近 100% 时。",
    steps: [
      "先看分子/分母是否接近 1：接近时用「凑 1」。",
      "50% 附近拆成 50% + 余量。",
      "余量按 10%/5%/1% 分段累加。",
      "选项差距小时用截位直除，结果保留 2 位百分数。",
    ],
    example: {
      prompt: "450/484",
      answer: "≈93%（精确 92.98%）",
      note: "示例：先估 93%，再用 484×93%=450.12 回验。",
    },
    source: SUANSUAN_METHOD_SOURCE,
  },
  {
    type: "compare",
    title: "分数比较",
    whenToUse: "比较两个分数大小（比重、平均数、增长率）时。",
    steps: [
      "交叉相乘：a/b 与 c/d 比较 ad 与 bc。",
      "数字大时先同比例截位，再乘。",
      "分子接近分母时，看「离 1 的距离」。",
      "结果只写 < 或 >，不写等号。",
    ],
    example: {
      prompt: "174/4710 与 364/9548",
      answer: "<",
      note: "示例：174×9548=1,661,352 < 364×4710=1,714,440。",
    },
    source: SUANSUAN_METHOD_SOURCE,
  },
  {
    type: "assume",
    title: "假设分配/415",
    whenToUse: "已知本期 B 与增长率 R，求前期 A 与变化量 X 时。",
    steps: [
      "先由 B 和 R 求 A：A=B/(1+R)。",
      "X=B−A；负增长时 X 为负。",
      "415 份数法：把 1+R 拆成 100 份 + R 份，先求 1% 对应量。",
      "A、X 分别取整作答；判分不要求 A+X=B。",
    ],
    example: {
      prompt: "B=676，R=6%",
      answer: "A≈638，X≈38",
      note: "示例：676/1.06≈637.7，取整 638；X=676−638=38。",
    },
    source: SUANSUAN_METHOD_SOURCE,
  },
];

export function suansuanMethodCard(type: SuansuanType): SuansuanMethodCard {
  const card = SUANSUAN_METHOD_CARDS.find((item) => item.type === type);
  if (card === undefined) throw new Error(`未知题型：${type}`);
  return card;
}

export function suansuanHintForType(type: SuansuanType): string {
  return SUANSUAN_METHOD_TIPS[type];
}
