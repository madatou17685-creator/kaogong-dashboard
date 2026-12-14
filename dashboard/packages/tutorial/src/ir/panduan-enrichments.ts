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
  labKind:
    | "pd-logic-chain"
    | "pd-syllogism-venn"
    | "pd-yituowu-board"
    | "pd-argument-causal",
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

// ── 补齐 panduan 缺失的 22 节思维导图 ────────────────────────────────────────
const MIND_MAP_SPECS: Record<string, MindMapSpec> = {
  "panduan-c1-p2": {
    title: "本节思维导图 · 复合命题与摩根等价",
    rootTitle: "且 / 或 / 摩根变形",
    rootSubtitle: "打通假言与联言、选言之间的瞬间互化",
    branches: [
      {
        title: "且（A∧B）与或（A∨B）",
        tone: "accent",
        children: [
          { title: "A∧B 为真：全真才真，一假即假" },
          { title: "A∨B 为真：一真即真，否一推肯（¬A → B）" },
        ],
      },
      {
        title: "德·摩根定律",
        tone: "mark",
        children: [
          { title: "¬(A∧B) ＝ ¬A∨¬B（并非都＝至少一个不）" },
          { title: "¬(A∨B) ＝ ¬A∧¬B（都不＝且都不）" },
        ],
      },
      {
        title: "假言等价互化",
        tone: "positive",
        children: [
          { title: "A → B 等价于 ¬A∨B（高频速解真假话）" },
          { title: "¬(A → B) 等价于 A∧¬B（假言的唯一矛盾）" },
        ],
      },
    ],
  },
  "panduan-c1-p5": {
    title: "本节思维导图 · 综合推理进阶三板斧",
    rootTitle: "二难 / 假设 / 找矛盾",
    rootSubtitle: "无确定信息突破口时的三大硬解手段",
    branches: [
      {
        title: "二难推理秒杀",
        tone: "positive",
        children: [
          { title: "A→B 且 ¬A→B ⇒ B 必然为真" },
          { title: "A→B 且 A→¬B ⇒ A 必然为假（归谬）" },
        ],
      },
      {
        title: "假设法止损",
        tone: "accent",
        children: [
          { title: "优先假设出现频次最高、能连锁推 3 步以上的条件" },
          { title: "推导出矛盾立刻否定原假设，不纠结分支" },
        ],
      },
      {
        title: "直接找矛盾",
        tone: "mark",
        children: [
          { title: "先配对 A→B 与 A∧¬B，或 A∧B 与 ¬A∨¬B" },
        ],
      },
    ],
  },
  "panduan-c1-p7": {
    title: "本节思维导图 · 真假话进阶与万金油排除",
    rootTitle: "真假话与代入排除",
    rootSubtitle: "反对关系 + 冠军半对半错 + 选项代入兜底",
    branches: [
      {
        title: "两真两假提速",
        tone: "accent",
        children: [
          { title: "找到矛盾占 1 真 1 假 → 剩余两句必为 1 真 1 假" },
          { title: "遇「A∨B」与「A∧B」同在剩余：或真且假直接锁真假" },
        ],
      },
      {
        title: "特型秒杀",
        tone: "mark",
        children: [
          { title: "冠军题全转肯定数频次（几真选出现几次的对象）" },
          { title: "半对半错若每项均有人猜对 → 单现元素必真" },
        ],
      },
      {
        title: "万金油兜底",
        tone: "positive",
        children: [
          { title: "题干信息碎、选项信息全 → 直接读一句排一个选项" },
        ],
      },
    ],
  },
  "panduan-c2-p2": {
    title: "本节思维导图 · 因果加强力度阶梯",
    rootTitle: "因果加强四层梯队",
    rootSubtitle: "找准论点因果链 A→B，按力度从高到低择优",
    branches: [
      {
        title: "第一梯队：解释因果（机理）",
        tone: "positive",
        children: [
          { title: "直接阐明 A 如何导致 B 的内在机制，力度极强" },
        ],
      },
      {
        title: "第二梯队：排他因 / 无因无果",
        tone: "accent",
        children: [
          { title: "排除其他干扰因素（控制变量一致）" },
          { title: "无 A 则无 B（对比实验补齐对照组）" },
        ],
      },
      {
        title: "第三梯队：有因有果 / 举例",
        tone: "mark",
        children: [
          { title: "只给正面例证，力度弱于解释机理与排他因" },
        ],
      },
    ],
  },
  "panduan-c2-p3": {
    title: "本节思维导图 · 一般加强与搭桥强化",
    rootTitle: "搭桥是加强头号王牌",
    rootSubtitle: "发现论据与论点概念跳跃，瞬间锁「论据→论点」搭桥项",
    branches: [
      {
        title: "搭桥识别信号",
        tone: "positive",
        children: [
          { title: "论据谈 A 与 B，论点跳到 A 与 C（或全新指标）" },
          { title: "搭桥方向必须从「论据概念 → 论点概念」" },
        ],
      },
      {
        title: "一般加强兜底",
        tone: "accent",
        children: [
          { title: "论据与论点话题一致时，选补充新论据或肯定前提" },
        ],
      },
      {
        title: "常见排雷",
        tone: "warning",
        children: [
          { title: "警惕反向搭桥、偷换主体与诉诸权威/无知" },
        ],
      },
    ],
  },
  "panduan-c2-p5": {
    title: "本节思维导图 · 因果削弱与对比实验",
    rootTitle: "因果削弱与实验漏洞",
    rootSubtitle: "因果倒置最强，对比实验紧盯起点与幸存者偏差",
    branches: [
      {
        title: "削弱力度阶梯",
        tone: "positive",
        children: [
          { title: "因果倒置（B 导致 A）> 另有他因 > 有因无果 / 无因有果" },
        ],
      },
      {
        title: "对比实验三大漏洞",
        tone: "accent",
        children: [
          { title: "实验前两组起点/基线本就不一致" },
          { title: "实验过程混入未控制的他因干扰" },
          { title: "样本存在幸存者偏差或自选择偏差" },
        ],
      },
    ],
  },
  "panduan-c2-p6": {
    title: "本节思维导图 · 一般削弱与枚举/类比模型",
    rootTitle: "拆桥 / 否论点 / 样本类比",
    rootSubtitle: "看清论证结构，精准打击论证脆弱环节",
    branches: [
      {
        title: "一般论证削弱",
        tone: "accent",
        children: [
          { title: "拆桥（切断论据与论点联系）与直接否定论点并列最强" },
          { title: "否定论据力度偏弱，仅在无拆桥/否论点时次选" },
        ],
      },
      {
        title: "枚举归纳削弱",
        tone: "mark",
        children: [
          { title: "样本量过小 / 样本不具代表性 / 存在典型反例" },
        ],
      },
      {
        title: "类比推理削弱",
        tone: "positive",
        children: [
          { title: "指出两类对比对象在核心本质属性上存在关键差异" },
        ],
      },
    ],
  },
  "panduan-c2-p9": {
    title: "本节思维导图 · 解释型与结论推出型",
    rootTitle: "解释矛盾 vs 结论从弱",
    rootSubtitle: "两大稳拿分题型：死守题干事实不脑补",
    branches: [
      {
        title: "原因解释型",
        tone: "accent",
        children: [
          { title: "先找题干转折词定位「看似矛盾的 AB 两面」" },
          { title: "最优解释同时兼顾 A 与 B，优先「变化解释变化」" },
        ],
      },
      {
        title: "结论推出型（日常结论）",
        tone: "positive",
        children: [
          { title: "从弱原则：优先核验含「可能/某些/有助于」的温和项" },
          { title: "秒排：无中生有、偷换概念、绝对化、强加因果与比较" },
        ],
      },
    ],
  },
  "panduan-c2-p10": {
    title: "本节思维导图 · 评价型与逻辑谬误清单",
    rootTitle: "结构相似与谬误识别",
    rootSubtitle: "抽离具体题材只比抽象骨架（A/B/C 与推理方向）",
    branches: [
      {
        title: "结构相似评价",
        tone: "accent",
        children: [
          { title: "用字母替换概念，逐项核对量词、肯定否定与推理方向" },
          { title: "三段论/假言/类比/因果各自匹配对应骨架" },
        ],
      },
      {
        title: "高频逻辑谬误",
        tone: "warning",
        children: [
          { title: "偷换概念 / 集合体与个体混用 / 以偏概全 / 滑坡谬误" },
          { title: "诉诸无知 / 诉诸权威 / 虚假两难 / 循环论证" },
        ],
      },
    ],
  },
  "panduan-c3-p2": {
    title: "本节思维导图 · 三段论前提型秒杀",
    rootTitle: "三段论前提四原则 + 搭桥",
    rootSubtitle: "3 秒去同存异锁定唯一前提项",
    branches: [
      {
        title: "排除法四铁律",
        tone: "accent",
        children: [
          { title: "三个概念各出现恰好两次（多出新概念直接排）" },
          { title: "至少一个全称（「所有」），不能两个都是「有的」" },
          { title: "否定词奇偶一致（结论否定则前提必有且仅有一否）" },
        ],
      },
      {
        title: "搭桥秒杀公式",
        tone: "positive",
        children: [
          { title: "前提「有的 A 是 B」+ 结论「有的 A 是 C」⇒ 必补「所有 B 是 C」" },
        ],
      },
    ],
  },
  "panduan-c4-p2": {
    title: "本节思维导图 · 单定义高频陷阱与避坑",
    rootTitle: "单定义六要素避坑雷达",
    rootSubtitle: "比对选项时紧盯主体、因果方向与除外条件",
    branches: [
      {
        title: "四大高发陷阱",
        tone: "warning",
        children: [
          { title: "主体隐藏或偷换（官方 vs 民间、个人 vs 组织）" },
          { title: "因果倒置或手段与目的颠倒" },
          { title: "忽略「不包括 / 除……外 / 非故意」等除外限定" },
          { title: "隐藏分母/比例或把主观动机当成客观结果" },
        ],
      },
      {
        title: "复合长句拆解法",
        tone: "positive",
        children: [
          { title: "按标点切分「大前提 + 方式 + 结果」，逐项打勾排除" },
        ],
      },
    ],
  },
  "panduan-c4-p3": {
    title: "本节思维导图 · 多定义破题分流",
    rootTitle: "平行多定义 vs 总分定义",
    rootSubtitle: "问谁看谁提速，总分结构绝不跳过总定义",
    branches: [
      {
        title: "平行多定义",
        tone: "accent",
        children: [
          { title: "2 个平行定义：优先对比两者核心差异点" },
          { title: "≥3 个平行定义：先看问法「问谁只精读谁」，拿不准再横向排他" },
        ],
      },
      {
        title: "总分结构定义",
        tone: "positive",
        children: [
          { title: "必须先卡「总定义」大前提（不满足总定义直接淘汰）" },
          { title: "再卡所问子定义的独特区分特征" },
        ],
      },
    ],
  },
  "panduan-c4-p4": {
    title: "本节思维导图 · 定义拔高与图表实景题",
    rootTitle: "实景 / 诗句 / 图表定义",
    rootSubtitle: "把陌生场景、古诗或图形翻译回六要素标尺",
    branches: [
      {
        title: "诗句与俗语类选项",
        tone: "accent",
        children: [
          { title: "先剥去修辞抓本质动作与关系，切忌望文生义" },
        ],
      },
      {
        title: "图形与实景类定义",
        tone: "mark",
        children: [
          { title: "把文字条件逐条映射到图中的方向、比例、位置或数量约束" },
        ],
      },
      {
        title: "对比择优兜底",
        tone: "positive",
        children: [
          { title: "4 项均有微瑕时，选违背核心要素最少的一项" },
        ],
      },
    ],
  },
  "panduan-c5-p2": {
    title: "本节思维导图 · 类比逻辑事理关系",
    rootTitle: "顺承 / 因果 / 目的 / 条件",
    rootSubtitle: "先判事理逻辑大类，再做二级细化分高低",
    branches: [
      {
        title: "时间顺承",
        tone: "accent",
        children: [
          { title: "先查先后顺序，二级辨析「主体是否一致」「是否必然紧邻」" },
        ],
      },
      {
        title: "因果与目的",
        tone: "mark",
        children: [
          { title: "因果二级：自然原因 vs 人为原因；积极结果 vs 消极结果" },
          { title: "目的：为了 B 而做 A（如「防晒：遮阳伞」），区分正向/反向目的" },
        ],
      },
      {
        title: "必要与充分条件",
        tone: "positive",
        children: [
          { title: "没 A 就一定没 B ⇒ A 是 B 的必要条件（水：生命）" },
        ],
      },
    ],
  },
  "panduan-c5-p4": {
    title: "本节思维导图 · 经验常识关系（二）",
    rootTitle: "职业 / 位置 / 依据 / 指标",
    rootSubtitle: "造句串联主体、工具、场所与对象，精准匹配二级特征",
    branches: [
      {
        title: "职业与场所对应",
        tone: "accent",
        children: [
          { title: "主体—工具—对象—工作场所四要素两两配对" },
          { title: "注意「专属场所 vs 非专属场所」「主动操作 vs 被动使用」" },
        ],
      },
      {
        title: "依据与性能指标",
        tone: "mark",
        children: [
          { title: "行为依据（如「法官：法律」）、度量工具与对应物理量" },
          { title: "正比/反比指标与必然/或然属性辨析" },
        ],
      },
    ],
  },
  "panduan-c5-p7": {
    title: "本节思维导图 · 类比高频常识与 13 大陷阱",
    rootTitle: "先横后纵 + 避坑清单",
    rootSubtitle: "横向平局立启纵向对比，防种属/组成与词性偷换",
    branches: [
      {
        title: "横向高频混淆点",
        tone: "warning",
        children: [
          { title: "种属（A 是一种 B）vs 组成（A 是 B 的一部分）" },
          { title: "矛盾（非黑即白无第三态）vs 反对（尚有第三态）" },
          { title: "物理变化 vs 化学变化；主功能 vs 次功能" },
        ],
      },
      {
        title: "27 新考法纵向对比",
        tone: "positive",
        children: [
          { title: "抽象/具体、人工/自然、褒贬色彩、词性结构（动宾/偏正/并列）" },
        ],
      },
    ],
  },
  "panduan-c6-p2": {
    title: "本节思维导图 · 一拖五队列型基础模型",
    rootTitle: "有序队列画编号线",
    rootSubtitle: "先建 1–N 槽位骨架，再填确定条件与相邻/间隔捆绑块",
    branches: [
      {
        title: "草稿骨架",
        tone: "accent",
        children: [
          { title: "横向画 1、2、3…N 槽位，下方记否定排除（≠X）" },
          { title: "固定相邻捆绑写（AB），确定间隔写 A _ B" },
        ],
      },
      {
        title: "五问联动策略",
        tone: "positive",
        children: [
          { title: "第 1 问常直接用排除法秒杀；把前几问推出的合法排法留在草稿区复用" },
        ],
      },
    ],
  },
  "panduan-c6-p3": {
    title: "本节思维导图 · 队列型大跨度零件突破",
    rootTitle: "大跨度捆绑锁死空间",
    rootSubtitle: "把跨度最大的整体块（如 A_ _B）塞进槽位，瞬间压缩可能解",
    branches: [
      {
        title: "大跨度优先法",
        tone: "positive",
        children: [
          { title: "7 格队列塞入跨度 5 格的模块，最多只有 2–3 种落位" },
          { title: "优先按大跨度零件做穷举分情况，每情况仅剩 2–3 空" },
        ],
      },
      {
        title: "附加条件问速解",
        tone: "accent",
        children: [
          { title: "「如果 X 在第 3 位」→ 直接用该附加条件筛掉不兼容的已有分支" },
        ],
      },
    ],
  },
  "panduan-c6-p4": {
    title: "本节思维导图 · 一拖五分组型四大套路",
    rootTitle: "无序分组先定名额",
    rootSubtitle: "名额分配 + 互斥捆绑 + 假言联动三步锁定分组",
    branches: [
      {
        title: "名额框先行",
        tone: "accent",
        children: [
          { title: "先算总人数与各组上下限，确定唯一或唯二名额分配方案（如 3+2+1）" },
        ],
      },
      {
        title: "四大核心套路",
        tone: "positive",
        children: [
          { title: "同组捆绑（AB 必同组）与异组互斥（C≠D）优先落位" },
          { title: "最大频次元素定分组 → 假言条件逆否推连锁" },
        ],
      },
    ],
  },
  "panduan-c6-p5": {
    title: "本节思维导图 · 队列＋分组混合型破局",
    rootTitle: "先定时间轴，再填组内人",
    rootSubtitle: "二维矩阵（时间 × 地点/组别）拆解双约束",
    branches: [
      {
        title: "二维矩阵草稿",
        tone: "accent",
        children: [
          { title: "行放时间/顺位，列放小组/项目，避免脑内混记" },
        ],
      },
      {
        title: "降维切入顺序",
        tone: "positive",
        children: [
          { title: "先用「人数/次数约束」定各时段规模，再填确定人物与假言链" },
        ],
      },
    ],
  },
  "panduan-c6-p6": {
    title: "本节思维导图 · 数独与拉丁方阵精讲",
    rootTitle: "行列唯一 + 交集破口",
    rootSubtitle: "先用目标格同行同列排除选项，再攻约束最满交集格",
    branches: [
      {
        title: "快速排错法",
        tone: "accent",
        children: [
          { title: "盯住题干所问目标格，先划去同行、同列、同宫已出现的符号" },
        ],
      },
      {
        title: "高阶破口",
        tone: "positive",
        children: [
          { title: "找交集信息最多的格填出唯一解，或抓异形宫「L 形拐角区」" },
        ],
      },
    ],
  },
  "panduan-c6-p7": {
    title: "本节思维导图 · 一拖五限时实战与止损",
    rootTitle: "7 分钟拿下 4–5 问策略",
    rootSubtitle: "公用条件画牢底图，各问独立增量不污染原图",
    branches: [
      {
        title: "草稿防污染铁律",
        tone: "warning",
        children: [
          { title: "公用底图画在左上角，每一小题的「若……」临时条件另起一行推演" },
        ],
      },
      {
        title: "蒙猜三招保底",
        tone: "positive",
        children: [
          { title: "同构选项（差异元素均未受限）100% 同排" },
          { title: "问「可能」先验未受限元素项；问「最多/最少」先验极值项" },
        ],
      },
    ],
  },
};

