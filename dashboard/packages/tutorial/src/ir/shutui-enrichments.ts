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
  TeachCalloutBlockIR,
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

interface DeepNoteSpec {
  title: string;
  points: string[];
}

function makeMindMap(lessonId: string, spec: MindMapSpec): TeachDiagramBlockIR {
  return {
    id: `${lessonId}-m4-mindmap`,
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
            title: "数推破题步奏",
            steps: spec.steps.map((title) => ({ title })),
          },
        }
      : {}),
    modeToggle: { defaultMode: "full" },
  };
}

function makeDeepNote(
  lessonId: string,
  spec: DeepNoteSpec,
): TeachCalloutBlockIR {
  return {
    id: `${lessonId}-m4-deepnote`,
    type: "callout",
    tone: "key-point",
    title: spec.title,
    points: spec.points.map((text) => ({ content: [{ text }] })),
    showBullet: true,
  };
}

function makeStepDrill(
  lessonId: string,
  spec: DrillSpec,
): TeachInteractiveDrillBlockIR {
  const payload: RawStepDrillBlock = {
    id: `${lessonId}-m4-stepdrill`,
    type: "step-drill",
    preserveInTeach: true,
    title: spec.title,
    intro: [[{ text: spec.intro }]],
    steps: spec.steps.map((s, idx) => ({
      id: `${lessonId}-m4-sd-${idx + 1}`,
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
  labKind: "st-sequence-lab",
  title: string,
): TeachInteractiveDrillBlockIR {
  const payload: VisualLabPayloadIR = {
    id: `${lessonId}-m4-lab-${labKind}`,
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

// ── 补齐 shutui 缺失的 13 节思维导图（c1-p2 已有，共达 14/14） ──────────────
const MIND_MAP_SPECS: Record<string, MindMapSpec> = {
  "shutui-c1-p1": {
    title: "本节思维导图 · 广东数推考情与 25/26 新趋势",
    rootTitle: "广东数推 5 题稳拿 4–5 题",
    rootSubtitle: "5 道题 3–4 分钟拿下，全卷 ROI 最高的送分板块",
    branches: [
      {
        title: "广东四大核心家族",
        tone: "accent",
        children: [
          { title: "多级作差（含正负交替）与分数数列（含分子减分母）" },
          { title: "机械拆分（数位运算/移位）与分组/递推/图形数阵" },
        ],
      },
      {
        title: "考场时间红线",
        tone: "positive",
        children: [
          { title: "常规题 35–45 秒速出；卡壳超 75 秒快查「3 的倍数/奇偶」或暂跳" },
        ],
      },
    ],
  },
  "shutui-c2-p1": {
    title: "本节思维导图 · 多级作差与正负交替",
    rootTitle: "单向缓变 → 先作差",
    rootSubtitle: "相邻项变化平缓（<2 倍），最多作 2–3 次差必现原形",
    branches: [
      {
        title: "常规多级作差",
        tone: "accent",
        children: [
          { title: "一级差 → 等差/等比/质数/平方/周期" },
          { title: "二级差 → 等差/等比/周期（注意：别忘把差加回原数列！）" },
        ],
      },
      {
        title: "正负交替作差",
        tone: "positive",
        children: [
          { title: "一增一减平缓震荡：查负公比等比差（如 −32, +16, −8, +4）或周期差" },
        ],
      },
    ],
  },
  "shutui-c2-p2": {
    title: "本节思维导图 · 作商、作和与作积数列",
    rootTitle: "倍数作商 · 震荡作和 · 0/1 作积",
    rootSubtitle: "根据相邻项比例和符号特征 3 秒切入对应运算",
    branches: [
      {
        title: "作商数列",
        tone: "accent",
        children: [
          { title: "明显整倍或半整数倍（×1.5、×2.5、×3）→ 后项 ÷ 前项" },
        ],
      },
      {
        title: "作和与作积",
        tone: "positive",
        children: [
          { title: "正负震荡起伏小 → 相邻两项相加（常见和为等比/平方/立方）" },
          { title: "含 0、1、简单分数且作差商无果 → 试相邻作积" },
        ],
      },
    ],
  },
  "shutui-c2-p3": {
    title: "本节思维导图 · 递推数列反推大法",
    rootTitle: "圈最大项反推前两项",
    rootSubtitle: "看增速定倍数/乘积框架，留小修正项看等差/常数/循环",
    branches: [
      {
        title: "一阶/二阶倍增递推",
        tone: "accent",
        children: [
          { title: "圈出最大三个数（如 25, 52, 107），先试 2 倍加减修正（2aₙ + k）" },
          { title: "三项和/差递推：aₙ₊₂ = k·aₙ₊₁ + m·aₙ + c" },
        ],
      },
      {
        title: "陡增乘积/方递推",
        tone: "positive",
        children: [
          { title: "末项突增至百千级 → 试 aₙ·aₙ₊₁ ± c 或 aₙ² ± aₙ₊₁" },
        ],
      },
    ],
  },
  "shutui-c2-p4": {
    title: "本节思维导图 · 幂次、修正与负幂次",
    rootTitle: "幂次数列三法则",
    rootSubtitle: "避开 1 拆唯一项，突现分数立刻想负指数 a⁻¹",
    branches: [
      {
        title: "标准与修正幂次",
        tone: "accent",
        children: [
          { title: "熟背 1–20 平方、1–10 立方、2¹–2¹⁰ 与周边 ±1/±2 修正" },
          { title: "底数与指数反向变化（如 1⁶, 2⁵, 3⁴, 4³, 5², 6¹）" },
        ],
      },
      {
        title: "负幂次核心信号",
        tone: "positive",
        children: [
          { title: "整数列末尾突然出现 1/a（如 16, 8, 4, 2, 1, 1/2 或 1/7）⇒ 指数递减跨过 0 变负！" },
        ],
      },
    ],
  },
  "shutui-c3-p1": {
    title: "本节思维导图 · 奇偶分组与前后对称分组",
    rootTitle: "项数 ≥7 或双括号 → 先分奇偶",
    rootSubtitle: "奇偶两条独立子列互不干扰，先查最简单的一列",
    branches: [
      {
        title: "奇偶分组（最高频）",
        tone: "positive",
        children: [
          { title: "奇数位（1,3,5,7）单独成规律，偶数位（2,4,6,8）单独成规律" },
          { title: "双括号题 95% 走奇偶分组，逐个锁死" },
        ],
      },
      {
        title: "前后对称分组",
        tone: "accent",
        children: [
          { title: "首尾相加相等（a₁+aₙ = a₂+aₙ₋₁）或首尾成倍" },
        ],
      },
    ],
  },
  "shutui-c3-p2": {
    title: "本节思维导图 · 相邻分组与小数内部分组",
    rootTitle: "二二 / 三三分组 + 符号拆两边",
    rootSubtitle: "8/10 项试两两配对，带小数点/根号直接左右拆分",
    branches: [
      {
        title: "相邻打包分组",
        tone: "accent",
        children: [
          { title: "8/10 项两两一组（组内作差/和/商/积）；9/12 项三三一组" },
        ],
      },
      {
        title: "内部分组（标点/符号）",
        tone: "positive",
        children: [
          { title: "小数数列：整数部分一列、小数部分一列，或「整数与小数各位运算」" },
          { title: "根式/幂次符/正负号数列：把符号内外拆成两条简单数列" },
        ],
      },
    ],
  },
  "shutui-c3-p3": {
    title: "本节思维导图 · 分数数列反约分与通分",
    rootTitle: "分子分母单调化 → 反约分",
    rootSubtitle: "遇到被约掉的「突降项」或夹在中间的整数，立刻卡区间反约分",
    branches: [
      {
        title: "反约分破口",
        tone: "positive",
        children: [
          { title: "分子或分母整体递增，唯独中间 1–2 项突然变小（或成整数）→ 乘 2/3/4 还原！" },
        ],
      },
      {
        title: "通分与分子统一",
        tone: "accent",
        children: [
          { title: "分母有明显最小公倍数 → 统一分母看分子；分子全是小整数 → 统一分子看分母" },
        ],
      },
    ],
  },
  "shutui-c3-p4": {
    title: "本节思维导图 · 分数联动递推与分子减分母",
    rootTitle: "广义分数两大新考法",
    rootSubtitle: "分母暴涨查联动递推，含大质数直接查「分子 ± 分母」",
    branches: [
      {
        title: "分子分母联动递推",
        tone: "accent",
        children: [
          { title: "新分子 ＝ 旧分母，新分母 ＝ 旧分子 + 旧分母（或 2 倍加减）" },
        ],
      },
      {
        title: "广东高频：分子 − 分母",
        tone: "positive",
        children: [
          { title: "出现大质数（67/29/17 等无法约分）⇒ 立刻算「分子 − 分母」或「分子 + 分母」看等差/等比！" },
        ],
      },
    ],
  },
  "shutui-c3-p5": {
    title: "本节思维导图 · 机械拆分（内部数位运算）",
    rootTitle: "多位数忽大忽小 → 拆数位",
    rootSubtitle: "把三/四位数当成独立数字零件：求和、对半劈、截首位",
    branches: [
      {
        title: "各位求和与积",
        tone: "accent",
        children: [
          { title: "各位数字之和成恒定常数、等差或等比（如 125→8, 234→9, 343→10）" },
        ],
      },
      {
        title: "内部结构拆解",
        tone: "positive",
        children: [
          { title: "四位数对半劈成前两位与后两位做差/商/和" },
          { title: "三位数看「百位 + 个位 = 十位」或「前两位 ± 末位」" },
        ],
      },
    ],
  },
  "shutui-c3-p6": {
    title: "本节思维导图 · 机械拆分（外部对应与移位新法）",
    rootTitle: "跨项数位对应与 25/26 新法",
    rootSubtitle: "竖着对齐看百/十/个位各自成列，警惕首位移末位循环",
    branches: [
      {
        title: "外部按位对应",
        tone: "accent",
        children: [
          { title: "所有项位数相同（如全是三位数），把百位、十位、个位拆成 3 条独立数列" },
        ],
      },
      {
        title: "广东 25/26 创新考法",
        tone: "positive",
        children: [
          { title: "数位循环移位（如 1231 → 2311 → 3112）" },
          { title: "前缀递推配末位周期循环" },
        ],
      },
    ],
  },
  "shutui-c4-p1": {
    title: "本节思维导图 · 表格与圆圈/三角图形数阵",
    rootTitle: "图形数阵两步破口",
    rootSubtitle: "有中心凑中心、无中心看对角；表格先盯特殊数与正交线",
    branches: [
      {
        title: "表格型数阵",
        tone: "accent",
        children: [
          { title: "先按行看，再按列看；出现小数/负数/平方数作为优先切入行" },
          { title: "出现自然数列（1,2,3,4）常暗示正交方向（行/列）运算" },
        ],
      },
      {
        title: "圆圈 / 三角数阵",
        tone: "positive",
        children: [
          { title: "有中心数：用周围数字通过加减乘除/公倍数凑出中心数" },
          { title: "无中心数：上下/左右/对角两两配对做和差倍积，至少验 2 组以上！" },
        ],
      },
    ],
  },
  "shutui-c4-p2": {
    title: "本节思维导图 · 特殊数列与因数分解兜底",
    rootTitle: "常规全失效 → 三大兜底招",
    rootSubtitle: "因式分解两列积、全列整除公因子与奇偶交替",
    branches: [
      {
        title: "因数分解两列积",
        tone: "accent",
        children: [
          { title: "每个数拆成 aₙ × bₙ（如 0×1, 1×3, 2×5, 3×7…），两因子各自成简单数列" },
          { title: "含 0、质数或特殊合数可帮快速锁定唯一拆法" },
        ],
      },
      {
        title: "考场 20 秒止损兜底",
        tone: "positive",
        children: [
          { title: "查全列整除性（如全为 3 或 7 的倍数）与奇偶交替，结合选项秒排" },
        ],
      },
    ],
  },
};

// ── 14 节正文深度扩写 ──────────────────────────────────────────────────────
const DEEP_NOTES: Record<string, DeepNoteSpec> = {
  "shutui-c1-p1": {
    title: "深度拓展 · 广东数推 3 秒外形扫描清单",
    points: [
      "一眼辨外貌：看到图形走数阵；看到分数走通分/反约分/分子减分母；看到 ≥7 项或双括号直接奇偶分组；看到多位数忽大忽小走机械拆分。",
      "无明显外形特征时：单向缓增先作差（80% 常规题 2 次差出解）；倍数感强作商；陡增看递推与幂次。",
    ],
  },
  "shutui-c1-p2": {
    title: "深度拓展 · 基础数列双解辨析（必防经典坑）",
    points: [
      "经典双解①：「3, 5, 7, ( )」——等差选 9 vs 奇质数选 11，必须结合选项决定；若 9 和 11 同在选项，通常还有第 5 项锁唯一解。",
      "经典双解②：「20, 21, 22, ( )」——自然数列选 23 vs 合数列跳过质数 23 选 24，看到连续自然数连着前段合数时立刻结合选项辨析！",
      "牢记 100 内 25 个质数，特别注意 1 既不是质数也不是合数，51=3×17、57=3×19、87=3×29、91=7×13 是高频伪质数！",
    ],
  },
  "shutui-c2-p1": {
    title: "深度拓展 · 多级作差提速与回代验算",
    points: [
      "作差方向保持严格统一（一律后减前），出现负数照常保留负号绝不随意取绝对值。",
      "若一次差像「−32, 16, −8, 4, −2」呈现正负交替减半，直接按公比 q = −1/2 推下一差为 +1。",
      "算完二级差务必逐步加回一级差、再加回原数列，最后扫一眼尾数与选项精确对齐。",
    ],
  },
  "shutui-c2-p2": {
    title: "深度拓展 · 作商、作和与作积识别红线",
    points: [
      "作商数列常见商列：1, 1.5, 2, 2.5, 3 或 2, 3, 4, 5 或等比公比；若整除不尽但接近整倍，立刻转向「倍增递推」。",
      "作和数列招牌特征：数列里有正有负、先降后升（如 −2, 3, 1, 4, 5 或 −1, 2, 7, 14），相邻两项相加常得平方、立方或等比。",
    ],
  },
  "shutui-c2-p3": {
    title: "深度拓展 · 递推数列「圈三数法」实操",
    points: [
      "永远从数列末尾最大的三个数下手（大数倍数唯一、干扰少），先定粗框架（a+b、2a+b、a×b），再看余数/修正项规律。",
      "三项递推（a₁+a₂+a₃=a₄）信号：常规两项和差怎么试都差一点，但前三项加起来刚好贴近第 4 项！",
    ],
  },
  "shutui-c2-p4": {
    title: "深度拓展 · 幂次修正「唯一写法」锚点表",
    points: [
      "避开 0、1、4、9、16、64 等多解数，优先拆 26(5²+1/3³−1)、63(8²−1/4³−1)、124(5³−1)、215(6³−1)、342(7³−1) 这类高辨识锚点。",
      "遇到「分数在整数列末尾突然出现」或「倒数对称」（如 1/9, 1/3, 1, 3, 9），立刻写成统一底数的递增/递减整数次幂！",
    ],
  },
  "shutui-c3-p1": {
    title: "深度拓展 · 奇偶分组与对称分组防漏技巧",
    points: [
      "项数达到 7 项及以上（含括号）时，先用铅笔把奇数项画圈、偶数项画横线，视觉上彻底隔离两条子列。",
      "若奇数项与偶数项各自都看不出常规等差/等比，立刻检查「同一组奇偶对的差或和」（转向相邻两两分组）。",
    ],
  },
  "shutui-c3-p2": {
    title: "深度拓展 · 小数与根式数列的拆分优先级",
    points: [
      "小数数列两步走：① 先把整数部分与小数部分拆成两列各自看；② 若各自无规律，看「整数部分 ± 小数部分（或小数各位和）」是否恒定/递增！",
      "根式数列统一把根号外面的系数平方塞回根号内（如 2√3 = √12），转化为纯根号内整数数列立刻一目了然。",
    ],
  },
  "shutui-c3-p3": {
    title: "深度拓展 · 反约分「卡区间」秒杀法",
    points: [
      "把分子单列、分母单列：如分母为 3, 6, ( ), 24, 48，中间出现整数 1/2 或 2 时，直接按相邻区间把分母扩倍至 12 即可现形！",
      "广东真题极爱把「1」藏在分数列中间（如 2/3, 5/6, 1, 11/12），把 1 改写成 8/8 或 9/9 或 10/10 按单调趋势一卡即中。",
    ],
  },
  "shutui-c3-p4": {
    title: "深度拓展 · 分数大质数与分子分母联动",
    points: [
      "当分数列里冒出 17、29、41、67 等大质数且无法通分反约分时，第一时间算「分子 − 分母」或「分子 + 分母」，广东近 3 年多次以此设题！",
      "联动递推常见模板：后项分子 = 前项分母，后项分母 = 前项分子 + 前项分母（斐波那契型分数列）。",
    ],
  },
  "shutui-c3-p5": {
    title: "深度拓展 · 机械拆分内部运算四招",
    points: [
      "看到三位数/四位数忽大忽小（无单调趋势），直接跳过作差，按序检查：① 各位之和；② 对半劈（前2位与后2位做差/商）；③ 首位与余位关系；④ 奇偶位之和相等。",
      "若每项均为四位数且前两位与后两位恰好成倍数或等差（如 2412, 3618, 4824），2 秒锁定对半劈！",
    ],
  },
  "shutui-c3-p6": {
    title: "深度拓展 · 外部数位对应与循环移位",
    points: [
      "竖排对齐法：把多位数上下排成一列，分别纵看百位、十位、个位，常常各是一条极简单的等差或周期列。",
      "循环移位识别：相邻项由完全相同的几个数字换顺序组成（如 1234 → 2341 → 3412），一眼看穿无需任何计算。",
    ],
  },
  "shutui-c4-p1": {
    title: "深度拓展 · 图形数阵避坑原则",
    points: [
      "数阵题最怕「用第 1 个图凑出巧合公式，第 2 个图没验就套第 3 个图」——必须至少在 2 组完整图/2 行上 100% 成立才能作答！",
      "三角/圆圈数阵若外围三个数大小悬殊，优先用「大数 ÷ 小数 ± 另一数」或「两数之和 × 另一数」往中心数凑。",
    ],
  },
  "shutui-c4-p2": {
    title: "深度拓展 · 因数分解与 20 秒兜底检验",
    points: [
      "因数分解标志：数列里同时出现 0、质数与明显合数（如 0, 9, 32, 75, 144 = 0×2², 1×3², 2×4², 3×5², 4×6²）。",
      "考场实在超时（>75 秒）兜底三扫：全列是否都被 3 整除？奇偶是否交替？选项里是否有唯一质数/合数？",
    ],
  },
};

// ── 14 节无剧透步进微练 ──────────────────────────────────────────────────
const STEP_DRILL_SPECS: Record<string, DrillSpec> = {
  "shutui-c1-p1": {
    title: "无剧透方法微练 · 3 秒外形分流反射",
    intro: "不计算，只凭外形特征 3 秒锁定数列所属家族。",
    steps: [
      {
        prompt: "看到数列「12, 19, 15, 22, 18, 25, 21, ( )」（共 8 项且一高一低震荡），第一顺位切入思路是？",
        options: [
          { key: "A", text: "分组数列（项数 ≥7：奇偶分组 12,15,18,21 与 19,22,25,(28)，或两两作差均为 7）" },
          { key: "B", text: "幂次修正" },
          { key: "C", text: "机械拆分" },
        ],
        answer: "A",
        explanation: "≥7 项直接先查奇偶或两两分组，3 秒直出 28！",
      },
      {
        prompt: "看到数列「2142, 3264, 1428, 4182, ( )」（四位数忽大忽小），第一顺位切入思路是？",
        options: [
          { key: "A", text: "机械拆分（对半劈：21×2=42、32×2=64、14×2=28、41×2=82，后两位＝前两位×2！）" },
          { key: "B", text: "多级作差" },
          { key: "C", text: "作商数列" },
        ],
        answer: "A",
        explanation: "多位数无单调性且忽大忽小，100% 先走机械拆分。",
      },
    ],
    summary: "先扫外形定家族，再动笔算，绝不盲目从作差硬磨。",
  },
  "shutui-c1-p2": {
    title: "无剧透方法微练 · 质合数列与十步判定树",
    intro: "快速识破伪质数与合数列基础模型。",
    steps: [
      {
        prompt: "下列哪个数是「伪质数」（其实是合数）？",
        options: [
          { key: "A", text: "91（91 = 7 × 13，广东/联考最爱考的伪质数！）" },
          { key: "B", text: "89" },
          { key: "C", text: "97" },
        ],
        answer: "A",
        explanation: "熟记高频伪质数：51=3×17、57=3×19、87=3×29、91=7×13。",
      },
      {
        prompt: "数列「24, 25, 26, 27, 28, ( )」作为连续合数列，下一项是？",
        options: [
          { key: "A", text: "30（29 是质数必须跳过，28 之后的下一个合数是 30）" },
          { key: "B", text: "29" },
          { key: "C", text: "31" },
        ],
        answer: "A",
        explanation: "连续合数列必须精准跳过中间夹杂的质数（29、31 均为质数），故下一项为 30！",
      },
    ],
    summary: "熟背质合数列与伪质数，十步判定树第一眼不走弯路。",
  },
  "shutui-c2-p1": {
    title: "无剧透方法微练 · 多级作差与正负交替",
    intro: "实战演练二级差与负公比交替差。",
    steps: [
      {
        prompt: "数列「5, 8, 14, 23, 35, ( )」，作一次差得「3, 6, 9, 12」，下一项为？",
        options: [
          { key: "A", text: "50（下一差为 15，35 + 15 = 50）" },
          { key: "B", text: "47" },
          { key: "C", text: "53" },
        ],
        answer: "A",
        explanation: "一级差成公差 3 的等差数列，回代 35 + 15 = 50。",
      },
      {
        prompt: "数列「64, 32, 48, 40, 44, ( )」，后减前作差得「−32, +16, −8, +4」，下一项为？",
        options: [
          { key: "A", text: "42（下一差为 −2，44 + (−2) = 42）" },
          { key: "B", text: "46" },
          { key: "C", text: "40" },
        ],
        answer: "A",
        explanation: "正负交替减半（q = −1/2）是广东近两年高频多级作差变式！",
      },
    ],
    summary: "后减前保留符号，平缓震荡查负公比等比差。",
  },
  "shutui-c2-p2": {
    title: "无剧透方法微练 · 作商与作和实战",
    intro: "一眼识别半整倍作商与正负作和数列。",
    steps: [
      {
        prompt: "数列「4, 4, 6, 12, 30, ( )」，后项÷前项得「1, 1.5, 2, 2.5」，下一项为？",
        options: [
          { key: "A", text: "90（下一商为 3，30 × 3 = 90）" },
          { key: "B", text: "60" },
          { key: "C", text: "75" },
        ],
        answer: "A",
        explanation: "公差 0.5 的等差商列（1, 1.5, 2, 2.5, 3）是作商最高频模板。",
      },
      {
        prompt: "数列「−2, 11, 5, 20, 16, ( )」先增后减起伏明显，相邻两项相加依次得「9, 16, 25, 36」（即 3², 4², 5², 6²），下一项为？",
        options: [
          { key: "A", text: "33（下一和为 7² = 49，49 − 16 = 33）" },
          { key: "B", text: "31" },
          { key: "C", text: "35" },
        ],
        answer: "A",
        explanation: "正负或微幅震荡作差无果时，相邻作和常直接蹦出平方/立方/等比数列！",
      },
    ],
    summary: "整/半整倍走作商，震荡无果立试相邻作和。",
  },
  "shutui-c2-p3": {
    title: "无剧透方法微练 · 圈大数反推递推关系",
    intro: "用末尾最大三项 5 秒定出递推公式。",
    steps: [
      {
        prompt: "数列「2, 5, 11, 23, 47, ( )」，圈最大三数 11, 23, 47 反推规律是？",
        options: [
          { key: "A", text: "aₙ₊₁ = 2aₙ + 1 ⇒ 47 × 2 + 1 = 95" },
          { key: "B", text: "aₙ₊₁ = 2aₙ − 1 ⇒ 93" },
          { key: "C", text: "aₙ₊₁ = 3aₙ − 10" },
        ],
        answer: "A",
        explanation: "23×2+1=47、11×2+1=23，100% 吻合。",
      },
      {
        prompt: "数列「1, 2, 4, 7, 13, 24, ( )」，作差无果，观察 1+2+4=7、2+4+7=13、4+7+13=24，下一项是？",
        options: [
          { key: "A", text: "44（三项和递推：7 + 13 + 24 = 44）" },
          { key: "B", text: "37" },
          { key: "C", text: "48" },
        ],
        answer: "A",
        explanation: "两项和差差一点点时，立刻检查三项和递推！",
      },
    ],
    summary: "递推先圈最大数定倍数框架，再验修正项或三项和。",
  },
  "shutui-c2-p4": {
    title: "无剧透方法微练 · 幂次修正与负幂次识别",
    intro: "用高频幂次锚点与负指数信号秒杀陡增数列。",
    steps: [
      {
        prompt: "数列「7, 26, 63, 124, 215, ( )」，先拆高辨识锚点 26、63、124、215 可立得？",
        options: [
          { key: "A", text: "2³−1, 3³−1, 4³−1, 5³−1, 6³−1 ⇒ 7³ − 1 = 342" },
          { key: "B", text: "7³ + 1 = 344" },
          { key: "C", text: "343" },
        ],
        answer: "A",
        explanation: "看见 26(27−1)、63(64−1)、124(125−1)、215(216−1) 瞬间锁定 (n+1)³ − 1！",
      },
      {
        prompt: "数列「32, 16, 8, 4, 2, 1, ( )」或「1/8, 1/4, 1/2, 1, 2, ( )」，或「1, 32, 81, 64, 25, ( ), 1」，其中「1, 32, 81, 64, 25, ( ), 1」的幂次拆法是？",
        options: [
          { key: "A", text: "1⁶, 2⁵, 3⁴, 4³, 5², 6¹, 7⁰ ⇒ 括号内为 6¹ = 6" },
          { key: "B", text: "10" },
          { key: "C", text: "12" },
        ],
        answer: "A",
        explanation: "「先陡升后陡降且夹杂 81/64/25/32」是「底数递增、指数递减」经典变底变指幂次！",
      },
    ],
    summary: "拆唯一锚点锁幂次，陡升后降查反向变底变指，突现分数查负指数。",
  },
  "shutui-c3-p1": {
    title: "无剧透方法微练 · 奇偶分组与首尾对称",
    intro: "训练双括号奇偶拆分与首尾对称求和。",
    steps: [
      {
        prompt: "双括号题「3, 5, 6, 10, 9, 15, ( ), ( )」，按奇偶位拆开得？",
        options: [
          { key: "A", text: "奇位 3, 6, 9, (12)；偶位 5, 10, 15, (20) ⇒ 填 12 和 20" },
          { key: "B", text: "填 15 和 18" },
          { key: "C", text: "填 12 和 18" },
        ],
        answer: "A",
        explanation: "双括号题 95% 走奇偶分组，画圈隔离立得双解。",
      },
      {
        prompt: "数列「2, 5, 9, 14, 18, 22, 25, ( )」若首尾成对称和（如 2+28=30, 5+25=30, 9+21=30），当 8 项常规奇偶无果时应快查？",
        options: [
          { key: "A", text: "前后首尾对称求和/作差（a₁+aₙ、a₂+aₙ₋₁ 是否恒定或成规律）" },
          { key: "B", text: "立刻放弃该题" },
          { key: "C", text: "改查三次方" },
        ],
        answer: "A",
        explanation: "奇偶分组无果时，5 秒顺手验证首尾对称与两两相邻分组。",
      },
    ],
    summary: "≥7 项或双括号先奇偶，奇偶不通查相邻与首尾对称。",
  },
  "shutui-c3-p2": {
    title: "无剧透方法微练 · 相邻打包与小数拆分",
    intro: "演练 8 项二二分组与小数数列内部联动。",
    steps: [
      {
        prompt: "8 项数列「2, 6, 5, 15, 8, 24, 11, ( )」，按相邻两两打包（2,6）（5,15）（8,24）（11,?），括号应填？",
        options: [
          { key: "A", text: "33（每组内后项 ＝ 前项 × 3，11 × 3 = 33）" },
          { key: "B", text: "22" },
          { key: "C", text: "36" },
        ],
        answer: "A",
        explanation: "偶数项（8/10 项）两两打包看组内差/和/倍往往 5 秒出解。",
      },
      {
        prompt: "小数数列「1.2, 3.6, 5.10, 7.14, ( )」，拆开整数部分「1, 3, 5, 7」与小数部分「2, 6, 10, 14」，下一项为？",
        options: [
          { key: "A", text: "9.18（整数等差 +2 得 9，小数等差 +4 得 18，且每项小数＝整数×2）" },
          { key: "B", text: "9.16" },
          { key: "C", text: "11.22" },
        ],
        answer: "A",
        explanation: "小数数列先左右拆列，再看左右内部运算，切忌硬按实数做小数减法！",
      },
    ],
    summary: "8/10 项试两两打包，小数/根式直接拆符号左右两端。",
  },
  "shutui-c3-p3": {
    title: "无剧透方法微练 · 分数反约分卡区间",
    intro: "一眼找出被约分藏起来的分数原形。",
    steps: [
      {
        prompt: "分数数列「1/2, 3/5, 2/3, 5/7, 3/4, ( )」，分母呈现「2, 5, (3!), 7, (4!)」，明显被约分并破坏单调性的是哪两项？",
        options: [
          { key: "A", text: "2/3（还原为 4/6）与 3/4（还原为 6/8），同时把 1/2 还原为 2/4，分子分母瞬间变为连续自然数 2/4, 3/5, 4/6, 5/7, 6/8！" },
          { key: "B", text: "第 2 项 3/5" },
          { key: "C", text: "第 4 项 5/7" },
        ],
        answer: "A",
        explanation: "反约分核心动作：盯着整体单调递增的分母/分子序列，谁突然变小破坏单调，就把谁分子分母同乘 k 卡回区间！",
      },
      {
        prompt: "接上题，还原后的数列为「2/4, 3/5, 4/6, 5/7, 6/8, ( )」，下一项最简分数是？",
        options: [
          { key: "A", text: "7/9（分子 2,3,4,5,6,7；分母 4,5,6,7,8,9）" },
          { key: "B", text: "7/8" },
          { key: "C", text: "8/9" },
        ],
        answer: "A",
        explanation: "反约分还原后分子分母各自成等差，算出 7/9 后核对是否为最简分数即可直接选。",
      },
    ],
    summary: "谁破坏单调就反约分谁，算出结果别忘再约分对选项。",
  },
  "shutui-c3-p4": {
    title: "无剧透方法微练 · 分数联动与分子减分母",
    intro: "掌握广东高频「分子−分母」与斐波那契分数递推。",
    steps: [
      {
        prompt: "分数数列「1/2, 2/3, 3/5, 5/8, 8/13, ( )」，观察分子分母跨项关系，下一项是？",
        options: [
          { key: "A", text: "13/21（新分子 ＝ 旧分母，新分母 ＝ 旧分子 + 旧分母）" },
          { key: "B", text: "11/19" },
          { key: "C", text: "13/20" },
        ],
        answer: "A",
        explanation: "前项分母直接跳成后项分子，是广义分数联动递推头号模板。",
      },
      {
        prompt: "分数数列「3/2, 7/5, 15/11, 29/21, 59/43, ( )」，出现 29、59、43 等大质数，先算「分子 − 分母」得「1, 2, 4, 8, 16」，说明下一项必满足？",
        options: [
          { key: "A", text: "分子 − 分母 = 32（直接拿四个选项的分子减分母，3 秒锁定！）" },
          { key: "B", text: "分子 + 分母 = 32" },
          { key: "C", text: "需要通分到 43×21" },
        ],
        answer: "A",
        explanation: "广东 25/26 真题大爱考「分子 − 分母成等比/等差」，见大质数立算差，结合选项直接秒！",
      },
    ],
    summary: "分母暴涨看联动递推，见大质数直接算「分子 ± 分母」。",
  },
  "shutui-c3-p5": {
    title: "无剧透方法微练 · 机械拆分内部运算",
    intro: "3 秒把四位数拆成数位和或对半差。",
    steps: [
      {
        prompt: "数列「135, 225, 315, 405, ( )」，每位数字之和分别为 9, 9, 9, 9（且十位减 1、百位加 1），若换为「124, 215, 332, 413, ( )」，各位数字之和全为 8，选选项时优先挑？",
        options: [
          { key: "A", text: "各位数字之和同样等于 8 的选项（如 521：5+2+1=8）" },
          { key: "B", text: "百位是 5 的任意数" },
          { key: "C", text: "偶选项" },
        ],
        answer: "A",
        explanation: "各位之和为定值或等差数列，是机械拆分最先检验的高性价比路径。",
      },
      {
        prompt: "四位数数列「1608, 2412, 3819, 4623, ( )」，对半劈成前两位与后两位，关系是？",
        options: [
          { key: "A", text: "前两位 ÷ 后两位 = 2（16/08, 24/12, 38/19, 46/23），挑满足同样 2 倍关系的选项！" },
          { key: "B", text: "前两位与后两位相等" },
          { key: "C", text: "一级作差等差" },
        ],
        answer: "A",
        explanation: "四位数优先一刀对半劈，查两半的差、和、倍。",
      },
    ],
    summary: "机械拆分先扫各位之和，四位数一刀对半劈查差和倍。",
  },
  "shutui-c3-p6": {
    title: "无剧透方法微练 · 按位纵看与数位循环移位",
    intro: "应对广东 25/26 创新机械拆分考法。",
    steps: [
      {
        prompt: "数列「135, 246, 357, 468, ( )」，竖着按百/十/个位纵看，下一项为？",
        options: [
          { key: "A", text: "579（百位 1,2,3,4,5；十位 3,4,5,6,7；个位 5,6,7,8,9）" },
          { key: "B", text: "569" },
          { key: "C", text: "679" },
        ],
        answer: "A",
        explanation: "等位数数列纵看各位，往往 3 秒出解。",
      },
      {
        prompt: "数列「2471, 4712, 7124, 1247, ( )」，数字完全相同只是顺序改变，下一项是？",
        options: [
          { key: "A", text: "2471（每次将首位数字移至末位，4 步一循环！）" },
          { key: "B", text: "7421" },
          { key: "C", text: "4271" },
        ],
        answer: "A",
        explanation: "广东 26 省考新趋势：看到相邻项由相同数字组成，一眼锁定「首位移末位」循环移位！",
      },
    ],
    summary: "等位竖看各数位，同数字换序秒认循环移位。",
  },
  "shutui-c4-p1": {
    title: "无剧透方法微练 · 图形数阵凑中心与对角",
    intro: "牢记「有中心凑中心、验两组定规律」铁律。",
    steps: [
      {
        prompt: "三个圆圈数阵，外围 3 个数顺次为 (2,3,4) 中心为 9；(4,5,6) 中心为 15；(3,7,8) 中心为 ( )？",
        options: [
          { key: "A", text: "18（外围三数之和 ＝ 中心数：2+3+4=9、4+5+6=15 ⇒ 3+7+8=18）" },
          { key: "B", text: "21" },
          { key: "C", text: "16" },
        ],
        answer: "A",
        explanation: "有中心数优先用外围数通过加/乘/差凑中心，两图验证完全一致直接锁定。",
      },
      {
        prompt: "4 格无中心圆圈数阵，左上与右下对角之积等于右上与左下之和。如果只验证了第 1 个圆圈就套第 3 个圆圈，最大风险是？",
        options: [
          { key: "A", text: "单个图极易凑出巧合伪规律，必须至少在第 2 个图上完全验证通过才能用！" },
          { key: "B", text: "没有风险" },
          { key: "C", text: "只需要看第 3 个图即可" },
        ],
        answer: "A",
        explanation: "数阵铁律：单图猜规律，双图验真伪，三图出答案。",
      },
    ],
    summary: "有中心凑中心、无中心看对角，至少验 2 组防巧合伪规律。",
  },
  "shutui-c4-p2": {
    title: "无剧透方法微练 · 因数分解与整除兜底",
    intro: "掌握常规失效时的最后两道提分保险。",
    steps: [
      {
        prompt: "数列「3, 10, 21, 44, 65, ( )」，拆成自然数与奇质数乘积：1×3, 2×5, 3×7, 4×11, 5×13，下一项是？",
        options: [
          { key: "A", text: "102（6 × 17 = 102，前因子 1..6，后因子为奇质数列 3, 5, 7, 11, 13, 17！）" },
          { key: "B", text: "90" },
          { key: "C", text: "96" },
        ],
        answer: "A",
        explanation: "看见 21(3×7)、44(4×11)、65(5×13) 瞬间触发两列乘积因数分解！",
      },
      {
        prompt: "如果考场一道数推卡壳 70 秒试遍作差/递推/幂次都失败，最后 10 秒扫选项最值钱的动作是？",
        options: [
          { key: "A", text: "查原数列是否全部能被 3 整除（各位和为 3 倍数）或奇偶交替，若选项中仅一项符合直接锁定！" },
          { key: "B", text: "继续硬算三次方" },
          { key: "C", text: "空着不选" },
        ],
        answer: "A",
        explanation: "整除特性（3 的倍数）与奇偶性是广东特殊数列的经典兜底秒杀口。",
      },
    ],
    summary: "因数分解拆两列积，75 秒超时快查 3 的倍数与奇偶性兜底。",
  },
};

export const SHUTUI_VISUAL_LABS: Readonly<
  Record<string, TeachInteractiveDrillBlockIR>
> = {
  "shutui-c1-p2": makeVisualLab(
    "shutui-c1-p2",
    "st-sequence-lab",
    "交互教具 · 数推十步破题交互推演板（作差 / 作商 / 奇偶 / 幂次）",
  ),
};

// ── 补齐 shutui 去重后低题量课节（保留原有 7 题 + 新增 14 题 = 21 题，全 14 讲均 ≥ 5 盲测题） ──
const EXTRA_SHUTUI_QUESTIONS: PracticeQuestionIR[] = [
  // shutui-c1-p1 (+2 → 5 题)
  {
    id: "shutui-c1-p1-d01",
    courseKey: "shutui",
    lessonId: "shutui-c1-p1",
    kind: "choice",
    methodHintTitle: "广东新趋势 · 五位数循环左移",
    sourceLabel: "教研方法微测",
    sourceTier: "handout-drill",
    isRealQuestion: false,
    isFiveOption: false,
    sourcePageNumbers: [],
    keypoints: ["数量关系 > 数字推理"],
    stem: "14729，47291，72914，29147，（ ）",
    options: [
      { key: "A", text: "91742", note: "数位错乱：仅把首位 2 移至末位不会改变其余数字的相对顺序（9-1-4-7）。", noteTone: "negative" },
      { key: "B", text: "79142", note: "首位错误：29147 去掉首位 2 后新首位应是 9，不是 7。", noteTone: "negative" },
      { key: "C", text: "91472", note: "正确：每项均由相同 5 个数字组成，每次将首位数字移至末位即得下一项，29147 移位得 91472！", noteTone: "positive" },
      { key: "D", text: "19472", note: "首位与次位颠倒：29147 左移 1 位后首位应为 9。", noteTone: "negative" },
    ],
    answer: "C",
    analysis: [
      [{ text: "五位数忽大忽小且每项都由「1、4、7、2、9」五个相同数字组成，立刻锁定机械数位循环移位。" }],
      [{ text: "每次把前一项的首位数字移至末位：14729 → 47291 → 72914 → 29147 → 91472，选 C。" }],
    ],
    hintTerms: { stem: ["14729", "72914", "29147"] },
    recognitionCategoryKey: "st-mechanical",
  },
  {
    id: "shutui-c1-p1-d02",
    courseKey: "shutui",
    lessonId: "shutui-c1-p1",
    kind: "choice",
    methodHintTitle: "广东新趋势 · 质数分数「分子 − 分母」二级作差",
    sourceLabel: "教研方法微测",
    sourceTier: "handout-drill",
    isRealQuestion: false,
    isFiveOption: false,
    sourcePageNumbers: [],
    keypoints: ["数量关系 > 数字推理"],
    stem: "16/13，25/19，42/31，55/37，70/43，（ ）",
    options: [
      { key: "A", text: "93/59", note: "分子减分母为 34，不符合二级递增差值 38。", noteTone: "negative" },
      { key: "B", text: "95/59", note: "分子减分母为 36，少加了 2。", noteTone: "negative" },
      { key: "C", text: "99/59", note: "分子减分母为 40，多加了 2。", noteTone: "negative" },
      { key: "D", text: "97/59", note: "正确：各项「分子 − 分母」得 3, 6, 11, 18, 27（差 3, 5, 7, 9），下一差为 11，故差值 = 27 + 11 = 38，97 − 59 = 38！", noteTone: "positive" },
    ],
    answer: "D",
    analysis: [
      [{ text: "分母连续出现 13、19、31、37、43 等大质数且各分数均最简，通分与反约分失效，立刻算「分子 − 分母」。" }],
      [{ text: "依次得差：3, 6, 11, 18, 27；对差值再作差得 3, 5, 7, 9（公差 2），下一增量为 11，故下一差值 = 27 + 11 = 38。选项中唯 D 项 97 − 59 = 38，选 D。" }],
    ],
    hintTerms: { stem: ["16/13", "42/31", "70/43"] },
    recognitionCategoryKey: "st-fraction",
  },

  // shutui-c1-p2 (+4 → 6 题，保留 d01/d02，新增 d03/d04)
  {
    id: "shutui-c1-p2-d01",
    courseKey: "shutui",
    lessonId: "shutui-c1-p2",
    kind: "choice",
    methodHintTitle: "基础数列 · 连续质数列精准辨认（防伪质数坑）",
    sourceLabel: "教研方法微测",
    sourceTier: "handout-drill",
    isRealQuestion: false,
    isFiveOption: false,
    sourcePageNumbers: [],
    keypoints: ["数量关系 > 数字推理 > 基础数列"],
    stem: "29，31，37，41，43，47，（ ）",
    options: [
      { key: "A", text: "51", note: "伪质数陷阱！51 = 3 × 17 是合数，不是质数。", noteTone: "negative" },
      { key: "B", text: "53", note: "47 之后的下一个质数是 53（49=7×7、51=3×17 均为合数），精准命中！", noteTone: "positive" },
      { key: "C", text: "55", note: "55 = 5 × 11 是合数。", noteTone: "negative" },
      { key: "D", text: "57", note: "伪质数陷阱！57 = 3 × 19 是合数。", noteTone: "negative" },
    ],
    answer: "B",
    analysis: [
      [{ text: "观察全列：29, 31, 37, 41, 43, 47 是从 29 起步的连续质数列。" }],
      [{ text: "逐一排雷：49=7×7、51=3×17、55=5×11、57=3×19 都是合数，47 后的下一个质数为 53，选 B。" }],
    ],
    hintTerms: { stem: ["29", "31", "37", "47"] },
    recognitionCategoryKey: "st-basic",
  },
  {
    id: "shutui-c1-p2-d02",
    courseKey: "shutui",
    lessonId: "shutui-c1-p2",
    kind: "choice",
    methodHintTitle: "基础数列 · 连续合数列识别",
    sourceLabel: "教研方法微测",
    sourceTier: "handout-drill",
    isRealQuestion: false,
    isFiveOption: false,
    sourcePageNumbers: [],
    keypoints: ["数量关系 > 数字推理 > 基础数列"],
    stem: "8，9，10，12，14，15，16，（ ）",
    options: [
      { key: "A", text: "17", note: "17 是质数，不属于合数列。", noteTone: "negative" },
      { key: "B", text: "18", note: "从 8 开始的连续合数列（跳过质数 11、13、17），下一项必为 18！", noteTone: "positive" },
      { key: "C", text: "19", note: "19 是质数，不是合数。", noteTone: "negative" },
      { key: "D", text: "20", note: "跳过了合数 18。", noteTone: "negative" },
    ],
    answer: "B",
    analysis: [
      [{ text: "看到「8, 9, 10」连续三个自然数并跳过 11、13，一眼锁定连续合数列。" }],
      [{ text: "16 之后跳过质数 17，下一个合数为 18，选 B。" }],
    ],
    hintTerms: { stem: ["8", "9", "10", "16"] },
    recognitionCategoryKey: "st-basic",
  },
  {
    id: "shutui-c1-p2-d03",
    courseKey: "shutui",
    lessonId: "shutui-c1-p2",
    kind: "choice",
    methodHintTitle: "基础数列 · 基础等比数列（q = 4）",
    sourceLabel: "教研方法微测",
    sourceTier: "handout-drill",
    isRealQuestion: false,
    isFiveOption: false,
    sourcePageNumbers: [],
    keypoints: ["数量关系 > 数字推理 > 基础数列"],
    stem: "3，12，48，192，（ ）",
    options: [
      { key: "A", text: "576", note: "倍数错误：576 = 192 × 3，但前项公比为 4 非 3。", noteTone: "negative" },
      { key: "B", text: "678", note: "计算偏差：192 × 4 = 768，不是 678。", noteTone: "negative" },
      { key: "C", text: "768", note: "正确：后项除以前项恒为 4（12÷3=4, 48÷12=4, 192÷48=4），故 192 × 4 = 768！", noteTone: "positive" },
      { key: "D", text: "864", note: "倍数过大：864 ÷ 192 = 4.5 ≠ 4。", noteTone: "negative" },
    ],
    answer: "C",
    analysis: [
      [{ text: "相邻后项除以前项：12÷3=4，48÷12=4，192÷48=4，为公比 q = 4 的基础等比数列。" }],
      [{ text: "所求项 = 192 × 4 = 768（尾数 2×4=8 且接近 800），选 C。" }],
    ],
    hintTerms: { stem: ["3", "48", "192"] },
    recognitionCategoryKey: "st-basic",
  },
  {
    id: "shutui-c1-p2-d04",
    courseKey: "shutui",
    lessonId: "shutui-c1-p2",
    kind: "choice",
    methodHintTitle: "基础数列 · 正负交替等差数列",
    sourceLabel: "教研方法微测",
    sourceTier: "handout-drill",
    isRealQuestion: false,
    isFiveOption: false,
    sourcePageNumbers: [],
    keypoints: ["数量关系 > 数字推理 > 基础数列"],
    stem: "-5，9，-13，17，-21，（ ）",
    options: [
      { key: "A", text: "-25", note: "符号错误：奇位为负、偶位为正，第 6 项应为正数 +25。", noteTone: "negative" },
      { key: "B", text: "23", note: "公差算错：绝对值公差为 4（21 + 4 = 25），不是 23。", noteTone: "negative" },
      { key: "C", text: "25", note: "正确：绝对值 5, 9, 13, 17, 21, (25) 公差 +4，符号负正交替，第 6 项为正 25！", noteTone: "positive" },
      { key: "D", text: "29", note: "跳项多加：29 是再下一项的绝对值。", noteTone: "negative" },
    ],
    answer: "C",
    analysis: [
      [{ text: "将符号与绝对值拆开看：绝对值为 5, 9, 13, 17, 21，公差为 4，下一项绝对值为 25。" }],
      [{ text: "符号按「−, +, −, +, −, (+)」交替，第 6 项为正，故为 25，选 C。" }],
    ],
    hintTerms: { stem: ["-5", "-13", "-21"] },
    recognitionCategoryKey: "st-basic",
  },

  // shutui-c2-p1 (+3 → 6 题)
  {
    id: "shutui-c2-p1-d01",
    courseKey: "shutui",
    lessonId: "shutui-c2-p1",
    kind: "choice",
    methodHintTitle: "多级作差 · 正负交替负公比等比差",
    sourceLabel: "教研方法微测",
    sourceTier: "handout-drill",
    isRealQuestion: false,
    isFiveOption: false,
    sourcePageNumbers: [],
    keypoints: ["数量关系 > 数字推理 > 多级数列"],
    stem: "80，16，48，32，40，（ ）",
    options: [
      { key: "A", text: "34", note: "差值算错：40 + (-4) = 36，不是 34。", noteTone: "negative" },
      { key: "B", text: "36", note: "正确：后减前得 -64, +32, -16, +8（公比 -1/2 等比），下一差为 -4，故 40 - 4 = 36（亦可验前两项平均数 (32+40)/2=36）！", noteTone: "positive" },
      { key: "C", text: "38", note: "差值缩半过快：下一差为 -4 而非 -2。", noteTone: "negative" },
      { key: "D", text: "44", note: "符号方向反了：正负交替后下一差应为 -4 而非 +4。", noteTone: "negative" },
    ],
    answer: "B",
    analysis: [
      [{ text: "数列大小交替且波动幅度逐次减半，统一「后项 − 前项」得：-64, +32, -16, +8，公比为 -1/2。" }],
      [{ text: "下一差应为 +8 × (-1/2) = -4，故所求项 = 40 + (-4) = 36（也可验证前两项平均数等于后一项：(32+40)÷2=36），选 B。" }],
    ],
    hintTerms: { stem: ["80", "48", "40"] },
    recognitionCategoryKey: "st-multi-diff",
  },
  {
    id: "shutui-c2-p1-d02",
    courseKey: "shutui",
    lessonId: "shutui-c2-p1",
    kind: "choice",
    methodHintTitle: "多级作差 · 标准二级等差数列",
    sourceLabel: "教研方法微测",
    sourceTier: "handout-drill",
    isRealQuestion: false,
    isFiveOption: false,
    sourcePageNumbers: [],
    keypoints: ["数量关系 > 数字推理 > 多级数列"],
    stem: "4，9，18，33，56，（ ）",
    options: [
      { key: "A", text: "85", note: "二级差漏加：下一二级差为 10，下一一级差为 23+10=33，56+33=89。", noteTone: "negative" },
      { key: "B", text: "87", note: "计算偏差：56 + 33 = 89，并非 87。", noteTone: "negative" },
      { key: "C", text: "89", note: "正确：一级差 5, 9, 15, 23；二级差 4, 6, 8（公差 +2）⇒ 下一二级差 10 ⇒ 下一一级差 33 ⇒ 56 + 33 = 89！", noteTone: "positive" },
      { key: "D", text: "91", note: "二级差多加：23 + 10 = 33，不是 35。", noteTone: "negative" },
    ],
    answer: "C",
    analysis: [
      [{ text: "单向缓增，作一次差（后 − 前）得：5, 9, 15, 23，仍单调缓增。" }],
      [{ text: "再作二次差得：4, 6, 8（公差 2），故下一二级差为 10，下一一级差为 23 + 10 = 33，所求项 = 56 + 33 = 89，选 C。" }],
    ],
    hintTerms: { stem: ["4", "18", "56"] },
    recognitionCategoryKey: "st-multi-diff",
  },
  {
    id: "shutui-c2-p1-d03",
    courseKey: "shutui",
    lessonId: "shutui-c2-p1",
    kind: "choice",
    methodHintTitle: "多级作差 · 中间留空后端逆推法",
    sourceLabel: "教研方法微测",
    sourceTier: "handout-drill",
    isRealQuestion: false,
    isFiveOption: false,
    sourcePageNumbers: [],
    keypoints: ["数量关系 > 数字推理 > 多级数列"],
    stem: "5，（ ），11，20，33，50",
    options: [
      { key: "A", text: "6", note: "正确：后端作差 9, 13, 17（公差 +4），向左逆推前两差为 1, 5，验证 5+1=6 且 6+5=11 双向吻合！", noteTone: "positive" },
      { key: "B", text: "7", note: "验证失败：若填 7，相邻差为 2, 4, 9, 13, 17，不成公差 4 等差。", noteTone: "negative" },
      { key: "C", text: "8", note: "验证失败：若填 8，相邻差为 3, 3, 9, 13, 17，规律断裂。", noteTone: "negative" },
      { key: "D", text: "9", note: "验证失败：若填 9，相邻差为 4, 2, 9, 13, 17，前段不单调。", noteTone: "negative" },
    ],
    answer: "A",
    analysis: [
      [{ text: "括号在第 2 项，先避开空位对后端连续已知项作差：20−11=9，33−20=13，50−33=17，构成公差 4 的等差数列。" }],
      [{ text: "向左逆推前两差为 5 和 1，检验双向自洽：5 + 1 = 6，6 + 5 = 11，完全吻合，选 A。" }],
    ],
    hintTerms: { stem: ["5", "11", "50"] },
    recognitionCategoryKey: "st-multi-diff",
  },

  // shutui-c3-p1 (+4 → 6 题，保留 d01/d02，新增 d03/d04)
  {
    id: "shutui-c3-p1-d01",
    courseKey: "shutui",
    lessonId: "shutui-c3-p1",
    kind: "choice",
    methodHintTitle: "奇偶分组 · 双子列各自成等差/等比",
    sourceLabel: "教研方法微测",
    sourceTier: "handout-drill",
    isRealQuestion: false,
    isFiveOption: false,
    sourcePageNumbers: [],
    keypoints: ["数量关系 > 数字推理 > 多重数列"],
    stem: "2，3，5，6，8，12，11，24，14，（ ）",
    options: [
      { key: "A", text: "36", note: "误按等差递增，未识别偶数位公比为 2 的等比数列。", noteTone: "negative" },
      { key: "B", text: "48", note: "奇数位 2, 5, 8, 11, 14（公差 +3）；偶数位 3, 6, 12, 24, (48)（公比 ×2），精准命中！", noteTone: "positive" },
      { key: "C", text: "42", note: "不符合偶数位 2 倍递增规律。", noteTone: "negative" },
      { key: "D", text: "54", note: "数值偏大，24 × 2 = 48。", noteTone: "negative" },
    ],
    answer: "B",
    analysis: [
      [{ text: "全列共 10 项（≥7 项），第一时间拆奇偶位：奇数位 2, 5, 8, 11, 14（公差 3）；偶数位 3, 6, 12, 24, ( )（公比 2）。" }],
      [{ text: "括号居偶数位，故为 24 × 2 = 48，选 B。" }],
    ],
    hintTerms: { stem: ["3", "6", "12", "24"] },
    recognitionCategoryKey: "st-group",
  },
  {
    id: "shutui-c3-p1-d02",
    courseKey: "shutui",
    lessonId: "shutui-c3-p1",
    kind: "choice",
    methodHintTitle: "前后对称分组 · 首尾配对求和恒定",
    sourceLabel: "教研方法微测",
    sourceTier: "handout-drill",
    isRealQuestion: false,
    isFiveOption: false,
    sourcePageNumbers: [],
    keypoints: ["数量关系 > 数字推理 > 多重数列"],
    stem: "4，7，11，15，19，23，27，（ ）",
    options: [
      { key: "A", text: "30", note: "首尾配对检查：4+30=34，7+27=34，11+23=34，15+19=34，每对首尾之和恒等于 34！", noteTone: "positive" },
      { key: "B", text: "31", note: "若填 31 则首尾和 4+31=35 与中间三对 34 不一致，且 4→7 差为 3 非 4。", noteTone: "negative" },
      { key: "C", text: "32", note: "4 + 32 = 36 ≠ 34。", noteTone: "negative" },
      { key: "D", text: "33", note: "4 + 33 = 37 ≠ 34。", noteTone: "negative" },
    ],
    answer: "A",
    analysis: [
      [{ text: "前两项 4→7 差为 3，中间 7→11→15→19→23→27 差均为 4，明显首项打破了等差——此时立刻检验前后对称分组！" }],
      [{ text: "7 + 27 = 34，11 + 23 = 34，15 + 19 = 34，故首尾之和 4 + ( ) = 34 ⇒ 括号内为 30，选 A。" }],
    ],
    hintTerms: { stem: ["4", "7", "15", "27"] },
    recognitionCategoryKey: "st-group",
  },
  {
    id: "shutui-c3-p1-d03",
    courseKey: "shutui",
    lessonId: "shutui-c3-p1",
    kind: "choice",
    methodHintTitle: "奇偶分组 · 双括号双等比子列",
    sourceLabel: "教研方法微测",
    sourceTier: "handout-drill",
    isRealQuestion: false,
    isFiveOption: false,
    sourcePageNumbers: [],
    keypoints: ["数量关系 > 数字推理 > 多重数列"],
    stem: "13，25，26，50，52，100，（ ），（ ）",
    options: [
      { key: "A", text: "96，180", note: "倍数算错：52 × 2 = 104，100 × 2 = 200。", noteTone: "negative" },
      { key: "B", text: "104，150", note: "偶位算错：偶数位 25, 50, 100 为公比 2 等比，下一项为 200 非 150。", noteTone: "negative" },
      { key: "C", text: "104，200", note: "正确：奇数位 13, 26, 52, (104) 公比 2；偶数位 25, 50, 100, (200) 公比 2，双空锁定！", noteTone: "positive" },
      { key: "D", text: "112，200", note: "奇位算错：52 × 2 = 104，不是 112。", noteTone: "negative" },
    ],
    answer: "C",
    analysis: [
      [{ text: "共 8 项且出现双括号，直接按奇偶位拆成两条独立子列。" }],
      [{ text: "奇数位 13, 26, 52 呈 2 倍递增得第一空 104；偶数位 25, 50, 100 呈 2 倍递增得第二空 200，选 C。" }],
    ],
    hintTerms: { stem: ["13", "50", "100"] },
    recognitionCategoryKey: "st-group",
  },
  {
    id: "shutui-c3-p1-d04",
    courseKey: "shutui",
    lessonId: "shutui-c3-p1",
    kind: "choice",
    methodHintTitle: "奇偶分组 · 9 项长数列判奇偶归属",
    sourceLabel: "教研方法微测",
    sourceTier: "handout-drill",
    isRealQuestion: false,
    isFiveOption: false,
    sourcePageNumbers: [],
    keypoints: ["数量关系 > 数字推理 > 多重数列"],
    stem: "6，5，11，10，16，20，21，40，（ ）",
    options: [
      { key: "A", text: "24", note: "公差算错：奇数位公差为 +5，21 + 5 = 26。", noteTone: "negative" },
      { key: "B", text: "26", note: "正确：括号居第 9 项（奇数位），奇数位 6, 11, 16, 21, (26) 公差 +5，偶位 5, 10, 20, 40 公比 ×2！", noteTone: "positive" },
      { key: "C", text: "32", note: "与奇数位公差 +5 不符。", noteTone: "negative" },
      { key: "D", text: "80", note: "奇偶串位陷阱！80 是偶数位下一项（第 10 项），而括号是第 9 项（奇数位）。", noteTone: "negative" },
    ],
    answer: "B",
    analysis: [
      [{ text: "共 9 项长数列，优先拆奇偶位，并先确认括号是第 9 项（奇数位）。" }],
      [{ text: "奇数位 6, 11, 16, 21 公差为 +5，故第 9 项 = 21 + 5 = 26（注意排除偶位诱饵 40×2=80），选 B。" }],
    ],
    hintTerms: { stem: ["6", "16", "40"] },
    recognitionCategoryKey: "st-group",
  },

  // shutui-c3-p4 (+3 → 6 题)
  {
    id: "shutui-c3-p4-d01",
    courseKey: "shutui",
    lessonId: "shutui-c3-p4",
    kind: "choice",
    methodHintTitle: "高阶分数 · 质数阻断「分子 − 分母」递减二级差",
    sourceLabel: "教研方法微测",
    sourceTier: "handout-drill",
    isRealQuestion: false,
    isFiveOption: false,
    sourcePageNumbers: [],
    keypoints: ["数量关系 > 数字推理 > 分数数列"],
    stem: "73/52，59/43，43/31，37/28，23/16，（ ）",
    options: [
      { key: "A", text: "17/13", note: "差值过小：17 − 13 = 4 ≠ 6。", noteTone: "negative" },
      { key: "B", text: "19/13", note: "正确：各项「分子 − 分母」得 21, 16, 12, 9, 7（每次少 5, 4, 3, 2），下一差值应为 7 − 1 = 6，仅 B 项 19 − 13 = 6！", noteTone: "positive" },
      { key: "C", text: "21/13", note: "差值过大：21 − 13 = 8 ≠ 6。", noteTone: "negative" },
      { key: "D", text: "18/13", note: "差值偏差：18 − 13 = 5 ≠ 6。", noteTone: "negative" },
    ],
    answer: "B",
    analysis: [
      [{ text: "分子连续出现 73、59、43、37、23 等大质数，通分与反约分全失效，立刻计算每项的「分子 − 分母」。" }],
      [{ text: "差值依次为 21, 16, 12, 9, 7，相邻递减 5, 4, 3, 2，下一步应递减 1 得差值 6，选项中唯 B 项 19 − 13 = 6，选 B。" }],
    ],
    hintTerms: { stem: ["73/52", "43/31", "23/16"] },
    recognitionCategoryKey: "st-fraction",
  },
  {
    id: "shutui-c3-p4-d02",
    courseKey: "shutui",
    lessonId: "shutui-c3-p4",
    kind: "choice",
    methodHintTitle: "高阶分数 · 斐波那契型分子分母联动递推",
    sourceLabel: "教研方法微测",
    sourceTier: "handout-drill",
    isRealQuestion: false,
    isFiveOption: false,
    sourcePageNumbers: [],
    keypoints: ["数量关系 > 数字推理 > 分数数列"],
    stem: "1/3，3/4，4/7，7/11，11/18，（ ）",
    options: [
      { key: "A", text: "15/29", note: "分子错误：新分子应直接等于前项分母 18。", noteTone: "negative" },
      { key: "B", text: "18/27", note: "分母算错：新分母 = 11 + 18 = 29，不是 27。", noteTone: "negative" },
      { key: "C", text: "18/29", note: "正确：后项分子 = 前项分母（3, 4, 7, 11, 18），后项分母 = 前项分子 + 分母（1+3=4, 3+4=7, 4+7=11, 7+11=18），故 18/(11+18) = 18/29！", noteTone: "positive" },
      { key: "D", text: "19/29", note: "分子错加 1：前项分母为 18 而非 19。", noteTone: "negative" },
    ],
    answer: "C",
    analysis: [
      [{ text: "观察前项分母恰好逐项跳到后项分子位置：3 → 4 → 7 → 11，锁定联动递推。" }],
      [{ text: "检验分母：1+3=4，3+4=7，4+7=11，7+11=18，故所求项分子 = 18，分母 = 11 + 18 = 29，即 18/29，选 C。" }],
    ],
    hintTerms: { stem: ["1/3", "4/7", "11/18"] },
    recognitionCategoryKey: "st-fraction",
  },
  {
    id: "shutui-c3-p4-d03",
    courseKey: "shutui",
    lessonId: "shutui-c3-p4",
    kind: "choice",
    methodHintTitle: "高阶分数 · 和作分子、积作分母暴涨递推",
    sourceLabel: "教研方法微测",
    sourceTier: "handout-drill",
    isRealQuestion: false,
    isFiveOption: false,
    sourcePageNumbers: [],
    keypoints: ["数量关系 > 数字推理 > 分数数列"],
    stem: "1/2，3/2，5/6，11/30，（ ）",
    options: [
      { key: "A", text: "41/330", note: "正确：后项分子 = 前项分子 + 分母（1+2=3, 3+2=5, 5+6=11），后项分母 = 前项分子 × 分母（1×2=2, 3×2=6, 5×6=30），故 (11+30)/(11×30) = 41/330！", noteTone: "positive" },
      { key: "B", text: "39/330", note: "分子算错：11 + 30 = 41，不是 39。", noteTone: "negative" },
      { key: "C", text: "41/300", note: "分母算错：11 × 30 = 330，不是 300。", noteTone: "negative" },
      { key: "D", text: "43/330", note: "分子算错：11 + 30 = 41，不是 43。", noteTone: "negative" },
    ],
    answer: "A",
    analysis: [
      [{ text: "仅 4 项但分母由 2 → 6 → 30 骤增，优先检查前项「分子 × 分母」：1×2=2，3×2=6，5×6=30。" }],
      [{ text: "同步检验分子：1+2=3，3+2=5，5+6=11，故下一项 = (11+30)/(11×30) = 41/330，选 A。" }],
    ],
    hintTerms: { stem: ["1/2", "5/6", "11/30"] },
    recognitionCategoryKey: "st-fraction",
  },

  // shutui-c4-p2 (+5 → 6 题，保留 d01/d02/d03，新增 d04/d05)
  {
    id: "shutui-c4-p2-d01",
    courseKey: "shutui",
    lessonId: "shutui-c4-p2",
    kind: "choice",
    methodHintTitle: "因数分解数列 · 自然数 × 质数列",
    sourceLabel: "教研方法微测",
    sourceTier: "handout-drill",
    isRealQuestion: false,
    isFiveOption: false,
    sourcePageNumbers: [],
    keypoints: ["数量关系 > 数字推理 > 因数分解数列"],
    stem: "2，6，15，28，55，（ ）",
    options: [
      { key: "A", text: "72", note: "72 = 6 × 12，12 是合数而非质数。", noteTone: "negative" },
      { key: "B", text: "78", note: "拆分为 1×2, 2×3, 3×5, 4×7, 5×11 ⇒ 6 × 13 = 78，精准命中！", noteTone: "positive" },
      { key: "C", text: "84", note: "84 = 6 × 14，不符合质数因子列。", noteTone: "negative" },
      { key: "D", text: "90", note: "90 = 6 × 15，15 为合数。", noteTone: "negative" },
    ],
    answer: "B",
    analysis: [
      [{ text: "作差得 4, 9, 13, 27 无规律；观察 15=3×5、28=4×7、55=5×11，立刻触发因数分解两列积。" }],
      [{ text: "前因子为自然数列 1, 2, 3, 4, 5, 6；后因子为质数列 2, 3, 5, 7, 11, 13 ⇒ 6 × 13 = 78，选 B。" }],
    ],
    hintTerms: { stem: ["6", "15", "28", "55"] },
    recognitionCategoryKey: "st-basic",
  },
  {
    id: "shutui-c4-p2-d02",
    courseKey: "shutui",
    lessonId: "shutui-c4-p2",
    kind: "choice",
    methodHintTitle: "因数分解数列 · 含 0 触发等差 × 平方",
    sourceLabel: "教研方法微测",
    sourceTier: "handout-drill",
    isRealQuestion: false,
    isFiveOption: false,
    sourcePageNumbers: [],
    keypoints: ["数量关系 > 数字推理 > 因数分解数列"],
    stem: "0，4，18，48，100，（ ）",
    options: [
      { key: "A", text: "140", note: "作差推算易错，未识别 n·(n+1)² 乘积结构。", noteTone: "negative" },
      { key: "B", text: "160", note: "5 × 32 不符合平方因子列。", noteTone: "negative" },
      { key: "C", text: "180", note: "拆为 0×1², 1×2², 2×3², 3×4², 4×5² ⇒ 5 × 6² = 180（同时三级作差也得 180），双重验证！", noteTone: "positive" },
      { key: "D", text: "200", note: "数值偏大，5 × 36 = 180。", noteTone: "negative" },
    ],
    answer: "C",
    analysis: [
      [{ text: "解法一（因数分解）：0×1², 1×2², 2×3², 3×4², 4×5² ⇒ 5 × 6² = 180。" }],
      [{ text: "解法二（三级作差验证）：一级差 4, 14, 30, 52；二级差 10, 16, 22（公差 6）⇒ 下一二级差 28 ⇒ 下一一级差 80 ⇒ 100 + 80 = 180，选 C。" }],
    ],
    hintTerms: { stem: ["0", "4", "18", "100"] },
    recognitionCategoryKey: "st-basic",
  },
  {
    id: "shutui-c4-p2-d03",
    courseKey: "shutui",
    lessonId: "shutui-c4-p2",
    kind: "choice",
    methodHintTitle: "特殊兜底 · 公因子整除性（全列 3 的倍数）",
    sourceLabel: "教研方法微测",
    sourceTier: "handout-drill",
    isRealQuestion: false,
    isFiveOption: false,
    sourcePageNumbers: [],
    keypoints: ["数量关系 > 数字推理 > 数字推理-其他"],
    stem: "102，213，315，426，519，（ ）",
    options: [
      { key: "A", text: "622", note: "6+2+2=10，不能被 3 整除，且 6+2≠2。", noteTone: "negative" },
      { key: "B", text: "639", note: "各位数字之和依次为 3, 6, 9, 12, 15, (18)（公差 +3 且全列为 3 的倍数），百位按 1..6 递增，唯 639（6+3+9=18）精准满足！", noteTone: "positive" },
      { key: "C", text: "625", note: "6+2+5=13，不能被 3 整除。", noteTone: "negative" },
      { key: "D", text: "641", note: "6+4+1=11，不能被 3 整除。", noteTone: "negative" },
    ],
    answer: "B",
    analysis: [
      [{ text: "各位数字之和依次为：1+0+2=3，2+1+3=6，3+1+5=9，4+2+6=12，5+1+9=15，呈现公差为 3 的等差数列（全列均能被 3 整除）！" }],
      [{ text: "下一项各位数字之和应为 18（且百位按 1,2,3,4,5,6 递增），四选项中唯 B（6+3+9=18）满足，选 B。" }],
    ],
    hintTerms: { stem: ["102", "213", "315", "519"] },
    recognitionCategoryKey: "st-basic",
  },
  {
    id: "shutui-c4-p2-d04",
    courseKey: "shutui",
    lessonId: "shutui-c4-p2",
    kind: "choice",
    methodHintTitle: "特殊兜底 · 奇偶交替 + 7 的倍数双条件锁双空",
    sourceLabel: "教研方法微测",
    sourceTier: "handout-drill",
    isRealQuestion: false,
    isFiveOption: false,
    sourcePageNumbers: [],
    keypoints: ["数量关系 > 数字推理 > 数字推理-其他"],
    stem: "28，21，70，35，14，77，（ ），（ ）",
    options: [
      { key: "A", text: "49，56", note: "奇偶顺序反了：第 7 项应为偶数、第 8 项应为奇数。", noteTone: "negative" },
      { key: "B", text: "42，64", note: "奇偶与整除均不符：64 为偶数且不是 7 的倍数。", noteTone: "negative" },
      { key: "C", text: "54，63", note: "整除不符：54 不能被 7 整除。", noteTone: "negative" },
      { key: "D", text: "56，63", note: "正确：数列奇偶严格呈「偶, 奇, 偶, 奇, 偶, 奇, (偶), (奇)」，且全列均能被 7 整除（56=7×8, 63=7×9），唯一选 D！", noteTone: "positive" },
    ],
    answer: "D",
    analysis: [
      [{ text: "共 8 项但奇偶分组、相邻分组均无等差/等比规律，立即启动兜底检验。" }],
      [{ text: "① 奇偶交替：28(偶), 21(奇), 70(偶), 35(奇), 14(偶), 77(奇) ⇒ 双空必为「偶, 奇」，排除 A、B；② 整除公因子：全列都是 7 的倍数，C 项 54 不是 7 的倍数，唯 D(56, 63) 全满足，选 D。" }],
    ],
    hintTerms: { stem: ["28", "70", "77"] },
    recognitionCategoryKey: "st-basic",
  },
  {
    id: "shutui-c4-p2-d05",
    courseKey: "shutui",
    lessonId: "shutui-c4-p2",
    kind: "choice",
    methodHintTitle: "因数分解数列 · 质数列 × 奇数列",
    sourceLabel: "教研方法微测",
    sourceTier: "handout-drill",
    isRealQuestion: false,
    isFiveOption: false,
    sourcePageNumbers: [],
    keypoints: ["数量关系 > 数字推理 > 因数分解数列"],
    stem: "10，21，45，77，143，（ ）",
    options: [
      { key: "A", text: "180", note: "因数分解不符：180 不是 13 的倍数。", noteTone: "negative" },
      { key: "B", text: "195", note: "正确：拆分为 2×5, 3×7, 5×9, 7×11, 11×13（前因子为质数列 2..13，后因子为奇数列 5..15）⇒ 13 × 15 = 195！", noteTone: "positive" },
      { key: "C", text: "208", note: "后因子错误：208 = 13 × 16，16 为偶数而非奇数 15。", noteTone: "negative" },
      { key: "D", text: "221", note: "后因子误当质数！221 = 13 × 17，但第三项 45 = 5 × 9 中的 9 是合数，说明后因子是连续奇数列 5, 7, 9, 11, 13, (15)。", noteTone: "negative" },
    ],
    answer: "B",
    analysis: [
      [{ text: "作差无规律，观察高辨识合数 77 (=7×11) 与 143 (=11×13)，瞬间拆成两列乘积。" }],
      [{ text: "2×5, 3×7, 5×9, 7×11, 11×13：前因子为连续质数列（下一项 13），后因子为连续奇数列（含 9 非质数，下一项 15），故 13 × 15 = 195，选 B。" }],
    ],
    hintTerms: { stem: ["10", "45", "143"] },
    recognitionCategoryKey: "st-basic",
  },
];

export function deriveShutuiHintTerms(
  stem: string | RawRichParagraph,
  existing?: RawQuestionHintTerms,
): RawQuestionHintTerms | undefined {
  if (existing && Object.keys(existing).length > 0) return existing;
  const plain = richTextToPlain(stem);
  if (!plain) return undefined;

  const nums = [...plain.matchAll(/-?\d+(?:\/\d+|\.\d+)?/gu)]
    .map((m) => m[0])
    .filter((n) => n.length >= 1);
  const hits: string[] = [];
  if (nums.length >= 2) {
    // 取首项、中间锚点项、末项作为题干可视化锚点（100% 题干精确子串）
    const picks = [
      nums[0],
      nums[Math.floor(nums.length / 2)],
      nums[nums.length - 1],
    ];
    for (const p of picks) {
      if (p && !hits.includes(p)) hits.push(p);
    }
  }
  if (hits.length === 0) {
    const fallback = ["规律", "括号", "问号", "数列", "数阵", "填入"].find((w) =>
      plain.includes(w),
    );
    if (fallback) hits.push(fallback);
  }
  return hits.length > 0 ? { stem: hits } : undefined;
}

export function injectShutuiTeachBlocks(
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

  const deep = DEEP_NOTES[lessonId];
  if (deep && !out.some((b) => b.id === `${lessonId}-m4-deepnote`)) {
    const ctaIdx = out.findIndex(
      (b) => b.type === "interactive-drill" && b.drillKind === "cta-panel",
    );
    const noteBlock = makeDeepNote(lessonId, deep);
    if (ctaIdx >= 0) out.splice(ctaIdx, 0, noteBlock);
    else out.push(noteBlock);
  }

  const lab = SHUTUI_VISUAL_LABS[lessonId];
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

export function appendShutuiExtraQuestions(
  lessonId: string,
  existing: readonly PracticeQuestionIR[],
): PracticeQuestionIR[] {
  const extras = EXTRA_SHUTUI_QUESTIONS.filter((q) => q.lessonId === lessonId);
  if (extras.length === 0) return [...existing];
  const seen = new Set(existing.map((q) => q.id));
  const merged = [...existing];
  for (const q of extras) {
    if (!seen.has(q.id)) merged.push(q);
  }
  return merged;
}

export const SHUTUI_M4_EXTRA_QUESTIONS: readonly PracticeQuestionIR[] =
  EXTRA_SHUTUI_QUESTIONS;
