import { richTextToPlain } from "../interactive-blocks.ts";
import type {
  RawMindMapNode,
  RawQuestionHintTerms,
  RawRichParagraph,
  RawStepDrillBlock,
} from "../raw-types.ts";
import type {
  PracticeQuestionIR,
  TeachBlockIR,
  TeachDiagramBlockIR,
  TeachInteractiveDrillBlockIR,
  VisualLabPayloadIR,
} from "./types.ts";

interface MindMapSpec {
  title: string;
  rootTitle: string;
  rootSubtitle: string;
  branches: RawMindMapNode[];
  steps?: string[];
}

interface StepSpec {
  prompt: string;
  options: Array<{ key: string; text: string }>;
  answer: string;
  explanation: string;
}

interface DrillSpec {
  title: string;
  intro: string;
  steps: [StepSpec, StepSpec];
  summary: string;
}

function makeMindMap(lessonId: string, spec: MindMapSpec): TeachDiagramBlockIR {
  return {
    id: `${lessonId}-m3-mindmap`,
    type: "diagram",
    diagramKind: "mind-map",
    title: spec.title,
    rootTitle: spec.rootTitle,
    rootSubtitle: [{ text: spec.rootSubtitle }],
    rootTone: "accent",
    branches: spec.branches,
    ...(spec.steps
      ? {
          footerFlow: {
            title: "考场破题流程",
            steps: spec.steps.map((title) => ({ title })),
          },
        }
      : {}),
    modeToggle: { defaultMode: "full" },
  };
}

function makeStepDrill(
  lessonId: string,
  spec: DrillSpec,
): TeachInteractiveDrillBlockIR {
  const payload: RawStepDrillBlock = {
    id: `${lessonId}-m3-stepdrill`,
    type: "step-drill",
    preserveInTeach: true,
    title: spec.title,
    intro: [[{ text: spec.intro }]],
    steps: spec.steps.map((s, idx) => ({
      id: `${lessonId}-m3-sd-${idx + 1}`,
      prompt: s.prompt,
      options: s.options,
      answer: s.answer,
      explanation: [[{ text: s.explanation }]],
    })),
    summary: [[{ text: spec.summary }]],
  };
  return {
    id: payload.id,
    type: "interactive-drill",
    drillKind: "step-drill",
    title: payload.title,
    payload,
  };
}

function makeVisualLab(
  lessonId: string,
  labKind: "zlx-ratio-cagr-lab",
  title: string,
): TeachInteractiveDrillBlockIR {
  const payload: VisualLabPayloadIR = {
    id: `${lessonId}-m3-lab-${labKind}`,
    type: "visual-lab",
    labKind,
    title,
  };
  return {
    id: payload.id,
    type: "interactive-drill",
    drillKind: "visual-lab",
    title,
    payload,
  };
}

