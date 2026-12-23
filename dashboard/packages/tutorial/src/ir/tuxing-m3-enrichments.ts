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
            title: "考场 3+3 流程",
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
  labKind: "tx-stroke-grid-lab",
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

// ── 补齐 tuxing 缺失的 11 节思维导图 ────────────────────────────────────────
const MIND_MAP_SPECS: Record<string, MindMapSpec> = {
  "tuxing-c1-p0": {
    title: "本节思维导图 · 图推命题思维与学习路线",
    rootTitle: "图推 80%+ 拿分路线",
    rootSubtitle: "靠稳定判定框架与止损，不靠临场灵感赌偏题",
    branches: [
      {
        title: "两条核心主干（3+3）",
        tone: "accent",
        children: [
          { title: "有一样图案：位置 → 样式 → 功能标记" },
          { title: "无一样图案：属性 → 数量 → 图形关系" },
        ],
      },
      {
        title: "考场配速与止损",
        tone: "positive",
        children: [
          { title: "常规 6–7 题每题 35–45 秒稳拿" },
          { title: "超 75 秒无思路立刻标记跳过，保大局节奏" },
        ],
      },
    ],
  },
  "tuxing-c1-p1": {
    title: "本节思维导图 · 五类命题形式与看图方向",
    rootTitle: "先看外框定方向",
    rootSubtitle: "不同出题形式对应不同的最优扫描顺序",
    branches: [
      {
        title: "一组图 / 两组图",
        tone: "accent",
        children: [
          { title: "一组图：顺看递增/周期/相邻；偶数幅警惕奇偶隔项" },
          { title: "两组图：第一组找规律，第二组验证并迁移" },
        ],
      },
      {
        title: "九宫格 / 分组分类 / 空间",
        tone: "mark",
        children: [
          { title: "九宫格：80% 横看 → 再竖看 → 极少数米字/S/外圈" },
          { title: "分组分类（①–⑥）：只能切 3+3 两类互斥特征" },
          { title: "空间类：折叠/三视图/截面/立体拼合独立体系" },
        ],
      },
    ],
  },
  "tuxing-c1-p2": {
    title: "本节思维导图 · 3+3 入口与位置定位",
    rootTitle: "有一样图案 → 先定位置",
    rootSubtitle: "相同图案 + 个数相等（或因重合略减）首选平移/旋转/翻转",
    branches: [
      {
        title: "元素个数判定",
        tone: "accent",
        children: [
          { title: "个数完全一样（如 4,4,4,4）→ 稳走位置规律" },
          { title: "个数略减（如 3,3,2）→ 警惕元素重合遮挡，3,3,4 则排除位置" },
        ],
      },
      {
        title: "拆分就近原则",
        tone: "positive",
        children: [
          { title: "多元素分开标号（1、2、3），按步数最小就近追踪" },
        ],
      },
    ],
  },
  "tuxing-c1-p3": {
    title: "本节思维导图 · 平移基础与九宫格",
    rootTitle: "平移方向、步数与边界",
    rootSubtitle: "定方向（直/绕）、定步数（恒定/递增）、定碰壁（穿墙/折返）",
    branches: [
      {
        title: "方向与碰壁",
        tone: "accent",
        children: [
          { title: "直线（上下/左右/斜线）vs 绕圈（顺/逆时针）" },
          { title: "碰壁两种走法：循环穿墙（高频）或原地折返" },
        ],
      },
      {
        title: "步数与标记提速",
        tone: "positive",
        children: [
          { title: "步数以恒定为主、递增次之；多黑块优先盯「唯一孤块/边角块」" },
        ],
      },
    ],
  },
  "tuxing-c1-p4": {
    title: "本节思维导图 · 16 宫格内外分层法",
    rootTitle: "16 宫格先看中间 4 格",
    rootSubtitle: "中间 4 格黑块数恒定走内外绕圈；不恒定走横竖斜直线",
    branches: [
      {
        title: "第一眼看内 4 格",
        tone: "positive",
        children: [
          { title: "内 4 格黑块个数不变 ⇒ 内外分开各绕各的圈！" },
          { title: "内 4 格个数剧变 ⇒ 整体走直线（横/竖/斜）或对称/部分数" },
        ],
      },
      {
        title: "常见细化",
        tone: "accent",
        children: [
          { title: "外圈 12 格顺/逆移 1–3 格，内 4 格顺/逆移 1 格" },
        ],
      },
    ],
  },
  "tuxing-c1-p6": {
    title: "本节思维导图 · 旋转与翻转秒判",
    rootTitle: "旋转 vs 翻转辨析",
    rootSubtitle: "时针法 3 秒定旋转还是翻转，箭头法秒定旋转角度",
    branches: [
      {
        title: "时针法（判旋/翻）",
        tone: "positive",
        children: [
          { title: "选 3 个特征点连时针：方向不变＝旋转，方向反转＝翻转" },
        ],
      },
      {
        title: "旋转与翻转特征",
        tone: "accent",
        children: [
          { title: "旋转常见角度：30°/45°/60°/90°/180°（画基准箭头追踪）" },
          { title: "左右翻＝竖轴对称；上下翻＝横轴对称；180°＝上下左右全反" },
        ],
      },
    ],
  },
  "tuxing-c2-p1": {
    title: "本节思维导图 · 样式规律起点分流",
    rootTitle: "部分图案一样 → 走样式",
    rootSubtitle: "线条相似看加减同异，黑白格数不等看黑白运算",
    branches: [
      {
        title: "线条类相似",
        tone: "accent",
        children: [
          { title: "相加 / 相减 / 求同 / 求异（常复合旋转 90°/180°）" },
        ],
      },
      {
        title: "色块类相似",
        tone: "positive",
        children: [
          { title: "外轮廓一样 + 黑块数量不等 ⇒ 黑白运算（盯选项差异格秒杀）" },
        ],
      },
    ],
  },
  "tuxing-c2-p2": {
    title: "本节思维导图 · 加减同异基础与位置对应",
    rootTitle: "加减同异四算子",
    rootSubtitle: "区别相减与求异的关键：是否保留两图共同之外并重组",
    branches: [
      {
        title: "四种运算",
        tone: "accent",
        children: [
          { title: "相加：全保留；求同：只留相同；求异：删相同留不同（最高频）" },
          { title: "相减：图1 − 图2 = 图1 剩余部分（无图2 线条）" },
        ],
      },
      {
        title: "考场秒杀动作",
        tone: "positive",
        children: [
          { title: "绝不手画全图！找选项差异最明显的 1–2 条边验证即锁定答案" },
        ],
      },
    ],
  },
  "tuxing-c3-p1": {
    title: "本节思维导图 · 无相同图案 → 属性优先",
    rootTitle: "凌乱但规整 → 首查属性",
    rootSubtitle: "对称性（80% 权重）→ 曲直性 → 开闭性",
    branches: [
      {
        title: "对称性绝对优先",
        tone: "positive",
        children: [
          { title: "轴对称（等腰特征）、中心对称（Z/S/N/平行四边形）、两者兼有" },
          { title: "单轴细化：方向旋转 → 轴过原图点/线/面关系" },
        ],
      },
      {
        title: "曲直与开闭兜底",
        tone: "accent",
        children: [
          { title: "全直/全曲/曲+直；生活化/明显缺口查全开/全闭/半开半闭" },
        ],
      },
    ],
  },
  "tuxing-c4-p1": {
    title: "本节思维导图 · 数量规律入口与优先级",
    rootTitle: "数量规律六维排查序",
    rootSubtitle: "面 → 笔画 → 点 → 线 → 元素 → 直角（线特征优先于面）",
    branches: [
      {
        title: "第一顺位：面与笔画",
        tone: "positive",
        children: [
          { title: "窟窿多/被切分 → 数白色封闭面（含最大/最小/相同面）" },
          { title: "日/田/五角星/圆相交/多端点 → 立刻数奇点判笔画" },
        ],
      },
      {
        title: "第二顺位：点/线/素/角",
        tone: "accent",
        children: [
          { title: "有圆看切点/框点/曲直交点；折线看直线/平行线；散图看元素/部分" },
          { title: "十字架/矩形少直角数直角，多端点改数笔画" },
        ],
      },
    ],
  },
  "tuxing-c4-p2": {
    title: "本节思维导图 · 面的数量与运算",
    rootTitle: "面的识别与基础考法",
    rootSubtitle: "只数白色封闭区域（黑色不算面），常考递增/恒定/运算",
    branches: [
      {
        title: "识别特征",
        tone: "accent",
        children: [
          { title: "图形被线条切出明显白色窟窿、生活化粗线条或汉字/字母" },
        ],
      },
      {
        title: "高频考法",
        tone: "positive",
        children: [
          { title: "总面数恒定/递增/对称；九宫格行和或列和运算" },
          { title: "面数平局时立即转细化：最大面形状/对称、相同面个数、内外框面" },
        ],
      },
    ],
  },
};