// ── 补齐 panduan 缺失的 12 节无剧透步进微练 ────────────────────────────────
const STEP_DRILL_SPECS: Record<string, DrillSpec> = {
  "panduan-c2-p10": {
    title: "无剧透方法微练 · 结构相似与谬误秒判",
    intro: "脱离具体题材，用抽象字母骨架秒杀评价型题目。",
    steps: [
      {
        prompt: "题干：「所有恒星都能自行发光，太阳是恒星，所以太阳也能自行发光。」该推理骨架是？",
        options: [
          { key: "A", text: "所有 A 是 B，C 是 A ⇒ C 是 B（标准有效三段论）" },
          { key: "B", text: "所有 A 是 B，C 是 B ⇒ C 是 A（肯后谬误）" },
          { key: "C", text: "有的 A 是 B ⇒ 所有 A 是 B（以偏概全）" },
        ],
        answer: "A",
        explanation: "标准三段论有效式，评价结构相似时只需找同样「全称大前提 + 个体属小项 ⇒ 推大项」的选项。",
      },
      {
        prompt: "「既然科学界至今无法证明外星文明不存在，那么外星文明就一定存在。」这犯了哪种典型逻辑谬误？",
        options: [
          { key: "A", text: "偷换概念" },
          { key: "B", text: "诉诸无知（以无法证伪推出必然为真）" },
          { key: "C", text: "循环论证" },
        ],
        answer: "B",
        explanation: "「没有证据证明 X 为假，所以 X 为真」是教科书级「诉诸无知」谬误。",
      },
    ],
    summary: "评价题铁律：脱题材、抽字母、核量词、辨真假效度。",
  },
  "panduan-c4-p4": {
    title: "无剧透方法微练 · 实景与图表类定义拆解",
    intro: "将抽象定义要素精准映射到陌生实景或诗句选项中。",
    steps: [
      {
        prompt: "若某定义要求「主体通过主动降低自身预期来缓解落空焦虑」，遇到古诗选项时应重点核对？",
        options: [
          { key: "A", text: "诗句是否出现「预期」「焦虑」现代原词" },
          { key: "B", text: "诗句传达的深层行为与心理机制是否满足「主动降预期 + 缓解焦虑」" },
          { key: "C", text: "诗句作者是否为唐宋名家" },
        ],
        answer: "B",
        explanation: "实景/诗句定义重在「义理映射」而非字面原词照搬。",
      },
      {
        prompt: "图形实景类定义给出「相邻两色块面积比不得超过 2:1 且边界不能为直线」两个条件时，最快排错顺序是？",
        options: [
          { key: "A", text: "先用一眼可见的「边界是否为直线」秒排 2–3 项，再估算面积比" },
          { key: "B", text: "先拿尺子精确测量四个选项全部面积" },
          { key: "C", text: "凭图形美观度选" },
        ],
        answer: "A",
        explanation: "多要素定义永远先卡「定性易判要素」（主体、形状、除外项），最后卡定量要素。",
      },
    ],
    summary: "实景定义抓本质映射，多条件先卡定性硬伤秒排。",
  },
  "panduan-c5-p3": {
    title: "无剧透方法微练 · 经验常识（一）核心辨析",
    intro: "快速区分组成 vs 种属、主功能 vs 次功能、物理 vs 化学加工。",
    steps: [
      {
        prompt: "「轮胎∶汽车」与「轿车∶汽车」的本质逻辑区别在于？",
        options: [
          { key: "A", text: "前者是组成关系（轮胎是汽车一部分），后者是种属关系（轿车是一种汽车）" },
          { key: "B", text: "两者都是种属关系" },
          { key: "C", text: "两者都是功能对应关系" },
        ],
        answer: "A",
        explanation: "用「A 是一种 B」造句检测：轿车是一种汽车（种属），不能说轮胎是一种汽车（组成）。",
      },
      {
        prompt: "「木材∶桌椅」与「高粱∶白酒」若需进行二级辨析，核心分水岭是？",
        options: [
          { key: "A", text: "前者以物理加工为主（无新物质），后者以发酵化学变化为主（有新物质生成）" },
          { key: "B", text: "前者价格贵，后者价格便宜" },
          { key: "C", text: "两者完全一致无需区分" },
        ],
        answer: "A",
        explanation: "原材料—成品二级辨析最常考「物理变化 vs 化学变化」及「必然原料 vs 或然原料」。",
      },
    ],
    summary: "种属造「是一种」，组成造「一部分」；原料加工必查物理/化学变化。",
  },
  "panduan-c5-p4": {
    title: "无剧透方法微练 · 职业、场所与指标对应",
    intro: "训练用主谓宾造句精准锁定职业工具、场所及度量指标。",
    steps: [
      {
        prompt: "「血压计∶血压」与「体温计∶发烧」哪组更贴合「测量工具∶直接物理/生理指标」？",
        options: [
          { key: "A", text: "「血压计∶血压」（直接测血压数值；「发烧」是症状而非直接测量的「体温」指标）" },
          { key: "B", text: "「体温计∶发烧」" },
          { key: "C", text: "两者逻辑完全一致" },
        ],
        answer: "A",
        explanation: "精准区分「被测指标（体温/血压）」与「异常症状（发烧/高血压）」，避免偷换层级。",
      },
      {
        prompt: "「厨师∶厨房∶菜肴」对应的三词骨架是？",
        options: [
          { key: "A", text: "职业主体∶工作场所∶产出成果（如「教师∶教室∶学生」中「学生」不是产出物，须选「农民∶农田∶粮食」）" },
          { key: "B", text: "工具∶地点∶原料" },
          { key: "C", text: "全同关系" },
        ],
        answer: "A",
        explanation: "三词类比最忌模糊对应，须逐一核对「主体—场所—产出物 vs 服务对象」。",
      },
    ],
    summary: "职业常识类比盯紧角色分工：工具测指标、主体产成果或服务对象。",
  },
  "panduan-c5-p7": {
    title: "无剧透方法微练 · 横向平局启动纵向对比",
    intro: "演练 27 新考法中高频出现的纵向词性、抽象具体与褒贬对比。",
    steps: [
      {
        prompt: "题干「青山∶绿水」，选项 A「狂风∶暴雨」、B「花红∶柳绿」横向均为并列关系，此时启动纵向对比应看？",
        options: [
          { key: "A", text: "结构与词性：「青山/绿水」为偏正名词短语，对应「狂风/暴雨」（偏正）；「花红/柳绿」为主谓结构" },
          { key: "B", text: "谁的字数多选谁" },
          { key: "C", text: "看笔画数奇偶" },
        ],
        answer: "A",
        explanation: "横向均为并列时，立刻纵比短语内部结构（偏正 vs 主谓 vs 动宾）与词性。",
      },
      {
        prompt: "题干「果断∶武断」，横向为近义词但一褒一贬，则正确选项必须严格满足？",
        options: [
          { key: "A", text: "两个词顺序也必须「前褒后贬」（不能前贬后褒）" },
          { key: "B", text: "只要一褒一贬，前后顺序无所谓" },
          { key: "C", text: "选两个反义词即可" },
        ],
        answer: "A",
        explanation: "类比推理顺序铁律：前褒后贬必须严格对应前褒后贬，反序直接排除。",
      },
    ],
    summary: "先横后纵、顺序一致；横向平局立刻比词性结构、褒贬、人工/自然与抽象/具体。",
  },
  "panduan-c6-p2": {
    title: "无剧透方法微练 · 队列型槽位与捆绑起步",
    intro: "练习 5 秒搭出有序队列槽位骨架与排除起步。",
    steps: [
      {
        prompt: "6 人排 1–6 号位，已知「甲紧挨乙且甲在乙左」「丙不在 1 号和 6 号」。草稿第一步最规范的记法是？",
        options: [
          { key: "A", text: "画 1 2 3 4 5 6 六格，写死捆绑块（甲乙），在 1、6 下方标「≠丙」" },
          { key: "B", text: "把全部 720 种排列写出来" },
          { key: "C", text: "只靠心算不写草稿" },
        ],
        answer: "A",
        explanation: "清晰底图是一拖五 5 连杀的生命线，捆绑块用括号锁死顺序，否定条件标在槽位下方。",
      },
      {
        prompt: "若第 1 问给出四个完整的 1–6 号完整排序选项，问「以下哪项符合上述所有条件？」，最快解法是？",
        options: [
          { key: "A", text: "自己从头把唯一排法推出来" },
          { key: "B", text: "读一条题干硬条件直接划掉违背的选项，3–4 条条件 15 秒秒杀" },
          { key: "C", text: "先做第 5 问再回头做第 1 问" },
        ],
        answer: "B",
        explanation: "完整排序项直接「读条件排选项」是最快破口，还能顺带验证自己对条件的理解无误。",
      },
    ],
    summary: "一拖五队列起步：画编号线 + 括号锁捆绑 + 第 1 问直排秒杀。",
  },
  "panduan-c6-p3": {
    title: "无剧透方法微练 · 大跨度零件压缩解空间",
    intro: "体会大跨度条件如何瞬间把 6–7 格队列缩成 2 种情况。",
    steps: [
      {
        prompt: "6 格队列（1–6）中，已知「A 与 B 中间恰好隔 3 人且 A 在 B 前」。A 的合法位置只剩？",
        options: [
          { key: "A", text: "只能是 1 号（配 B=5）或 2 号（配 B=6），仅 2 种可能" },
          { key: "B", text: "1 到 6 号都可以" },
          { key: "C", text: "只能在 3 号或 4 号" },
        ],
        answer: "A",
        explanation: "A 与 B 隔 3 人即下标差 4（B = A + 4），在 1–6 内仅 (1,5) 与 (2,6) 两组，瞬间锁死大局！",
      },
      {
        prompt: "如果某小题附加条件「若 B 排在 5 号位」，基于上一步大跨度结论可以直接推出？",
        options: [
          { key: "A", text: "A 必在 1 号位（直接锁死两格）" },
          { key: "B", text: "A 可能在 1 号也可能在 2 号" },
          { key: "C", text: "无法推出 A 的位置" },
        ],
        answer: "A",
        explanation: "大跨度块把附加条件放大成连锁锁位，后续小题往往 20 秒一题。",
      },
    ],
    summary: "看到「隔 2/3 人」「之间有 3 天」立刻当成头号大跨度零件优先落位。",
  },
  "panduan-c6-p4": {
    title: "无剧透方法微练 · 无序分组名额框先行",
    intro: "练会在分组题动手前先把各组名额数框定下来。",
    steps: [
      {
        prompt: "7 人分入甲、乙、丙三组，每组至少 2 人，且甲组人数严格多于乙组。三组人数的唯一分配方案是？",
        options: [
          { key: "A", text: "甲 3、乙 2、丙 2（因每组先占 2 人共 6 人，多出 1 人只能给甲才能满足甲>乙）" },
          { key: "B", text: "甲 4、乙 2、丙 1" },
          { key: "C", text: "甲 3、乙 3、丙 1" },
        ],
        answer: "A",
        explanation: "先算名额框能直接把「模糊分组」变成「3 格 + 2 格 + 2 格」的定槽填空。",
      },
      {
        prompt: "在「甲 3、乙 2、丙 2」框架下，若「A、B、C 三人必须同组」，他们只能进入？",
        options: [
          { key: "A", text: "只能整体进入甲组（唯一 3 人组），甲组瞬间满员！" },
          { key: "B", text: "可以进乙组" },
          { key: "C", text: "三组都可以" },
        ],
        answer: "A",
        explanation: "「名额框 + 同组大块」是无序分组的核武器，一步锁满整组。",
      },
    ],
    summary: "分组题先定名额框，再塞大捆绑块，最后用互斥和假言收尾。",
  },
  "panduan-c6-p5": {
    title: "无剧透方法微练 · 队列+分组混合矩阵降维",
    intro: "应对国考压轴混合型一拖五，用二维表格消除脑内混乱。",
    steps: [
      {
        prompt: "题干要求把 6 个部门安排在周一、周二、周三三天调研，每天至少 1 个部门且分上午/下午，又给出多个部门不能同天。最佳草稿结构是？",
        options: [
          { key: "A", text: "建「周一 / 周二 / 周三」3 列 ×「上午 / 下午」2 行的二维网格，先把各天部门数标在列顶" },
          { key: "B", text: "随便在草稿纸空白处画箭头连线" },
          { key: "C", text: "直接跳过整套 5 题不看" },
        ],
        answer: "A",
        explanation: "二维网格把「时间顺序」与「同天分组」解耦，视觉直观且极少漏看互斥条件。",
      },
      {
        prompt: "做混合型一拖五的第 2–5 问时，各小题的临时假设（「如果甲在周二」）应当如何记录？",
        options: [
          { key: "A", text: "直接涂改在最初的公用底图上" },
          { key: "B", text: "保留干净的公用底图，每小题在旁边复写一个迷你草图独立推演" },
          { key: "C", text: "把第 2 问的假设顺延带入第 3 问" },
        ],
        answer: "B",
        explanation: "各小题附加条件互不继承！保持公用底图纯净是防止连环错的铁律。",
      },
    ],
    summary: "混合题建二维矩阵，公用底图永不涂脏，小题推演独立隔离。",
  },
  "panduan-c6-p6": {
    title: "无剧透方法微练 · 数独与拉丁方阵破口选择",
    intro: "练就 5 秒找到 4×4 或异形数独唯一突破口的眼力。",
    steps: [
      {
        prompt: "在 4×4 拉丁方阵（每行每列含 1–4 各一次）中，要求填出 (2行, 3列) 的数字，且第 2 行已有 1、4，第 3 列已有 2。该格数字必为？",
        options: [
          { key: "A", text: "3（同行排掉 1、4，同列排掉 2，唯余 3）" },
          { key: "B", text: "2" },
          { key: "C", text: "无法确定" },
        ],
        answer: "A",
        explanation: "盯住同行 + 同列交集做唯余排除，往往不用填完整张方阵就能直接秒答目标格。",
      },
      {
        prompt: "遇到带粗线异形宫（如 L 形宫）的 4×4 数独时，除行列唯一外额外多出的强约束是？",
        options: [
          { key: "A", text: "同一粗线宫内也必须含 4 种元素各一次，L 形拐角格往往同时受行、列、宫三重夹击" },
          { key: "B", text: "对角线必须全相同" },
          { key: "C", text: "粗线宫只是装饰没有约束" },
        ],
        answer: "A",
        explanation: "异形宫的拐角格同时覆盖行、列与宫内已知数，是最强破口。",
      },
    ],
    summary: "数独不必全填满：直击目标格行列宫唯余，或攻交集最多格。",
  },
  "panduan-c6-p7": {
    title: "无剧透方法微练 · 一拖五实战同构排除技巧",
    intro: "掌握考场时间紧迫时的 100% 确定性同构选项排除法。",
    steps: [
      {
        prompt: "某题题干完全未对元素 X、Y 施加任何额外区别限定（两人地位完全对称），选项 A 为「X 一定在第 1 位」、选项 B 为「Y 一定在第 1 位」。由此可直接判定？",
        options: [
          { key: "A", text: "A 和 B 互为同构选项，若 A 对则 B 必也对（违背单选唯一性），故 A、B 可 100% 同时排除！" },
          { key: "B", text: "答案必在 A 和 B 之间二选一" },
          { key: "C", text: "无法判断" },
        ],
        answer: "A",
        explanation: "同构选项排除是 100% 严密逻辑而非瞎蒙：完全对称的两个单选不可能同时唯一正确。",
      },
      {
        prompt: "当一拖五整组剩余时间不足 3 分钟时，最理性的考场策略是？",
        options: [
          { key: "A", text: "先做第 1 问（直接排选项）和带具体定位条件的附加问，把最复杂的全局枚举压轴问放最后或用同构/极值法收尾" },
          { key: "B", text: "从第 5 问倒着死磕" },
          { key: "C", text: "5 道全蒙同一个字母" },
        ],
        answer: "A",
        explanation: "一拖五 5 问难度阶梯分明，先吃下 3–4 道送分/中档问就能稳赚高性价比分值。",
      },
    ],
    summary: "公用条件画准底图，优先拿下排除问与定格问，巧用同构秒排。",
  },
  "panduan-c6-p8": {
    title: "无剧透方法微练 · 判断推理全课冲刺总检",
    intro: "考前两问自测：校验必然性、论证、定义、类比与一拖五的配速与止损反射。",
    steps: [
      {
        prompt: "判断推理 35–40 题考场目标总时长约 32–35 分钟，若一道图形或类比卡壳超过 50 秒毫无头绪，应当？",
        options: [
          { key: "A", text: "立即回归判定树/先横后纵快查一遍，若仍无思路果断标记先跳过，绝不压缩论证与资料时间" },
          { key: "B", text: "必须耗 3 分钟想出来才甘心" },
          { key: "C", text: "放弃整个判断模块" },
        ],
        answer: "A",
        explanation: "判断模块高分秘诀是「稳拿 85% 常规题、不被 2 道偏题拖垮节奏」。",
      },
      {
        prompt: "论证题遇到「搭桥项」与「补充单个例证项」同时出现时，正确力度排序是？",
        options: [
          { key: "A", text: "搭桥（建立论据与论点必然联系）远强于补充单个例证" },
          { key: "B", text: "举例子更具体所以强于搭桥" },
          { key: "C", text: "两者力度完全相同" },
        ],
        answer: "A",
        explanation: "牢记论证力度阶梯：搭桥/因果倒置/拆桥永远稳居第一梯队。",
      },
    ],
    summary: "判断六大板块全贯通：翻译守逆否、论证盯因果搭桥、定义卡要素、类比先横后纵、一拖五画底图。",
  },
};

