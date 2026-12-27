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
  options: Array<{ key: string; text: string; note: string }>;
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
      options: s.options.map((o) => ({
        key: o.key,
        text: o.text,
        note: o.note,
      })),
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
  labKind:
    | "zlx-ratio-cagr-lab"
    | "zlx-compound-r-lab"
    | "zlx-fraction-compare-lab"
    | "zlx-increment-compare-lab",
  title: string,
  mode?: string,
): TeachInteractiveDrillBlockIR {
  const payload: VisualLabPayloadIR = {
    id: `${lessonId}-m3-lab-${labKind}`,
    type: "visual-lab",
    labKind,
    title,
    ...(mode ? { mode } : {}),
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
    title: "本节思维导图 · 除法三板斧与误差控制",
    rootTitle: "资料分析除法三板斧",
    rootSubtitle: "占比切块买包子 → 凑整通分等比缩 → 杂乱大数看选项截位",
    branches: [
      {
        title: "2.3.1 拆分法（占比快算）",
        tone: "accent",
        children: [
          { title: "分子 ≤ 分母时先切大块（10%/20%/25%/50%/100%）" },
          { title: "余数用包子法：分母左移两位 = 1% 单价，凑整包微调" },
        ],
      },
      {
        title: "2.3.2 等比放缩（同比例缩放）",
        tone: "positive",
        children: [
          { title: "分子分母同向按「分子/分母倍数」缩放，商值不变" },
          { title: "三大场景：分母凑整百整千、两分数交叉约分、两分数通分相减" },
        ],
      },
      {
        title: "2.3.3 截位直除与误差边界（大数兜底）",
        tone: "mark",
        children: [
          { title: "看最近两选项相对间距：>10% 截 2 位，<5%（首位同次位差≤首位）截 3 位" },
          { title: "同向抵消（=等比放缩）、反向放大；只改分母时按相反方向拉回" },
        ],
      },
    ],
    steps: [
      "排除 B/(1+R)（交 2.4 讲）",
      "分子≤分母优先拆分，分母近整/两分数走等比放缩",
      "杂乱大数扫选项间距定截 2/3 位（优先只截分母）",
      "只改分母时做误差方向反向拉回",
    ],
  },
  "zlx-c2-p4": {
    title: "本节思维导图 · 化除为乘、假设分配与 415",
    rootTitle: "基期/增量三大神算",
    rootSubtitle: "按 |R| 大小与是否贴近 1/n 自动分流选法",
    branches: [
      {
        title: "|R| ≤ 10%：化除为乘（负增长首选）",
        tone: "accent",
        children: [
          { title: "≤5% 可省 r² 直接 B×(1∓r)；5%–10% 带 r' = r ± r²（负加正减）" },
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
        title: "一般 R：假设分配（抓大放小）",
        tone: "positive",
        children: [
          { title: "逐层抓整千/整百把大数分完，将剩余待分配数 B' 压成小数" },
          { title: "最后一步速拆：R<20% 用 X≈B'R；25%/33%/50%/66% 按 4:1/3:1/2:1/3:2；≥80% 平分微调" },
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
          { title: "多一步（推基期）：比重上升 ⇒ 基期比重 < 现期；比重下降 ⇒ 基期比重 > 现期" },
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
    title: "本节思维导图 · 增量大小比较与顺差追及",
    rootTitle: "增长量比较与追及口诀",
    rootSubtitle: "大大则大、一大一小比乘积与分母、差值升降看增量追及",
    branches: [
      {
        title: "单期增量比较",
        tone: "positive",
        children: [
          { title: "现期 B 大且增速 R 大 ⇒ 增长量 X 必大（大大则大）" },
          { title: "一大一小：先比 B×R，乘积接近时增速小者（分母 1+R 小）胜出" },
        ],
      },
      {
        title: "追及问题（顺差/差值升降）",
        tone: "accent",
        children: [
          { title: "Δ(顺差) = X出 − X进：出口增量大则顺差扩大，进口增量大则顺差缩小" },
          { title: "无需先求基期顺差，直接比较两个增量大小一步秒判" },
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
    title: "本节思维导图 · 国考真题非整除估算与混合比重",
    rootTitle: "真实国考套题提速三板斧",
    rootSubtitle: "按选项间距果断截位、累计减新增退基期、混合比重居中秒判",
    branches: [
      {
        title: "非整除大数速算",
        tone: "accent",
        children: [
          { title: "先看选项间距定精度：分档大截两位秒算，近选项截三位或等比放缩" },
          { title: "先排首位/量级与正负符号，拒绝 6 位数硬列竖式" },
        ],
      },
      {
        title: "时间退基期与混合比重",
        tone: "warning",
        children: [
          { title: "给末期累计与当年新增求上年累计：先做「累计 − 新增」再列式" },
          { title: "判累计占比升降：当年新增占比 > 末期累计占比 ⇔ 比重上升" },
        ],
      },
    ],
  },
  "zlx-c8-p3": {
    title: "本节思维导图 · 多省大表定位与跨期复利冲刺",
    rootTitle: "多行大表 + 多期增速复盘",
    rootSubtitle: "区域分组高位加总、10% 基准线秒数、单位换算与跨期复利",
    branches: [
      {
        title: "多省大表高速汇总",
        tone: "accent",
        children: [
          { title: "先按区域划括号再高位叠加，判「超 10%」把全国总量左移一位瞪眼比" },
          { title: "紧盯单位换算（1 万吨 = 1000 万公斤），避免 10 倍量级失误" },
        ],
      },
      {
        title: "多期增速与第 5 题排雷",
        tone: "positive",
        children: [
          { title: "跨期复利必大于单利和，先加总得下界；警惕「只有增速缺基数」陷阱" },
          { title: "综合分析优先查 C/D，先复用前 4 题数据再按找数 → 升降 → 精算提速" },
        ],
      },
    ],
  },
};

// ── 补齐 ziliaofenxi 缺失的 15 节无剧透步进微练（答案均匀分布 10A/10B/10C） ──
const STEP_DRILL_SPECS: Record<string, DrillSpec> = {
  "zlx-c1-p1": {
    title: "无剧透方法微练 · 结构化扫材与审题排雷",
    intro: "演练 15 秒定位数据与识别时间/单位陷阱。",
    steps: [
      {
        prompt: "材料给的是「2025 年 1–10 月累计销售额与同比增速」，题干却问「2025 年 10 月当月销售额比上年同期……」。第一步必查什么？",
        options: [
          {
            key: "A",
            text: "直接用 1–10 月累计额除以 10，估算 10 月当月销售额",
            note: "错把月均当成当月：各月淡旺季波动很大，除以 10 只是前 10 个月月均值。",
          },
          {
            key: "B",
            text: "核对材料是否给出 1–9 月累计数据，通过作差求 10 月当月值",
            note: "正确！10 月当月 = 1–10 月累计 − 1–9 月累计，严防直接拿累计值代当月。",
          },
          {
            key: "C",
            text: "直接把 1–10 月累计增速与累计额代入当月公式估算",
            note: "口径错位：累计与当月是资料分析头号时间陷阱，不能直接混用。",
          },
        ],
        answer: "B",
        explanation: "「累计 ≠ 当月」是资料分析头号时间陷阱，读题必须圈出「累计/当月/季度」。",
      },
      {
        prompt: "四个选项分别为 A. 21.4%  B. 28.9%  C. 35.6%  D. 42.1%，除法截位最优策略是？",
        options: [
          {
            key: "A",
            text: "保留五位有效数字列竖式精算，避免任何截位误差",
            note: "严重超时：选项间距超 20%，硬算五位会浪费 30 秒以上。",
          },
          {
            key: "B",
            text: "使用假设分配连续做三轮拆解，再核对小数点后两位",
            note: "大炮打蚊子：大间距普通除法无需多轮假设分配。",
          },
          {
            key: "C",
            text: "选项间距极大（>10%），直接截两位有效数字口算锁定",
            note: "正确！大间距截两位误差 < 2%，5 秒就能稳稳锁定唯一选项。",
          },
        ],
        answer: "C",
        explanation: "选项间距决定计算精度：大间距截两位秒算，才能把时间省给小间距精算题。",
      },
    ],
    summary: "先扫结构圈时间单位，再看选项间距选速算工具。",
  },
  "zlx-c1-p3": {
    title: "无剧透方法微练 · ABRX 字母与互推公式秒配",
    intro: "3 秒把文字问法翻译成标准 ABRX 表达式，守住第一章基本功。",
    steps: [
      {
        prompt: "问「2024 年某省光伏发电量比上年增加多少亿千瓦时」，已知 2024 年量 B 与同比增速 R，对应公式是？",
        options: [
          {
            key: "A",
            text: "A = B ÷ (1 + R)",
            note: "这是求上年基期量 A，题干问的是「增加多少」（增长量 X）。",
          },
          {
            key: "B",
            text: "R = X ÷ A",
            note: "这是已知增量与基期求增速 R，而本题已给出 B 和 R。",
          },
          {
            key: "C",
            text: "X = B · R ÷ (1 + R)",
            note: "正确！已知现期 B 与增速 R 求增长量 X，直接套用 X = B·R/(1+R)。",
          },
        ],
        answer: "C",
        explanation: "问「增加多少（带单位）」求的是增长量 X = B·R/(1+R)。",
      },
      {
        prompt: "已知 2025 年某市快递业务量为现期 B、比上年增加 X（正增长），求 2025 年同比增长率 R 的标准列式是？",
        options: [
          {
            key: "A",
            text: "R = X ÷ B",
            note: "高频失分坑！增长率分母必须是基期量 A，拿现期 B 作分母会把增速算小。",
          },
          {
            key: "B",
            text: "R = X ÷ (B − X)",
            note: "正确！先由基期 A = B − X 求出基期量，再算 R = X ÷ A = X ÷ (B − X)。",
          },
          {
            key: "C",
            text: "R = X ÷ (B + X)",
            note: "加减方向搞反：正增长时去年基期比今年现期小，应为 B − X 而非 B + X。",
          },
        ],
        answer: "B",
        explanation: "ABRX 知二求二铁律：增速 R 永远以基期 A 为分母；仅给 B、X 时，务必先还原 A = B − X。",
      },
    ],
    summary: "看见问法秒定所求字母，牢记增速分母永远是基期 A = B − X。",
  },
  "zlx-c2-p1": {
    title: "无剧透方法微练 · 尾数法 vs 高位叠加",
    intro: "判断何时看末位秒杀，何时用高位叠加稳算。",
    steps: [
      {
        prompt: "精确加减算式 412.6 + 235.8 + 189.3 + 504.7，四个选项末位数字均不相同，最快算法是？",
        options: [
          {
            key: "A",
            text: "尾数法：只算 6 + 8 + 3 + 7 = 24，锁定末位为 4 的选项",
            note: "正确！精确加减且选项末位各异、小数位数一致时，尾数法 3 秒直出。",
          },
          {
            key: "B",
            text: "从百位到个位逐位列竖式求和再对照选项",
            note: "白白多算前三位，完全浪费了末位不同的秒杀特征。",
          },
          {
            key: "C",
            text: "四舍五入取整百为 400 + 200 + 200 + 500 = 1300",
            note: "整百估算误差过大，且未利用末位唯一的精确信息。",
          },
        ],
        answer: "A",
        explanation: "精确加减且选项末位不同时，尾数法是最强秒杀工具（注意核对小数位数对齐）。",
      },
      {
        prompt: "若题目问「大约为多少」且选项为四舍五入后的近似值（如 1340 / 1380 / 1420 / 1460），应选用？",
        options: [
          {
            key: "A",
            text: "照样只算末位数字，直接用尾数法锁定选项",
            note: "踩红线！近似选项已四舍五入，末位数字全部失真，严禁使用尾数法。",
          },
          {
            key: "B",
            text: "放弃尾数法，改用高位叠加从百位向十位逐层锁定区间",
            note: "正确！先加最高位定大盘，再加次高位进位修正，稳准锁唯一区间。",
          },
          {
            key: "C",
            text: "把四个数都先转化成百化分再相加",
            note: "百化分用于乘除速算，不适用于多项加减求和。",
          },
        ],
        answer: "B",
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
          {
            key: "A",
            text: "列竖式硬算 4860 × 0.167 的三位乘法",
            note: "耗时过长，错过明显的百化分特征值 16.7%。",
          },
          {
            key: "B",
            text: "利用 16.7% ≈ 1/6，直接口算 4860 ÷ 6 = 810",
            note: "正确！16.7% 与 1/6（16.67%）极度贴近，小分互换 2 秒口算直出 810。",
          },
          {
            key: "C",
            text: "把 16.7% 粗估成 20%，先算 4860 × 20% = 972",
            note: "相对误差高达 20%，实战极易直接选错相邻选项。",
          },
        ],
        answer: "B",
        explanation: "牢记 1/2–1/20 百化分，乘数落点贴近 1/n 时小分互换最快最准。",
      },
      {
        prompt: "计算 640 × 15.5%，用乘法拆分口算应拆成？",
        options: [
          {
            key: "A",
            text: "10%(64) + 5%(32) + 0.5%(3.2) = 99.2",
            note: "正确！先取 10%，折半得 5%，再退一位得 0.5%，3 秒精确出 99.2。",
          },
          {
            key: "B",
            text: "近似成 640 × 16% = 102.4",
            note: "多算了 0.5%（偏大 3.2），遇到 3% 间距选项就会失误。",
          },
          {
            key: "C",
            text: "强套 1/6 算 640 ÷ 6 ≈ 106.7",
            note: "15.5% 距 16.7% 偏离超过 7%，不能直接套 1/6。",
          },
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
          {
            key: "A",
            text: "直接截两位有效数字做直除估算",
            note: "两选项相对间距约 4%，截两位误差可能超 2%，极易跨线判反。",
          },
          {
            key: "B",
            text: "分别把 19.6% 和 20.4% 逐一代入原式做两次四位乘法",
            note: "计算量翻倍且 19.6/20.4 都不好口算，不如取中间整数线测一次。",
          },
          {
            key: "C",
            text: "假设中间整值 20%（1/5）代入反推，判断真实值高于还是低于 20% 线",
            note: "正确！挑两项之间的整数界做单次乘法检验，快且零舍入误差。",
          },
        ],
        answer: "C",
        explanation: "在两选项间挑一个最好算的整数界（如 20%、50%、1000）做单次乘法检验，比硬除快且零误差。",
      },
      {
        prompt: "若 B = 5980，R = 20%，要求增长量 X 且选项极近（990 vs 997 vs 1005），假设 X = 1000 反推可得？",
        options: [
          {
            key: "A",
            text: "X = 1000 对应 A = 5000、B = 6000；因实际 B = 5980 略小，故 X 略小于 1000（选 997）",
            note: "正确！5980 比 6000 仅少 20（约 0.33%），故 X 比 1000 少约 3.3，精准锁 997。",
          },
          {
            key: "B",
            text: "X = 1000 对应 B = 6000；因 5980 < 6000，故 X 必然大于 1000（选 1005）",
            note: "单调方向判反！R 固定时，X 与 B 成正比，B 更小则 X 也更小。",
          },
          {
            key: "C",
            text: "B 与 6000 差 20，故直接 1000 − 20 = 980（选 990）",
            note: "把现期差值 20 错当成了增量差值！增量只占现期的 1/6，差额应是 20 ÷ 6 ≈ 3.3。",
          },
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
          {
            key: "A",
            text: "列四位长除法硬算 8420 ÷ 1.032",
            note: "过于繁琐：|R| 仅 3.2% 时无需长除，化除为乘口算更快。",
          },
          {
            key: "B",
            text: "化除为乘：|R| ≤ 5% 可省 r²，直接算 8420 × (1 − 3.2%) ≈ 8151",
            note: "正确！|R| ≤ 5% 时 r² ≈ 0.1%，直接 B×(1−r) 误差仅千分之一，几秒锁答案。",
          },
          {
            key: "C",
            text: "把 3.2% 近似成 5%（1/20），算 8420 ÷ 21 估增量",
            note: "3.2% 与 5% 偏差近 1.8 个百分点，基期会偏低约 140。",
          },
        ],
        answer: "B",
        explanation: "|R| ≤ 5% 时化除为乘可省 r²（误差约 0.1%）；5%–10% 补上 r' = r ± r²（负加正减）同样又快又准。",
      },
      {
        prompt: "求「2023 年基期」但材料给的是 2025 年现期以及 2025 年、2024 年两年同比增速 r₁、r₂，第一步先算？",
        options: [
          {
            key: "A",
            text: "直接算 B ÷ (1 + r₁ + r₂)，忽略乘积项",
            note: "漏掉复利乘积项 r₁r₂，当两增速较大时会导致明显偏差。",
          },
          {
            key: "B",
            text: "直接算 B × (1 − r₁ − r₂) 一步出基期",
            note: "仅在 r₁、r₂ 极小时粗略近似，且未先合成间隔增速，易放大误差。",
          },
          {
            key: "C",
            text: "先合成间隔增长率 R间 = r₁ + r₂ + r₁r₂，再算 B ÷ (1 + R间)",
            note: "正确！把两步连除合并为一次基期计算，省时且精度可控。",
          },
        ],
        answer: "C",
        explanation: "间隔基期必须先合成 R间，避免连续除两次导致计算繁琐与误差累积。",
      },
    ],
    summary: "基期分流：|R|≤10%（≤5% 可省 r²）化除为乘，隔年先算 R间，一般用假设分配/直除。",
  },
  "zlx-c3-p2": {
    title: "无剧透方法微练 · 增量不变 vs 增速不变求后期",
    intro: "一眼看穿题干问法，选对线性外推还是复利公式。",
    steps: [
      {
        prompt: "已知 2024 年为 500，2025 年为 600。若保持 2025 年「同比增量」不变，2027 年应为？",
        options: [
          {
            key: "A",
            text: "600 + 2 × 100 = 800",
            note: "正确！「增量不变」走等差线性：每年固定 +100，经 2 年得 800。",
          },
          {
            key: "B",
            text: "600 × 1.2² = 864",
            note: "审题串型！这是「保持增速不变」的复利算式，不是增量不变。",
          },
          {
            key: "C",
            text: "600 + 100 = 700",
            note: "年数算少 1 年！700 是 2026 年的值，题干问的是 2027 年。",
          },
        ],
        answer: "A",
        explanation: "「增量不变」走等差线性：每年固定 +100，2025→2027 经 2 年得 800。",
      },
      {
        prompt: "同样条件（2024 年 500，2025 年 600），若改为保持 2025 年「同比增速（20%）」不变，2026 年应为？",
        options: [
          {
            key: "A",
            text: "700",
            note: "错按增量不变来算，漏掉了次年新增复利部分 100 × 20% = 20。",
          },
          {
            key: "B",
            text: "750",
            note: "高估过多：600 × 1.2 = 720，而非 600 × 1.25。",
          },
          {
            key: "C",
            text: "600 × (1 + 20%) = 720",
            note: "正确！增速不变时次年为 B × (1 + R) = 600 × 1.2 = 720。",
          },
        ],
        answer: "C",
        explanation: "保持增速不变时，次年增量也同速增长，B下 = B × (1 + R) = 600 × 1.2 = 720。",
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
          {
            key: "A",
            text: "4950 ÷ (10 + 1) = 450",
            note: "掉进正负符号坑！除以 (n+1) 适用于正增长，下降必须除以 (n−1)。",
          },
          {
            key: "B",
            text: "4950 × 10% = 495",
            note: "拿现期 B 错当基期 A 直接乘 10%，漏除了 (1 − 10%)。",
          },
          {
            key: "C",
            text: "4950 ÷ (10 − 1) = 550",
            note: "正确！下降 1/n 时基期 10 份、现期 9 份、减少量 1 份，直接 4950 ÷ 9 = 550。",
          },
        ],
        answer: "C",
        explanation: "415 铁律：正增长除以 (n + 1)，负增长（下降）除以 (n − 1)！减少量一定大于 B·|R|。",
      },
      {
        prompt: "若已知甲增量 X₁ = 120、乙增量 X₂ = −35，且整体仅由甲乙构成，整体增长量 X总 为？",
        options: [
          {
            key: "A",
            text: "必须先分别反推出基期和整体增速才能计算",
            note: "绕远路：增长量直接满足严格可加性，无需反推基期。",
          },
          {
            key: "B",
            text: "120 + (−35) = 85",
            note: "正确！部分增长量带符号直接相加即等于整体增长量。",
          },
          {
            key: "C",
            text: "120 + 35 = 155",
            note: "丢了负号：乙为同比减少 35，汇总整体增量时必须带负号相抵。",
          },
        ],
        answer: "B",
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
          {
            key: "A",
            text: "按 12 点逆时针依次核对四项扇区的先后位置",
            note: "方向读反！标准饼状图默认从 12 点钟方向顺时针排列。",
          },
          {
            key: "B",
            text: "最大项 42%（略小于半圆）、最小项 12%（约 1/8 圆）与 12 点顺时针顺序",
            note: "正确！盯紧 50%/25%/12.5% 钟面基准线和顺时针顺序，5 秒排掉 3 项。",
          },
          {
            key: "C",
            text: "逐项精确算出四项百分比到小数点后两位再比圆心角",
            note: "考场完全来不及，饼图靠基准线与相邻倍数即可快排。",
          },
        ],
        answer: "B",
        explanation: "饼图默认从 12 点钟方向顺时针排列，盯住 50%/25%/12.5% 基准线与相邻倍数即可 5 秒排 3 项。",
      },
      {
        prompt: "已知部分 A = 360，占整体比重为 24%，求整体 B 应列式？",
        options: [
          {
            key: "A",
            text: "360 ÷ 24% = 1500",
            note: "正确！由「部分 = 整体 × 比重」反推得「整体 = 部分 ÷ 比重」。",
          },
          {
            key: "B",
            text: "360 × 24% = 86.4",
            note: "乘除方向反了：整体必然大于部分 360，绝不可能是 86.4。",
          },
          {
            key: "C",
            text: "360 ÷ (1 + 24%) ≈ 290.3",
            note: "公式串型：这是求基期量 B/(1+R)，不是由比重反求整体。",
          },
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
          {
            key: "A",
            text: "因 a > b，现期高于基期，故基期比重一定小于 32.0%",
            note: "正确！基期比重 = (A/B)×(1+b)/(1+a)，因 1.06/1.18 < 1，可秒排所有 ≥32% 选项。",
          },
          {
            key: "B",
            text: "因 a > b，部分增长更快，故基期比重一定大于 32.0%",
            note: "时间方向反了！今年比重上升，说明去年（基期）比重比今年更小。",
          },
          {
            key: "C",
            text: "基期比重与现期比重相等，仍为 32.0%",
            note: "只有 a = b 时两期比重才相等。",
          },
        ],
        answer: "A",
        explanation: "基期比重 = (A/B)×(1+b)/(1+a)，因 1.06/1.18 < 1，直接淘汰所有 ≥32% 的选项！",
      },
      {
        prompt: "接上题，快速估算 32.0% × (1.06 / 1.18) 最稳妥的化简思路是？",
        options: [
          {
            key: "A",
            text: "直接相减 32% − (18% − 6%) = 20%",
            note: "误把增速差直接当作比重差，忽略了乘以现期比重 32% 的缩放。",
          },
          {
            key: "B",
            text: "32% + (18% − 6%) = 44%",
            note: "不仅方向加反，还把增速差直接叠加到了比重上。",
          },
          {
            key: "C",
            text: "拆成 32% × (1 − 0.12/1.18) ≈ 32% × (1 − 10.2%) ≈ 28.7%",
            note: "正确！也可等比放缩将 1.18 缩 10% 至 1.06、同步将 32% 缩 10% 得 28.8%。",
          },
        ],
        answer: "C",
        explanation: "拆分 (1+b)/(1+a) = 1 − (a−b)/(1+a) 或等比放缩，都比硬算乘除快一倍且精度极高。",
      },
    ],
    summary: "基期比重先比 a、b 定大小方向，再拆项或等比放缩精准收尾。",
  },
  "zlx-c5-p1": {
    title: "无剧透方法微练 · 盐水混合三排序速判",
    intro: "不列复杂方程，用「居中偏大」直接秒杀混合增长率。",
    steps: [
      {
        prompt: "2025 年出口额 1200 亿（增速 12%），进口额 400 亿（增速 4%），问进出口总额同比增速最可能是？",
        options: [
          {
            key: "A",
            text: "16%",
            note: "错把两增速直接相加：整体增速必然严格夹在 4% 与 12% 之间。",
          },
          {
            key: "B",
            text: "居中中点 8%",
            note: "忽略了量级权重：只有出口与进口基期量相等时才会落在正中点 8%。",
          },
          {
            key: "C",
            text: "介于 8%–12% 之间且强偏向 12%（约 10%）",
            note: "正确！整体居中排除 ≤4%/≥12%，出口基期约是进口 3 倍故偏向 12%，约 10%。",
          },
        ],
        answer: "C",
        explanation: "区间居中排除 ≥12% 或 ≤4%，再按「偏向基期量大者」排除 ≤8%，直接锁定 10%。",
      },
      {
        prompt: "若已知 2025 年全年增速 7.5%，上半年增速 9.0%，则下半年增速必然满足？",
        options: [
          {
            key: "A",
            text: "必然小于 7.5%",
            note: "正确！整体 7.5% 必须夹在上下半年之间，上半年在右侧 9.0%，下半年必在左侧 < 7.5%。",
          },
          {
            key: "B",
            text: "必然大于 9.0%",
            note: "若下半年也 > 9.0%，全年增速必高于 9.0%，不可能被拉到 7.5%。",
          },
          {
            key: "C",
            text: "介于 7.5% 与 9.0% 之间",
            note: "若两半都 ≥ 7.5%，整体只能高于 7.5%，无法居中。",
          },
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
          {
            key: "A",
            text: "8.0%",
            note: "把距离反比写成了正比！量更大的下半年（300）离全年增速应更近而非更远。",
          },
          {
            key: "B",
            text: "9.0%",
            note: "正确！量比 2:3 ⇒ 距离比 3:2，总距 5pp 拆 3pp 和 2pp ⇒ 6% + 3% = 9.0%。",
          },
          {
            key: "C",
            text: "8.5%",
            note: "直接取了算术平均 (6%+11%)/2，忽略了下半年基期量更大。",
          },
        ],
        answer: "B",
        explanation: "下半年量更大（300 > 200），所以全年 R 离 11% 更近（距 11% 仅 2pp，距 6% 为 3pp），得 9%。",
      },
      {
        prompt: "用盐水法估整体增速时，若只给现期量且两增速相差不大（如 6% vs 9%），最稳妥的考场提速手法是？",
        options: [
          {
            key: "A",
            text: "直接拿现期量比算出结果作为精确答案，无需检查偏移方向",
            note: "近选项易翻车：现期代基期会向增速大的一侧漂移，必须留心方向。",
          },
          {
            key: "B",
            text: "无视量比直接取两增速中点",
            note: "量比悬殊时取中点误差极大。",
          },
          {
            key: "C",
            text: "先用现期量比近似算出估点，再微调方向（真值更偏向增速小者）",
            note: "正确！现期估点快出范围，再借「增速小者基期相对略大」把偏移修回。",
          },
        ],
        answer: "C",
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
        prompt: "比较甲（现期 420，增速 18%）与乙（现期 310，增速 11%）的同比增长量大小，最快判断是？",
        options: [
          {
            key: "A",
            text: "不用计算，按「大大则大」直接判甲增量更大",
            note: "正确！X = B·R/(1+R) 对 B、R 均严格递增，现期大且增速大必更大。",
          },
          {
            key: "B",
            text: "必须先用 415 或假设分配分别算出甲乙精确增量",
            note: "白耗时间：双大场景 1 秒瞪眼即可锁定，严禁动笔硬算。",
          },
          {
            key: "C",
            text: "乙的分母 1+11% 更小，因此乙的增长量更大",
            note: "只盯分母忽略了分子 B·R 悬殊：420×18% 远超 310×11%。",
          },
        ],
        answer: "A",
        explanation: "X = B·R/(1+R) 是关于 B 和 R 的严格单调递增函数，双大直接秒杀！",
      },
      {
        prompt: "比较丙（现期 600，增速 8%）与丁（现期 200，增速 24%），一大一小如何快速定胜负？",
        options: [
          {
            key: "A",
            text: "两者 B×R 乘积都是 48，因此丙丁增长量完全相等",
            note: "漏看了分母 (1+R)！B×R 只是分子，分母 1.08 与 1.24 并不相等。",
          },
          {
            key: "B",
            text: "B×R 均为 48，但丙分母 1.08 < 丁分母 1.24，故丙增量更大",
            note: "正确！X丙 = 48/1.08 ≈ 44.4 > X丁 = 48/1.24 ≈ 38.7，乘积相近时低增速大基数胜。",
          },
          {
            key: "C",
            text: "丁增速 24% 是丙的 3 倍，增速占主导，故丁增量更大",
            note: "忽略了现期倍数也是 3 倍（600/200=3）且高增速把分母 1+R 拉大到 1.24。",
          },
        ],
        answer: "B",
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
          {
            key: "A",
            text: "直接相减 15% − 5% = 10%",
            note: "漏除分母 (1 + b)！这是最常见粗算错误，正确分母应为 1.05。",
          },
          {
            key: "B",
            text: "套两期变化量公式 (A/B) × (a − b) ÷ (1 + a)",
            note: "公式串型：该式求的是带单位的变化量（元），本题问的是增长率（%）。",
          },
          {
            key: "C",
            text: "套平均数增长率 (a − b) ÷ (1 + b) = 10% ÷ 1.05 ≈ 9.5%",
            note: "正确！问平均数增长百分之几（无单位），直接套 (a−b)/(1+b)。",
          },
        ],
        answer: "C",
        explanation: "问「平均数增长百分之几（无单位）」套 (a−b)/(1+b)，注意分母是 1 + b（份数增速）！",
      },
      {
        prompt: "如果题目改问「2025 年人均收入比上年增加了多少元（带单位）」，应切换为？",
        options: [
          {
            key: "A",
            text: "两期平均数变化量：(A/B) × (a − b) ÷ (1 + a)",
            note: "正确！带具体单位（元/吨/万元）必须求两期变化量，且分母是 1 + a。",
          },
          {
            key: "B",
            text: "继续套 (a − b) ÷ (1 + b) 再乘以 100",
            note: "量纲错误：(a−b)/(1+b) 是百分率，不是具体金额变化量。",
          },
          {
            key: "C",
            text: "直接用总收入增量减去总人数增量",
            note: "单位都不同（亿元 vs 万人），绝不能直接相减。",
          },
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
          {
            key: "A",
            text: "3 倍",
            note: "踩进「是几倍 vs 多几倍」差 1 坑！A 是 B 的 3 倍，但比 B 多 2 倍。",
          },
          {
            key: "B",
            text: "2 倍",
            note: "正确！「多几倍/高几倍」= A/B − 1 = 450/150 − 1 = 2 倍。",
          },
          {
            key: "C",
            text: "4 倍",
            note: "加反了 1：多几倍应减 1 而非加 1。",
          },
        ],
        answer: "B",
        explanation: "「是几倍」= A/B；「多几倍/高几倍/增长几倍」= A/B − 1，永远先圈关键字！",
      },
      {
        prompt: "已知 2025 年 6 月产值 240（同比增 20%）、5 月产值 200（同比增 0%），求「2024 年 6 月产值环比增速」最快思路？",
        options: [
          {
            key: "A",
            text: "先求基期倍数再减 1：(240/200) × (1.00/1.20) − 1 = 0%",
            note: "正确！基期环比 = 基期倍数 − 1，1.2 × (1/1.2) 恰好约分等于 1，减 1 得 0%。",
          },
          {
            key: "B",
            text: "直接拿两月同比增速相减：20% − 0% = 20%",
            note: "概念混淆：同比增速之差不是基期环比增速。",
          },
          {
            key: "C",
            text: "直接算现期环比：240 / 200 − 1 = 20%",
            note: "漏了基期时间词！20% 是 2025 年 6 月现期环比，题干问的是 2024 年 6 月。",
          },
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
  "zlx-c3-p4": makeVisualLab(
    "zlx-c3-p4",
    "zlx-compound-r-lab",
    "交互教具 · 间隔增长率面积与逆算破界实验室",
    "interval",
  ),
  "zlx-c3-p5": makeVisualLab(
    "zlx-c3-p5",
    "zlx-compound-r-lab",
    "交互教具 · 占比杠杆与日历天数乘积实验室",
    "ratio-product",
  ),
  "zlx-c4-p4": makeVisualLab(
    "zlx-c4-p4",
    "zlx-ratio-cagr-lab",
    "交互教具 · 两期比重差滑杆实验室",
    "share-diff",
  ),
  "zlx-c6-p1": makeVisualLab(
    "zlx-c6-p1",
    "zlx-fraction-compare-lab",
    "交互教具 · 比值大小比较同源射线与双线淘汰实验室",
  ),
  "zlx-c6-p2": makeVisualLab(
    "zlx-c6-p2",
    "zlx-increment-compare-lab",
    "交互教具 · 增量等高面反转与顺差追及实验室",
  ),
  "zlx-c7-p1": makeVisualLab(
    "zlx-c7-p1",
    "zlx-ratio-cagr-lab",
    "交互教具 · 两期平均数变化量与增长率对比实验室",
    "avg-ratio",
  ),
  "zlx-c7-p4": makeVisualLab(
    "zlx-c7-p4",
    "zlx-ratio-cagr-lab",
    "交互教具 · 年均增长率格尺法实验室",
    "cagr",
  ),
};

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
  _lessonId: string,
  existing: readonly PracticeQuestionIR[],
): PracticeQuestionIR[] {
  return [...existing];
}