// ── 补齐 tuxing 缺失的 19 节无剧透步进微练 ──────────────────────────────────
const STEP_DRILL_SPECS: Record<string, DrillSpec> = {
  "tuxing-c1-p0": {
    title: "无剧透方法微练 · 3+3 判定树入口反射",
    intro: "练就看图前 3 秒把题目准确分流到对应大类的考场反射。",
    steps: [
      {
        prompt: "看到 5 幅图的外框与内部图形完全凌乱、没有任何相同图案，但每幅图都非常规整美观（类似剪纸/标志）。第一眼优先查？",
        options: [
          { key: "A", text: "属性规律（尤其是轴对称 / 中心对称及其对称轴细化）" },
          { key: "B", text: "位置平移" },
          { key: "C", text: "黑白运算" },
        ],
        answer: "A",
        explanation: "无相同图案 + 规整美观 = 属性对称第一顺位，绝不从数点线乱试起。",
      },
      {
        prompt: "考场遇到一道图推思考 60 秒后试了面、笔画、点、线都没出规律，最合理的止损策略是？",
        options: [
          { key: "A", text: "快扫一遍「对称细化 / 图形间关系 / 特殊部分数」，再无头绪立刻标记跳过保总分" },
          { key: "B", text: "死磕 3 分钟直到做出来" },
          { key: "C", text: "直接不看后面所有空间题" },
        ],
        answer: "A",
        explanation: "图推极易出现个别脑洞题，守住 75 秒红线才能保住判断与资料的整体高分。",
      },
    ],
    summary: "先定 3+3 大类入口，再按优先级细化，绝不靠感觉瞎猜。",
  },
  "tuxing-c1-p1": {
    title: "无剧透方法微练 · 五类命题外框看图方向",
    intro: "确认九宫格、分组分类与一组图各自的最优排查方向。",
    steps: [
      {
        prompt: "遇到 3×3 九宫格图形推理题，排查顺序应当是？",
        options: [
          { key: "A", text: "优先横看（80% 概率）→ 横看无果再竖看 → 最后才看米字/S型/整体" },
          { key: "B", text: "一上来先看对角线和米字型" },
          { key: "C", text: "把 9 幅图全部混在一起数总和" },
        ],
        answer: "A",
        explanation: "严格遵守「横 → 竖 → 特殊」顺序，可省去大量无效试错。",
      },
      {
        prompt: "六图分组分类题（①–⑥ 分成两组），以下哪种规律属于合法的 3+3 归类？",
        options: [
          { key: "A", text: "①③⑤ 为轴对称，②④⑥ 为中心对称（两组各自具备明确且互斥的统一特征）" },
          { key: "B", text: "6 幅图的面数依次为 1, 2, 3, 4, 5, 6" },
          { key: "C", text: "①②③ 好看，④⑤⑥ 不好看" },
        ],
        answer: "A",
        explanation: "分组分类严禁递增规律，必须稳定分成两组互斥且每组 3 图共享的特征。",
      },
    ],
    summary: "外框定方向：一组顺看、两组迁移、九宫先横、分组 3+3 互斥。",
  },
  "tuxing-c1-p2": {
    title: "无剧透方法微练 · 相同元素个数与重合判断",
    intro: "准确识别位置规律入口与「重合减数」特征。",
    steps: [
      {
        prompt: "四幅 4×4 黑白块中，黑块数量依次为「3, 3, 2, 3」，此时能否排除平移位置规律？",
        options: [
          { key: "A", text: "不能排除！第 3 幅少 1 个黑块很可能是两个黑块「重合」遮挡，仍优先查平移" },
          { key: "B", text: "黑块数不同就必须立刻排除平移，改走黑白运算" },
          { key: "C", text: "只能数对称轴" },
        ],
        answer: "A",
        explanation: "「重合会减少数量但不会凭空增加数量」：3,3,2 可重合平移；若出现 3,3,4 才排除平移。",
      },
      {
        prompt: "若 4×4 宫格中四幅图黑块数量为「4, 7, 5, 8」（差距大且忽多忽少），最先排除和最先尝试的分别是？",
        options: [
          { key: "A", text: "先排除平移，优先查「黑白运算（外框相同） / 对称性 / 部分数」" },
          { key: "B", text: "继续硬套 16 宫格内外绕圈平移" },
          { key: "C", text: "数曲线条数" },
        ],
        answer: "A",
        explanation: "黑块数骤增必非简单平移，及时转向黑白运算、对称或部分数秒破题。",
      },
    ],
    summary: "3,3,2 查重合平移，3,3,4 直接跳出位置看样式/对称/部分数。",
  },
  "tuxing-c1-p3": {
    title: "无剧透方法微练 · 平移步数与特殊元素锚定",
    intro: "学会找「唯一元素」提速，避免所有元素一起看花眼。",
    steps: [
      {
        prompt: "一幅图里有 3 个白圆、2 个黑圆、1 个三角形在九宫格内同步移动。最省力的观察切入点是？",
        options: [
          { key: "A", text: "先单盯唯一的「三角形」定出它的方向和步数，往往直接排掉 2–3 个选项！" },
          { key: "B", text: "同时追踪全部 6 个元素" },
          { key: "C", text: "先数白圆和黑圆总面积" },
        ],
        answer: "A",
        explanation: "「找唯一/特殊元素」是位置平移头号提速招，先用唯一元素砍选项再核其余。",
      },
      {
        prompt: "单行 5 格中，某黑块位置依次为「第 1 格 → 第 2 格 → 第 4 格 → 第 2 格（穿墙）」，它的步数规律是？",
        options: [
          { key: "A", text: "递增步数：右移 1、2、3 格（第 4 格右移 3 格穿墙回到第 2 格），下一幅右移 4 格到第 1 格" },
          { key: "B", text: "恒定每次右移 1 格" },
          { key: "C", text: "原地不动" },
        ],
        answer: "A",
        explanation: "步数递增（1, 2, 3, 4）+ 边界穿墙是省考/国考平移经典进阶考法。",
      },
    ],
    summary: "多元素盯唯一块，直线看穿墙/折返，步数防 1,2,3 递增。",
  },
  "tuxing-c1-p5": {
    title: "无剧透方法微练 · 25 宫格、蜂窝与隐藏外框",
    intro: "把大宫格和无格子线条平移统一归约到「就近 + 整体/分层」。",
    steps: [
      {
        prompt: "遇到 5×5（25 宫格）黑白块平移题，相比 16 宫格多出的两个高频考法是？",
        options: [
          { key: "A", text: "外/中/内三层绕圈、长斜线平移，以及「多个相连黑块作为整体一起移动」" },
          { key: "B", text: "只可能考黑块总面积" },
          { key: "C", text: "只可能考笔画数" },
        ],
        answer: "A",
        explanation: "25 宫格空间更大，常考整体块移动（如 L 形/一字形整体移）或三层回字形绕圈。",
      },
      {
        prompt: "隐藏外框题（没有网格线，只有若干小线段或小黑点散布在白纸上），如何快速定平移轨迹？",
        options: [
          { key: "A", text: "用「就近原则 + 找最长/唯一线段」在脑中补出隐藏多边形或圆周轨迹" },
          { key: "B", text: "放弃位置改数交点" },
          { key: "C", text: "只看图形重心高低" },
        ],
        answer: "A",
        explanation: "隐藏外框本质仍是位置平移，找到特殊锚点就现出原形。",
      },
    ],
    summary: "大宫格防整体块移动与三层回字，无框题靠就近与特殊线还原轨道。",
  },
  "tuxing-c1-p7": {
    title: "无剧透方法微练 · 相邻比较以静制动",
    intro: "掌握图 1→图 2→图 3 每次仅微调局部的「相邻比较」破法。",
    steps: [
      {
        prompt: "连续 5 幅图元素极多（如 9 个小图案排成方阵），且相邻两幅图总有 7–8 个元素纹丝不动，只有 1–2 个发生变化。首选思路是？",
        options: [
          { key: "A", text: "相邻比较：以不变元素为锚点，专看每次「哪 1 格变了（换位置/变颜色/换形状）」" },
          { key: "B", text: "全部拆开算总元素种类数" },
          { key: "C", text: "画对称轴" },
        ],
        answer: "A",
        explanation: "「大多数不动、极少数微变」就是相邻比较的铁板信号，盯住变化格的移动轨迹秒杀！",
      },
      {
        prompt: "如果图 1 到图 2 是「左上角两格互换」，图 2 到图 3 是「右上角两格互换」，此类题最终核对选项时最省力的是？",
        options: [
          { key: "A", text: "直接拿最后一幅已知图与四个选项逐一比对，只应有「规定位置的那 1 处不同」，其余必须完全一致" },
          { key: "B", text: "从图 1 重新画到图 6" },
          { key: "C", text: "只看第一行" },
        ],
        answer: "A",
        explanation: "相邻比较核选项极快：其余不动格只要错 1 格就能立刻排掉错误选项。",
      },
    ],
    summary: "多元素大部不动→相邻比较，锚定静区、锁定唯一变区。",
  },
  "tuxing-c2-p1": {
    title: "无剧透方法微练 · 样式入口与黑白运算提速",
    intro: "3 秒分清加减同异与黑白运算，并用差异格秒杀黑白运算。",
    steps: [
      {
        prompt: "两组 3×3 九宫格题，每幅图外轮廓完全相同，内部黑白块个数各不相同（如 3, 5, 4）。首选规律是？",
        options: [
          { key: "A", text: "黑白运算（从第一组/第一行推出黑+黑、黑+白、白+黑、白+白四条规则）" },
          { key: "B", text: "旋转 90°" },
          { key: "C", text: "一笔画" },
        ],
        answer: "A",
        explanation: "外轮廓同 + 黑块数不同 + 两组/九宫格 = 100% 黑白运算标准触发。",
      },
      {
        prompt: "做黑白运算题，下列哪条避坑与提速铁律必须牢记？",
        options: [
          { key: "A", text: "「黑+白」不一定等于「白+黑」；且先对比选项找差异格，只算 1–2 个差异格即可 10 秒锁定！" },
          { key: "B", text: "默认黑+白永远等于白+黑" },
          { key: "C", text: "把 16 个格子全部算完再看选项" },
        ],
        answer: "A",
        explanation: "不对称运算（黑+白≠白+黑）是头号易错点；差异格倒推是头号提速点。",
      },
    ],
    summary: "外轮廓同+数不等→黑白运算，先查选项差异格且分清先后顺序。",
  },
  "tuxing-c2-p3": {
    title: "无剧透方法微练 · 复合样式（旋转+求异）",
    intro: "识破国考最爱考的「先旋转/翻转，再求同/求异」复合坑。",
    steps: [
      {
        prompt: "第一组图 1 与图 2 线条相似，直接求异发现图形是对的，但方向差了 90°。此时应立刻意识到？",
        options: [
          { key: "A", text: "复合规律：图 1/图 2 先旋转 90° 再求异（或先求异再整体旋转 90°），两步顺序务必用第一组验清！" },
          { key: "B", text: "题目印错了，改数面数" },
          { key: "C", text: "两步顺序完全无所谓" },
        ],
        answer: "A",
        explanation: "「先旋后求异」与「先求异后旋」结果不同，拿一条不对称特征线验证即可 100% 区分。",
      },
      {
        prompt: "九宫格样式题横看两行求异都对不上时，切忌立刻放弃样式，还应快查？",
        options: [
          { key: "A", text: "竖列求异，或图 1 + 图 3 = 图 2（乱序求异）" },
          { key: "B", text: "放弃样式改猜 C" },
          { key: "C", text: "数总交点数" },
        ],
        answer: "A",
        explanation: "竖列求异与图 1/3 运算得图 2 是省考常见变式，5 秒顺手复核防漏分。",
      },
    ],
    summary: "样式对不上角度查旋转复合，横行对不上顺手查竖列与乱序。",
  },
  "tuxing-c2-p5": {
    title: "无剧透方法微练 · 功能元素标记全维度",
    intro: "每幅图都有小黑点/小白圆/小箭头时，按「点线角面 + 相对位置」精准秒杀。",
    steps: [
      {
        prompt: "6 幅分组分类图里，每幅图都由一个大图形加 1 个小黑点组成。优先排查小黑点标记了什么？",
        options: [
          { key: "A", text: "标记位置：交点/切点、直线/曲线/最长边、锐角/直角/钝角、最大面/最小面/相交面" },
          { key: "B", text: "把小黑点和大图一起数笔画" },
          { key: "C", text: "只看小黑点离纸边多远" },
        ],
        answer: "A",
        explanation: "功能元素（点/圆/箭头/小三角）的核心使命就是「标定局部几何特征」。",
      },
      {
        prompt: "如果每幅图出现「两个相同小黑点」，除各自标记位置外，还必须高频排查？",
        options: [
          { key: "A", text: "两点连线与原图对称轴/主线的平行或垂直关系，或两点在同区域 vs 不同区域" },
          { key: "B", text: "两点之间的像素距离" },
          { key: "C", text: "两个黑点的面积比" },
        ],
        answer: "A",
        explanation: "双功能点「连线方向/与原图对称轴垂直平行/连线过不过交点」是国考压轴高频考法！",
      },
    ],
    summary: "单标记看点线角面与大小面，双标记加查两点连线与区域关系。",
  },
  "tuxing-c3-p1": {
    title: "无剧透方法微练 · 对称细化与曲直开闭",
    intro: "练就画对称轴后 5 秒看穿全部细化考法的本能。",
    steps: [
      {
        prompt: "5 幅图全都是轴对称图形，且每幅图都「只有 1 条对称轴」。下一步最高频的两个细化方向是？",
        options: [
          { key: "A", text: "① 对称轴方向旋转（如每次顺时针 45°）；② 对称轴与原图关系（过点/过线/过几个面）" },
          { key: "B", text: "对称轴长度" },
          { key: "C", text: "直接放弃对称改数元素" },
        ],
        answer: "A",
        explanation: "单条对称轴考「方向 + 与原图线/点/面关系」；多条对称轴优先考「轴数量（1,2,3…）」。",
      },
      {
        prompt: "若图形外框是完美的正方形，但内部画了一条斜线或涂黑了一格，此时判断整体对称性必须？",
        options: [
          { key: "A", text: "以整体（外框 + 内部填充）为准！外框对称绝不等于整体对称" },
          { key: "B", text: "只看外框即可，忽略内部线条" },
          { key: "C", text: "直接判为中心对称" },
        ],
        answer: "A",
        explanation: "「外框对称 ≠ 整体对称」是高频翻车坑，画轴务必检验左右两侧内部细节是否镜像重合。",
      },
    ],
    summary: "属性先画轴：单轴看方向与过点线面，多轴看数量，谨防内部破对称。",
  },
  "tuxing-c4-p1": {
    title: "无剧透方法微练 · 数量规律特征图秒定位",
    intro: "看到典型特征图直接跳到对应数量维度，不从头到尾盲数。",
    steps: [
      {
        prompt: "题干出现「日字变形、田字变形、五角星、圆与圆相交、多条出头端点」组合，第一顺位秒查？",
        options: [
          { key: "A", text: "一笔画 / 多笔画（数奇点数，奇点 0 或 2 为一笔画，笔画数 = 奇点数 ÷ 2）" },
          { key: "B", text: "直角数" },
          { key: "C", text: "元素种类" },
        ],
        answer: "A",
        explanation: "日/田/星/圆相交/多端点是公考笔画数的铁板特征图，看见直接数奇点（注意：端点也是奇点！）。",
      },
      {
        prompt: "题干所有图都包含一个明显的圆（外框圆或内切圆）且与多条折线相交，除笔画外最先细查哪两项？",
        options: [
          { key: "A", text: "框上交点 / 框内交点 / 曲直交点 / 切点，以及圆内面数" },
          { key: "B", text: "只数全部直线条数" },
          { key: "C", text: "看开闭性" },
        ],
        answer: "A",
        explanation: "有圆外框时，「框内/框上点线面」和「曲直交点/切点」是近五年国省考最热高频考点。",
      },
    ],
    summary: "特征图直达维度：窟窿→面，日田星端点→笔画，圆框→框点/曲直点。",
  },
  "tuxing-c4-p2": {
    title: "无剧透方法微练 · 面的计数红线与运算",
    intro: "守住「黑色不算面」铁律，掌握面数平局后的切入方向。",
    steps: [
      {
        prompt: "一幅图画了一个实心黑色三角形紧挨着两个白色封闭圆环，这幅图一共有几个「面」？",
        options: [
          { key: "A", text: "2 个（只数白色封闭空白区域，实心黑色区域不算面！）" },
          { key: "B", text: "3 个" },
          { key: "C", text: "1 个" },
        ],
        answer: "A",
        explanation: "定义铁律：面 = 白色封闭空间；黑色色块算部分数或元素，绝不算面。",
      },
      {
        prompt: "数出题干 5 幅图面数全都是 4，选项里却有 3 个选项面数都是 4，下一步应当？",
        options: [
          { key: "A", text: "立刻启动面的细化：看最大/最小面的形状（是否与外框相似/对称），或三角形/四边形面的个数，或相同面个数" },
          { key: "B", text: "说明本题不考面，必须重数所有交点" },
          { key: "C", text: "从 3 个选项里瞎蒙" },
        ],
        answer: "A",
        explanation: "「所有图面数恒定（如全是 4/5）」正是命题人刻意逼你进入「面的细化」的强烈信号！",
      },
    ],
    summary: "白窟窿才算面；面数选不唯一立转「最大面形状 / 相同面 / 三角形面」。",
  },
  "tuxing-c4-p3": {
    title: "无剧透方法微练 · 面的细化两大王牌",
    intro: "精准区分「相同面」与「最大面属性/外框相似」。",
    steps: [
      {
        prompt: "判断两幅白色封闭区域是否属于「相同面」时，一个大正方形和一个小正方形算不算相同面？",
        options: [
          { key: "A", text: "不算！相同面要求「形状且大小完全一致」（而元素种类里大小不同常算同一种元素，务必区分！）" },
          { key: "B", text: "算相同面" },
          { key: "C", text: "面积比 2:1 就算" },
        ],
        answer: "A",
        explanation: "核心易混对比：相同面看「全等（形同且大同）」，最大面看「形状/对称/与外框相似」。",
      },
      {
        prompt: "题干每幅图内部都被切出明显一大块中心面和周围几个小面，最优先查？",
        options: [
          { key: "A", text: "最大面的形状（如全为三角形/与外框形状一致）或最大面的对称性" },
          { key: "B", text: "所有小面的周长之和" },
          { key: "C", text: "端点数量" },
        ],
        answer: "A",
        explanation: "存在明显「鹤立鸡群」的最大面或最小面时，90% 考最大/最小面形状、对称或边数。",
      },
    ],
    summary: "相同面要求全等，最大面重点查形状、边数、对称性与外框相似。",
  },
  "tuxing-c4-p6": {
    title: "无剧透方法微练 · 线数量与平行线特征",
    intro: "快速识别横竖线、平行线组数与曲直线之差。",
    steps: [
      {
        prompt: "题干多幅图出现「梯形、平行四边形、Z 字形、工字形、明显斜向成对线条」，优先排查？",
        options: [
          { key: "A", text: "平行线组数（如每图恰有 1 组或 2 组平行线）" },
          { key: "B", text: "封闭面面积" },
          { key: "C", text: "曲线条数" },
        ],
        answer: "A",
        explanation: "梯形、Z 字、H/工字、成对等距斜线是平行线的招牌特征图。",
      },
      {
        prompt: "遇到由明显横线和竖线组成的规整格网/文字（如「王、丰、井」），除了数总直线外常考？",
        options: [
          { key: "A", text: "横线数与竖线数分别成规律，或「横线数 − 竖线数 = 常数」" },
          { key: "B", text: "曲线数" },
          { key: "C", text: "切点数" },
        ],
        answer: "A",
        explanation: "横竖分明图形极常考「横竖分开数」或「横竖做差/相等」。",
      },
    ],
    summary: "线特征看拐点分条，见梯形/Z 查平行线，见横竖分明查横竖运算。",
  },
  "tuxing-c4-p7": {
    title: "无剧透方法微练 · 元素种类、部分数与换算",
    intro: "分清独立小图（个数/种类/换算）与连体粗图（部分数）。",
    steps: [
      {
        prompt: "题干出现大量「粗线条生活化图标、汉字、抱团黑白块」，最先数什么？",
        options: [
          { key: "A", text: "部分数（连在一起算 1 部分，断开算多部分；黑白块分别查黑部分数与白部分数）" },
          { key: "B", text: "元素换算" },
          { key: "C", text: "切点数" },
        ],
        answer: "A",
        explanation: "生活化粗图/汉字/抱团黑块是部分数的头号高频载体。",
      },
      {
        prompt: "每幅图都只有「圆」和「星」两种独立小元素，总数和各自数量都没规律，立刻启用万能换算公式？",
        options: [
          { key: "A", text: "等差换算：图 1 + 图 3 = 2 × 图 2，直接解出 1 个星 = k 个圆！" },
          { key: "B", text: "图 1 × 图 3 = 图 2" },
          { key: "C", text: "直接数对称轴" },
        ],
        answer: "A",
        explanation: "只要全题仅含 2 种元素且常规数量无规律，套「图1 + 图3 = 2×图2」5 秒解出换算比！",
      },
    ],
    summary: "散图查个数/种类，2 种元素无果套图1+图3=2×图2；连体粗图查部分数。",
  },
  "tuxing-c5-p1": {
    title: "无剧透方法微练 · 图形间关系（离/包/交）",
    intro: "每幅图明显由 2 个独立图形构成时，按「相离/包含/相交细化」秒杀。",
    steps: [
      {
        prompt: "6 幅分组分类图，每幅图都是两个封闭多边形拼在一起（有公共边），此时「相交于边」最高频的二级细化是？",
        options: [
          { key: "A", text: "公共边长短（最长边 vs 最短边）、公共边数量（1 条 vs 2 条）、完全重合 vs 部分错位重合" },
          { key: "B", text: "两个多边形的面积和" },
          { key: "C", text: "两个图形离边框距离" },
        ],
        answer: "A",
        explanation: "相交于边三级细化（数量 / 曲直 / 长短 / 错位重合）是国省考超高频压轴点。",
      },
      {
        prompt: "若两个封闭图形「相交于面」（重叠出一块公共区域），最先盯住哪两个特征？",
        options: [
          { key: "A", text: "相交面的形状（如全为三角形/四边形，或与其中一个原图相似）及相交面的对称性" },
          { key: "B", text: "把两图拆开数端点" },
          { key: "C", text: "看开闭性" },
        ],
        answer: "A",
        explanation: "相交于面盯住「重叠小面的形状与边数」，一眼就能切出 3+3 分组。",
      },
    ],
    summary: "两图组合先定离/包/交：交点看切/交，交边看长短数量，交面看重叠形状。",
  },
  "tuxing-c5-p2": {
    title: "无剧透方法微练 · 共同图案与外框互动",
    intro: "识别每幅图反复出现的共同子图及其与外框的几何关系。",
    steps: [
      {
        prompt: "5 幅复杂图形看似凌乱，但仔细一看每幅图里面都藏着一个「正方形」。下一步最关键的动作是？",
        options: [
          { key: "A", text: "把共同图案「正方形」单独抽出来，看它与其余部分的相对位置（在外/在内/相切/共边）" },
          { key: "B", text: "把正方形忽略不看" },
          { key: "C", text: "只数总线条数" },
        ],
        answer: "A",
        explanation: "发现「共同图案」就找到了命题人的手脚，观察它与复杂主体的位置或数量互动即破题。",
      },
      {
        prompt: "外框多边形（3 边/4 边/5 边/6 边）包着内部图形时，国考最爱考哪类内外联动运算？",
        options: [
          { key: "A", text: "外框边数与内部面数/点数/线数相等，或两者做差/相加为常数" },
          { key: "B", text: "外框颜色与纸张对比度" },
          { key: "C", text: "外框边长厘米数" },
        ],
        answer: "A",
        explanation: "内外框联动（「外框边数 ＝ 内部面数/交点数」）出现频率极高，遇到规整多边形外框必查！",
      },
    ],
    summary: "遇共同子图看相对位置，遇多边形外框必查「外框边数 vs 内部面/点/线」。",
  },
  "tuxing-c7-p1": {
    title: "无剧透方法微练 · 3+3 全图优先级总演练",
    intro: "在真实考场混合干扰下，检验你能否严格按 3+3 判定树不迷路。",
    steps: [
      {
        prompt: "面对黑白块题，完整的高效排查顺序应当是？",
        options: [
          { key: "A", text: "数黑块数 → 相等/略减查平移(16宫先看内4格) → 不等查黑白运算(外框同) → 规整查对称 → 抱团查部分数/一笔画" },
          { key: "B", text: "直接背答案" },
          { key: "C", text: "上来就数黑块交点" },
        ],
        answer: "A",
        explanation: "黑白块五步标准流水线覆盖 95% 以上真题，每步只需 5 秒快速排除。",
      },
      {
        prompt: "面对汉字/字母/数字类图形题，最稳的 5 顺位排查链是？",
        options: [
          { key: "A", text: "面数量 → 部分数 → 属性(对称/曲直/开闭) → 笔画/横竖线 → 求同偏旁结构" },
          { key: "B", text: "按汉语拼音首字母排序" },
          { key: "C", text: "按字义褒贬分组" },
        ],
        answer: "A",
        explanation: "文字字母题绝不按字义或读音想（除非极罕见），严格走图形几何五顺位秒杀。",
      },
    ],
    summary: "牢记 3+3 总树 + 黑白块/汉字两套专用速通流水线。",
  },
  "tuxing-c7-p2": {
    title: "无剧透方法微练 · 空间重构与高频易错清零",
    intro: "考前清扫空间折叠与平面数量中最容易踩的 2 个高发坑。",
    steps: [
      {
        prompt: "六面体折纸盒题，最快最稳的排除顺序是？",
        options: [
          { key: "A", text: "① 相对面同时出现直接排除 → ② 找唯一方向面画箭头定上下左右 → ③ 2 近公共边 / 3 近公共点" },
          { key: "B", text: "在脑子里把展开图硬折成三维立方体旋转 5 圈" },
          { key: "C", text: "只看颜色深浅" },
        ],
        answer: "A",
        explanation: "相对面排除往往一步砍掉 1–2 个选项，再补箭头法与公共边/点，准确率接近 100%。",
      },
      {
        prompt: "平面拼合题（给 4 块碎多边形拼出一个完整大图形），绝大多数省考/国考必须严守哪条操作红线？",
        options: [
          { key: "A", text: "只能上下左右平移，严禁旋转、严禁翻转（善用最长边/特殊斜率平行等长边消去）" },
          { key: "B", text: "可以任意翻转和缩放" },
          { key: "C", text: "允许碎块互相重叠" },
        ],
        answer: "A",
        explanation: "平行等长边直接对接消去是平面拼合核心神技，且多数考试严禁旋转翻转。",
      },
    ],
    summary: "空间守「相对面→箭头→公共边点」，平面拼合守「只平移+平行等长消边」。",
  },
};