// ── 4 个判断推理核心交互教具 ───────────────────────────────────────────────
export const PANDUAN_VISUAL_LABS: Readonly<
  Record<string, TeachInteractiveDrillBlockIR>
> = {
  "panduan-c1-p1": makeVisualLab(
    "panduan-c1-p1",
    "pd-logic-chain",
    "交互教具 · 假言逻辑链与逆否/摩根推演器",
  ),
  "panduan-c2-p2": makeVisualLab(
    "panduan-c2-p2",
    "pd-argument-causal",
    "交互教具 · 论证因果图谱与加强削弱力度天平",
  ),
  "panduan-c3-p1": makeVisualLab(
    "panduan-c3-p1",
    "pd-syllogism-venn",
    "交互教具 · 三段论「圈点画图」交互文氏图板",
  ),
  "panduan-c6-p1": makeVisualLab(
    "panduan-c6-p1",
    "pd-yituowu-board",
    "交互教具 · 一拖五队列与分组约束排座沙盘",
  ),
};

// ── 补齐 panduan-c6-p8（原 3 题 → 5 题）考前综合方法微测 ──────────────────
const EXTRA_C6_P8_QUESTIONS: PracticeQuestionIR[] = [
  {
    id: "panduan-c6-p8-d01",
    courseKey: "panduan",
    lessonId: "panduan-c6-p8",
    kind: "choice",
    methodHintTitle: "全课总复盘 · 假言连锁 + 逆否综合",
    sourceLabel: "教研方法微测",
    sourceTier: "handout-drill",
    isRealQuestion: false,
    isFiveOption: false,
    sourcePageNumbers: [],
    keypoints: ["判断推理 > 逻辑判断 > 翻译推理"],
    stem: "某项目评审规则规定：① 只有通过技术可行性评估，才能进入资金拨付环节；② 除非环保核查不达标，否则所有重点绿色项目均通过技术可行性评估；③ 甲项目属于重点绿色项目，但最终未能进入资金拨付环节。根据上述规则，下列哪项一定为真？",
    options: [
      {
        key: "A",
        text: "甲项目一定没有通过环保核查",
        note: "未进入资金拨付（¬资金）不能推出未通过技术评估（否前推不出否后），故无法必然推出环保核查不达标。",
        noteTone: "negative",
      },
      {
        key: "B",
        text: "如果甲项目环保核查达标，则甲项目通过了技术可行性评估",
        note: "由②「环保达标 ∧ 重点绿色 → 通过技术评估」及③「甲是重点绿色」，肯前必肯后，100% 必然为真。",
        noteTone: "positive",
      },
      {
        key: "C",
        text: "甲项目一定通过了技术可行性评估",
        note: "题干未告知甲项目的环保核查是否达标，无法直接肯定前件。",
        noteTone: "negative",
      },
      {
        key: "D",
        text: "如果甲项目未通过技术可行性评估，则环保核查达标",
        note: "由②逆否应推出「环保核查不达标」，D 项结论说反。",
        noteTone: "negative",
      },
    ],
    answer: "B",
    analysis: [
      [{ text: "先做规范翻译：① 资金拨付 → 技术评估；② 环保达标 ∧ 重点绿色 → 技术评估（除非 ¬A 否则 B ＝ A → B）。" }],
      [{ text: "已知③ 甲是重点绿色 ∧ ¬资金拨付。注意 ¬资金拨付对①属否前，推不出必然结果（排 A）；由②与「甲是重点绿色」可得：环保达标 → 技术评估（肯前肯后，B 必然为真；逆否为 ¬技术评估 → 环保不达标，排 D）。" }],
    ],
    hintTerms: { stem: ["只有", "才能", "除非", "否则", "一定为真"] },
    recognitionCategoryKey: "pd-if-then",
  },
  {
    id: "panduan-c6-p8-d02",
    courseKey: "panduan",
    lessonId: "panduan-c6-p8",
    kind: "choice",
    methodHintTitle: "全课总复盘 · 论证因果倒置 vs 另有他因辨析",
    sourceLabel: "教研方法微测",
    sourceTier: "handout-drill",
    isRealQuestion: false,
    isFiveOption: false,
    sourcePageNumbers: [],
    keypoints: ["判断推理 > 逻辑判断 > 削弱论证"],
    stem: "一项追踪调查发现，每周去公共美术馆超过两次的市民，其主观幸福感评分显著高于很少去美术馆的市民。研究者据此得出结论：经常参观美术馆能够有效提升市民的主观幸福感。以下哪项如果为真，最能削弱研究者的结论？",
    options: [
      {
        key: "A",
        text: "部分美术馆近期推出了免费夜场活动吸引了更多游客",
        note: "未涉及参观美术馆与主观幸福感之间的因果关系，属无关项。",
        noteTone: "negative",
      },
      {
        key: "B",
        text: "正是原本生活宽裕、情绪愉悦且幸福感高的市民，才更有闲暇和兴致频繁逛美术馆",
        note: "直接指出是「高幸福感（结果）」导致「常去美术馆（原因）」，属于力度最强的因果倒置削弱！",
        noteTone: "positive",
      },
      {
        key: "C",
        text: "经常去体育馆锻炼的市民同样具有较高的主观幸福感",
        note: "只提体育馆也有高幸福感，不能否认美术馆的作用。",
        noteTone: "negative",
      },
      {
        key: "D",
        text: "有少数市民表示参观美术馆后会感到腿脚疲惫",
        note: "个别体感疲惫不能削弱整体主观幸福感统计规律，力度极弱。",
        noteTone: "negative",
      },
    ],
    answer: "B",
    analysis: [
      [{ text: "论点：经常参观美术馆（A）→ 提升主观幸福感（B）。" }],
      [{ text: "B 项精准指出「原本幸福感高（B）→ 更有闲暇兴致常逛美术馆（A）」，构成削弱力度第一梯队的因果倒置，秒杀其余选项。" }],
    ],
    hintTerms: { stem: ["追踪调查", "据此得出结论", "能够有效提升", "最能削弱"] },
    recognitionCategoryKey: "pd-weaken",
  },
];

