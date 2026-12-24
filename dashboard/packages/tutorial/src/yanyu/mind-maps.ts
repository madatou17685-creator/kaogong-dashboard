import type { RawMindMapFlowStep, RawMindMapNode } from "../raw-types.ts";
import type { TeachDiagramBlockIR } from "../ir/types.ts";

interface YanyuFlowSpec {
  label: string;
  detail: string;
}

interface YanyuMindMapSpec {
  title: string;
  rootTitle: string;
  rootSubtitle: string;
  branches: RawMindMapNode[];
  footerFlow?: YanyuFlowSpec[];
}

function withCompactHierarchy(nodes: readonly RawMindMapNode[]): RawMindMapNode[] {
  return nodes.map((branch) => {
    if (!branch.children || branch.children.length < 2) return branch;
    const hasExplicit = branch.children.some((c) => c.compactHidden !== undefined);
    if (hasExplicit) return branch;
    return {
      ...branch,
      children: branch.children.map((child, idx) =>
        idx >= 1 ? { ...child, compactHidden: true } : child,
      ),
    };
  });
}

function makeMindMap(lessonId: string, spec: YanyuMindMapSpec): TeachDiagramBlockIR {
  const footerFlow = spec.footerFlow
    ? {
        title: "考场三步流程",
        steps: spec.footerFlow.map(
          (step): RawMindMapFlowStep => ({
            title: `${step.label}：${step.detail}`,
          }),
        ),
      }
    : undefined;
  return {
    id: `${lessonId}-ir-mindmap`,
    type: "diagram",
    diagramKind: "mind-map",
    title: spec.title,
    rootTitle: spec.rootTitle,
    rootSubtitle: [{ text: spec.rootSubtitle }],
    rootTone: "accent",
    branches: withCompactHierarchy(spec.branches),
    ...(footerFlow ? { footerFlow } : {}),
    modeToggle: { defaultMode: "full" },
  };
}