// ── 补齐 ziliaofenxi 缺失的 20 节思维导图 ────────────────────────────────────
const MIND_MAP_SPECS: Record<string, MindMapSpec> = {
  "zlx-c1-p1": {
    title: "本节思维导图 · 资料分析考情与三步读材",
    rootTitle: "资料分析三步破题",
    rootSubtitle: "结构化扫材料 → 精准列式 → 按选项间距选速算",
    branches: [
      {
        title: "第一步：15 秒扫结构",
        tone: "accent",
        children: [
          { title: "文字看时间 + 每段首句主题词（不精读具体数字）" },
          { title: "表格/图形先看标题、横纵轴、图例与单位备注" },
        ],
      },
      {
        title: "第二步：审题防雷",
        tone: "warning",
        children: [
          { title: "圈时间（同比/环比/累计/当月）、主体与单位" },
        ],
      },
      {
        title: "第三步：看选项定精度",
        tone: "positive",
        children: [
          { title: "间距 >10% 截两位；间距 2%–5% 截三位或假设分配/拆分" },
        ],
      },
    ],
  },
  "zlx-c1-p2": {
    title: "本节思维导图 · 统计术语与易错口径",
    rootTitle: "高频概念与排雷字典",
    rootSubtitle: "考场 80% 的非计算失分来自术语口径看错",
    branches: [
      {
        title: "百分点 vs 百分比",
        tone: "accent",
        children: [
          { title: "百分数做加减用「百分点」（比重差、增速升降）" },
          { title: "增幅/降幅/变化率看带符号增速还是绝对值" },
        ],
      },
      {
        title: "核心专有公式",
        tone: "mark",
        children: [
          { title: "翻 n 番 ＝ ×2ⁿ；成数 1 成＝10%" },
          { title: "顺差＝出口−进口；贡献率＝部分增量÷整体增量" },
          { title: "拉动增长＝部分增量÷整体基期（单位：百分点）" },
        ],
      },
    ],
  },
  "zlx-c2-p2": {
    title: "本节思维导图 · 乘法小分互换与拆分",
    rootTitle: "乘法提速双刀",
    rootSubtitle: "接近百化分直接化除，普通数用 10%/5%/1% 凑包子",
    branches: [
      {
        title: "小分互换（乘变除）",
        tone: "positive",
        children: [
          { title: "乘数靠近 1/n（如 16.7%≈1/6、14.3%≈1/7）直接改除以 n" },
          { title: "精度不够时补正偏差（如 16.9% = 1/6 + 0.2%）" },
        ],
      },
      {
        title: "乘法拆分（凑整）",
        tone: "accent",
        children: [
          { title: "拆成 10%、5%、1%、50% 等好口算的整数倍叠加" },
          { title: "例：×14.8% = ×(15% − 0.2%) = 10% + 5% − 0.2%" },
        ],
      },
    ],
  },
  "zlx-c2-p3": {
    title: "本节思维导图 · 除法拆分与误差控制",
    rootTitle: "除法拆分 + 等比放缩",
    rootSubtitle: "看清选项间距决定截 2/3 位，控制放缩方向防翻车",
    branches: [
      {
        title: "除法拆分（化整）",
        tone: "accent",
        children: [
          { title: "拆出分母的 50%、10%、1% 整倍数快速定前两位" },
        ],
      },
      {
        title: "等比放缩与误差方向",
        tone: "positive",
        children: [
          { title: "分子分母同比例加减，商值保持不变" },
          { title: "分母变大商偏小、分母变小商偏大；同增同减误差相抵" },
        ],
      },
    ],
  },
  "zlx-c2-p4": {
    title: "本节思维导图 · 化除为乘、假设分配与 415",
    rootTitle: "基期/增量三大神算",
    rootSubtitle: "按 |R| 大小与是否贴近 1/n 自动分流选法",
    branches: [
      {
        title: "|R| ≤ 5%：化除为乘",
        tone: "accent",
        children: [
          { title: "B ÷ (1 ± r) ≈ B × (1 ∓ r)，误差仅 r² 级" },
        ],
      },
      {
        title: "R 贴近 ±1/n：415 份数法",
        tone: "mark",
        children: [
          { title: "A 占 n 份、X 占 1 份、B 占 n ± 1 份，一次除法双出 A 与 X" },
        ],
      },
      {
        title: "一般 R：假设分配",
        tone: "positive",
        children: [
          { title: "先抓整百 A₁ 算 X₁，再把余数 B' 二次分配，精算无死角" },
        ],
      },
    ],
  },
  "zlx-c3-p1": {
    title: "本节思维导图 · 基期量 A 三类考法",
    rootTitle: "基期量 A 全模型",
    rootSubtitle: "一般基期 → 间隔基期 → 基期和差",
    branches: [
      {
        title: "一般基期与间隔基期",
        tone: "accent",
        children: [
          { title: "一般基期 A = B ÷ (1 + R) = B − X" },
          { title: "间隔基期：先算 R间 = r₁ + r₂ + r₁r₂，再 B ÷ (1 + R间)" },
        ],
      },
      {
        title: "基期和差提速",
        tone: "positive",
        children: [
          { title: "先算现期和差，再结合增速大小判断基期和差偏大/偏小秒杀" },
          { title: "选项接近时用假设分配或拉平增长率外挂精算" },
        ],
      },
    ],
  },
  "zlx-c3-p2": {
    title: "本节思维导图 · 现期与后期预测 B",
    rootTitle: "现期 B 与后期预测",
    rootSubtitle: "分清「保持增量不变」与「保持增速不变」两大模型",
    branches: [
      {
        title: "增量不变（线性）",
        tone: "accent",
        children: [
          { title: "未来第 n 年 = 现期 B + n × 增量 X" },
        ],
      },
      {
        title: "增速不变（复利）",
        tone: "positive",
        children: [
          { title: "一年后 = B × (1 + R) = B² ÷ A（可化为 B + X + X·R 快速估算）" },
        ],
      },
    ],
  },
  "zlx-c3-p3": {
    title: "本节思维导图 · 增长量 X 全模型",
    rootTitle: "增长量 X 与增量比",
    rootSubtitle: "415 份数 + 假设分配 + 总增量可加性",
    branches: [
      {
        title: "单期增长量",
        tone: "accent",
        children: [
          { title: "X = B − A = B·R ÷ (1 + R)；|R|≈1/n 直接 B ÷ (n ± 1)" },
        ],
      },
      {
        title: "增量比与总增量",
        tone: "positive",
        children: [
          { title: "总增量 X总 = X₁ + X₂ + …（严禁拿平均增速错代）" },
          { title: "两期增量比可直接化简 (B₁/B₂) × (R₁/R₂) × [(1+R₂)/(1+R₁)]" },
        ],
      },
    ],
  },
  "zlx-c3-p4": {
    title: "本节思维导图 · 一般与间隔增长率",
    rootTitle: "一般 R 与间隔 R",
    rootSubtitle: "顺算 R间 = r₁ + r₂ + r₁r₂，逆算 r₂ = (R间 − r₁)/(1 + r₁)",
    branches: [
      {
        title: "一般增长率",
        tone: "accent",
        children: [
          { title: "R = X ÷ A = B ÷ A − 1；注意给 B、X 时分母是 B − X" },
        ],
      },
      {
        title: "间隔增长率正逆用",
        tone: "positive",
        children: [
          { title: "正用：隔 1 年直接 r₁ + r₂ + r₁r₂，乘积项用百化分估算" },
          { title: "逆用：已知间隔与其中一年，反求另一年勿忘除以 (1 + r₁)" },
        ],
      },
    ],
  },
  "zlx-c4-p2": {
    title: "本节思维导图 · 基期比重与隔级比重",
    rootTitle: "基期比重 / 隔级比重",
    rootSubtitle: "现期比重 × 增速调整因子，优先看大小方向秒杀",
    branches: [
      {
        title: "基期比重公式",
        tone: "accent",
        children: [
          { title: "基期比重 = (A/B) × (1 + b) ÷ (1 + a)" },
          { title: "a > b 则基期 < 现期；a < b 则基期 > 现期，先排 2 项" },
        ],
      },
      {
        title: "隔级比重",
        tone: "positive",
        children: [
          { title: "小部分占大整体 = 比重₁ × 比重₂（注意区分乘法与除法方向）" },
        ],
      },
    ],
  },
  "zlx-c4-p3": {
    title: "本节思维导图 · 两期比重趋势判定",
    rootTitle: "两期比重升降铁律",
    rootSubtitle: "a > b 上升、a < b 下降、a = b 不变（含逆运用）",
    branches: [
      {
        title: "正向速判",
        tone: "positive",
        children: [
          { title: "部分增速 a > 整体增速 b ⇒ 现期比重高于基期（上升）" },
          { title: "多一步：若未直接给整体增速 b，先用盐水估 b 或反推" },
        ],
      },
      {
        title: "逆向反推",
        tone: "accent",
        children: [
          { title: "题目告知「比重上升/下降」⇒ 立刻反推 a > b 或 a < b" },
        ],
      },
    ],
  },
  "zlx-c4-p4": {
    title: "本节思维导图 · 两期比重差与比值差",
    rootTitle: "比重差 vs 比值差",
    rootSubtitle: "比重差可秒「< |a−b| pp」，平均数/倍数比值差严禁套秒杀！",
    branches: [
      {
        title: "两期比重差三步",
        tone: "positive",
        children: [
          { title: "① 定升降：看 a − b 正负（秒排 2 项）" },
          { title: "② 定上界：因 A/B < 1 且 a > 0，差值绝对值必 < |a − b| 个百分点" },
          { title: "③ 精算：(A/B) × (a − b) ÷ (1 + a)" },
        ],
      },
      {
        title: "比值差红线",
        tone: "warning",
        children: [
          { title: "平均数/倍数变化量带单位且 A/B 常 > 1，必须套完整式精算" },
        ],
      },
    ],
  },
  "zlx-c5-p1": {
    title: "本节思维导图 · 盐水混合思想与三排序",
    rootTitle: "盐水三排序铁律",
    rootSubtitle: "整体增速居中，且偏向基期量更大的一方",
    branches: [
      {
        title: "核心识别词",
        tone: "accent",
        children: [
          { title: "进出口＝进+出、城乡＝城+乡、全年＝上半年+下半年、1–12月＝1–11月+12月" },
        ],
      },
      {
        title: "三排序结论",
        tone: "positive",
        children: [
          { title: "min(r₁, r₂) < R整体 < max(r₁, r₂)" },
          { title: "R整体 偏向基期量 A 更大者（现期量接近时可直接看现期近似）" },
        ],
      },
    ],
  },
  "zlx-c5-p2": {
    title: "本节思维导图 · 已知三 R 求量之比",
    rootTitle: "线段法反比求量比",
    rootSubtitle: "距离反比 ＝ 基期量之比 A₁ : A₂",
    branches: [
      {
        title: "线段法三步",
        tone: "accent",
        children: [
          { title: "写两边 r₁、r₂，中间放 R整体，算两段距离差 Δ₁、Δ₂" },
          { title: "交叉反比：A₁ : A₂ = |R₂ − R| : |R − R₁|" },
        ],
      },
      {
        title: "现期量比防坑",
        tone: "warning",
        children: [
          { title: "线段法求出的是基期量比！若题问现期量比须再乘 (1+r₁)/(1+r₂)" },
        ],
      },
    ],
  },
  "zlx-c6-p1": {
    title: "本节思维导图 · 比值大小比较全法",
    rootTitle: "分数比大小五件套",
    rootSubtitle: "先看量级与直除首位，再上趋势/双线/差分/基准线",
    branches: [
      {
        title: "快排三招",
        tone: "accent",
        children: [
          { title: "一大一小直接判（分子大且分母小必大）" },
          { title: "多分数排序优先用基准线（1/2、1/10、1）一刀切分档" },
          { title: "同增同减看变化率：分子增速 > 分母增速则变大（趋势法/双线法）" },
        ],
      },
      {
        title: "极近精判外挂",
        tone: "positive",
        children: [
          { title: "差分法：用差分数 (A₂−A₁)/(B₂−B₁) 替代大分数与小分数比较" },
        ],
      },
    ],
  },
  "zlx-c6-p2": {
    title: "本节思维导图 · 增量大小比较与追及",
    rootTitle: "增长量比较口诀",
    rootSubtitle: "大大则大、一大一小看倍数、多年反超看追及",
    branches: [
      {
        title: "单期增量比较",
        tone: "positive",
        children: [
          { title: "现期 B 大且增速 R 大 ⇒ 增长量 X 必大（大大则大）" },
          { title: "一大一小：近似比较 B×R（若两 R 相差悬殊，需补算 ÷(1+R) 修正）" },
        ],
      },
      {
        title: "追及超过年份",
        tone: "accent",
        children: [
          { title: "固定增量追及：年数 = 初始差值 ÷ 增量差（向上取整）" },
        ],
      },
    ],
  },
  "zlx-c7-p2": {
    title: "本节思维导图 · 现期/基期倍数与基期环比",
    rootTitle: "倍数与基期环比互通",
    rootSubtitle: "是几倍＝A/B，多几倍＝A/B−1；基期环比 R＝基期倍数−1",
    branches: [
      {
        title: "核心公式",
        tone: "accent",
        children: [
          { title: "现期倍数 = A ÷ B；多几倍 = A ÷ B − 1" },
          { title: "基期倍数 = (A/B) × (1 + b) ÷ (1 + a)" },
        ],
      },
      {
        title: "隐蔽转化",
        tone: "positive",
        children: [
          { title: "求基期增长率/基期环比：先求基期倍数再减 1，一步直出" },
        ],
      },
    ],
  },
  "zlx-c7-p3": {
    title: "本节思维导图 · 年均增长量与基期前推",
    rootTitle: "年均增长量 (末−基)/n",
    rootSubtitle: "最核心难点不在除法，而在辨别「基期是否往前推 1 年」",
    branches: [
      {
        title: "默认规则（不前推）",
        tone: "accent",
        children: [
          { title: "2020–2024 年均增量：基期 2020、末期 2024，年份差 n = 4" },
        ],
      },
      {
        title: "必须前推 1 年四大触发",
        tone: "warning",
        children: [
          { title: "五年规划期（如「十四五」2021–2025 须前推至 2020，n=5）" },
          { title: "措辞含「这几年/2021 至 2025 这五年」或图表专门给出前一年数据或江苏真题" },
        ],
      },
    ],
  },
  "zlx-c8-p2": {
    title: "本节思维导图 · 累计拆单月与双轴顺差套题",
    rootTitle: "成套实战进阶拆解",
    rootSubtitle: "警惕累计值/单月值切换、双纵轴刻度错读与进出口顺差",
    branches: [
      {
        title: "累计与单月切换",
        tone: "warning",
        children: [
          { title: "某月单月值 ＝ 1–M 月累计 − 1–(M−1) 月累计（1–2 月常合并）" },
          { title: "比较单月增速与累计增速，直接用盐水混合口诀秒判" },
        ],
      },
      {
        title: "双轴图防错",
        tone: "positive",
        children: [
          { title: "看清左轴对应柱状图还是折线图，单位是否不同（亿元 vs %）" },
        ],
      },
    ],
  },
  "zlx-c8-p3": {
    title: "本节思维导图 · 堆积图联动与综合冲刺",
    rootTitle: "堆积图与第 5 题逆序排查",
    rootSubtitle: "先复用前 4 题数据，再按 C/D → 找数 → 升降 → 精算提速",
    branches: [
      {
        title: "堆积柱状图读法",
        tone: "accent",
        children: [
          { title: "看清数字标的是「单段高度」还是「累计顶点高度」" },
        ],
      },
      {
        title: "综合分析第 5 题提速",
        tone: "positive",
        children: [
          { title: "优先查 C/D，先易后难（直接找数 → 趋势升降 → 简单加减 → 复杂基期/年均）" },
        ],
      },
    ],
  },
};