export const TUXING_M3_VISUAL_LABS: Readonly<
  Record<string, TeachInteractiveDrillBlockIR>
> = {
  "tuxing-c4-p4": makeVisualLab(
    "tuxing-c4-p4",
    "tx-stroke-grid-lab",
    "交互教具 · 一笔画奇点标点器与 16 宫格内外圈平移演示",
  ),
};

// ── 为 tuxing 原先 8 节 0 题课节补入诚实标注的方法判定微测题（零题节 8 → 0） ──
interface TxHandoutSpec {
  id: string;
  lessonId: string;
  methodHintTitle: string;
  recognitionCategoryKey: string;
  keypoints: string[];
  stem: string;
  hintTerms: string[];
  options: Array<{ key: "A" | "B" | "C" | "D"; text: string; note: string }>;
  answer: "A" | "B" | "C" | "D";
  analysis: string[];
}

const TX_ZERO_LESSON_SPECS: TxHandoutSpec[] = [
  // tuxing-c1-p0
  {
    id: "tuxing-c1-p0-d01",
    lessonId: "tuxing-c1-p0",
    methodHintTitle: "3+3 判定树入口 · 有一样图案 vs 无一样图案分流",
    recognitionCategoryKey: "tx-pos",
    keypoints: ["判断推理 > 图形推理 > 位置规律"],
    stem: "【方法判定微测】按导学课的「3+3 判定树」，当你拿到一道平面图形推理题，发现每幅图的组成图案完全一样、只是摆放位置不同时，第一刀应切入哪条主干及大类？",
    hintTerms: ["3+3 判定树", "组成图案完全一样", "第一刀"],
    options: [
      { key: "A", text: "「有一样图案」主干 → 优先排查位置规律", note: "图案组成完全相同，属于「有一样图案」主干第一顺位——位置规律！" },
      { key: "B", text: "「有一样图案」主干 → 优先排查功能标记", note: "功能标记属于「小标记一样」且排在位置、样式之后。" },
      { key: "C", text: "「无一样图案」主干 → 优先排查属性规律", note: "每幅图图案完全一样，不应走「无一样图案」主干。" },
      { key: "D", text: "「无一样图案」主干 → 优先排查数量规律", note: "数量规律属于「无一样图案」主干，放在属性之后。" },
    ],
    answer: "A",
    analysis: [
      "3+3 判定树第一刀只看一件事：有没有一样图案。有一样图案走「位置 → 样式 → 功能标记」，完全一样首选位置规律。",
    ],
  },
  {
    id: "tuxing-c1-p0-d02",
    lessonId: "tuxing-c1-p0",
    methodHintTitle: "3+3 判定树入口 · 无一样图案排查顺序与考场止损",
    recognitionCategoryKey: "tx-attr",
    keypoints: ["判断推理 > 图形推理 > 属性规律"],
    stem: "【方法判定微测】在一套 10 道图形推理真题中，某题 6 幅图外观凌乱、彼此没有任何相同图案，且整体造型比较规整美观。按「3+3 判定树」顺序，最先排查哪一分支？若超过 75 秒仍无思路该怎么办？",
    hintTerms: ["没有任何相同图案", "规整美观", "3+3 判定树", "超过 75 秒"],
    options: [
      { key: "A", text: "先查位置规律；超 75 秒继续死磕到做出来为止", note: "无相同图案不走位置规律，且考场死磕偏题会拖垮整卷节奏。" },
      { key: "B", text: "先查「无一样图案」主干的「属性规律」；超 75 秒果断标记跳过止损", note: "无相同图案 + 规整美观 → 优先属性规律，且超 75 秒果断止损保大局！" },
      { key: "C", text: "先查「有一样图案」主干的「样式规律」；超 75 秒随机重头再试", note: "彼此无相同图案不属于样式规律，且无框架重头瞎试最耗时间。" },
      { key: "D", text: "直接跳到「图形关系」；把所有题都留在最后一起猜", note: "「无一样图案」排查顺序是属性 → 数量 → 图形关系，不能直接跳过属性。" },
    ],
    answer: "B",
    analysis: [
      "「无一样图案」主干严格按「属性 → 数量 → 图形关系」排查；常规题 35–45 秒稳拿，超 75 秒无思路立刻标记跳过止损。",
    ],
  },
  // tuxing-c1-p1
  {
    id: "tuxing-c1-p1-d01",
    lessonId: "tuxing-c1-p1",
    methodHintTitle: "五类出题形式 · 九宫格与分组分类观察规则",
    recognitionCategoryKey: "tx-pos",
    keypoints: ["判断推理 > 图形推理 > 位置规律"],
    stem: "【方法判定微测】关于图形推理五类常见出题形式的观察方向，下列说法完全符合命题规律的是：",
    hintTerms: ["五类常见出题形式", "观察方向", "命题规律"],
    options: [
      { key: "A", text: "九宫格应优先从对角线或米字型找规律，找不到再横看", note: "顺序搞反：九宫格 80% 优先横看，横看无果再竖看，极少数才看米字/S型。" },
      { key: "B", text: "分组分类题（①–⑥）可以按面数 1, 2, 3, 4, 5, 6 递增来分组", note: "分组分类严禁连续递增规律，必须稳定切出 3+3 两类互斥特征。" },
      { key: "C", text: "一组图出现偶数幅图（如 6 幅含问号）时，若顺看无规律须警惕奇偶隔项规律", note: "完全正确！偶数列图常考 1,3,5 一组与 2,4,6 一组的隔项规律。" },
      { key: "D", text: "两组图（3+3）中第一组和第二组必须使用完全无关的两种规律", note: "两组图核心逻辑是「第一组找规律，第二组验证并迁移应用」。" },
    ],
    answer: "C",
    analysis: [
      "牢记五类外框看图法：一组顺看防隔项、两组迁移验证、九宫先横后竖、分组 3+3 互斥、空间独立拆解。",
    ],
  },
  {
    id: "tuxing-c1-p1-d02",
    lessonId: "tuxing-c1-p1",
    methodHintTitle: "五类出题形式 · 分组分类高效切入点",
    recognitionCategoryKey: "tx-attr",
    keypoints: ["判断推理 > 图形推理 > 属性规律"],
    stem: "【方法判定微测】做六图分组分类题（①–⑥）时，面对 6 幅繁简不一的图形，最高效且最不易走偏的切入步骤是：",
    hintTerms: ["六图分组分类", "繁简不一", "切入步骤"],
    options: [
      { key: "A", text: "从线条最复杂、元素最多的一幅图开始数点线角面", note: "最复杂图干扰信息多，容易把人带偏且耗时长。" },
      { key: "B", text: "先挑出最简单或特征最典型（如日/田/单圆/等腰）的 1–2 幅图定大方向，再拿其余图验证 3+3 分组", note: "完全正确！「抓最简单/最典型图定特征」是分组分类提速王牌。" },
      { key: "C", text: "先看四个选项的组合数字猜哪两个数字绑在一起", note: "可辅助校验但绝不能替代看图定特征。" },
      { key: "D", text: "把 6 幅图按顺时针方向平移叠加", note: "分组分类各图独立，不涉及连续平移叠加。" },
    ],
    answer: "B",
    analysis: [
      "「以简破繁」：最简单的 1–2 幅图能承载的规律极少（例如一个圆加一条直线，一眼定曲直/切点/对称/笔画），瞬间锁定全题考点。",
    ],
  },
  // tuxing-c1-p2
  {
    id: "tuxing-c1-p2-d01",
    lessonId: "tuxing-c1-p2",
    methodHintTitle: "位置定位 · 元素个数重合判据",
    recognitionCategoryKey: "tx-pos",
    keypoints: ["判断推理 > 图形推理 > 位置规律 > 平移"],
    stem: "【方法判定微测】以下四组 5 幅黑白点图形的黑点数量序列中，哪一组最可能因为「元素重合」而依然考查位置平移规律？",
    hintTerms: ["元素重合", "位置平移规律", "数量序列"],
    options: [
      { key: "A", text: "3, 3, 2, 3, ?", note: "重合只会让可见数量暂时减少（3→2），不会凭空增加，3,3,2,3 极可能是两黑点在第 3 图重合！" },
      { key: "B", text: "3, 3, 4, 3, ?", note: "位置平移不会凭空多出第 4 个黑点，数量增加直接排除简单平移。" },
      { key: "C", text: "2, 5, 8, 3, ?", note: "数量大幅波动且骤增，排除位置平移，应转向黑白运算或部分数。" },
      { key: "D", text: "1, 4, 9, 16, ?", note: "明显数量递增（平方数），非位置平移。" },
    ],
    answer: "A",
    analysis: [
      "位置定位核心防坑：重合会减少可见个数（3,3,2 优先保留位置假设），但绝不会无中生有增加个数（3,3,4 直接排除平移）。",
    ],
  },
  {
    id: "tuxing-c1-p2-d02",
    lessonId: "tuxing-c1-p2",
    methodHintTitle: "位置定位 · 多相同元素就近拆分追踪",
    recognitionCategoryKey: "tx-pos",
    keypoints: ["判断推理 > 图形推理 > 位置规律 > 平移"],
    stem: "【方法判定微测】当一幅图内有 3 个完全相同的黑点同时在网格内平移、难以分辨谁对应谁时，最稳妥的追踪策略是：",
    hintTerms: ["3 个完全相同的黑点", "同时", "追踪策略"],
    options: [
      { key: "A", text: "随机假设它们每次跳跃 5–6 格进行长距离配对", note: "违背就近原则，长距离步数组合极易拼出伪规律。" },
      { key: "B", text: "遵循「就近原则」优先试步数最小的 1–2 格移动，并对各黑点标号（1、2、3）逐一核验相邻图轨迹", note: "完全正确！就近原则 + 标号拆分是破解相同多元素平移的核心法宝。" },
      { key: "C", text: "直接放弃平移，全部按黑白运算求解", note: "黑点个数完全相同时首选平移而非黑白运算。" },
      { key: "D", text: "只看黑点构成的三角形面积是否相等", note: "仅在常规平移完全无果时才考虑极偏门的几何面积。" },
    ],
    answer: "B",
    analysis: [
      "多相同元素移动牢记「标号拆分 + 就近优先」，步数以 1、2 格恒定或 1,2,3 递增为主。",
    ],
  },
  // tuxing-c2-p1
  {
    id: "tuxing-c2-p1-d01",
    lessonId: "tuxing-c2-p1",
    methodHintTitle: "样式起点 · 相减与求异的本质区别",
    recognitionCategoryKey: "tx-style",
    keypoints: ["判断推理 > 图形推理 > 样式规律 > 加减同异"],
    stem: "【方法判定微测】在样式规律「加减同异」中，区分「图 1 − 图 2（相减）」与「图 1 与图 2 求异」的最关键特征是：",
    hintTerms: ["加减同异", "相减", "求异", "最关键特征"],
    options: [
      { key: "A", text: "相减只保留图 1 删去图 2 后的剩余部分（不含图 2 独有线条）；求异则是删去两图相同部分后，把两图各自独有部分重新组合在一起", note: "一针见血！是否保留图 2 独有线条并重组，是相减与求异的分水岭。" },
      { key: "B", text: "相减只能用于黑白色块，求异只能用于曲线", note: "两者均可用于线条类相似图形。" },
      { key: "C", text: "相减的结果线条一定比求异更多", note: "恰恰相反，求异保留两图各自独有部分，通常比单向相减线条更丰富。" },
      { key: "D", text: "相减和求异在图形推理中完全等价", note: "二者结果完全不同，不可混为一谈。" },
    ],
    answer: "A",
    analysis: [
      "相减（图1 − 图2）：图 2 独有部分不出现在图 3；求异（图1 ⊕ 图2）：去掉重合部分，保留图 1 独有 + 图 2 独有。",
    ],
  },
  {
    id: "tuxing-c2-p1-d02",
    lessonId: "tuxing-c2-p1",
    methodHintTitle: "样式起点 · 黑白运算核心防坑",
    recognitionCategoryKey: "tx-style",
    keypoints: ["判断推理 > 图形推理 > 样式规律 > 黑白运算"],
    stem: "【方法判定微测】某九宫格黑白运算题，第一行推出「黑 + 白 = 白」，第二行出现「白 + 黑」格子。关于「白 + 黑」的结果，正确的做法是：",
    hintTerms: ["黑白运算", "黑 + 白 = 白", "白 + 黑"],
    options: [
      { key: "A", text: "直接套用加法交换律认定「白 + 黑 = 白」", note: "头号高频错因！黑白运算不保证满足交换律，黑+白未必等于白+黑。" },
      { key: "B", text: "必须回到第一行/第二行专门找到「白 + 黑」的对应实测格来推导，严禁默认等于「黑 + 白」", note: "完全正确！严格区分顺序（图1颜色 + 图2颜色），同时优先算选项差异格提速。" },
      { key: "C", text: "直接认定「白 + 黑 = 黑」", note: "同样不能想当然，必须从已知行实测推得。" },
      { key: "D", text: "说明本题不是黑白运算，应改数对称轴", note: "顺序不对称恰恰是黑白运算高频正常考法。" },
    ],
    answer: "B",
    analysis: [
      "黑白运算两条铁律：① 严格区分「黑+白」与「白+黑」顺序；② 对照四个选项差异最大的 1–2 个格子优先算，10 秒锁答案。",
    ],
  },
  // tuxing-c3-p1
  {
    id: "tuxing-c3-p1-d01",
    lessonId: "tuxing-c3-p1",
    methodHintTitle: "属性规律 · 中心对称招牌特征识别",
    recognitionCategoryKey: "tx-attr",
    keypoints: ["判断推理 > 图形推理 > 属性规律 > 对称性"],
    stem: "【方法判定微测】下列哪组典型视觉特征是快速识别「中心对称图形（旋转 180° 与原图完全重合）」的头号招牌信号？",
    hintTerms: ["中心对称图形", "旋转 180°", "招牌信号"],
    options: [
      { key: "A", text: "等腰三角形、箭头、五角星", note: "这些是典型的纯「轴对称」特征（旋转 180° 后上下颠倒不重合）。" },
      { key: "B", text: "平行四边形、字母 N / Z / S、太极风车状或两个相同图形一正一反放置", note: "完全正确！看见平行四边形、N/Z/S、风车或反着放的相同元素，第一时间判中心对称。" },
      { key: "C", text: "日字变形、田字变形、多出头端点", note: "这是「一笔画/多笔画」的数量特征图。" },
      { key: "D", text: "带明显缺口的半开放生活图标", note: "这是「开闭性」的属性特征图。" },
    ],
    answer: "B",
    analysis: [
      "把试卷倒过来看（旋转 180°）一模一样即为中心对称；平行四边形、N/Z/S、风车是考场最直白的中心对称提示。",
    ],
  },
  {
    id: "tuxing-c3-p1-d02",
    lessonId: "tuxing-c3-p1",
    methodHintTitle: "属性规律 · 轴对称 + 中心对称双重判定",
    recognitionCategoryKey: "tx-attr",
    keypoints: ["判断推理 > 图形推理 > 属性规律 > 对称性"],
    stem: "【方法判定微测】快速判断一幅轴对称图形是否「既是轴对称又是中心对称」的最简充要捷径是：",
    hintTerms: ["既是轴对称又是中心对称", "充要捷径"],
    options: [
      { key: "A", text: "只要对称轴数量大于 1 条就一定是中心对称", note: "反例：等边三角形有 3 条对称轴，但不是中心对称（奇条轴不一定中心对称）。" },
      { key: "B", text: "存在两条相互垂直的对称轴（例如长方形、菱形、正方形、圆、十字架）", note: "完全正确！存在相互垂直的两条对称轴 ⇒ 必为中心对称，3 秒一眼锁定！" },
      { key: "C", text: "图形必须是纯曲线构成", note: "长方形、菱形全由直线构成同样兼具两种对称。" },
      { key: "D", text: "图形封闭面数量必须为偶数", note: "与面数奇偶无必然关系（如正方形只有 1 个面但兼具双对称）。" },
    ],
    answer: "B",
    analysis: [
      "考场秒杀口诀：「双垂直轴必中心对称」（如矩形、菱形、工/田字、圆）；奇数条对称轴（3/5 条如等边三角形、正五角星）只有轴对称、没有中心对称！",
    ],
  },
  // tuxing-c4-p1
  {
    id: "tuxing-c4-p1-d01",
    lessonId: "tuxing-c4-p1",
    methodHintTitle: "数量规律入口 · 奇点计数核心防坑",
    recognitionCategoryKey: "tx-count-face-stroke",
    keypoints: ["判断推理 > 图形推理 > 数量规律 > 笔画数"],
    stem: "【方法判定微测】用奇点数判断连通图形的最小笔画数（笔画数 = 奇点数 ÷ 2，0 奇点也为 1 笔）时，最容易被漏数的一类奇点是：",
    hintTerms: ["奇点数", "最小笔画数", "最容易被漏数"],
    options: [
      { key: "A", text: "4 条线汇聚的十字交叉点", note: "引出 4 条线是偶数，不是奇点。" },
      { key: "B", text: "所有线条的自由端点（只引出 1 条线，1 是奇数，每一个端点都是奇点！）", note: "精准命中！端点引出 1 条线必为奇点，漏数端点是笔画题头号失分原因。" },
      { key: "C", text: "圆的外框切点", note: "圆与直线相切点通常引出 4 条射线（切线两侧 2 条 + 圆弧两侧 2 条），是偶点。" },
      { key: "D", text: "闭合圆环上的任意平滑点", note: "圆环上平滑点引出 2 条线，是偶点。" },
    ],
    answer: "B",
    analysis: [
      "奇点定义：从该点引出的线条数为奇数（1、3、5…）。端点引出 1 条线属于奇点（注意：数「交点」时端点不算点，但数「奇点」时端点必算奇点！）。",
    ],
  },
  {
    id: "tuxing-c4-p1-d02",
    lessonId: "tuxing-c4-p1",
    methodHintTitle: "数量规律入口 · 十字架/田字的直角 vs 笔画分流",
    recognitionCategoryKey: "tx-count-dot-line-elem",
    keypoints: ["判断推理 > 图形推理 > 数量规律 > 角"],
    stem: "【方法判定微测】题干出现「矩形、直角三角形、少量十字架/垂直折线」时，如何在「数直角」和「数笔画」之间快速分流？",
    hintTerms: ["矩形", "十字架", "数直角", "数笔画"],
    options: [
      { key: "A", text: "图形线条极简、垂直拐角少且清晰（如 1–6 个直角）→ 优先数直角；十字架/田字变体线条多、端点繁杂 → 优先数笔画", note: "完全正确！「少→数直角，多→数笔画」是刘义恒图推体系经典口诀。" },
      { key: "B", text: "凡是出现直角一律只数总角数（锐+直+钝）", note: "近五年国省考考角几乎 90% 聚焦直角数而非无差别总角数。" },
      { key: "C", text: "先数曲线条数", note: "全直线矩形/直角三角形不含曲线。" },
      { key: "D", text: "无法分流，只能随机猜", note: "按线条繁简与垂直特征可 3 秒精准分流。" },
    ],
    answer: "A",
    analysis: [
      "直角特征图：改造矩形、垂直折线、电话卡/相框状折角；若图形出现大量田/日变形与多出头端点则优先查笔画。",
    ],
  },
  // tuxing-c7-p1
  {
    id: "tuxing-c7-p1-d01",
    lessonId: "tuxing-c7-p1",
    methodHintTitle: "全图判定树总检 · 交点/端点与笔画/外框易混辨析",
    recognitionCategoryKey: "tx-count-face-stroke",
    keypoints: ["判断推理 > 图形推理 > 数量规律"],
    stem: "【方法判定微测】在图形推理「数量规律」实战计数中，下列四条规则表述完全无误的是：",
    hintTerms: ["数量规律", "实战计数", "完全无误"],
    options: [
      { key: "A", text: "给一幅连通图外围套上一个闭合圆框（无新交点或每处两线相交），一定会改变它的笔画数", note: "错误！闭合外框本身每点引出 2 线，加外框（不引入奇点）不改变内部奇点数，数笔画时可直接「去外框看」！" },
      { key: "B", text: "数「交点」时，线条的自由端点不算交点；数「奇点」判笔画时，自由端点必须算作奇点", note: "完全正确！这是数量规律中最核心的双口径区分，绝不可混淆。" },
      { key: "C", text: "黑色实心封闭区域同样计入「面」的数量", note: "错误！面专指白色封闭空白区域。" },
      { key: "D", text: "遇到 2 种独立小元素且常规数量无规律时，优先套用「图1 + 图2 = 图3」验证等差换算", note: "错误！等差换算标准式是「图1 + 图3 = 2 × 图2」。" },
    ],
    answer: "B",
    analysis: [
      "逐项排雷：A 去外框不影响笔画；C 黑色不算面；D 等差换算是 图1+图3=2×图2；唯 B 100% 精准。",
    ],
  },
  {
    id: "tuxing-c7-p1-d02",
    lessonId: "tuxing-c7-p1",
    methodHintTitle: "全图判定树总检 · 黑白块五步速通实战",
    recognitionCategoryKey: "tx-rel-mark",
    keypoints: ["判断推理 > 图形推理 > 数量规律 > 素"],
    stem: "【方法判定微测】一组 5×5 黑白块真题中，黑块数量依次为「11, 13, 12, 14, 10」，且每幅图的黑块明显聚成 1–3 个成片抱团的大块（不规整、不对称）。按黑白块速通顺序，最应立刻验证的规律是：",
    hintTerms: ["5×5 黑白块", "数量依次为", "抱团", "不对称"],
    options: [
      { key: "A", text: "16/25 宫格平移", note: "黑块数 11→13→12→14 骤增骤减，直接排除平移。" },
      { key: "B", text: "黑白运算", note: "一组图（非两组/九宫格）一般不考黑白运算。" },
      { key: "C", text: "黑块/白块的部分数（边相连算 1 部分），或细长连片时查黑块能否一笔画", note: "精准命中！数量不等 + 不对称 + 抱团分堆 = 部分数/黑块一笔画标准触发。" },
      { key: "D", text: "数黑块内部的直角数", note: "直角不是黑白块主流前四顺位考法。" },
    ],
    answer: "C",
    analysis: [
      "黑白块四顺位秒杀：① 数等/略减→平移；② 外框同+数不等（两组/九宫）→黑白运算；③ 规整美观→对称；④ 抱团分堆→黑/白部分数或一笔画。",
    ],
  },
  // tuxing-c7-p2
  {
    id: "tuxing-c7-p2-d01",
    lessonId: "tuxing-c7-p2",
    methodHintTitle: "高频易错与空间策略 · 六面体公共边与相对面",
    recognitionCategoryKey: "tx-space-fold",
    keypoints: ["判断推理 > 图形推理 > 空间重构 > 六面体"],
    stem: "【方法判定微测】在六面体平面展开图中，以下哪种位置关系必然构成「相对面」（折成立方体后在视图中绝不可能同时看到）？",
    hintTerms: ["六面体平面展开图", "相对面", "绝不可能同时看到"],
    options: [
      { key: "A", text: "成直角 L 型紧挨着的两个面", note: "直角 L 型的两条直角边折合后拼成公共边，它们是相邻面而非相对面。" },
      { key: "B", text: "同行或同列中间恰好隔一个正方形的两个面，或处于「Z 字形」最外两端的两个面", note: "完全正确！「同行/列隔一个」与「Z 字两端（中段可跨多格）」是相对面两大铁律。" },
      { key: "C", text: "有公共边的两个相邻正方形", note: "有公共边必为相邻面。" },
      { key: "D", text: "仅有一个公共顶点的两个斜对正方形", note: "仅共顶点通常是 L 型相邻面。" },
    ],
    answer: "B",
    analysis: [
      "六面体首步永远先找 3 对相对面：同行/同列隔一个、Z 字两端；只要选项把同一对相对面同时画出来，1 秒直接秒排！",
    ],
  },
  {
    id: "tuxing-c7-p2-d02",
    lessonId: "tuxing-c7-p2",
    methodHintTitle: "高频易错与空间策略 · 立体截面与三视图规则",
    recognitionCategoryKey: "tx-space-view-cut",
    keypoints: ["判断推理 > 图形推理 > 空间重构 > 截面图"],
    stem: "【方法判定微测】关于立体截面图与三视图的考场硬规则，下列说法正确的是：",
    hintTerms: ["立体截面图", "三视图", "考场硬规则"],
    options: [
      { key: "A", text: "正方体可以用一刀切出正五边形或直角三角形截面", note: "经典陷阱！正方体能切出锐角/等腰/等边三角形，但绝切不出直角三角形、钝角三角形和正五边形！" },
      { key: "B", text: "切面必须「一刀到底、刀面无限大且不能拐弯」；三视图中「被遮挡的内部线不画、曲面轮廓投影变直线」", note: "100% 精准！这两条硬规则可瞬间排除绝大多数非法截面和伪三视图选项。" },
      { key: "C", text: "圆柱体斜切可以得到等腰三角形截面", note: "圆柱斜切得到椭圆（或截断椭圆），竖切得矩形，横切得圆，绝切不出三角形（圆锥过顶点竖切才得等腰三角形）。" },
      { key: "D", text: "三视图中看不见的背面凹槽也必须用实线画出", note: "行测三视图只画可见轮廓线，遮挡部分不画线。" },
    ],
    answer: "B",
    analysis: [
      "必背截面红线：正方体可切三角形（仅锐角）、梯形、矩形、菱形、普通五边形、正六边形；圆柱无三角形；圆锥竖过顶得等腰三角形、斜切得椭圆/抛物线/双曲线。",
    ],
  },
];

