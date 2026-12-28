/**
 * 速算方法速查（M20 SS2）
 *
 * 内容按讲义/HTML 改写，不整段复制；未核实的规则（21/12 分段法、错位叠加细节）
 * 不写具体步骤。每张卡 3–5 条要点 + 一个标注「示例」的微例子 + 来源。
 */
import type {
  SuansuanMethodCard,
  SuansuanQuestion,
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

export interface SuansuanTutorialBacklink {
  label: string;
  href: string;
}

const SUANSUAN_TUTORIAL_LINKS: Record<SuansuanType, SuansuanTutorialBacklink> = {
  sum: {
    label: "回教程 2.1 加减法与尾数法",
    href: "/tutorials/ziliaofenxi/zlx-c2-p1",
  },
  subtract: {
    label: "回教程 2.1 加减法与尾数法",
    href: "/tutorials/ziliaofenxi/zlx-c2-p1",
  },
  multiply: {
    label: "回教程 2.2 乘法与百化分",
    href: "/tutorials/ziliaofenxi/zlx-c2-p2",
  },
  divide: {
    label: "回教程 2.3 除法截位与拆分",
    href: "/tutorials/ziliaofenxi/zlx-c2-p3",
  },
  compare: {
    label: "回教程 6.1 分数比大小四步法",
    href: "/tutorials/ziliaofenxi/zlx-c6-p1",
  },
  assume: {
    label: "回教程 2.4 假设分配与 415",
    href: "/tutorials/ziliaofenxi/zlx-c2-p4",
  },
};

export function suansuanTutorialLinkForType(
  type: SuansuanType,
): SuansuanTutorialBacklink {
  return SUANSUAN_TUTORIAL_LINKS[type];
}

/** 结合当前题干具体数字生成 1 步实操拆解提示（P1-5） */
export function suansuanStepDemo(question: SuansuanQuestion): string {
  switch (question.type) {
    case "sum": {
      const lastTwo = question.operands.map((n) => Math.abs(n) % 100);
      const lastTwoSum = lastTwo.reduce((acc, v) => acc + v, 0);
      const tail = String(lastTwoSum % 100).padStart(2, "0");
      return `实操第一步：先加末两位 ${lastTwo.join("+")}=${lastTwoSum}（锁尾数 ${tail}），再按高位分段叠加核对总和 ${question.exact}。`;
    }
    case "subtract": {
      const base = Math.round(question.right / 100) * 100;
      const diffBase = question.left - base;
      const adjust = base - question.right;
      const sign = adjust >= 0 ? "+" : "−";
      return `实操第一步：把减数 ${question.right} 凑到整百 ${base}，先算 ${question.left} − ${base} = ${diffBase}，再 ${sign} ${Math.abs(adjust)} 得 ${question.exact}。`;
    }
    case "multiply": {
      const tens = Math.floor(question.ratePct / 10) * 10;
      const rem = Number((question.ratePct - tens).toFixed(2));
      if (tens > 0 && rem > 0) {
        const part1 = ((question.base * tens) / 100).toFixed(1);
        const part2 = ((question.base * rem) / 100).toFixed(1);
        return `实操第一步：拆成 ${tens}% + ${rem}%，先算 ${question.base}×${tens}% = ${part1}，再补 ${question.base}×${rem}% ≈ ${part2}，合计 ≈ ${question.answer.toFixed(1)}。`;
      }
      return `实操第一步：先按 10%（${(question.base * 0.1).toFixed(1)}）和 1%（${(question.base * 0.01).toFixed(2)}）拼出 ${question.ratePct}%，结果 ≈ ${question.answer.toFixed(1)}。`;
    }
    case "divide": {
      const half = (question.denominator * 0.5).toFixed(1);
      const tenPct = (question.denominator * 0.1).toFixed(1);
      const onePct = (question.denominator * 0.01).toFixed(2);
      if (Math.abs(question.exactPct - 100) <= 15) {
        const gap = question.numerator - question.denominator;
        return `实操第一步：分子接近分母，先凑 100%，差值 ${gap} ÷ ${question.denominator} ≈ ${((gap / question.denominator) * 100).toFixed(2)}%，得 ${question.answerPct.toFixed(2)}%。`;
      }
      return `实操第一步：标尺 50%=${half}、10%=${tenPct}、1%=${onePct}；拆分子 ${question.numerator} 逐段累加得 ${question.answerPct.toFixed(2)}%。`;
    }
    case "compare": {
      const leftPct = (
        (question.left.numerator / question.left.denominator) *
        100
      ).toFixed(2);
      const rightPct = (
        (question.right.numerator / question.right.denominator) *
        100
      ).toFixed(2);
      return `实操第一步：直除首位或交叉相乘——左 ≈ ${leftPct}%，右 ≈ ${rightPct}%，故填「${question.answer}」。`;
    }
    case "assume": {
      const rPct = question.ratePct;
      const rAbs = Math.abs(rPct);
      // 1. 负增长且 |R| <= 10% → 首选化除为乘（负加 r' = r + r²）
      if (rPct < 0 && rAbs <= 10) {
        const rSq = Number(((rAbs * rAbs) / 100).toFixed(2));
        const rPrime = Number((rAbs + rSq).toFixed(2));
        const xAbs = Math.round((question.current * rPrime) / 100);
        const aEst = question.current + xAbs;
        return `实操第一步（化除为乘 · 负加）：|R|=${rAbs}% ≤ 10%，r²≈${rSq}% → 修正率 r′=${rAbs}%+${rSq}%=${rPrime}%；|X|≈${question.current}×${rPrime}%≈${xAbs}，A≈${question.current}+${xAbs}=${aEst}（精算 A≈${question.answerA}、X≈${question.answerX}）。`;
      }
      // 2. |R| 贴近常见 1/n（n=3..15，误差 ≤ 0.35pp）→ 415 份数法
      //    （避开把 6% 等常见假设分配教学例误归为 1/16）
      let bestN = 0;
      let bestGap = Infinity;
      for (let n = 3; n <= 15; n += 1) {
        const gap = Math.abs(rAbs - 100 / n);
        if (gap < bestGap) {
          bestGap = gap;
          bestN = n;
        }
      }
      if (bestN >= 3 && bestGap <= 0.35) {
        const isNeg = rPct < 0;
        const denomParts = isNeg ? bestN - 1 : bestN + 1;
        const onePart = Math.round(question.current / denomParts);
        return `实操第一步（415 份数法）：${rPct}% ≈ ${isNeg ? "-" : "+"}1/${bestN}，A:X:B=${bestN}:${isNeg ? "-1" : "+1"}:${denomParts}；1 份=${question.current}÷${denomParts}≈${onePart}，得 X≈${isNeg ? -onePart : onePart}、A≈${question.answerA}（精算 X≈${question.answerX}）。`;
      }
      // 3. 其余（一般正增长或远离 1/n）→ 假设分配抓大放小
      const r = rPct / 100;
      const step = question.exactA >= 500 ? 100 : question.exactA >= 100 ? 50 : 10;
      const a1 = Math.max(step, Math.round(question.exactA / step) * step);
      const x1 = Math.round(a1 * r);
      const rem = question.current - a1 - x1;
      return `实操第一步（假设分配）：先抓整 A₁=${a1}，X₁=${a1}×${rPct}%≈${x1}；剩余 B₂=${question.current}−(${a1}${x1 >= 0 ? `+${x1}` : x1})=${rem} 再二次分配，得 A≈${question.answerA}、X≈${question.answerX}。`;
    }
  }
}

export interface InfiniteMethodCard {
  kind:
    | "div_to_mul"
    | "method_415"
    | "frac_convert"
    | "trunc_div"
    | "interval_growth"
    | "mixed_growth"
    | "two_period_share"
    | "avg_growth";
  title: string;
  whenToUse: string;
  steps: readonly string[];
  example: {
    prompt: string;
    answer: string;
    note: string;
  };
  tutorialHref: string;
  drillHref: string;
  source: string;
}

export const INFINITE_METHOD_SOURCE =
  "花生十三 26下/27新版资料分析理论讲义与复盘笔记（个人学习整理）";

/** 资料分析高频速算速查卡（独立导出，严禁混入 SUANSUAN_METHOD_CARDS 以守住 SS-12 = 6） */
export const INFINITE_DRILL_METHOD_CARDS: readonly InfiniteMethodCard[] = [
  {
    kind: "div_to_mul",
    title: "化除为乘（r′ = r ± r²）",
    whenToUse: "求基期 A 或变化量 X，且 |R| ≤ 10%（负增长 [-10%, 0%] 第一首选）。",
    steps: [
      "r 一律取增长率绝对值，先 1 秒口算 r²（移两位小数）。",
      "口诀「负加正减」：负增长 r′ = r + r²，正增长 r′ = r − r²。",
      "算 |X| ≈ B × r′，再由 A = B ± |X|（负加正减）同时出基期与增量。",
      "|R| > 10% 时三阶误差放大，立即切 415 或假设分配。",
    ],
    example: {
      prompt: "B=1000，R=−5%",
      answer: "|X|≈52.5，A≈1052.5（精确 52.6 / 1052.6）",
      note: "示例：r²=0.25%，负加得 r′=5.25%；1000×5.25%=52.5。",
    },
    tutorialHref: "/tutorials/ziliaofenxi/zlx-c2-p4",
    drillHref: "/suansuan/infinite?kind=div_to_mul&count=10",
    source: INFINITE_METHOD_SOURCE,
  },
  {
    kind: "method_415",
    title: "415 份数法",
    whenToUse: "增长率 R 贴近常见百化分 ±1/n（如 ±25%、±20%、±16.7%、±14.3%）。",
    steps: [
      "一眼把 R 识别为 ±1/n（允许 ±0.3pp 微小扰动）。",
      "正增长设 A:X:B = n : +1 : (n+1)；负增长设 A:X:B = n : −1 : (n−1)。",
      "做一次极简除法得 1 份 = B ÷ (n±1) ≈ |X|。",
      "再用 A = B − X 得出基期；若 R 略大于 1/n，真实 |X| 略偏大。",
    ],
    example: {
      prompt: "B=4800，R=+20%",
      answer: "X=800，A=4000",
      note: "示例：20%=1/5，A:X:B=5:1:6；1 份=4800÷6=800。",
    },
    tutorialHref: "/tutorials/ziliaofenxi/zlx-c2-p4",
    drillHref: "/suansuan/infinite?kind=method_415&count=10",
    source: INFINITE_METHOD_SOURCE,
  },
  {
    kind: "frac_convert",
    title: "百化分 / 小分互换",
    whenToUse: "乘法求增量或除法转换时，把百分数化为 1/n 秒变简单除法。",
    steps: [
      "熟背 1/2~1/20 主表（1/6=16.7%、1/7=14.3%、1/8=12.5%、1/11=9.1%、1/13=7.7%）。",
      "牢记高频非单位分数：3/8=37.5%、5/8=62.5%、2/7=28.6%、3/7=42.9%、2/9=22.2%。",
      "遇到 B×14.3% 直接转化为 B÷7，省去两位乘法。",
      "记口诀「8、12、13 互换，14、7、16 对称」加速检索。",
    ],
    example: {
      prompt: "4830 × 14.3%",
      answer: "≈690",
      note: "示例：14.3%≈1/7，4830÷7=690。",
    },
    tutorialHref: "/tutorials/ziliaofenxi/zlx-c2-p2",
    drillHref: "/suansuan/infinite?kind=frac_convert&count=10",
    source: INFINITE_METHOD_SOURCE,
  },
  {
    kind: "trunc_div",
    title: "截位直除",
    whenToUse: "求一般基期 A/(1+r) 或一般比重 A/B，无特殊分数且 |R|>10% 时。",
    steps: [
      "先看选项间距：差距大留两位，差距小留三位。",
      "分子不动或同比例截位，分母四舍五入截到 2~3 位。",
      "从首位试商，每算一位回头看选项，能唯一排除即停笔。",
      "注意量级与小数点位置，避免错位。",
    ],
    example: {
      prompt: "48320 ÷ (1+24.6%)",
      answer: "≈38,780",
      note: "示例：截三位算 483 ÷ 1.25 ≈ 386.4，锁定 38,800 附近。",
    },
    tutorialHref: "/tutorials/ziliaofenxi/zlx-c2-p3",
    drillHref: "/suansuan/infinite?kind=trunc_div&count=10",
    source: INFINITE_METHOD_SOURCE,
  },
  {
    kind: "interval_growth",
    title: "间隔增长率",
    whenToUse: "已知连续两期增速 r₁、r₂，求跨期总增速 R。",
    steps: [
      "套公式 R = r₁ + r₂ + r₁×r₂。",
      "先口算和 r₁+r₂，再算交叉项 r₁×r₂（注意百分号平方后缩小 100 倍）。",
      "同正同负时交叉项为正；一正一负时交叉项为负。",
      "若 |r₁|,|r₂| 均 ≤ 5%，交叉项 ≤ 0.25% 可快速估或忽略。",
    ],
    example: {
      prompt: "r₁=+12%，r₂=+10%",
      answer: "+23.2%",
      note: "示例：12%+10%+1.2%=23.2%。",
    },
    tutorialHref: "/tutorials/ziliaofenxi/zlx-c3-p4",
    drillHref: "/suansuan/infinite?kind=interval_growth&count=10",
    source: INFINITE_METHOD_SOURCE,
  },
  {
    kind: "mixed_growth",
    title: "混合增长率（线段法）",
    whenToUse: "已知部分 A、B 及其增速 rA、rB，求整体 A+B 的混合增速。",
    steps: [
      "口诀「居于之间，偏向基期大的一方」。",
      "先算算术中点 (rA+rB)/2，立刻排除一半选项。",
      "按线段长度与基期量成反比精算（现期口径差不大时可近似替代）。",
      "题干明确给现期量且增速差大时，略微向基期更大一侧修正。",
    ],
    example: {
      prompt: "基期 A=200(+10%)，B=400(+22%)",
      answer: "+18.0%",
      note: "示例：基期比 1:2，距 rB 为 1 份，22%−(22−10)/3=18%。",
    },
    tutorialHref: "/tutorials/ziliaofenxi/zlx-c5-p1",
    drillHref: "/suansuan/infinite?kind=mixed_growth&count=10",
    source: INFINITE_METHOD_SOURCE,
  },
  {
    kind: "two_period_share",
    title: "两期比重差",
    whenToUse: "已知部分 A/增速 a、整体 B/增速 b，求现期比重 − 基期比重（百分点）。",
    steps: [
      "先判升降：a > b 上升，a < b 下降。",
      "绝对值一定小于 |a − b|，先秒杀过大选项。",
      "精算公式 (A/B) × (a−b) / (1+a)，注意结果单位是「百分点」。",
    ],
    example: {
      prompt: "A=300(+15%)，B=1000(+5%)",
      answer: "+2.61 个百分点",
      note: "示例：0.3×10/1.15≈2.61pp。",
    },
    tutorialHref: "/tutorials/ziliaofenxi/zlx-c4-p4",
    drillHref: "/suansuan/infinite?kind=two_period_share&count=10",
    source: INFINITE_METHOD_SOURCE,
  },
  {
    kind: "avg_growth",
    title: "平均数增长率",
    whenToUse: "已知分子增速 a、分母增速 b，求平均数的同比增速（%）。",
    steps: [
      "先判方向：a > b 上升，a < b 下降。",
      "套公式 R = (a − b) / (1 + b)（分母是 1+b，与两期比重差 1+a 区分！）。",
      "与两期比重差相比，少了前面 (A/B) 系数，结果单位是「%」。",
    ],
    example: {
      prompt: "分子增速 a=+18%，分母增速 b=+8%",
      answer: "+9.26%",
      note: "示例：(18−8)÷1.08≈9.26%。",
    },
    tutorialHref: "/tutorials/ziliaofenxi/zlx-c3-p5",
    drillHref: "/suansuan/infinite?kind=avg_growth&count=10",
    source: INFINITE_METHOD_SOURCE,
  },
];