// ── 补齐 ziliaofenxi 缺失的 15 节无剧透步进微练 ────────────────────────────
const STEP_DRILL_SPECS: Record<string, DrillSpec> = {
  "zlx-c1-p1": {
    title: "无剧透方法微练 · 结构化扫材与审题排雷",
    intro: "演练 15 秒定位数据与识别时间/单位陷阱。",
    steps: [
      {
        prompt: "材料给的是「2025 年 1–10 月累计销售额与同比增速」，题干却问「2025 年 10 月当月销售额比上年同期……」。第一步必查什么？",
        options: [
          { key: "A", text: "立刻核对材料是否给了 1–9 月数据以作差求 10 月当月，绝不能直接拿 1–10 月累计代入！" },
          { key: "B", text: "直接用 1–10 月数据除以 10 当作 10 月值" },
          { key: "C", text: "忽略「当月」二字直接套累计值" },
        ],
        answer: "A",
        explanation: "「累计 ≠ 当月」是资料分析头号时间陷阱，读题必须圈出「累计/当月/季度」。",
      },
      {
        prompt: "四个选项分别为 A. 21.4%  B. 28.9%  C. 35.6%  D. 42.1%，除法截位最优策略是？",
        options: [
          { key: "A", text: "首位或次位间距极大（>10%），直接截两位口算即可 5 秒锁定" },
          { key: "B", text: "必须保留五位有效数字竖式精算" },
          { key: "C", text: "只能用假设分配做三轮" },
        ],
        answer: "A",
        explanation: "选项间距决定计算精度：大间距截两位秒算，才能把时间省给小间距精算题。",
      },
    ],
    summary: "先扫结构圈时间单位，再看选项间距选速算工具。",
  },
  "zlx-c1-p3": {
    title: "无剧透方法微练 · ABRX 字母与公式秒配",
    intro: "3 秒把文字问法翻译成标准 ABRX 表达式。",
    steps: [
      {
        prompt: "问「2024 年某省光伏发电量比上年增加多少亿千瓦时」，已知 2024 年量 B 与同比增速 R，对应公式是？",
        options: [
          { key: "A", text: "X = B · R ÷ (1 + R)" },
          { key: "B", text: "A = B ÷ (1 + R)" },
          { key: "C", text: "R = X ÷ A" },
        ],
        answer: "A",
        explanation: "问「增加多少（带单位）」求的是增长量 X = B·R/(1+R)。",
      },
      {
        prompt: "问「2025 年某行业出口额占总出口额的比重比上年同期上升或下降几个百分点」，对应核心公式是？",
        options: [
          { key: "A", text: "(A/B) × (a − b) ÷ (1 + a)" },
          { key: "B", text: "(a − b) ÷ (1 + b)" },
          { key: "C", text: "a + b + a × b" },
        ],
        answer: "A",
        explanation: "区分清：两期比重差为 (A/B)·(a−b)/(1+a)（单位百分点）；(a−b)/(1+b) 是平均数/比值增长率（单位 %）。",
      },
    ],
    summary: "看见问法秒出字母式，绝不把比重差和平均数增长率搞混。",
  },
  "zlx-c2-p1": {
    title: "无剧透方法微练 · 尾数法 vs 高位叠加",
    intro: "判断何时看末位秒杀，何时用高位叠加稳算。",
    steps: [
      {
        prompt: "精确加减算式 412.6 + 235.8 + 189.3 + 504.7，四个选项末位数字均不相同，最快算法是？",
        options: [
          { key: "A", text: "尾数法：只算 6 + 8 + 3 + 7 = 24 → 末位必为 4，3 秒秒杀！" },
          { key: "B", text: "从百位开始逐位精算" },
          { key: "C", text: "四舍五入取整百相加" },
        ],
        answer: "A",
        explanation: "精确加减且选项末位不同时，尾数法是最强秒杀工具（注意核对小数位数对齐）。",
      },
      {
        prompt: "若题目问「大约为多少」且选项为四舍五入后的近似值（如 1340 / 1380 / 1420 / 1460），还能用尾数法吗？",
        options: [
          { key: "A", text: "不能！近似数严禁尾数法，应直接用高位叠加（先加百位再加十位）" },
          { key: "B", text: "照样只看末位" },
          { key: "C", text: "改用百化分" },
        ],
        answer: "A",
        explanation: "尾数法仅限精确值；近似估算必须走高位叠加，从高位向低位锁定唯一区间。",
      },
    ],
    summary: "精确末位异→尾数秒杀；近似/估算→高位叠加。",
  },
  "zlx-c2-p2": {
    title: "无剧透方法微练 · 小分互换与乘法拆分",
    intro: "把难算的两位数乘法变成一步口算。",
    steps: [
      {
        prompt: "快速估算 4860 × 16.7%，最省力的转化是？",
        options: [
          { key: "A", text: "16.7% ≈ 1/6 ⇒ 4860 ÷ 6 = 810（一步口算直出）" },
          { key: "B", text: "列竖式硬算 4860 × 0.167" },
          { key: "C", text: "近似成 4860 × 20%" },
        ],
        answer: "A",
        explanation: "牢记 1/2–1/20 百化分，乘数落点贴近 1/n 时小分互换最快最准。",
      },
      {
        prompt: "计算 640 × 15.5%，用乘法拆分口算应拆成？",
        options: [
          { key: "A", text: "10%(64) + 5%(32) + 0.5%(3.2) = 99.2" },
          { key: "B", text: "640 × 16% = 102.4" },
          { key: "C", text: "640 ÷ 6 ≈ 106.7" },
        ],
        answer: "A",
        explanation: "利用 10% → 5%（折半）→ 0.5%（再退位），3 秒就能出精确值 99.2。",
      },
    ],
    summary: "贴近 1/n 走小分互换，一般乘法拆 10%/5%/1% 凑包子。",
  },
  "zlx-c2-p5": {
    title: "无剧透方法微练 · 选项极近时的假设思维",
    intro: "面对相差不足 1% 的极近选项，用整值代入反推锁定。",
    steps: [
      {
        prompt: "求某增长率或增长量，剩余两个选项为 B. 19.6% 和 C. 20.4%，判断临界线的最佳测试值是？",
        options: [
          { key: "A", text: "直接假设中间整值 20%（即 1/5）代入反推现期/基期，看实际值高于还是低于 20% 线" },
          { key: "B", text: "强行截两位直除" },
          { key: "C", text: "随机二选一" },
        ],
        answer: "A",
        explanation: "在两选项间挑一个最好算的整数界（如 20%、50%、1000）做单次乘法检验，比硬除快且零误差。",
      },
      {
        prompt: "若 B = 5980，R = 20%，要求增长量 X 且选项极近（990 vs 997 vs 1005），假设 X = 1000 反推可得？",
        options: [
          { key: "A", text: "若 X = 1000，则 A = 5000，需 B = 6000；现 B = 5980 略小于 6000，故 X 略小于 1000（选 997）" },
          { key: "B", text: "X 一定大于 1000" },
          { key: "C", text: "无法判断" },
        ],
        answer: "A",
        explanation: "整数反推能把 3 位有效数字差距看得一清二楚。",
      },
    ],
    summary: "选项咬死在 1% 以内时，挑中间整值代入反推，一锤定音。",
  },
  "zlx-c3-p1": {
    title: "无剧透方法微练 · 基期量 A 速分流",
    intro: "根据增速大小快速匹配基期求解最优路径。",
    steps: [
      {
        prompt: "已知现期 B = 8420，同比增速 R = 3.2%，求基期 A 最快的精算方式是？",
        options: [
          { key: "A", text: "化除为乘：|R| ≤ 5%，直接算 8420 × (1 − 3.2%) ≈ 8420 − 269 ≈ 8151" },
          { key: "B", text: "列 4 位长除法 8420 ÷ 1.032" },
          { key: "C", text: "按 1/20 = 5% 估" },
        ],
        answer: "A",
        explanation: "|R| ≤ 5% 时化除为乘误差仅 r² ≈ 0.1%，又快又准。",
      },
      {
        prompt: "求「2023 年基期」但材料给的是 2025 年现期以及 2025 年、2024 年两年同比增速 r₁、r₂，第一步先算？",
        options: [
          { key: "A", text: "间隔增长率 R间 = r₁ + r₂ + r₁r₂，再算 B ÷ (1 + R间)" },
          { key: "B", text: "直接 B ÷ (1 + r₁ + r₂) 忽略乘积项" },
          { key: "C", text: "B × (1 − r₁ − r₂)" },
        ],
        answer: "A",
        explanation: "间隔基期必须先合成 R间，避免连续除两次导致计算繁琐与误差累积。",
      },
    ],
    summary: "基期分流：|R|≤5% 化除为乘，隔年先算 R间，一般用假设分配/直除。",
  },
  "zlx-c3-p2": {
    title: "无剧透方法微练 · 增量不变 vs 增速不变求后期",
    intro: "一眼看穿题干问法，选对线性外推还是复利公式。",
    steps: [
      {
        prompt: "已知 2024 年为 500，2025 年为 600。若保持 2025 年「同比增量」不变，2027 年应为？",
        options: [
          { key: "A", text: "600 + 2 × 100 = 800" },
          { key: "B", text: "600 × 1.2² = 864" },
          { key: "C", text: "600 + 100 = 700" },
        ],
        answer: "A",
        explanation: "「增量不变」走等差线性：每年固定 +100，2025→2027 经 2 年得 800。",
      },
      {
        prompt: "同样条件（2024 年 500，2025 年 600），若改为保持 2025 年「同比增速（20%）」不变，2026 年应为？",
        options: [
          { key: "A", text: "B² ÷ A = 600 × 1.2 = 720（比线性 700 多出 X·R = 20）" },
          { key: "B", text: "700" },
          { key: "C", text: "750" },
        ],
        answer: "A",
        explanation: "保持增速不变时，次年增量也同速增长，B下 = B + X + X·R = 600 + 100 + 20 = 720。",
      },
    ],
    summary: "审清「增量不变」还是「增速不变」，差一字结果差一个复利项 X·R。",
  },
  "zlx-c3-p3": {
    title: "无剧透方法微练 · 增长量 415 与下降坑",
    intro: "避开负增长率（减少量）分母 n−1 的经典易错点。",
    steps: [
      {
        prompt: "已知现期 B = 4950，同比「下降 10%」（即 R = −1/10），求同比减少量？",
        options: [
          { key: "A", text: "4950 ÷ (10 − 1) = 4950 ÷ 9 = 550" },
          { key: "B", text: "4950 ÷ (10 + 1) = 450" },
          { key: "C", text: "4950 × 10% = 495" },
        ],
        answer: "A",
        explanation: "415 铁律：正增长除以 (n + 1)，负增长（下降）除以 (n − 1)！减少量一定大于 B·|R|。",
      },
      {
        prompt: "若已知甲增量 X₁ = 120、乙增量 X₂ = −35，且整体仅由甲乙构成，整体增长量 X总 为？",
        options: [
          { key: "A", text: "120 + (−35) = 85（增量具备严格可加性）" },
          { key: "B", text: "必须先算整体增速再求" },
          { key: "C", text: "120 + 35 = 155" },
        ],
        answer: "A",
        explanation: "部分增量带符号直接相加即等于整体增量，考场能省大量算力。",
      },
    ],
    summary: "正增 ÷(n+1)、负降 ÷(n−1)；总增量直接带符号相加。",
  },
  "zlx-c4-p1": {
    title: "无剧透方法微练 · 现期比重与饼状图秒杀",
    intro: "学会用「大头占比 + 大小顺序」5 秒秒杀饼状图。",
    steps: [
      {
        prompt: "四项数据分别为 420、280、180、120（总和 1000），选对应饼状图最先看哪两个锚点？",
        options: [
          { key: "A", text: "最大项 42%（略小于半圆 50%）+ 最小项 12%（约 1/8 圆）及顺时针大小顺序" },
          { key: "B", text: "用量角器算四项精确圆心角" },
          { key: "C", text: "只看颜色深浅" },
        ],
        answer: "A",
        explanation: "盯住 50%（半圆）、25%（直角）、12.5%（半直角）三个视觉基准线，5 秒排掉 3 项。",
      },
      {
        prompt: "已知部分 A = 360，占整体比重为 24%，求整体 B 应列式？",
        options: [
          { key: "A", text: "整体 B = 部分 ÷ 比重 = 360 ÷ 24% = 1500" },
          { key: "B", text: "360 × 24%" },
          { key: "C", text: "360 ÷ (1 + 24%)" },
        ],
        answer: "A",
        explanation: "比重三量知二求一：整体 = 部分 ÷ 比重，切忌把求整体错算成求基期。",
      },
    ],
    summary: "饼图盯半圆/直角基准线；比重三量牢记「部分＝整体×比重」。",
  },
  "zlx-c4-p2": {
    title: "无剧透方法微练 · 基期比重两步秒杀",
    intro: "先算现期比重再判升降方向，很多题根本不用硬算除法。",
    steps: [
      {
        prompt: "现期比重 A/B = 32.0%，部分增速 a = 18%，整体增速 b = 6%。不用精算就能直接判断基期比重？",
        options: [
          { key: "A", text: "因 a > b，现期高于基期，故基期比重一定小于 32.0%" },
          { key: "B", text: "基期比重一定大于 32.0%" },
          { key: "C", text: "等于 32.0%" },
        ],
        answer: "A",
        explanation: "基期比重 = (A/B)×(1+b)/(1+a)，因 1.06/1.18 < 1，直接淘汰所有 ≥32% 的选项！",
      },
      {
        prompt: "接上题，32.0% × (1.06 / 1.18) 快速估算的拆法是？",
        options: [
          { key: "A", text: "1.06/1.18 = 1 − 0.12/1.18 ≈ 1 − 10.2%，故 32% × (1 − 10.2%) ≈ 28.7%" },
          { key: "B", text: "32% − (18% − 6%) = 20%" },
          { key: "C", text: "32% + 12% = 44%" },
        ],
        answer: "A",
        explanation: "拆分分子 (1+b)/(1+a) = 1 − (a−b)/(1+a)，比直接乘除快一倍且精度极高。",
      },
    ],
    summary: "基期比重先比 a、b 定大小方向，再拆 1 − (a−b)/(1+a) 精准收尾。",
  },
  "zlx-c5-p1": {
    title: "无剧透方法微练 · 盐水混合三排序速判",
    intro: "不列复杂方程，用「居中偏大」直接秒杀混合增长率。",
    steps: [
      {
        prompt: "2025 年出口额 1200 亿（增速 12%），进口额 400 亿（增速 4%），问进出口总额同比增速最可能是？",
        options: [
          { key: "A", text: "居中（4%–12%），且出口基期约是进口 3 倍，强偏向 12%（约 10%）" },
          { key: "B", text: "居中点 8%" },
          { key: "C", text: "16%" },
        ],
        answer: "A",
        explanation: "区间居中排除 ≥12% 或 ≤4%，再按「偏向基期量大者」排除 ≤8%，直接锁定 10%。",
      },
      {
        prompt: "若已知 2025 年全年增速 7.5%，上半年增速 9.0%，则下半年增速必然满足？",
        options: [
          { key: "A", text: "必然小于 7.5%（整体 7.5% 必须夹在上下半年之间）" },
          { key: "B", text: "必然大于 9.0%" },
          { key: "C", text: "介于 7.5% 与 9.0% 之间" },
        ],
        answer: "A",
        explanation: "整体永远在两极之间：上半年在 7.5% 右边，下半年就一定在 7.5% 左边！",
      },
    ],
    summary: "见「整体＝部分1+部分2」立启盐水：整体居中、偏向基期量大者。",
  },
  "zlx-c5-p3": {
    title: "无剧透方法微练 · 知二 R 与量比求第三 R",
    intro: "结合线段反比精确算出缺失的第三增速。",
    steps: [
      {
        prompt: "全年 = 上半年 + 下半年。上半年基期量 200（增速 6%），下半年基期量 300（增速 11%），求全年增速 R？",
        options: [
          { key: "A", text: "量比 2:3 ⇒ 距离比 3:2，总距 5pp 占 5 份每份 1pp ⇒ R = 6% + 3% = 9%" },
          { key: "B", text: "6% + 2% = 8%" },
          { key: "C", text: "(6% + 11%) ÷ 2 = 8.5%" },
        ],
        answer: "A",
        explanation: "下半年量更大（300 > 200），所以全年 R 离 11% 更近（距 11% 仅 2pp，距 6% 为 3pp），得 9%。",
      },
      {
        prompt: "用盐水法反推某部分增速时，若题目只给了现期量且两增速相差不大（如 6% vs 9%），实操提速技巧是？",
        options: [
          { key: "A", text: "先用现期量比近似代基期量比算出估点，再微调方向（增速小者基期相对略大）" },
          { key: "B", text: "直接放弃该题" },
          { key: "C", text: "无视量比直接取两增速平均数" },
        ],
        answer: "A",
        explanation: "现期近似 + 方向微调是花生盐水最实用的考场提速手法。",
      },
    ],
    summary: "量比反过来就是距离比，算完一定复核「整体是否更靠近量大那头」。",
  },
  "zlx-c6-p2": {
    title: "无剧透方法微练 · 增长量比较两大判据",
    intro: "掌握「大大则大」与「一大一小比乘积」的秒杀边界。",
    steps: [
      {
        prompt: "比较甲（现期 420，增速 18%）与乙（现期 310，增速 11%）的同比增长量大小，需要算出来吗？",
        options: [
          { key: "A", text: "完全不用算！「大大则大」，甲现期大且增速大，增量必然大于乙" },
          { key: "B", text: "必须分别用 415 算出精确值" },
          { key: "C", text: "乙增量更大" },
        ],
        answer: "A",
        explanation: "X = B·R/(1+R) 是关于 B 和 R 的严格单调递增函数，双大直接秒杀！",
      },
      {
        prompt: "比较丙（现期 600，增速 8%）与丁（现期 200，增速 32%），一大一小怎么办？",
        options: [
          { key: "A", text: "先看 B×R 乘积相等（都是 48），但分母 1+R：丙分母 1.08 < 丁分母 1.32，故丙增量更大！" },
          { key: "B", text: "B×R 相等所以增量完全相等" },
          { key: "C", text: "丁增速高所以丁更大" },
        ],
        answer: "A",
        explanation: "一大一小当 B×R 接近时，分母 (1+R) 小的一方胜出！这是命题人最爱的精细比较点。",
      },
    ],
    summary: "大大则大直接秒；一大一小先比 B×R，乘积接近时增速小者（分母小）胜！",
  },
  "zlx-c7-p1": {
    title: "无剧透方法微练 · 平均数三问精准分流",
    intro: "彻底分清「现期平均数 / 基期平均数 / 平均数增长率」。",
    steps: [
      {
        prompt: "材料给「总收入（增速 a = 15%）与总人数（增速 b = 5%）」，问「2025 年人均收入比上年增长了百分之多少？」应套？",
        options: [
          { key: "A", text: "平均数增长率 = (a − b) ÷ (1 + b) = 10% ÷ 1.05 ≈ 9.5%" },
          { key: "B", text: "15% − 5% = 10%" },
          { key: "C", text: "(A/B) × (a − b) ÷ (1 + a)" },
        ],
        answer: "A",
        explanation: "问「平均数增长百分之几（无单位）」套 (a−b)/(1+b)，注意分母是 1 + b（份数增速）！",
      },
      {
        prompt: "如果题目改问「2025 年人均收入比上年增加了多少元（带单位）」，还能只用 (a−b)/(1+b) 吗？",
        options: [
          { key: "A", text: "不能！带单位求的是「两期平均数变化量」，必须套 (A/B)×(a−b)/(1+a)" },
          { key: "B", text: "照样套 (a−b)/(1+b)" },
          { key: "C", text: "直接用总收入减去总人数" },
        ],
        answer: "A",
        explanation: "看后缀一秒定生死：「%」→ (a−b)/(1+b)；「元/吨/万元」→ (A/B)·(a−b)/(1+a)。",
      },
    ],
    summary: "平均数先看后缀：无单位 % 走比值增长率，带单位走两期变化量。",
  },
  "zlx-c7-p2": {
    title: "无剧透方法微练 · 倍数词陷阱与基期环比",
    intro: "避开「是几倍 vs 多几倍」差 1 陷阱，打通基期环比快捷公式。",
    steps: [
      {
        prompt: "A = 450，B = 150。问「A 比 B 多几倍？」正确答案是？",
        options: [
          { key: "A", text: "2 倍（是 3 倍，多 3 − 1 = 2 倍）" },
          { key: "B", text: "3 倍" },
          { key: "C", text: "4 倍" },
        ],
        answer: "A",
        explanation: "「是几倍」= A/B；「多几倍/高几倍/增长几倍」= A/B − 1，永远先圈关键字！",
      },
      {
        prompt: "已知 2025 年 6 月产值 240（同比增 20%）、5 月产值 200（同比增 0%），求「2024 年 6 月产值环比增速」最快思路？",
        options: [
          { key: "A", text: "基期环比 = 基期倍数 − 1 = (240/200) × (1.00/1.20) − 1 = 1.2 × (1/1.2) − 1 = 0%" },
          { key: "B", text: "直接拿 20% − 0% = 20%" },
          { key: "C", text: "240 / 200 − 1 = 20%" },
        ],
        answer: "A",
        explanation: "「基期增长率 = 基期倍数 − 1」一步化简，常常出现神奇约分秒出答案。",
      },
    ],
    summary: "圈「是」还是「多」防差 1；求基期环比直接化为「基期倍数 − 1」。",
  },
};