const TUXING_HINT_SIGNALS: readonly string[] = [
  "问号处",
  "分组分类",
  "分为两类",
  "六面体",
  "四面体",
  "多面体",
  "展开图",
  "折成",
  "外表面",
  "截面",
  "三视图",
  "主视图",
  "俯视图",
  "左视图",
  "立体拼合",
  "平面拼合",
  "拼合",
  "3+3",
  "黑白",
  "对称",
  "奇点",
  "一笔画",
  "九宫格",
  "填入",
  "规律",
  "最合适",
  "最恰当",
  "不可能",
  "可能",
  "正确",
  "不同",
  "一致",
];

export function deriveTuxingHintTerms(
  stem: string | RawRichParagraph,
  existing?: RawQuestionHintTerms,
): RawQuestionHintTerms | undefined {
  if (existing && Object.keys(existing).length > 0) return existing;
  const plain = richTextToPlain(stem);
  if (!plain) return undefined;

  const hits: string[] = [];
  for (const sig of TUXING_HINT_SIGNALS) {
    if (plain.includes(sig) && !hits.some((h) => h.includes(sig))) {
      hits.push(sig);
      if (hits.length >= 3) break;
    }
  }
  if (hits.length === 0) {
    const fallback = ["图形", "选项", "以下", "下列", "所示", "图中"].find((w) =>
      plain.includes(w),
    );
    if (fallback) hits.push(fallback);
  }
  return hits.length > 0 ? { stem: hits } : undefined;
}