const PANDUAN_HINT_SIGNALS: readonly string[] = [
  "如果",
  "只要",
  "只有",
  "除非",
  "否则",
  "所有",
  "有些",
  "有的",
  "不可能",
  "必然",
  "一定为真",
  "一定为假",
  "最能削弱",
  "最能质疑",
  "最能加强",
  "最能支持",
  "前提",
  "假设",
  "最能解释",
  "由此可以推出",
  "不能推出",
  "逻辑错误",
  "推理结构",
  "属于",
  "不属于",
  "不符合",
  "符合",
  "导致",
  "因此",
  "然而",
  "但是",
  "∶",
  ":",
  "均",
  "相邻",
  "不能",
  "恰好",
];

export function derivePanduanHintTerms(
  stem: string | RawRichParagraph,
  existing?: RawQuestionHintTerms,
): RawQuestionHintTerms | undefined {
  if (existing && Object.keys(existing).length > 0) return existing;
  const plain = richTextToPlain(stem);
  if (!plain) return undefined;

  const hits: string[] = [];
  for (const sig of PANDUAN_HINT_SIGNALS) {
    if (plain.includes(sig) && !hits.some((h) => h.includes(sig))) {
      hits.push(sig);
      if (hits.length >= 4) break;
    }
  }
  if (hits.length === 0) {
    const fallback = ["认为", "说明", "发现", "显示", "必须", "或者", "并且", "与"].find(
      (w) => plain.includes(w),
    );
    if (fallback) hits.push(fallback);
  }
  return hits.length > 0 ? { stem: hits } : undefined;
}

export function injectPanduanTeachBlocks(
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

  const lab = PANDUAN_VISUAL_LABS[lessonId];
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

export function appendPanduanExtraQuestions(
  lessonId: string,
  existing: readonly PracticeQuestionIR[],
): PracticeQuestionIR[] {
  if (lessonId !== "panduan-c6-p8") return [...existing];
  const seen = new Set(existing.map((q) => q.id));
  const merged = [...existing];
  for (const q of EXTRA_C6_P8_QUESTIONS) {
    if (!seen.has(q.id)) merged.push(q);
  }
  return merged;
}