export const ZILIAOFENXI_VISUAL_LABS: Readonly<
  Record<string, TeachInteractiveDrillBlockIR>
> = {
  "zlx-c4-p4": makeVisualLab(
    "zlx-c4-p4",
    "zlx-ratio-cagr-lab",
    "交互教具 · 两期比重差与年均增长率格尺法实验室",
  ),
};

// ── 补齐 zlx-c1-p3（原 2 题 → 5 题）核心公式辨识与数值校验微测 ──────────────
const EXTRA_ZLX_C1_P3_QUESTIONS: PracticeQuestionIR[] = [
  {
    id: "zlx-c1-p3-d01",
    courseKey: "ziliaofenxi",
    lessonId: "zlx-c1-p3",
    kind: "choice",
    methodHintTitle: "公式辨识 · 间隔增长率精确计算",
    sourceLabel: "教研方法微测",
    sourceTier: "handout-drill",
    isRealQuestion: false,
    isFiveOption: false,
    sourcePageNumbers: [],
    keypoints: ["资料分析 > 增长率 > 间隔增长率"],
    stem: "2025 年某高新区规上工业增加值同比增长 12%，增速比上年同期加快 2 个百分点。则 2025 年该高新区规上工业增加值比 2023 年增长约：",
    options: [
      {
        key: "A",
        text: "22.0%",
        note: "遗漏了间隔增长率的乘积项 r₁ × r₂ = 1.2%。",
        noteTone: "negative",
      },
      {
        key: "B",
        text: "23.2%",
        note: "2024 年增速 r₂ = 12% − 2% = 10%；R间 = 12% + 10% + 12%×10% = 23.2%，精确命中。",
        noteTone: "positive",
      },
      {
        key: "C",
        text: "26.0%",
        note: "把「加快 2 个百分点」误算成 2024 年增速 14%（12%+14%）。",
        noteTone: "negative",
      },
      {
        key: "D",
        text: "27.7%",
        note: "误以 r₂ = 14% 代入间隔公式（12%+14%+1.68%）。",
        noteTone: "negative",
      },
    ],
    answer: "B",
    analysis: [
      [{ text: "先求 2024 年增速：2025 年增速 12% 比上年加快 2 个百分点，故 r₂ = 12% − 2% = 10%（高减低加）。" }],
      [{ text: "代入间隔增长率公式：R间 = 12% + 10% + 12% × 10% = 22% + 1.2% = 23.2%，选 B。" }],
    ],
    hintTerms: { stem: ["同比增长 12%", "加快 2 个百分点", "比 2023 年增长"] },
    recognitionCategoryKey: "zlx-r",
  },
  {
    id: "zlx-c1-p3-d02",
    courseKey: "ziliaofenxi",
    lessonId: "zlx-c1-p3",
    kind: "choice",
    methodHintTitle: "公式辨识 · 两期比重差定性 + 定量上界秒杀",
    sourceLabel: "教研方法微测",
    sourceTier: "handout-drill",
    isRealQuestion: false,
    isFiveOption: false,
    sourcePageNumbers: [],
    keypoints: ["资料分析 > 比重 > 两期比重比较"],
    stem: "2025 年某市高新技术产品出口额为 320 亿元，同比增长 18%；全市外贸出口总额为 800 亿元，同比增长 12%。则 2025 年该市高新技术产品出口额占外贸出口总额的比重比上年同期：",
    options: [
      {
        key: "A",
        text: "上升约 2.0 个百分点",
        note: "a=18% > b=12% 上升；精确算 (320/800)×(6%)/1.18 = 0.4×6%/1.18 ≈ 2.03 个百分点，完美命中！",
        noteTone: "positive",
      },
      {
        key: "B",
        text: "下降约 2.0 个百分点",
        note: "方向判反：部分增速 18% > 整体增速 12%，比重必然上升。",
        noteTone: "negative",
      },
      {
        key: "C",
        text: "上升约 6.0 个百分点",
        note: "误用 |a − b| = 6 个百分点，忽略了乘以现期比重 0.4 与除以 (1+a)。",
        noteTone: "negative",
      },
      {
        key: "D",
        text: "下降约 6.0 个百分点",
        note: "方向与数值上界均错误。",
        noteTone: "negative",
      },
    ],
    answer: "A",
    analysis: [
      [{ text: "第一步定方向：部分增速 a = 18% > 整体增速 b = 12%，比重上升（排除 B、D）。" }],
      [{ text: "第二步定上界并精算：比重差必小于 |18% − 12%| = 6 个百分点（直接排除 C）；精算 0.4 × 6% ÷ 1.18 ≈ 2.03 个百分点，锁定 A。" }],
    ],
    hintTerms: { stem: ["同比增长 18%", "同比增长 12%", "比重", "比上年同期"] },
    recognitionCategoryKey: "zlx-prop",
  },
  {
    id: "zlx-c1-p3-d03",
    courseKey: "ziliaofenxi",
    lessonId: "zlx-c1-p3",
    kind: "choice",
    methodHintTitle: "公式辨识 · 比值（平均数）增长率计算",
    sourceLabel: "教研方法微测",
    sourceTier: "handout-drill",
    isRealQuestion: false,
    isFiveOption: false,
    sourcePageNumbers: [],
    keypoints: ["资料分析 > 平均数 > 平均数增长率"],
    stem: "2025 年某省粮食总产量同比增长 15%，同期粮食播种面积同比增长 5%。则 2025 年该省粮食单位面积产量同比增长约：",
    options: [
      {
        key: "A",
        text: "9.5%",
        note: "单产 = 总产量 ÷ 播种面积，r = (15% − 5%) ÷ (1 + 5%) = 10% ÷ 1.05 ≈ 9.52%，精准命中。",
        noteTone: "positive",
      },
      {
        key: "B",
        text: "10.0%",
        note: "直接用 15% − 5% 忘记除以分母 (1 + 5%)。",
        noteTone: "negative",
      },
      {
        key: "C",
        text: "8.7%",
        note: "把分母错代成 (1 + 15%) = 1.15（10% ÷ 1.15 ≈ 8.7%）。",
        noteTone: "negative",
      },
      {
        key: "D",
        text: "20.8%",
        note: "误套了乘积增长率 15% + 5% + 0.75%。",
        noteTone: "negative",
      },
    ],
    answer: "A",
    analysis: [
      [{ text: "单位面积产量 = 总产量 ÷ 播种面积，属于典型比值（平均数）增长率。" }],
      [{ text: "套公式 r = (a − b) ÷ (1 + b) = (15% − 5%) ÷ (1 + 5%) = 10% ÷ 1.05 ≈ 9.52%，选 A。" }],
    ],
    hintTerms: { stem: ["总产量同比增长 15%", "播种面积同比增长 5%", "单位面积产量", "同比增长"] },
    recognitionCategoryKey: "zlx-avg-cagr",
  },
];