export function injectTuxingM3TeachBlocks(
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

  const lab = TUXING_M3_VISUAL_LABS[lessonId];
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

export function appendTuxingExtraQuestions(
  lessonId: string,
  existing: readonly PracticeQuestionIR[],
): PracticeQuestionIR[] {
  const extras = TX_ZERO_LESSON_SPECS.filter((s) => s.lessonId === lessonId);
  if (extras.length === 0) return [...existing];
  const seen = new Set(existing.map((q) => q.id));
  const merged = [...existing];
  for (const s of extras) {
    if (seen.has(s.id)) continue;
    merged.push({
      id: s.id,
      courseKey: "tuxing",
      lessonId: s.lessonId,
      kind: "choice",
      methodHintTitle: s.methodHintTitle,
      sourceLabel: "教研方法判定微测",
      sourceTier: "handout-drill",
      isRealQuestion: false,
      isFiveOption: false,
      sourcePageNumbers: [],
      keypoints: s.keypoints,
      stem: s.stem,
      options: s.options.map((o) => ({
        key: o.key,
        text: o.text,
        note: o.note,
        noteTone: o.key === s.answer ? "positive" : "negative",
      })),
      answer: s.answer,
      analysis: s.analysis.map((p) => [{ text: p }]),
      hintTerms: { stem: s.hintTerms },
      recognitionCategoryKey: s.recognitionCategoryKey,
    });
  }
  return merged;
}