const SPECS: Record<string, YanyuMindMapSpec> = {
  "yanyu-c1-p1": {
    title: "本节思维导图 · 言语全景与中心理解 3 步走",
    rootTitle: "中心理解 3 步走",
    rootSubtitle: "先读懂句间关系，再同义替换与分层排错",
    branches: [
      {
        title: "三大题型配速",
        tone: "accent",
        children: [
          { title: "片段阅读（中心/标题/细节）：每题 50–60 秒" },
          { title: "语句表达（填空/接语/排序）：每题 45–55 秒" },
          { title: "逻辑填空（实词/成语/混搭）：每题 35–45 秒" },
        ],
      },
      {
        title: "步骤 1：找重点句",
        tone: "mark",
        children: [
          { title: "通读全段抓句间关系，不跳读瞎扫关联词" },
          { title: "区分「观点/结论/对策」与「背景/例子/解释」" },
        ],
      },
      {
        title: "步骤 2–3：替换与排错",
        tone: "positive",
        children: [
          { title: "同义替换：意思一致即可，不强求原词照搬" },
          { title: "先排「一定不能选」，再排「基本不能选」，最后对比择优" },
        ],
      },
    ],
    footerFlow: [
      { label: "通读抓结构", detail: "定位中心句与主题词" },
      { label: "同义替换", detail: "提炼主旨核心意思" },
      { label: "三层排错", detail: "一定不选 → 基本不选 → 择优" },
    ],
  },
  "yanyu-c1-p2": {
    title: "本节思维导图 · 找重点三件套",
    rootTitle: "定位重点句三件套",
    rootSubtitle: "关联词 + 行文脉络 + 主题词三重互证",
    branches: [
      {
        title: "关联词信号",
        tone: "accent",
        children: [
          { title: "转折（但是/然而/其实）→ 重点在转折后" },
          { title: "因果（因此/可见/总之）→ 重点在结论句" },
          { title: "对策（应该/必须/唯有）→ 重点在对策句" },
        ],
      },
      {
        title: "行文脉络",
        tone: "mark",
        children: [
          { title: "总分 / 分总 / 总分总：锁定首尾观点句" },
          { title: "并列结构：无侧重，正确项须全面概括" },
        ],
      },
      {
        title: "主题词锁定",
        tone: "positive",
        children: [
          { title: "中心句围绕的核心对象，或全段高频复现词" },
          { title: "缺主题词或偷换主题词的选项优先排除" },
        ],
      },
    ],
    footerFlow: [
      { label: "判脉络", detail: "总分/分总/并列" },
      { label: "核关联", detail: "转折/因果/对策落脚点" },
      { label: "卡主题词", detail: "防无中生有与偏离主体" },
    ],
  },
  "yanyu-c1-p3": {
    title: "本节思维导图 · 同义替换与三层排错",
    rootTitle: "选项排除三层漏斗",
    rootSubtitle: "先斩死刑项，再砍非重点，最后在可次选里比优",
    branches: [
      {
        title: "第一层：一定不能选",
        tone: "warning",
        children: [
          { title: "与文意相悖 / 因果倒置 / 偷换概念" },
          { title: "文段完全未提及的无中生有信息" },
          { title: "脱离文段强行脑补的无关对策" },
        ],
      },
      {
        title: "第二层：基本不能选",
        tone: "accent",
        children: [
          { title: "分述句 / 举例内容 / 原因解释" },
          { title: "转折之前或结论之前的铺垫" },
          { title: "片面表述（只覆盖并列的一半）" },
        ],
      },
      {
        title: "第三层：可次选择优",
        tone: "positive",
        children: [
          { title: "表述略笼统或主题词小幅扩缩" },
          { title: "无完美项时，在可次选里挑最贴合中心句的一项" },
        ],
      },
    ],
    footerFlow: [
      { label: "删死刑项", detail: "相悖/未提/无关对策" },
      { label: "删非重点", detail: "例子/铺垫/片面" },
      { label: "双项择优", detail: "贴合度与主题词完整度" },
    ],
  },
  "yanyu-c2-p1": {
    title: "本节思维导图 · 首句提示与标题填入",
    rootTitle: "首句作用与标题特征",
    rootSubtitle: "首句定话题方向，标题求准、全、简、亮",
    branches: [
      {
        title: "首句两大功能",
        tone: "accent",
        children: [
          { title: "总领观点型：首句即中心，后文举例/解释展开" },
          { title: "引出话题型：首句亮出核心主题词，后文转折或给对策" },
        ],
      },
      {
        title: "标题填入四标尺",
        tone: "mark",
        children: [
          { title: "紧扣中心句与核心主题词（底层同中心理解）" },
          { title: "凝练概括，不带冗余细节与具体案例名" },
          { title: "体裁适配：新闻/科普/议论各有风格，先准后亮" },
        ],
      },
      {
        title: "标题常见雷区",
        tone: "warning",
        children: [
          { title: "过度吸引眼球但偏离中心句的「标题党」" },
          { title: "范围过大（帽子太大）或只抓局部例子" },
        ],
      },
    ],
  },
  "yanyu-c2-p2": {
    title: "本节思维导图 · 例子与解释说明的剥离",
    rootTitle: "识别并剥离非重点",
    rootSubtitle: "例子与解释只为证明观点，本身绝不作主旨",
    branches: [
      {
        title: "举例子标志",
        tone: "accent",
        children: [
          { title: "显性词：比如 / 例如 / 以…为例 / 就像" },
          { title: "隐性例：具体人名、地名、年代、实验与统计数据" },
        ],
      },
      {
        title: "解释说明标志",
        tone: "mark",
        children: [
          { title: "换言之 / 也就是说 / 具体来说 / 换句话说" },
          { title: "冒号、破折号后对前句概念的展开细化" },
        ],
      },
      {
        title: "考场用法",
        tone: "positive",
        children: [
          { title: "快速扫读例子验证前/后观点句，不被细节带偏" },
          { title: "选项出现具体案例专有名词时高度警惕片面" },
        ],
      },
    ],
  },
  "yanyu-c2-p3": {
    title: "本节思维导图 · 中心理解综合实战框架",
    rootTitle: "中心理解综合拆解",
    rootSubtitle: "多信号叠加时的主次裁决",
    branches: [
      {
        title: "长文段压缩法",
        tone: "accent",
        children: [
          { title: "先划出背景引入、举例与数据，只留主干句" },
          { title: "比对首尾句是否呼应，判断总分总或分总" },
        ],
      },
      {
        title: "多关联词叠加",
        tone: "mark",
        children: [
          { title: "先转折后因果 → 最终落脚在因果结论" },
          { title: "先因果后对策 → 最终落脚在对策建议" },
        ],
      },
      {
        title: "并列防漏原则",
        tone: "positive",
        children: [
          { title: "多个层面平行论述时，选项必须用上位词包全" },
          { title: "只提其中一层的一律按「片面」排除" },
        ],
      },
    ],
  },
  "yanyu-c3-p1": {
    title: "本节思维导图 · 对策类文段三种模式",
    rootTitle: "对策文段三模式",
    rootSubtitle: "先看文段有没有给出有效对策，再决定选对策还是选问题",
    branches: [
      {
        title: "模式一：提出问题 + 给出对策",
        tone: "positive",
        children: [
          { title: "文段明确给出做法（应该/需要/必须/唯有）" },
          { title: "直接选文段对策的同义替换，不选问题本身" },
        ],
      },
      {
        title: "模式二：只有问题（无对策）",
        tone: "accent",
        children: [
          { title: "全段都在剖析弊端、困境或隐患" },
          { title: "优先选高度针对该问题的合理对策，或准确概括问题本身" },
        ],
      },
      {
        title: "模式三：反面论证推对策",
        tone: "mark",
        children: [
          { title: "标志：如果/一旦不……就会造成严重后果" },
          { title: "反推正面做法即为文段隐含重点对策" },
        ],
      },
    ],
    footerFlow: [
      { label: "查对策", detail: "有明确对策直接锁定" },
      { label: "看反证", detail: "否则/一旦不 → 反推正面" },
      { label: "防脑补", detail: "绝不选脱离问题的空泛对策" },
    ],
  },
  "yanyu-c3-p2": {
    title: "本节思维导图 · 对策选项择优与反套路",
    rootTitle: "对策题反套路避坑",
    rootSubtitle: "不是所有带「应该/必须」的选项都是正确答案",
    branches: [
      {
        title: "伪对策四大特征",
        tone: "warning",
        children: [
          { title: "无关对策：解决的不是文段核心痛点" },
          { title: "过度对策：把局部小问题拔高成宏观大口号" },
          { title: "文段重点非对策：文段只谈某对策的「意义/局限」" },
        ],
      },
      {
        title: "真对策筛选标尺",
        tone: "positive",
        children: [
          { title: "主体精准：谁来做与文段完全一致" },
          { title: "靶向精准：直击文段指出的根本原因" },
          { title: "文段已有对策时，紧贴原对策不额外发明新招" },
        ],
      },
    ],
  },
  "yanyu-c4-p1": {
    title: "本节思维导图 · 转折文段与伪转折识别",
    rootTitle: "转折之后是重点",
    rootSubtitle: "区分真转折（推翻前文）与弱/局部转折（细节补充）",
    branches: [
      {
        title: "转折标志词",
        tone: "accent",
        children: [
          { title: "强转折：但是 / 然而 / 却 / 可 / 可是" },
          { title: "弱转折：其实 / 事实上 / 实际上 / 只是 / 不过" },
        ],
      },
      {
        title: "重点与反推",
        tone: "positive",
        children: [
          { title: "转折前为铺垫/传统观点，转折后为作者核心立场" },
          { title: "前后语义相反：转折前信息直接排除" },
        ],
      },
      {
        title: "防伪转折陷阱",
        tone: "warning",
        children: [
          { title: "出现在举例内部的小转折，不代表全段中心" },
          { title: "多次转折时，顺着逻辑走到最后一次核心转折" },
        ],
      },
    ],
  },
  "yanyu-c4-p2": {
    title: "本节思维导图 · 因果文段与结论定位",
    rootTitle: "因果文段抓结论",
    rootSubtitle: "结论词后常是中心，但要区分「结论」与「解释结论的原因」",
    branches: [
      {
        title: "因果标志词",
        tone: "accent",
        children: [
          { title: "显性结论：因此 / 所以 / 因而 / 可见 / 总之 / 看来" },
          { title: "隐性因果：导致 / 致使 / 使得 / 造成 / 决定" },
        ],
      },
      {
        title: "两种考法分流",
        tone: "mark",
        children: [
          { title: "正常因果（尾句结论）：结论句即主旨" },
          { title: "首句结论 + 后文「因为」：首句结论即主旨，后文都是解释" },
        ],
      },
      {
        title: "干扰项排雷",
        tone: "warning",
        children: [
          { title: "因果倒置：把原因和结果互换" },
          { title: "强加因果：把并列或先后发生的两件事硬说成因果" },
        ],
      },
    ],
  },
  "yanyu-c5-p1": {
    title: "本节思维导图 · 晦涩文段破局法",
    rootTitle: "晦涩文段破局",
    rootSubtitle: "遇到科技/哲学/古籍看不懂时，死咬主题词与首尾主干",
    branches: [
      {
        title: "不纠结专有名词",
        tone: "accent",
        children: [
          { title: "把生僻术语当成「甲/乙」符号，只看它做了什么、带来什么结果" },
          { title: "跳过定语从句与括号注释，先提主谓宾" },
        ],
      },
      {
        title: "高频主题词锚定",
        tone: "positive",
        children: [
          { title: "统计全段重复出现的核心名词（含代词回指）" },
          { title: "选项缺少核心主题词直接淘汰" },
        ],
      },
      {
        title: "首尾句与关联词兜底",
        tone: "mark",
        children: [
          { title: "首句下定义引出话题，尾句常做价值评价或总结" },
          { title: "结合转折/因果锚点直接比对选项主干" },
        ],
      },
    ],
  },
  "yanyu-c5-p2": {
    title: "本节思维导图 · 细节判断题高效查证",
    rootTitle: "细节判断：先选项后比对",
    rootSubtitle: "带着选项关键词回文精确定位，专打高频偷换",
    branches: [
      {
        title: "做题顺序",
        tone: "accent",
        children: [
          { title: "先看问法（选「符合」还是「不符合/未提及」）" },
          { title: "优先挑短选项、含绝对词/比较词/数字/因果的选项回文查证" },
        ],
      },
      {
        title: "六大高频偷换",
        tone: "warning",
        children: [
          { title: "偷换时态（已然 / 未然 / 进行时混用）" },
          { title: "偷换范围（部分变全部、少数变多数）" },
          { title: "偷换逻辑（无中生有因果、必要变充分、强加比较）" },
          { title: "偷换概念 / 偷换主体 / 绝对化表述" },
        ],
      },
    ],
    footerFlow: [
      { label: "审问法", detail: "圈出符合/不符合" },
      { label: "挑高危项", detail: "先查绝对/比较/因果" },
      { label: "原句核对", detail: "逐字比对时态与范围" },
    ],
  },
  "yanyu-c5-p3": {
    title: "本节思维导图 · 细节选项特征与择优",
    rootTitle: "细节题特征预判",
    rootSubtitle: "高危词优先验伪，温和词优先验真，但绝不盲秒",
    branches: [
      {
        title: "易错高危词（先验伪）",
        tone: "warning",
        children: [
          { title: "绝对词：最 / 唯一 / 必然 / 全部 / 根本 / 彻底" },
          { title: "比较词：更 / 优于 / 高于 / 首要 / 比……更" },
        ],
      },
      {
        title: "相对安全词（优先验真）",
        tone: "positive",
        children: [
          { title: "温和词：可能 / 或许 / 一定程度上 / 有助于 / 往往" },
          { title: "铁律：温和词也要回文核对，防止「温和但无中生有」" },
        ],
      },
      {
        title: "与中心理解的区别",
        tone: "mark",
        children: [
          { title: "细节题允许正确项只对应文段某一句细节，不要求概括全段" },
        ],
      },
    ],
  },
  "yanyu-c6-p1": {
    title: "本节思维导图 · 语句填空横线位置法",
    rootTitle: "横线位置定功能",
    rootSubtitle: "话题一致 + 形式呼应，按段首/段中/段尾分流",
    branches: [
      {
        title: "横线在开头",
        tone: "accent",
        children: [
          { title: "总领全段或引出后文核心话题" },
          { title: "重点读横线后全段，提炼总括句" },
        ],
      },
      {
        title: "横线在中间",
        tone: "mark",
        children: [
          { title: "承上启下：前半句接上文落脚点，后半句引下文新话题" },
          { title: "紧盯横线紧邻的前后两句与关联词/标点" },
        ],
      },
      {
        title: "横线在结尾",
        tone: "positive",
        children: [
          { title: "总结前文、得出结论或提出对策" },
          { title: "注意「因此/可见/换言之」等收束信号词" },
        ],
      },
    ],
  },
  "yanyu-c6-p2": {
    title: "本节思维导图 · 古文衔接与接语选择入门",
    rootTitle: "文言填空与接语选择",
    rootSubtitle: "古文抓句意对应，接语紧盯尾句新话题",
    branches: [
      {
        title: "引古文/名言填空",
        tone: "accent",
        children: [
          { title: "不必逐字翻译生僻字，先拆关键词对应后文白话解释" },
          { title: "注意古今话题一致与正反逻辑匹配" },
        ],
      },
      {
        title: "接语选择铁律",
        tone: "positive",
        children: [
          { title: "核心看尾句提出的新概念、新问题或待展开对象" },
          { title: "前文已经充分论述过的内容，后文绝不再重复（先排已述项）" },
        ],
      },
      {
        title: "干扰项排雷",
        tone: "warning",
        children: [
          { title: "无中生有跳脱尾句话题的选项直接排除" },
          { title: "把前文铺垫当成后文重点的选项直接排除" },
        ],
      },
    ],
  },
  "yanyu-c6-p3": {
    title: "本节思维导图 · 接语选择高阶实战",
    rootTitle: "接语选择逻辑链",
    rootSubtitle: "话题承接 + 逻辑推演（概念→原理 / 问题→对策 / 提出→论证）",
    branches: [
      {
        title: "四种高频下行路径",
        tone: "accent",
        children: [
          { title: "尾句抛新概念 → 下文解释内涵、特征或具体表现" },
          { title: "尾句提困难/短板 → 下文给出解决对策或路径" },
          { title: "尾句提新现象 → 下文分析成因或影响" },
          { title: "尾句提「两方面」→ 下文按顺序先讲第一方面" },
        ],
      },
      {
        title: "两步秒排",
        tone: "positive",
        children: [
          { title: "先删「前文已讲过」和「与尾句无关」" },
          { title: "若尾句为总结句，则回归全段行文大逻辑判方向" },
        ],
      },
    ],
  },
  "yanyu-c7-p1": {
    title: "本节思维导图 · 语句排序两大原则",
    rootTitle: "排序两大原则",
    rootSubtitle: "看选项比首句 + 抓特征做捆绑，绝不自己从零盲排",
    branches: [
      {
        title: "原则一：对比选项定首句",
        tone: "accent",
        children: [
          { title: "先看四个选项的首句候选（通常只考 2–3 个句子）" },
          { title: "非首句特征：指代词（这/其/它）、关联词后半（但/因此/同时）、补充词（此外/而且）" },
          { title: "适作首句：下定义、引背景、提大概念" },
        ],
      },
      {
        title: "原则二：确定捆绑与先后",
        tone: "positive",
        children: [
          { title: "代词回指捆绑：找「这/其/该」指代的具体前句名词" },
          { title: "关联词配套、顶真重复词、时间/空间/逻辑顺序" },
        ],
      },
    ],
    footerFlow: [
      { label: "看选项首句", detail: "先排非首句" },
      { label: "抓强捆绑", detail: "代词/关联/重复词" },
      { label: "定先后尾句", detail: "代入通读验顺畅" },
    ],
  },
  "yanyu-c7-p2": {
    title: "本节思维导图 · 选项差异与排序三步法",
    rootTitle: "排序三步提速法",
    rootSubtitle: "用选项差异反推最省力的验证点",
    branches: [
      {
        title: "第一步：查首尾句",
        tone: "accent",
        children: [
          { title: "先排明显不能作首句的选项，缩小到 2 选 1" },
          { title: "看尾句：总结句、对策句、评价句更适合作尾句" },
        ],
      },
      {
        title: "第二步：盯选项差异捆绑",
        tone: "mark",
        children: [
          { title: "只验证选项里真正有分歧的相邻对（如 ②④ vs ④②）" },
          { title: "逻辑顺序：提出问题→分析→解决；概念→展开；总→分" },
        ],
      },
      {
        title: "第三步：快速顺读验真",
        tone: "positive",
        children: [
          { title: "锁定唯一项后，5 秒默读衔接处确认无语病与断层" },
        ],
      },
    ],
  },
  "yanyu-c7-p3": {
    title: "本节思维导图 · 语句排序综合排雷",
    rootTitle: "复杂排序题破口",
    rootSubtitle: "首句平局时，用代词链、时间轴与总分块强行切开",
    branches: [
      {
        title: "首句难分时的破口",
        tone: "accent",
        children: [
          { title: "先找绝对刚性捆绑（如「不仅……而且……」「前者……后者……」「这」指代）" },
          { title: "直接用刚性捆绑杀掉 2–3 个选项" },
        ],
      },
      {
        title: "话题一致分组",
        tone: "mark",
        children: [
          { title: "把讲同一小对象的句子归成一组，同一话题必须紧挨不能被隔断" },
        ],
      },
      {
        title: "常见失误警示",
        tone: "warning",
        children: [
          { title: "切忌只凭「有指代词」就一刀切排首句（需确认该指代词是否在本句内自指）" },
        ],
      },
    ],
  },
  "yanyu-c8-p1": {
    title: "本节思维导图 · 逻辑填空两条主线",
    rootTitle: "逻辑填空双引擎",
    rootSubtitle: "语境分析定方向，词语辨析定精准",
    branches: [
      {
        title: "主线一：语境分析",
        tone: "accent",
        children: [
          { title: "解释说明对应：前后句/冒号/破折号直接亮出空义" },
          { title: "关联关系对应：转折（反义）、因果（顺承）、递进（加深）、并列（同/反）" },
          { title: "形象表达与感情倾向：比喻拟人呼应、褒贬一致" },
        ],
      },
      {
        title: "主线二：词语辨析",
        tone: "positive",
        children: [
          { title: "语义侧重（拆不同语素找核心差别）" },
          { title: "搭配对象、程度轻重、感情色彩与适用范围" },
        ],
      },
    ],
    footerFlow: [
      { label: "读全句定空义", detail: "找呼应词与逻辑关系" },
      { label: "拆词比差异", detail: "先排搭配/色彩硬伤" },
      { label: "多空互验", detail: "挑最确定一空破题" },
    ],
  },
  "yanyu-c8-p2": {
    title: "本节思维导图 · 词语辨析四大硬标尺",
    rootTitle: "词语辨析四维标尺",
    rootSubtitle: "拒绝凭语感瞎蒙，按「搭配→侧重→轻重→色彩」逐层砍选项",
    branches: [
      {
        title: "维一：固定搭配与对象",
        tone: "accent",
        children: [
          { title: "主谓/动宾/修饰对象是否匹配（人 vs 物、具体 vs 抽象）" },
          { title: "如「遏制（过程/势头）」vs「遏止（彻底停止）」" },
        ],
      },
      {
        title: "维二：拆字找语义侧重",
        tone: "mark",
        children: [
          { title: "存同求异：去掉相同字，放大不同字的本义" },
          { title: "如「度过（时间）」vs「渡过（空间/难关）」" },
        ],
      },
      {
        title: "维三/四：轻重与感情色彩",
        tone: "positive",
        children: [
          { title: "程度轻重须匹配语境（如「如履薄冰」轻于「战战兢兢」）" },
          { title: "褒义 / 贬义 / 中性严守作者立场（警惕贬词褒用陷阱）" },
        ],
      },
    ],
  },
  "yanyu-c9-p1": {
    title: "本节思维导图 · 并列关系三种常见考法",
    rootTitle: "并列关系三考法",
    rootSubtitle: "顿号/分号/句式一致提示同向或反向强呼应",
    branches: [
      {
        title: "考法一：近义并列",
        tone: "positive",
        children: [
          { title: "标志：顿号（、）、和、与、以及、相同结构短语" },
          { title: "所填词与并列项语义相近、色彩一致、不重复啰嗦" },
        ],
      },
      {
        title: "考法二：反义并列",
        tone: "accent",
        children: [
          { title: "标志：不是……而是…… / 相反 / 反之 / 不同于" },
          { title: "抓住对立面关键词直接反推空缺义" },
        ],
      },
      {
        title: "考法三：句式并列",
        tone: "mark",
        children: [
          { title: "分号连接排比句或「有的……有的……」" },
          { title: "前后分句构成同一逻辑维度下的平行或互补" },
        ],
      },
    ],
  },
  "yanyu-c9-p2": {
    title: "本节思维导图 · 局部呼应与整体协同",
    rootTitle: "局部并列服从整体语境",
    rootSubtitle: "防「只看一个顿号就盲选近义词」的窄视野坑",
    branches: [
      {
        title: "局部与整体的关系",
        tone: "accent",
        children: [
          { title: "顿号并列有时表示「不同角度的互补」而非完全同义" },
          { title: "若已出现 A 义，并列空更可能填与 A 配套互补的 B 义" },
        ],
      },
      {
        title: "防语义重复",
        tone: "warning",
        children: [
          { title: "空前/空后若已带具体释义词，成语中切忌再重复该字义" },
        ],
      },
      {
        title: "验证法则",
        tone: "positive",
        children: [
          { title: "先看局部标点定范围，再放回全句核对整体感情与主旨" },
        ],
      },
    ],
  },
  "yanyu-c10-p1": {
    title: "本节思维导图 · 逻辑填空中心理解化",
    rootTitle: "用主旨思维做填空",
    rootSubtitle: "遇到整段长文填空，先当中心理解读懂作者核心意图",
    branches: [
      {
        title: "为什么会做错长文填空",
        tone: "warning",
        children: [
          { title: "只盯着空格前后三五个字，忽略了全段转折或核心观点" },
        ],
      },
      {
        title: "中心理解化三步",
        tone: "positive",
        children: [
          { title: "第一步：通读全段找中心句与作者态度（赞成/批判/辩证）" },
          { title: "第二步：用中心意思直接映射空格应承担的语义角色" },
          { title: "第三步：优先淘汰与文段主旨背道而驰的词" },
        ],
      },
    ],
  },
  "yanyu-c10-p2": {
    title: "本节思维导图 · 主题词与空与空联动",
    rootTitle: "多空联动约束网",
    rootSubtitle: "两空/三空不是孤立小题，彼此互为提示与校验",
    branches: [
      {
        title: "主题词贯穿",
        tone: "accent",
        children: [
          { title: "空缺所修饰或支配的对象须紧扣全段核心主题词" },
        ],
      },
      {
        title: "空与空三种联动",
        tone: "mark",
        children: [
          { title: "顺承递进联动：前空轻、后空重（或前因后果）" },
          { title: "转折对立联动：前空与后空构成鲜明反差" },
          { title: "呼应互补联动：两空共同拼合出完整逻辑闭环" },
        ],
      },
      {
        title: "选空切入顺序",
        tone: "positive",
        children: [
          { title: "不按从左到右死磕：先做提示最明显、选项差异最大的一空" },
        ],
      },
    ],
  },
  "yanyu-c11-p1": {
    title: "本节思维导图 · 词语区别的相对性",
    rootTitle: "词语辨析的相对性",
    rootSubtitle: "没有绝对不能选的词，只有在当前语境下「更贴切」的词",
    branches: [
      {
        title: "破除绝对化教条",
        tone: "warning",
        children: [
          { title: "同一个词在 A 题因程度过重被排，在 B 题可能就是最佳项" },
          { title: "严禁背死词典定义而不看对手选项" },
        ],
      },
      {
        title: "横向对比择优法",
        tone: "positive",
        children: [
          { title: "先把四个选项放到同一把尺子上比：谁最贴语境核心提示" },
          { title: "两词都通顺时，优先选与文段「提示词/隐喻/色彩」精准咬合的词" },
        ],
      },
    ],
  },
  "yanyu-c11-p2": {
    title: "本节思维导图 · 多空题入手与形近/义近词",
    rootTitle: "三空题拆解与相似词破局",
    rootSubtitle: "先破最稳一空，再借相似词差异锁定唯一解",
    branches: [
      {
        title: "多空题突破口",
        tone: "accent",
        children: [
          { title: "优先攻成语空或带强标点/关联词提示的实词空" },
          { title: "一空排 2 项 → 第二空在剩 2 项中精准 PK → 第三空终审" },
        ],
      },
      {
        title: "形近/义近词速辨",
        tone: "mark",
        children: [
          { title: "同字不看、专拆异字（如「一蹴而就」vs「一挥而就」）" },
          { title: "注意主体指向（主观主动 vs 客观自然；己方 vs 双方）" },
        ],
      },
    ],
  },
  "yanyu-c12-p1": {
    title: "本节思维导图 · 干扰项设置与选项分组",
    rootTitle: "看穿命题人设坑套路",
    rootSubtitle: "识别选项分组结构，利用共性与差异反向验真",
    branches: [
      {
        title: "逻辑填空常见干扰项",
        tone: "warning",
        children: [
          { title: "望文生义项（字面看着像、实义完全不对）" },
          { title: "单空极顺但另一空硬伤的「半截诱饵项」" },
          { title: "常见高频熟词充当陪跑干扰" },
        ],
      },
      {
        title: "选项分组思维",
        tone: "positive",
        children: [
          { title: "两项共用同一词时，往往是命题人围绕正确思路设的近距干扰组" },
          { title: "铁律：分组只用来辅助定位对比点，绝不替代语境本身盲猜" },
        ],
      },
    ],
  },
  "yanyu-c12-p2": {
    title: "本节思维导图 · 张弓言语十二箭总复盘",
    rootTitle: "言语理解全模块考场闭环",
    rootSubtitle: "40 题 / 32–35 分钟稳拿 82%+ 的作战地图",
    branches: [
      {
        title: "片段阅读（1–5 箭）",
        tone: "accent",
        children: [
          { title: "中心/标题：3 步走 + 转折/因果/对策/并列 + 主题词" },
          { title: "晦涩/细节：抓主干主题词；细节先选高危项回文逐字核" },
        ],
      },
      {
        title: "语句表达（6–7 箭）",
        tone: "mark",
        children: [
          { title: "填空看横线位置；接语盯尾句新话题排已述" },
          { title: "排序比选项首句 + 抓代词/关联/话题捆绑" },
        ],
      },
      {
        title: "逻辑填空（8–12 箭）",
        tone: "positive",
        children: [
          { title: "语境中心理解化 + 并列/空间联动" },
          { title: "四维辨析（搭配/侧重/轻重/色彩）相对择优" },
        ],
      },
    ],
    footerFlow: [
      { label: "片段阅读", detail: "先结构后排错" },
      { label: "语句表达", detail: "话题一致与强捆绑" },
      { label: "逻辑填空", detail: "全段语境 + 相对择优" },
    ],
  },
};

export const YANYU_MIND_MAPS: Readonly<Record<string, TeachDiagramBlockIR>> =
  Object.fromEntries(
    Object.entries(SPECS).map(([lessonId, spec]) => [
      lessonId,
      makeMindMap(lessonId, spec),
    ]),
  );