export function resolveZiliaofenxiRecognitionCategoryKey(
  lessonId: string,
): string {
  if (lessonId === "zlx-c1-p2") return "zlx-concept";
  if (lessonId.startsWith("zlx-c1-")) return "zlx-ab";
  if (lessonId.startsWith("zlx-c2-")) return "zlx-speedcalc";
  if (lessonId === "zlx-c3-p3") return "zlx-x";
  if (lessonId === "zlx-c3-p4" || lessonId === "zlx-c3-p5") return "zlx-r";
  if (lessonId.startsWith("zlx-c3-")) return "zlx-ab";
  if (lessonId.startsWith("zlx-c4-")) return "zlx-prop";
  if (lessonId.startsWith("zlx-c5-")) return "zlx-salt";
  if (lessonId === "zlx-c6-p2") return "zlx-x";
  if (lessonId.startsWith("zlx-c6-")) return "zlx-compare";
  if (lessonId.startsWith("zlx-c7-")) return "zlx-avg-cagr";
  return "zlx-synthesis";
}

const ZLX_HINT_SIGNALS: readonly string[] = [
  "年均增长率",
  "年均增长",
  "间隔增长率",
  "比上年同期",
  "百分点",
  "同比增长",
  "同比下降",
  "环比增长",
  "增长量",
  "增长率",
  "平均",
  "比重",
  "占比",
  "几倍",
  "多几倍",
  "翻",
  "顺差",
  "逆差",
  "贡献率",
  "拉动",
  "累计",
  "估算",
  "基期",
  "现期",
  "约",
  "÷",
  "×",
  "%",
];

export function deriveZiliaofenxiHintTerms(
  stem: string | RawRichParagraph,
  existing?: RawQuestionHintTerms,
): RawQuestionHintTerms | undefined {
  if (existing && Object.keys(existing).length > 0) return existing;
  const plain = richTextToPlain(stem);
  if (!plain) return undefined;

  const hits: string[] = [];
  for (const sig of ZLX_HINT_SIGNALS) {
    if (plain.includes(sig) && !hits.some((h) => h.includes(sig))) {
      hits.push(sig);
      if (hits.length >= 4) break;
    }
  }
  if (hits.length === 0) {
    const numMatch = plain.match(/\d+(?:\.\d+)?/u);
    if (numMatch) hits.push(numMatch[0]);
  }
  return hits.length > 0 ? { stem: hits } : undefined;
}

export function injectZiliaofenxiTeachBlocks(
  lessonId: string,
  blocks: readonly TeachBlockIR[],
): TeachBlockIR[] {
  const out = [...blocks];

  const hasMindMap = out.some(
    (b) => b.type === "diagram" && b.diagramKind === "mind-map",
  );
  const mmSpec = MIND_MAP_SPECS[lessonId];
  if (!hasMindMap && mmSpec) {
    out.unshift(makeMindMap(lessonId, mmSpec));
  }

  const lab = ZILIAOFENXI_VISUAL_LABS[lessonId];
  if (lab && !out.some((b) => b.id === lab.id)) {
    const ctaIdx = out.findIndex(
      (b) => b.type === "interactive-drill" && b.drillKind === "cta-panel",
    );
    if (ctaIdx >= 0) out.splice(ctaIdx, 0, lab);
    else out.push(lab);
  }

  const hasStepDrill = out.some(
    (b) => b.type === "interactive-drill" && b.drillKind === "step-drill",
  );
  const sdSpec = STEP_DRILL_SPECS[lessonId];
  if (!hasStepDrill && sdSpec) {
    const ctaIdx = out.findIndex(
      (b) => b.type === "interactive-drill" && b.drillKind === "cta-panel",
    );
    if (ctaIdx >= 0) out.splice(ctaIdx, 0, makeStepDrill(lessonId, sdSpec));
    else out.push(makeStepDrill(lessonId, sdSpec));
  }

  return out;
}

export function appendZiliaofenxiExtraQuestions(
  lessonId: string,
  existing: readonly PracticeQuestionIR[],
): PracticeQuestionIR[] {
  if (lessonId !== "zlx-c1-p3") return [...existing];
  const seen = new Set(existing.map((q) => q.id));
  const merged = [...existing];
  for (const q of EXTRA_ZLX_C1_P3_QUESTIONS) {
    if (!seen.has(q.id)) merged.push(q);
  }
  return merged;
}
