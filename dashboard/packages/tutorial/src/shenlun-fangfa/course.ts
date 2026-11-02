/**
 * 申论方法论 · 唯一内容源（M18.5a / M18.5b / M18.5c）
 *
 * 结构：章 → 页 → 块。页 id 固定为 slm-01 … slm-17，不随标题变化。
 * 当前进度：4 章 17 页 / 13 道自测，17 页齐全。
 *
 * 内容口径（任务书 §3）：
 *  - 只把 skill 标 ✅ 的条目写成规则
 *  - ⚠️ 标「参考 / 待验证」，不作为硬性判据
 *  - ❌ 只进「常见误区」，明确「不作为规则」
 *  - 自测一律 source="本教程自测" / isRealQuestion=false，非真题
 */
import type { RawPage, RawRichParagraph, RawRichToken } from "../raw-types.ts";

export interface ShenlunFangfaChapter {
  /** slm-c1 … slm-c4 */
  id: string;
  /** 通用方法 / 小题方法 / 大作文 / 训练闭环 */
  title: string;
  pages: RawPage[];
}

const t = (text: string, style?: string): RawRichToken =>
  style ? { text, style } : { text };
const p = (...tokens: RawRichToken[]): RawRichParagraph => tokens;
const plain = (text: string): RawRichParagraph => [{ text }];

const SLM01: RawPage = {
  id: "slm-01",
  nodeId: "slm-node-01",
  title: "课程导览：这套教程怎么用",
  subtitle: "四条主线 · 学习路径 · 内容边界",
  accessLevel: "free",
  accessible: true,
  sectionNav: {
    title: "本页",
    items: [
      { id: "slm-01-nav-1", label: "四条主线", targetBlockId: "slm-01-prose" },
      { id: "slm-01-nav-2", label: "学习路径", targetBlockId: "slm-01-path" },
      { id: "slm-01-nav-3", label: "内容边界", targetBlockId: "slm-01-boundary" },
    ],
  },
  blocks: [
    {
      id: "slm-01-prose",
      type: "prose",
      title: "这套教程解决什么问题",
      paragraphs: [
        p(
          t("这套教程只针对三个问题：", "strong"),
          t("小题无从下手、大作文没有框架、练完不复盘。"),
        ),
        plain(
          "所有内容围绕一个目的：把「读懂材料、写对要点」拆成可重复的步骤，而不是依赖临场灵感。",
        ),
        plain(
          "本教程只讲方法。练习与复盘请配合《申论 · 2025 江苏 A 卷》使用，两者不互相替代。",
        ),
      ],
    },
    {
      id: "slm-01-path",
      type: "card-grid",
      title: "四条主线，按顺序走",
      columns: 2,
      cards: [
        {
          id: "slm-01-card-1",
          title: "① 通用方法",
          points: [
            plain("审题、阅读、作答铁律。"),
            plain("先学这一段，后面所有题型都靠它。"),
          ],
        },
        {
          id: "slm-01-card-2",
          title: "② 小题方法",
          points: [
            plain("归纳概括、综合分析、对策启示、公文写作。"),
            plain("最后用双视角对照小马哥与白鹭。"),
          ],
        },
        {
          id: "slm-01-card-3",
          title: "③ 大作文",
          points: [
            plain("袁东体系：四类文、主题类型、标题开头、分论点与结尾。"),
            plain("先判主题类型，再用模板，不背整篇。"),
          ],
        },
        {
          id: "slm-01-card-4",
          title: "④ 训练闭环",
          points: [
            plain("错题库记录失分点类型与复发状态。"),
            plain("命题预判用来安排训练，不用来押题。"),
          ],
        },
      ],
    },
    {
      id: "slm-01-boundary",
      type: "callout",
      variant: "note",
      title: "内容边界：规则、参考与误区",
      content: [
        p(
          t("✅ 已证实", "strong"),
          t("：写成规则，例如题干四要素、加分制、8 类信号词、作答铁律。"),
        ),
        p(
          t("⚠️ 待验证", "strong"),
          t("：标为「参考」，例如就近合并、条件/假设关系、公文五把钥匙；不作为硬性判据。"),
        ),
        p(
          t("❌ 未复现", "strong"),
          t(
            "：只放进「常见误区」，例如 3W 十六字方针、按领域归类、字数 85%–95%、第一句必须总括句。",
          ),
        ),
      ],
    },
    {
      id: "slm-01-cta",
      type: "cta-panel",
      title: "下一步",
      content: [
        plain("先打底：为什么说答案在材料里，以及阅卷人到底怎么给分。"),
        plain("已学过通用方法，可以直接进入小题专题。"),
        plain("也可以跳过小题，先看大作文的判分总纲。"),
      ],
      actions: [
        { label: "进入第 2 节 · 申论底层", targetPageId: "slm-02" },
        { label: "进入第 6 节 · 归纳概括", targetPageId: "slm-06" },
        { label: "进入第 11 节 · 袁东总纲", targetPageId: "slm-11" },
      ],
    },
  ],
};

const SLM02: RawPage = {
  id: "slm-02",
  nodeId: "slm-node-02",
  title: "申论底层：材料至上与采分点",
  subtitle: "材料至上 · 角色切换 · 加分制",
  accessLevel: "free",
  accessible: true,
  sectionNav: {
    title: "本页",
    items: [
      { id: "slm-02-nav-1", label: "材料至上", targetBlockId: "slm-02-prose" },
      { id: "slm-02-nav-2", label: "两种角色", targetBlockId: "slm-02-roles" },
      { id: "slm-02-nav-3", label: "采分点覆盖法", targetBlockId: "slm-02-flow" },
      { id: "slm-02-nav-4", label: "不算扣分点", targetBlockId: "slm-02-table" },
    ],
  },
  blocks: [
    {
      id: "slm-02-prose",
      type: "prose",
      title: "答案的第一来源是材料",
      paragraphs: [
        p(
          t("申论不是自由写作。", "strong"),
          t("题干规定问什么，材料提供能写什么；离开材料自行发挥，写得再顺也不进采分点。"),
        ),
        plain(
          "读材料时先把给定范围穷尽，再考虑怎么表述。材料没有的角度不要补，材料没说的对策不要编。",
        ),
      ],
    },
    {
      id: "slm-02-roles",
      type: "key-point",
      title: "两种角色，两套标准",
      points: [
        {
          content: p(
            t("做题时是作答者：", "strong"),
            t("只对题干和材料负责，按题目要求把要点写全。"),
          ),
        },
        {
          content: p(
            t("评判时是阅卷人：", "strong"),
            t("按采分点逐条核对，指出缺哪一项、怎么补，不做泛泛评价。"),
          ),
        },
        {
          content: p(
            t("两种角色不要混：", "strong"),
            t("作答时不要替阅卷人猜偏好；评判时不要替作答者找理由。"),
          ),
        },
      ],
    },
    {
      id: "slm-02-flow",
      type: "flow",
      title: "采分点覆盖法：五步核对",
      steps: [
        {
          title: "拆子项",
          description:
            "把每个采分点拆成可逐条核对的小项，所有子项分值相加等于题目总分。",
        },
        {
          title: "逐条核对",
          description:
            "踩到 ≥80% 给满分；40%–80% 给一半；<40% 不给。",
        },
        {
          title: "用实际分值",
          description: "按题目标注的分值算，不换算成百分制。",
        },
        {
          title: "汇总",
          description: "只加不减；踩点加分制，不存在倒扣。",
        },
        {
          title: "复核",
          description:
            "编造内容单独标出：不得分，但会占用字数、挤占踩分空间。",
        },
      ],
    },
    {
      id: "slm-02-table",
      type: "table",
      title: "加分制下，什么不算扣分点",
      columns: ["情形", "怎么处理"],
      rows: [
        ["归纳概括不写总括句", "不扣分；采分点在具体内容上"],
        ["综合分析缺总括句", "微调扣 1 分"],
        [
          "不写具体地名、主体名",
          "泛化表述踩到方向即给分（题干明确要求除外）",
        ],
        ["要点排列顺序不同", "按点给分，顺序不影响得分"],
        [
          "问题与建议分开列或配对列",
          "不单独扣分；阅卷人找对应关系费力时微调 1 分",
        ],
        ["口语化", "不单独扣分；但命中不了关键词，该项不得分"],
      ],
    },
    {
      id: "slm-02-q1",
      type: "example-reveal",
      title: "自测 1 · 加分制",
      source: "本教程自测",
      isRealQuestion: false,
      wrongNotebookEligible: false,
      stem: "申论踩点评分中，编造材料没有的内容会怎样？",
      options: [
        { key: "A", text: "额外倒扣分" },
        { key: "B", text: "不得分，且占用字数、挤占踩分空间" },
        { key: "C", text: "只要写得多就给辛苦分" },
        { key: "D", text: "按字数比例给分" },
      ],
      answer: "B",
      analysis: [
        plain(
          "踩点加分制：踩到给分，没踩到不给，不存在倒扣。编造的成本是占字数。",
        ),
      ],
    },
  ],
};

const SLM03: RawPage = {
  id: "slm-03",
  nodeId: "slm-node-03",
  title: "审题：题干四要素",
  subtitle: "动词 · 名词 · 要求 · 分值字数",
  accessLevel: "free",
  accessible: true,
  sectionNav: {
    title: "本页",
    items: [
      { id: "slm-03-nav-1", label: "先拆题干", targetBlockId: "slm-03-prose" },
      { id: "slm-03-nav-2", label: "动词定题型", targetBlockId: "slm-03-verbs" },
      { id: "slm-03-nav-3", label: "名词定对象", targetBlockId: "slm-03-nouns" },
      { id: "slm-03-nav-4", label: "审题五步", targetBlockId: "slm-03-flow" },
      { id: "slm-03-nav-5", label: "句数预判", targetBlockId: "slm-03-callout" },
    ],
  },
  blocks: [
    {
      id: "slm-03-prose",
      type: "prose",
      title: "先拆题干，再读材料",
      paragraphs: [
        p(
          t("题干不是背景介绍。", "strong"),
          t("它同时给出题型、对象、范围、分值、字数和大致句数；任何一项看错，后面全偏。"),
        ),
        plain(
          "拿到题先圈四类信息：动词、名词、具体要求、分值/字数。题号、分值、字数必须精确，不确定就主动复核。",
        ),
      ],
    },
    {
      id: "slm-03-verbs",
      type: "table",
      title: "动词定题型",
      columns: ["题干动词", "题型"],
      rows: [
        ["概括、概述、简述、总结、列出", "归纳概括题"],
        [
          "理解、解释、阐释、认识、阐述、评论、评价、谈谈你的看法",
          "综合分析题",
        ],
        ["写、拟定、编写、拟写、草拟、起草（+ 文种）", "公文写作题"],
        ["提出、建议", "对策建议题"],
      ],
    },
    {
      id: "slm-03-nouns",
      type: "table",
      title: "名词定对象",
      columns: ["名词 / 对象", "作答方向"],
      rows: [
        [
          "归纳概括题",
          "单一要素（问题 / 原因 / 做法 / 经验 / 成效 / 变化 / 特点）",
        ],
        ["综合分析题", "一种现象或一种观点"],
        ["公文写作题", "特定文体"],
        ["对策建议题", "建议、措施（做法类）"],
      ],
    },
    {
      id: "slm-03-requirements",
      type: "table",
      title: "具体要求怎么落地",
      columns: ["要求", "动作"],
      rows: [
        ["全面", "句数范围内多写有效词，不提前收笔"],
        ["准确", "保留材料关键词，关键句可以照抄半句"],
        ["简明 / 简洁", "概括词压到 4/6/8 字，写小短句"],
        ["内容具体", "写大长句：概括词 + 细节或例子"],
        ["分条", "合并同类词，写成完整句子"],
        ["条理（⚠️ 就近合并待验证）", "按逻辑或层次排序；就近合并只作参考"],
        ["逻辑 / 层次", "分析题重顺序，应用文重分段"],
      ],
    },
    {
      id: "slm-03-flow",
      type: "flow",
      title: "审题五步",
      steps: [
        { title: "看题号", description: "确认答第几题，写在对应位置。" },
        { title: "看分值", description: "分值决定投入时间和要点数量。" },
        { title: "看字数", description: "字数决定句数区间与详略。" },
        { title: "圈动词", description: "动词定题型。" },
        {
          title: "圈名词",
          description: "名词定作答对象、材料范围和主体。",
        },
      ],
    },
    {
      id: "slm-03-callout",
      type: "callout",
      variant: "note",
      title: "句数预判：先估行数，再落笔",
      content: [
        plain(
          "申论非作文题一般 3–8 句，3–6 句居多；概括题按 2 行一句估，对策与案例按 3–4 行一句估。",
        ),
        plain(
          "150 字以下通常 3 句左右，严格控制字数；600 字以上要留意材料的总分与并列关系，不能傻抄。",
        ),
      ],
    },
    {
      id: "slm-03-q1",
      type: "example-reveal",
      title: "自测 2 · 动词定题型",
      source: "本教程自测",
      isRealQuestion: false,
      wrongNotebookEligible: false,
      stem: "题干要求「谈谈你对这句话的理解」，属于哪类题？",
      options: [
        { key: "A", text: "归纳概括题" },
        { key: "B", text: "综合分析题" },
        { key: "C", text: "公文写作题" },
        { key: "D", text: "对策建议题" },
      ],
      answer: "B",
      analysis: [
        plain(
          "「理解、解释、认识、谈谈看法」都指向综合分析：作答对象是一种现象或观点，不是单一要素。",
        ),
      ],
    },
  ],
};

const SLM04: RawPage = {
  id: "slm-04",
  nodeId: "slm-node-04",
  title: "阅读：8 类信号词与两种关系",
  subtitle: "信号词 · 总分/并分 · 踩点补救",
  accessLevel: "free",
  accessible: true,
  sectionNav: {
    title: "本页",
    items: [
      { id: "slm-04-nav-1", label: "带着题干读", targetBlockId: "slm-04-prose" },
      { id: "slm-04-nav-2", label: "8 类信号词", targetBlockId: "slm-04-table" },
      { id: "slm-04-nav-3", label: "总分与并分", targetBlockId: "slm-04-compare" },
      { id: "slm-04-nav-4", label: "踩点补救", targetBlockId: "slm-04-rescue" },
    ],
  },
  blocks: [
    {
      id: "slm-04-prose",
      type: "prose",
      title: "带着题干读，抓信号不抓全文",
      paragraphs: [
        p(
          t("材料很长，逐字读既慢又记不住。", "strong"),
          t("有效读法是带着题干主题词扫读，遇到信号词就停下来圈要点。"),
        ),
        plain(
          "信号词只是入口。圈出来的句子还要回到题干，确认它回答的是不是题目问的那件事。",
        ),
      ],
    },
    {
      id: "slm-04-table",
      type: "table",
      title: "8 类信号词",
      columns: ["类型", "标志词", "作用"],
      rows: [
        ["首位位置", "段首句、段尾句", "往往是段落主旨"],
        ["最高级", "最、根本、关键、第一、核心", "重要程度信号"],
        ["递进", "更、值得、进一步、特别", "重点后移"],
        ["转折", "但、然而、反之、尽管……仍然……", "重点在转折后"],
        ["并列", "同时、另外、一方面、序号", "并列要点，全留"],
        ["结论", "这些、所以、因此、总之", "总结性要点"],
        ["引出观点", "某某表示、强调、指出，资料显示", "权威观点"],
        [
          "特殊符号",
          "冒号看前面、破折号看后面、引号强调、分号并列",
          "结构信号",
        ],
      ],
    },
    {
      id: "slm-04-compare",
      type: "compare",
      title: "两种关系，两种取舍",
      leftTitle: "总分关系",
      rightTitle: "并分关系",
      leftItems: [
        { content: plain("标志：段首总结明显、小案例佐证、关键词重复。") },
        {
          content: p(
            t("原则：留总不留分。", "strong"),
            t("总起句保留，分述细节可以省略。"),
          ),
        },
      ],
      rightItems: [
        { content: plain("标志：并列词、分号、话题转换，彼此没有从属关系。") },
        {
          content: p(
            t("原则：全留或全丢。", "strong"),
            t("要么都写，要么都不写，不能只挑一半。"),
          ),
        },
      ],
    },
    {
      id: "slm-04-rescue",
      type: "key-point",
      title: "找不到要点时的三招补救",
      points: [
        {
          content: p(
            t("主题词定位：", "strong"),
            t("跟踪题干主题词，材料里问到哪、答到哪，往往就是要点。"),
          ),
        },
        {
          content: p(
            t("高频词圈定：", "strong"),
            t("一段中出现超过 2 次的有效词汇，反复提及就是重点。"),
          ),
        },
        {
          content: p(
            t("首尾相接：", "strong"),
            t("大长句以逗号为单位，首尾半句相连读，有效部位常在这里。"),
          ),
        },
      ],
    },
    {
      id: "slm-04-callout",
      type: "callout",
      variant: "warning",
      title: "⚠️ 条件 / 假设关系：参考，不是白鹭原证",
      content: [
        plain(
          "条件关系（只有…才…、只要…就…、无论…都…）和假设关系（如果…就…、假如…、倘若…）里，条件与假设本身可能都是要点，不要只取一半。",
        ),
        plain(
          "说明：现有白鹭真题答案样本里未复现这一条。批改时可以作提示，但不要说成「白鹭的方法」，也不作为硬性判据。",
        ),
      ],
    },
  ],
};

const SLM05: RawPage = {
  id: "slm-05",
  nodeId: "slm-node-05",
  title: "作答铁律：句子、字数、概括词",
  subtitle: "7 条铁律 · 差好对照 · 字数口径",
  accessLevel: "free",
  accessible: true,
  sectionNav: {
    title: "本页",
    items: [
      { id: "slm-05-nav-1", label: "7 条铁律", targetBlockId: "slm-05-rules" },
      { id: "slm-05-nav-2", label: "差句与好句", targetBlockId: "slm-05-compare" },
      { id: "slm-05-nav-3", label: "概括词自检", targetBlockId: "slm-05-tip" },
      { id: "slm-05-nav-4", label: "字数口径", targetBlockId: "slm-05-callout" },
    ],
  },
  blocks: [
    {
      id: "slm-05-rules",
      type: "key-point",
      title: "7 条作答铁律",
      points: [
        {
          content: p(
            t("1 字数：", "strong"),
            t("不超上限，也不明显低于下限；具体口径见本页末尾。"),
          ),
        },
        {
          content: p(
            t("2 句子结构：", "strong"),
            t("动词短语 + 具体对象 + 结果/目的；不写「要」「应该」「需要」。"),
          ),
        },
        {
          content: p(
            t("3 去水：", "strong"),
            t("删「在……的过程中」「不断」「进一步」「加大力度」「高度重视」等无意义短语。"),
          ),
        },
        {
          content: p(
            t("4 概括词来源：", "strong"),
            t("必须来自材料；材料有原词就直接抄，没有原词就用材料里已有的近义表述，不自创术语。"),
          ),
        },
        {
          content: p(
            t("5 建议不重复问题细节：", "strong"),
            t("问题已写「无高速出口、绕盘山路」，建议部分只写对策。"),
          ),
        },
        {
          content: p(
            t("6 不写无采分点废话：", "strong"),
            t("不写「借鉴 XX 经验」「参考 XX 模式」，除非题干明确要求。"),
          ),
        },
        {
          content: p(
            t("7 每句自检：", "strong"),
            t("这一句能在采分点上得分吗？不能就删。"),
          ),
        },
      ],
    },
    {
      id: "slm-05-compare",
      type: "compare",
      title: "差句与好句：同一件事，两种写法",
      leftTitle: "差（水、绕、无对象）",
      rightTitle: "好（动词 + 对象 + 结果）",
      leftItems: [
        {
          content: plain(
            "政府相关部门应当进一步加大对停车设施建设的财政支持与投入力度，从根本上解决群众反映强烈的停车位不足问题。",
          ),
        },
        {
          content: plain(
            "加强市民的绿色出行意识教育，引导市民尽量选择公共交通方式出行，降低私家车使用频率。",
          ),
        },
      ],
      rightItems: [
        {
          content: plain(
            "将停车设施建设纳入城市更新专项资金，重点投向老旧小区。",
          ),
        },
        {
          content: plain(
            "优化公交微循环，引导短途出行向公共交通转移。",
          ),
        },
      ],
    },
    {
      id: "slm-05-tip",
      type: "tip",
      variant: "tip",
      title: "概括词自检",
      content: [
        plain(
          "写完每条概括词，问自己一句：「材料里有这个词吗？」没有就换成材料原词。",
        ),
        plain(
          "不要自创四字术语。材料没有「打通交通循环」，就别写；材料说的是「无高速出口、绕盘山路」，就用材料里的说法。",
        ),
      ],
    },
    {
      id: "slm-05-callout",
      type: "callout",
      variant: "warning",
      title: "常见误区：把「85%–95%」当硬指标",
      content: [
        plain(
          "有说法要求字数写到上限的 85%–95%。但在现有真题答案样本中，这一条没有得到支持：样本普遍写满，个别甚至疑似超限。",
        ),
        plain(
          "本教程采用可执行口径：不超上限，也不显著低于下限；先保证要点写全，再压缩表达。若你的课程或考场有明确要求，以题目要求为准。",
        ),
      ],
    },
    {
      id: "slm-05-q1",
      type: "example-reveal",
      title: "自测 3 · 概括词来源",
      source: "本教程自测",
      isRealQuestion: false,
      wrongNotebookEligible: false,
      stem: "写概括词时，材料里没有合适的上位词，应该怎么办？",
      options: [
        { key: "A", text: "自己造一个四字术语，显得更专业" },
        { key: "B", text: "换成材料原词或材料里已有的近义表述" },
        { key: "C", text: "只要阅卷人看得懂，怎么造都行" },
        { key: "D", text: "空着不写，等下一句再概括" },
      ],
      answer: "B",
      analysis: [
        plain(
          "概括词必须来自材料。材料没有原词时，用材料里已有的近义表述，不自创术语，也不留空。",
        ),
      ],
    },
  ],
};

const SLM06: RawPage = {
  id: "slm-06",
  nodeId: "slm-node-06",
  title: "归纳概括题",
  subtitle: "四项原则 · 大哥与小弟 · 五步作答",
  accessLevel: "free",
  accessible: true,
  sectionNav: {
    title: "本页",
    items: [
      { id: "slm-06-nav-1", label: "考什么", targetBlockId: "slm-06-prose" },
      { id: "slm-06-nav-2", label: "四项原则", targetBlockId: "slm-06-rules" },
      { id: "slm-06-nav-3", label: "大哥与小弟", targetBlockId: "slm-06-compare" },
      { id: "slm-06-nav-4", label: "答案结构", targetBlockId: "slm-06-structure" },
      { id: "slm-06-nav-5", label: "五步作答", targetBlockId: "slm-06-flow" },
    ],
  },
  blocks: [
    {
      id: "slm-06-prose",
      type: "prose",
      title: "归纳概括题：只回答题干问的那件事",
      paragraphs: [
        p(
          t("归纳概括只做一件事：", "strong"),
          t("把材料里回答题干的那部分信息挑出来，说明白。"),
        ),
        plain(
          "题干问问题就只写问题，问做法就只写做法。不要顺手把原因、影响、对策一起写上——写多了不加分，还占字数。",
        ),
        p(
          t("判断标准只有一条：", "strong"),
          t("这句话是不是材料里的，并且回答了题干。两条都满足才写。"),
        ),
      ],
    },
    {
      id: "slm-06-rules",
      type: "key-point",
      title: "四项原则",
      points: [
        {
          content: p(
            t("问啥答啥，有啥写啥：", "strong"),
            t("题目问什么就答什么，材料有什么就写什么，不脑补、不发挥。"),
          ),
        },
        {
          content: p(
            t("观察材料行文顺序：", "strong"),
            t("材料自身的结构就是答案的逻辑，按材料走，别另起一套。"),
          ),
        },
        {
          content: p(
            t("读出层次，找对大哥：", "strong"),
            t("分清主旨句和支撑细节；大哥必留，小弟酌情。"),
          ),
        },
        {
          content: p(
            t("适当归纳，不要过度：", "strong"),
            t("可以合并同类项，但不能把材料关键词归没了。"),
          ),
        },
      ],
    },
    {
      id: "slm-06-compare",
      type: "compare",
      title: "读出层次：找大哥，留小弟",
      leftTitle: "大哥（主旨句）",
      rightTitle: "小弟（支撑细节）",
      leftItems: [
        {
          content: plain("段首的总起句、段尾的总结句，以及带「总之」「因此」的收束句。"),
        },
        {
          content: p(
            t("必留：", "strong"),
            t("它概括这一段在说什么，常常直接对应一个采分点。"),
          ),
        },
      ],
      rightItems: [
        {
          content: plain("具体案例、数字、人名地名、对主旨的解释性描述。"),
        },
        {
          content: p(
            t("酌情：", "strong"),
            t("总分关系留总不留分；并分关系全留或全丢，不能只挑一半。"),
          ),
        },
      ],
    },
    {
      id: "slm-06-structure",
      type: "callout",
      variant: "note",
      title: "答案结构：概括词 + 具体内容",
      content: [
        p(
          t("每条 = 上位概括词 + 具体内容。", "strong"),
          t("概括词在前、具体内容在后，条与条之间句式统一，读起来像一组并列的条目。"),
        ),
        plain(
          "归纳概括类不写总括句。两套方法样本在这一点上一致：归纳类答案都直接列条目，把开头的总括/阐释句留给综合分析。",
        ),
        plain(
          "也不写引入语。不要出现「针对以上问题，概括如下」「主要有以下几个方面」这类不产生采分点的句子。",
        ),
      ],
    },
    {
      id: "slm-06-flow",
      type: "flow",
      title: "五步作答",
      steps: [
        {
          title: "审题锁范围",
          description: "圈动词、名词、材料范围、字数和条数要求，确认只答哪一种要素。",
        },
        {
          title: "逐段找点",
          description: "带着题干主题词读，把相关句全部圈出来，先求全不求精。",
        },
        {
          title: "合并同类",
          description: "同义、同主体的点合并；合并时保留材料原词，不换说法。",
        },
        {
          title: "选概括词",
          description: "每条选一个来自材料的上位词做开头，各条句式保持一致。",
        },
        {
          title: "按材料骨架排序",
          description: "按材料行文顺序或总分层次排列，不为了好看另造逻辑。",
        },
      ],
    },
    {
      id: "slm-06-q1",
      type: "example-reveal",
      title: "自测 4 · 总括句",
      source: "本教程自测",
      isRealQuestion: false,
      wrongNotebookEligible: false,
      stem: "归纳概括题的答案，需要先写一句总括句吗？",
      options: [
        { key: "A", text: "必须写，不写会扣分" },
        { key: "B", text: "可写可不写，看个人习惯" },
        { key: "C", text: "不写，直接列条目" },
        { key: "D", text: "超过 200 字才需要写" },
      ],
      answer: "C",
      analysis: [
        plain(
          "归纳概括类不写总括句，采分点在具体内容上；综合分析类才必须有总括/阐释句。",
        ),
      ],
    },
  ],
};

const SLM07: RawPage = {
  id: "slm-07",
  nodeId: "slm-node-07",
  title: "综合分析题",
  subtitle: "梳理材料中的分析 · 按偏向展开 · 得分在为什么",
  accessLevel: "free",
  accessible: true,
  sectionNav: {
    title: "本页",
    items: [
      { id: "slm-07-nav-1", label: "核心认知", targetBlockId: "slm-07-prose" },
      { id: "slm-07-nav-2", label: "总括句", targetBlockId: "slm-07-total" },
      { id: "slm-07-nav-3", label: "按偏向展开", targetBlockId: "slm-07-compare" },
      { id: "slm-07-nav-4", label: "作答顺序", targetBlockId: "slm-07-flow" },
      { id: "slm-07-nav-5", label: "3W 说明", targetBlockId: "slm-07-warning" },
    ],
  },
  blocks: [
    {
      id: "slm-07-prose",
      type: "prose",
      title: "分析，是梳理材料里别人的分析",
      paragraphs: [
        p(
          t("综合分析题的「分析」不是让你发表个人看法。", "strong"),
          t("题干给的是一个现象或一句话，材料里已经有人说清楚了它是什么、为什么、有什么影响。"),
        ),
        plain(
          "你的任务是把这些现成的分析找出来，按顺序串成一段有逻辑的话。脱离材料谈感想，写得再有道理也不进采分点。",
        ),
      ],
    },
    {
      id: "slm-07-total",
      type: "key-point",
      title: "必须有总括 / 阐释句（两版一致）",
      points: [
        {
          content: p(
            t("开头先交代对象是什么：", "strong"),
            t("用一句话解释题干那句话或那个现象的含义，这就是总括/阐释句。"),
          ),
        },
        {
          content: p(
            t("总括句不是表态：", "strong"),
            t("多数「理解」类题目，作答对象本身成立，只做描述性解释，不急着判断对错。"),
          ),
        },
        {
          content: p(
            t("这是题型差异：", "strong"),
            t("两套方法样本一致——综合分析都写总括/阐释句，归纳概括都不写。"),
          ),
        },
      ],
    },
    {
      id: "slm-07-compare",
      type: "compare",
      title: "按材料偏向选展开角度",
      leftTitle: "材料单向（偏正 / 偏负）",
      rightTitle: "材料辩证（有正有反）",
      leftItems: [
        {
          content: p(t("偏正：", "strong"), t("写意义、好处、价值。")),
        },
        {
          content: p(t("偏负：", "strong"), t("写危害、原因。")),
        },
        {
          content: plain("材料有什么角度就写什么角度，没有的角度不硬编。"),
        },
        {
          content: p(
            t("最后按材料收束：", "strong"),
            t("材料有对策再抄，没有就一句话收尾。"),
          ),
        },
      ],
      rightItems: [
        {
          content: plain("正反两面都写，最后给一句结论。"),
        },
        {
          content: p(
            t("两面性表述：", "strong"),
            t(
              "材料有现成的两面性表述就照用；材料没有时，可以用「有利有弊」「一分为二」这类常用表述，但不要展开成个人评论。",
            ),
          ),
        },
        {
          content: plain("结尾有对策就抄对策，没有就用一句话收束。"),
        },
      ],
    },
    {
      id: "slm-07-flow",
      type: "flow",
      title: "综合分析作答顺序",
      steps: [
        {
          title: "定对象",
          description: "找到题干那句话或现象在材料里的位置，读懂上下文原意。",
        },
        {
          title: "写总括 / 阐释句",
          description: "用一句话说明它是什么，放在答案开头。",
        },
        {
          title: "判偏向",
          description: "看材料整体偏正、偏负，还是正反都有，决定展开角度。",
        },
        {
          title: "串「为什么」",
          description: "把材料里的意义、危害、原因句按偏向串起来，这是得分主体。",
        },
        {
          title: "收束",
          description: "材料有对策就照抄；没有就一句话收尾，不反推对策。",
        },
      ],
    },
    {
      id: "slm-07-warning",
      type: "callout",
      variant: "warning",
      title: "⚠️ 3W 十六字方针：未复现，不作为框架",
      content: [
        plain(
          "有一种说法把综合分析写成「是什么 → 为什么 → 怎么办」的固定三段（3W），要求按「中、好、坏、策」依次排列。",
        ),
        p(
          t("在现有综合分析答案样本中，这一框架没有被复现：", "strong"),
          t("样本分别按题干主体分栏、按句子成分拆解，都不是 3W。"),
        ),
        plain(
          "所以本教程只把 3W 当参考，不教成模板；也不要因为答案没按 3W 写就判扣分。真正稳定的要求是：有总括句、按材料偏向展开、得分重点在「为什么」。",
        ),
      ],
    },
    {
      id: "slm-07-why",
      type: "key-point",
      title: "得分重点在「为什么」",
      points: [
        {
          content: p(
            t("为什么是主体：", "strong"),
            t("意义、危害、原因占分最多，要把材料里的分析句写足。"),
          ),
        },
        {
          content: p(
            t("是什么只要一句：", "strong"),
            t("总括/阐释句点到为止，不要展开成背景介绍。"),
          ),
        },
        {
          content: p(
            t("怎么办不是重点：", "strong"),
            t("材料有对策照抄，没有不要反推；一句话收束即可。"),
          ),
        },
      ],
    },
    {
      id: "slm-07-q1",
      type: "example-reveal",
      title: "自测 5 · 得分重点",
      source: "本教程自测",
      isRealQuestion: false,
      wrongNotebookEligible: false,
      stem: "综合分析题的得分重点在哪一部分？",
      options: [
        { key: "A", text: "是什么（名词解释）" },
        { key: "B", text: "为什么（意义 / 危害 / 原因）" },
        { key: "C", text: "怎么办（对策）" },
        { key: "D", text: "字数与卷面" },
      ],
      answer: "B",
      analysis: [
        plain(
          "「为什么」是得分主体；「是什么」一句总括即可，「怎么办」有对策就抄、没有就一句话收束。",
        ),
      ],
    },
  ],
};

const SLM08: RawPage = {
  id: "slm-08",
  nodeId: "slm-node-08",
  title: "对策启示题",
  subtitle: "三种来源 · 五步作答 · 名词变动词",
  accessLevel: "free",
  accessible: true,
  sectionNav: {
    title: "本页",
    items: [
      { id: "slm-08-nav-1", label: "必须有来源", targetBlockId: "slm-08-prose" },
      { id: "slm-08-nav-2", label: "三种来源", targetBlockId: "slm-08-table" },
      { id: "slm-08-nav-3", label: "五步作答", targetBlockId: "slm-08-flow" },
      { id: "slm-08-nav-4", label: "改写要点", targetBlockId: "slm-08-tip" },
    ],
  },
  blocks: [
    {
      id: "slm-08-prose",
      type: "prose",
      title: "对策不能凭空想，必须有来源",
      paragraphs: [
        p(
          t("对策启示题看似开放，实际上每一条都要能在材料里找到出处。", "strong"),
          t("题干问「提出对策」「谈谈启示」，答案仍受材料约束。"),
        ),
        plain(
          "材料给现成做法就概括，给案例经验就借鉴，只给问题就反推。三种来源之外自己编的内容，不得分。",
        ),
      ],
    },
    {
      id: "slm-08-table",
      type: "table",
      title: "三种对策来源",
      columns: ["来源", "材料里长什么样", "怎么处理"],
      rows: [
        [
          "概括",
          "现成做法：某人说了什么、某地做了什么、文件怎么规定",
          "直接抄，保留原词",
        ],
        ["借鉴", "别处的成功案例、经验做法", "转化成自己的对策，保留关键做法"],
        ["提出", "只给了问题、困难、不足", "把问题反过来写，名词变动词"],
      ],
    },
    {
      id: "slm-08-flow",
      type: "flow",
      title: "五步作答",
      steps: [
        {
          title: "锁范围",
          description: "看清题干问的是哪则材料、哪个对象、几条对策。",
        },
        {
          title: "找现成对策",
          description: "材料里直接给出的做法，照抄，不换说法。",
        },
        {
          title: "找可借鉴经验",
          description: "案例中的成功做法，转化成针对本题对象的表述。",
        },
        {
          title: "问题反推",
          description: "材料只有问题没有对策时，把问题反过来写成对策。",
        },
        {
          title: "整理输出",
          description: "合并同类、宁多勿少，一条只说一件事。",
        },
      ],
    },
    {
      id: "slm-08-tip",
      type: "tip",
      variant: "tip",
      title: "改写要点：别把关键词改没",
      content: [
        p(
          t("材料里有的对策，不要重写。", "strong"),
          t("改话容易把关键词改没，直接抄更安全。"),
        ),
        plain(
          "问题反过来说，名词变动词：「缺乏资金」→「加大资金投入」；「道路不通」→「打通道路」。",
        ),
        plain(
          "一条对策太长可以拆成两条，增加得分机会；但不要为凑条数把一句话拆成两句空话。",
        ),
      ],
    },
    {
      id: "slm-08-warning",
      type: "callout",
      variant: "warning",
      title: "❌ 常见误区：自己编对策",
      content: [
        p(
          t("材料既没有问题也没有对策时，不能自己编。", "strong"),
          t("对策必须有来源；编出来的内容不得分，还占字数。"),
        ),
        plain(
          "同理，不要写「借鉴 XX 经验」「参考 XX 模式」这类没有采分点的过渡句，除非题干明确要求。",
        ),
      ],
    },
    {
      id: "slm-08-q1",
      type: "example-reveal",
      title: "自测 6 · 对策来源",
      source: "本教程自测",
      isRealQuestion: false,
      wrongNotebookEligible: false,
      stem: "材料里既没有问题也没有对策时，可以自己编一条对策吗？",
      options: [
        { key: "A", text: "可以，只要看起来合理" },
        { key: "B", text: "不能，对策必须有来源" },
        { key: "C", text: "可以，但要写得具体" },
        { key: "D", text: "可以，字数够就行" },
      ],
      answer: "B",
      analysis: [
        plain(
          "对策的三个来源都来自材料：概括现成做法、借鉴案例经验、问题反推。三者都没有时，不编。",
        ),
      ],
    },
  ],
};

const SLM09: RawPage = {
  id: "slm-09",
  nodeId: "slm-node-09",
  title: "公文写作题",
  subtitle: "文种格式 · 正文四段 · 格式优先级",
  accessLevel: "free",
  accessible: true,
  sectionNav: {
    title: "本页",
    items: [
      { id: "slm-09-nav-1", label: "格式与要点", targetBlockId: "slm-09-prose" },
      { id: "slm-09-nav-2", label: "文种格式表", targetBlockId: "slm-09-formats" },
      { id: "slm-09-nav-3", label: "正文四段", targetBlockId: "slm-09-structure" },
      { id: "slm-09-nav-4", label: "格式优先级", targetBlockId: "slm-09-priority" },
      { id: "slm-09-nav-5", label: "语言风格", targetBlockId: "slm-09-language" },
      { id: "slm-09-nav-6", label: "五把钥匙", targetBlockId: "slm-09-warning" },
    ],
  },
  blocks: [
    {
      id: "slm-09-prose",
      type: "prose",
      title: "公文题 = 格式分 + 要点分",
      paragraphs: [
        p(
          t("公文写作不是自由作文：", "strong"),
          t("先看文种，再定格式，最后按写作目的从材料里选要点。"),
        ),
        plain(
          "格式是最容易丢的分，也最容易补。拿到题先查文种要不要标题、称谓、落款，再动笔。",
        ),
        plain(
          "正文内容仍然来自材料。文种决定写什么、按什么顺序写，不决定可以编什么。",
        ),
      ],
    },
    {
      id: "slm-09-formats",
      type: "table",
      title: "文种格式要素表",
      columns: ["文种", "标题", "称谓", "落款"],
      rows: [
        ["报告、通告、意见、通知", "✓", "✓", "✓"],
        ["倡议书、公开信、宣传稿", "✓", "✓", "✓"],
        ["经验发言稿、事件处理发言稿", "✓", "✓", "✗"],
        ["短评、新闻稿、提纲", "✓", "✗", "✗"],
        ["调查问卷、活动方案", "✓", "✗", "✗"],
        ["编者按、内容要点", "✗", "✗", "✗"],
        ["不要求格式", "可有可无", "✗", "✗"],
      ],
    },
    {
      id: "slm-09-structure",
      type: "table",
      title: "正文四段结构",
      columns: ["段", "写什么", "要求"],
      rows: [
        ["一", "背景、问题或成绩", "高度概括，不展开"],
        ["二", "原因、危害或意义", "简化分析，一两句"],
        ["三", "对策", "绝大多数应用文以对策为主，写细写具体"],
        ["四", "结尾", "号召、展望、总结或评价，一句话收住"],
      ],
    },
    {
      id: "slm-09-priority",
      type: "key-point",
      title: "格式优先级：三种题干，三种写法",
      points: [
        {
          content: p(
            t("要求「格式正确」「符合文体要求」：", "strong"),
            t("标题、称谓、落款、日期四点全写。"),
          ),
        },
        {
          content: p(
            t("没有任何格式要求：", "strong"),
            t("标题必写；称谓、落款可写但不必求全，汇报总结类尤其可省。"),
          ),
        },
        {
          content: p(
            t("明示「不必考虑格式」：", "strong"),
            t("标题仍然必须有。"),
          ),
        },
        {
          content: p(
            t("标题写法：", "strong"),
            t("题目给定就照抄；没给就写「关于 XX 的 XX（文种）」。"),
          ),
        },
      ],
    },
    {
      id: "slm-09-language",
      type: "key-point",
      title: "语言风格跟着行文方向走",
      points: [
        {
          content: p(
            t("上行文（对上级）：", "strong"),
            t("用「请指示」「请批示」，语气克制。"),
          ),
        },
        {
          content: p(
            t("平行文：", "strong"),
            t("题干要求生动、号召、感染力时，结尾做简单号召或祝福，结合主题词。"),
          ),
        },
        {
          content: p(
            t("下行文（对下级）：", "strong"),
            t("带命令、要求，措辞明确。"),
          ),
        },
      ],
    },
    {
      id: "slm-09-warning",
      type: "callout",
      variant: "warning",
      title: "⚠️ 五把钥匙：参考，不写成硬规则",
      content: [
        plain(
          "有说法用「讲逻辑、讲顺序、讲过渡、讲故事、讲规矩」五把钥匙给公文分层。",
        ),
        p(
          t("现有公文答案样本里没有出现这套命名，也未复现固定用法。", "strong"),
          t("本教程只把它当检查清单：写完看层次是否清楚。"),
        ),
        plain(
          "真正可执行的要求是：按文种定格式、按四段搭结构、以对策为主、结尾收住。不要为了套钥匙把材料顺序打乱。",
        ),
      ],
    },
    {
      id: "slm-09-q1",
      type: "example-reveal",
      title: "自测 7 · 倡议书落款",
      source: "本教程自测",
      isRealQuestion: false,
      wrongNotebookEligible: false,
      stem: "写一份倡议书，需不需要落款？",
      options: [
        { key: "A", text: "需要，落款是必备格式要素" },
        { key: "B", text: "不需要，倡议书不讲格式" },
        { key: "C", text: "只有题目明确要求时才写" },
        { key: "D", text: "只能用个人名义落款" },
      ],
      answer: "A",
      analysis: [
        plain(
          "倡议书、公开信、宣传稿的标题、称谓、落款三项都要写；只有「不要求格式」的文体才可省。",
        ),
      ],
    },
  ],
};

const SLM10: RawPage = {
  id: "slm-10",
  nodeId: "slm-node-10",
  title: "双视角：小马哥 vs 白鹭",
  subtitle: "结构固定 vs 结构随题干 · 有据分歧 · 两版一致",
  accessLevel: "free",
  accessible: true,
  sectionNav: {
    title: "本页",
    items: [
      { id: "slm-10-nav-1", label: "一句话对照", targetBlockId: "slm-10-compare" },
      { id: "slm-10-nav-2", label: "三条分歧", targetBlockId: "slm-10-diff" },
      { id: "slm-10-nav-3", label: "三条一致", targetBlockId: "slm-10-same" },
      { id: "slm-10-nav-4", label: "我该学哪版", targetBlockId: "slm-10-accordion" },
      { id: "slm-10-nav-5", label: "诚实边界", targetBlockId: "slm-10-boundary" },
    ],
  },
  blocks: [
    {
      id: "slm-10-compare",
      type: "compare",
      title: "一句话对照",
      leftTitle: "小马哥：结构固定、要素融合",
      rightTitle: "白鹭：结构随题干、要素分栏",
      leftItems: [
        {
          content: plain("不管题干怎么问，每条都是「上位概括词 + 具体做法」。"),
        },
        {
          content: plain("举措和成效融在一条里，一条读完就是一件事。"),
        },
      ],
      rightItems: [
        {
          content: plain("题干有几个要素、对象、主体，就分几栏，栏与栏对齐。"),
        },
        {
          content: plain("举措与成效分栏配对：举措 1 对成效 1。"),
        },
      ],
    },
    {
      id: "slm-10-diff",
      type: "table",
      title: "三条有据分歧",
      columns: ["分歧", "小马哥", "白鹭"],
      rows: [
        ["举措与成效", "融合在一条内", "分栏配对，标签明确"],
        ["多要素题（如问题及建议）", "仍按统一结构写", "直接配对：问题… 建议…"],
        ["答案结构来源", "固定，一律概括词 + 做法", "由题干决定，几个要素分几栏"],
      ],
    },
    {
      id: "slm-10-same",
      type: "table",
      title: "三条两版一致",
      columns: ["环节", "两版一致的做法", "说明"],
      rows: [
        [
          "总括句",
          "归纳概括都不写；综合分析都必须写",
          "按题型分，不是按版本分",
        ],
        ["概括词句式", "各条概括词字数、结构整齐", "都要求统一句式"],
        [
          "引入语",
          "都直接列要点",
          "不写「针对以上问题，提出如下对策」",
        ],
      ],
    },
    {
      id: "slm-10-accordion",
      type: "accordion",
      title: "我该学哪一版",
      items: [
        {
          title: "常漏点、答得干",
          summary: "→ 先用小马哥",
          content: [
            plain(
              "固定结构能保证每条都有概括词和具体做法，先解决「写不全」；熟练后再考虑分栏。",
            ),
          ],
        },
        {
          title: "要点齐但平淡、字数不够",
          summary: "→ 试白鹭",
          content: [
            plain(
              "按题干要素分栏、举措成效配对，能把同一批要点铺开，答案更饱满；但注意别把栏分得过细。",
            ),
          ],
        },
        {
          title: "想混着用",
          summary: "→ 先定栏目，再套结构",
          content: [
            plain(
              "多要素题先按题干把栏目定好，每栏内部仍用「概括词 + 具体内容」；不要一半分栏一半融合。",
            ),
          ],
        },
      ],
    },
    {
      id: "slm-10-boundary",
      type: "callout",
      variant: "note",
      title: "诚实边界：不为凑对照编造差异",
      content: [
        plain(
          "两版在总括句、概括词句式、不写引入语上是一致的。比较时如果某环节其实相同，就直说「此处两版一致」。",
        ),
        plain(
          "归并是否按「交通 / 人才 / 产业 / 民生」固定领域、字数是否必须 85%–95%、3W 是否必套，这些在现有答案样本中都没有复现，不作为分歧，也不作为规则。",
        ),
      ],
    },
    {
      id: "slm-10-q1",
      type: "example-reveal",
      title: "自测 8 · 最核心差异",
      source: "本教程自测",
      isRealQuestion: false,
      wrongNotebookEligible: false,
      stem: "小马哥版与白鹭版最核心的差异是什么？",
      options: [
        { key: "A", text: "概括词是否必须来自材料" },
        { key: "B", text: "答案结构的来源：固定结构 vs 随题干分栏" },
        { key: "C", text: "是否写总括句" },
        { key: "D", text: "字数要求不同" },
      ],
      answer: "B",
      analysis: [
        plain(
          "两版都要求概括词来自材料、按题型决定总括句；真正的分歧在结构来源：小马哥固定「概括词 + 做法」，白鹭按题干要素分栏。",
        ),
      ],
    },
  ],
};

const SLM11: RawPage = {
  id: "slm-11",
  nodeId: "slm-node-11",
  title: "袁东总纲：累进四类文",
  subtitle: "文无定式 · 四类文判据 · 判分动作",
  accessLevel: "free",
  accessible: true,
  sectionNav: {
    title: "本页",
    items: [
      { id: "slm-11-nav-1", label: "文无定式", targetBlockId: "slm-11-first" },
      { id: "slm-11-nav-2", label: "累进四类文", targetBlockId: "slm-11-scores" },
      { id: "slm-11-nav-3", label: "三种文体", targetBlockId: "slm-11-genre" },
      { id: "slm-11-nav-4", label: "判分动作", targetBlockId: "slm-11-flow" },
      { id: "slm-11-nav-5", label: "禁用术语", targetBlockId: "slm-11-ban" },
    ],
  },
  blocks: [
    {
      id: "slm-11-first",
      type: "prose",
      title: "第一原则：文无定式",
      paragraphs: [
        p(
          t("公式是想不出怎么写时的备用工具，", "strong"),
          t("不是评分标准。你有更好的衔接、更好的结构，就用更好的，不因为偏离公式扣分。"),
        ),
        plain(
          "所以批改顺序永远是：先看论证是否成立、结构是否自洽，再看「像不像公式」。只有结构撑不住、明显写不下去时，才建议用公式保底。",
        ),
        plain(
          "下面所有模板都建立在这条之上。模板管「不跑题、有话说」，不管「必须这么写」。",
        ),
      ],
    },
    {
      id: "slm-11-scores",
      type: "table",
      title: "累进四类文：分数段与判据",
      columns: ["档次", "分数", "判据", "怎么进这一档"],
      rows: [
        [
          "一类文",
          "30–40",
          "二类文基础 + 分论点论证写得好",
          "每段论证有影响、有问题、有回扣，论点被证住",
        ],
        [
          "二类文",
          "20–30",
          "三类文基础 + 开头、结尾写得好",
          "开头 4 步、结尾 3 步齐全，首尾呼应",
        ],
        [
          "三类文",
          "10–20",
          "标题 + 开头（前+后）+ 总论点 + 分论点正确",
          "四个位置指向同一件事，主题词没丢",
        ],
        [
          "四类文",
          "0–10",
          "跑题",
          "主题词没扣住，或立场与题干相反",
        ],
      ],
      caption:
        "累进制：先过三类门槛，再看开头结尾升二类，最后看分论点论证升一类；不是四项打分相加。",
    },
    {
      id: "slm-11-criterion",
      type: "callout",
      variant: "note",
      title: "四类文的判据只有一个：跑题",
      content: [
        p(
          t("四类文不是「没按公式写」，", "strong"),
          t("是「跑题」。结构自洽、论点立得住的文章，即使完全不用模板，也不进四类。"),
        ),
        plain("反过来，套了模板但主题词跑偏，仍然按四类处理。"),
      ],
    },
    {
      id: "slm-11-genre",
      type: "table",
      title: "三种文体：按论证重心分",
      columns: ["文体", "论证重心", "标题公式"],
      rows: [
        ["政论文", "影响", "总论点 + 影响"],
        ["策论文", "对策", "总论点 + 对策"],
        ["议论文", "对策 + 影响，最好都写", "总论点 + 对策 + 影响"],
      ],
      caption:
        "文体决定后面一切：分论点找什么角度、怎么包装，都按文体分流。题干不限文体时，写成议论文形式最稳。",
    },
    {
      id: "slm-11-flow",
      type: "flow",
      title: "判分动作：六步定档",
      steps: [
        {
          title: "判主题类型",
          description:
            "先数题干关键词：单主题、双主题还是多主题；双主题再判 AB 型还是 ABC 型。",
        },
        {
          title: "判跑题",
          description: "题干主题词有没有进标题和总论点，立场有没有偏。",
        },
        {
          title: "逐段核对模板",
          description: "AB 型对 A→B / B→A / A+B；ABC 型对 A→C / B→C / A+B→C。",
        },
        {
          title: "看开头结尾",
          description: "开头 4 步、结尾 3 步是否齐，首尾是否呼应。",
        },
        {
          title: "看分论点论证",
          description: "论证 5 步是否落全，有没有只举未证。",
        },
        {
          title: "定档给分",
          description: "按累进顺序落到一类 / 二类 / 三类 / 四类，再给具体分数段。",
        },
      ],
    },
    {
      id: "slm-11-ban",
      type: "callout",
      variant: "warning",
      title: "⚠️ 禁用通用文章结构术语下判语",
      content: [
        plain(
          "批改大作文不要说「分分总」「总分总」「并列式」「递进式」。这些通用文章学术语和双主题模板不对应，会直接误判。",
        ),
        p(
          t("错误：", "strong"),
          t("「你的结构是分分总，第三段是总结，重复了前两段。」"),
        ),
        p(
          t("正确：", "strong"),
          t(
            "「你用的是 ABC 型，A→C / B→C / A+B→C 三层规范；但第 4 段作为 A+B→C 这一层，讲完机制后又重说了一遍，段内自我重复。」",
          ),
        ),
        plain("判语必须落到「主题类型 + 模板层次」，而不是文章学结构。"),
      ],
    },
    {
      id: "slm-11-q1",
      type: "example-reveal",
      title: "自测 9 · 四类文判据",
      source: "本教程自测",
      isRealQuestion: false,
      wrongNotebookEligible: false,
      stem: "按袁东的累进四类文，一篇作文被定为四类文，最直接的判据是什么？",
      options: [
        { key: "A", text: "没有使用「以」字标题" },
        { key: "B", text: "分论点没有写够三条" },
        { key: "C", text: "跑题" },
        { key: "D", text: "字数不足或卷面不整洁" },
      ],
      answer: "C",
      analysis: [
        plain(
          "四类文的判据是跑题。没按公式写但结构自洽、论点立得住，不进四类；套了模板却跑题，仍按四类处理。",
        ),
      ],
    },
  ],
};

const SLM12: RawPage = {
  id: "slm-12",
  nodeId: "slm-node-12",
  title: "主题类型：单/双/多与 AB/ABC",
  subtitle: "单/双/多 · AB 与 ABC · 四种模板",
  accessLevel: "free",
  accessible: true,
  sectionNav: {
    title: "本页",
    items: [
      { id: "slm-12-nav-1", label: "判主题类型", targetBlockId: "slm-12-flow" },
      { id: "slm-12-nav-2", label: "AB 与 ABC", targetBlockId: "slm-12-compare" },
      { id: "slm-12-nav-3", label: "四种模板", targetBlockId: "slm-12-templates" },
      { id: "slm-12-nav-4", label: "第 4 段不是总结", targetBlockId: "slm-12-4th" },
      { id: "slm-12-nav-5", label: "第三层两种问题", targetBlockId: "slm-12-third" },
    ],
  },
  blocks: [
    {
      id: "slm-12-flow",
      type: "flow",
      title: "第一步：判主题类型",
      steps: [
        {
          title: "数关键词",
          description:
            "题干里有几个核心概念：1 个是单主题，2 个是双主题，一般 3 个是多主题。",
        },
        {
          title: "单主题 → 多维度展开",
          description: "围绕一个词，从不同层面拆开写，不硬凑第二、第三个概念。",
        },
        {
          title: "双主题 → 再判 AB / ABC",
          description: "看两个概念之外，题干里还有没有第三个大目标。",
        },
        {
          title: "多主题 → 打组合拳",
          description: "几个词按题干给的关系组合写，不平均分配篇幅。",
        },
      ],
    },
    {
      id: "slm-12-compare",
      type: "compare",
      title: "双主题再分两类：看作用方向",
      leftTitle: "AB 型：A、B 互为对象",
      rightTitle: "ABC 型：A、B 共同作用于 C",
      leftItems: [
        { content: plain("判据：题干只有两个概念，没有第三个目标。") },
        {
          content: plain(
            "例：「守正与创新」——守正让创新有根，创新让守正有活力。",
          ),
        },
        {
          content: p(
            t("模板：", "strong"),
            t("A→B 的影响 / B→A 的影响 / A+B 怎么干。"),
          ),
        },
      ],
      rightItems: [
        {
          content: plain(
            "判据：题干除 A、B 外，还有一个「大目标」性质的词。",
          ),
        },
        {
          content: plain(
            "C 常见：共同富裕、社会文明、乡村振兴、高质量发展、中国式现代化。",
          ),
        },
        {
          content: p(
            t("模板：", "strong"),
            t("A→C 的影响 / B→C 的影响 / A+B→C 怎么干。"),
          ),
        },
      ],
    },
    {
      id: "slm-12-c",
      type: "callout",
      variant: "note",
      title: "C 怎么认：找题干里的大目标",
      content: [
        plain(
          "例：题干给「现代与传统」，又说「文明之所以文明……」，这里 A=传统、B=现代、C=社会文明，属 ABC 型。",
        ),
        plain(
          "如果两个概念可以直接互相说明（守正让创新有根），找不到第三个目标，就是 AB 型。",
        ),
      ],
    },
    {
      id: "slm-12-templates",
      type: "table",
      title: "四种模板：结构对照",
      columns: ["类型", "模板 1", "模板 2"],
      rows: [
        [
          "AB",
          "A→B 有什么影响；B→A 有什么影响；A+B 结合起来怎么干",
          "A→B 有什么正面影响；A→B 有什么负面影响；A+B 结合起来怎么干",
        ],
        [
          "ABC",
          "A→C 有什么影响；B→C 有什么影响；A+B→C 应该怎么干",
          "要实现 C，必须先把 A 干好；要实现 C，必须先把 B 干好；要实现 C，还必须 A+B 一起干",
        ],
      ],
      caption:
        "模板 1 适合题干直接给了现成说法；模板 2 适合从目标倒推。四种都是可用结构，不存在哪个更标准。",
    },
    {
      id: "slm-12-tip",
      type: "tip",
      variant: "tip",
      title: "两路式：模板 2 的反面写法",
      content: [
        plain(
          "两路式写成「只有 A 没有 B 会怎样 / 只有 B 没有 A 会怎样 / A+B 一起会怎样」。",
        ),
        plain(
          "它和 ABC 模板 2 是同一组论点的正反两种说法：模板 2 从「要实现 C 必须……」正面写，两路式从「缺了会……」反面写。选一个写透，不要两种混着写。",
        ),
      ],
    },
    {
      id: "slm-12-4th",
      type: "callout",
      variant: "warning",
      title: "ABC 第 4 段是独立层次，不是总结段",
      content: [
        p(
          t("三层分别是：", "strong"),
          t("A→C（第 2 段）、B→C（第 3 段）、A+B→C（第 4 段）。"),
        ),
        plain(
          "第 4 段不是「把前两段重说一遍」，也不是结尾总结，而要写 A 与 B 如何相互作用、共同作用于 C。",
        ),
        plain(
          "它长得像总结，是因为前两段是并列主体、第 4 段收在一起；但在 ABC 型里，这是一个独立的论点层次。",
        ),
      ],
    },
    {
      id: "slm-12-third",
      type: "compare",
      title: "第 4 段没写好，是两种不同的问题",
      leftTitle: "A+B→C 展开不足",
      rightTitle: "段内自我重复",
      leftItems: [
        {
          content: plain(
            "表现：只写「两者都重要、缺一不可」，没有写 A 给 B 什么、B 给 A 什么。",
          ),
        },
        {
          content: p(
            t("定性：", "strong"),
            t("层次还在，只是这一层内容空，属层次质量问题，不是「分分总」。"),
          ),
        },
        {
          content: plain(
            "处理：补互动机制，写清 A 与 B 各自给对方什么、合起来又多了什么。",
          ),
        },
      ],
      rightItems: [
        {
          content: plain("表现：写了互动机制，随后又换词把同一意思重说一遍。"),
        },
        {
          content: p(
            t("定性：", "strong"),
            t("层次还在，属段内重复；同样是层次质量问题，不是结构类型问题。"),
          ),
        },
        {
          content: plain("处理：删掉重复句，保留讲机制的那一层。"),
        },
      ],
    },
    {
      id: "slm-12-q1",
      type: "example-reveal",
      title: "自测 10 · ABC 第 4 段",
      source: "本教程自测",
      isRealQuestion: false,
      wrongNotebookEligible: false,
      stem: "ABC 型作文的第 4 段（A+B→C）应该写成什么？",
      options: [
        { key: "A", text: "把前两段的意思总结一遍" },
        { key: "B", text: "A 与 B 如何共同作用于 C 的独立层次" },
        { key: "C", text: "重申标题的结尾段" },
        { key: "D", text: "另起一个与 A、B 无关的新论点" },
      ],
      answer: "B",
      analysis: [
        plain(
          "第 4 段是 A+B→C 这一独立层次，要写两者的相互作用机制；它既不是总结段，也不是结尾。",
        ),
      ],
    },
  ],
};

const SLM13: RawPage = {
  id: "slm-13",
  nodeId: "slm-node-13",
  title: "标题、总论点与开头",
  subtitle: "标题等式 · 影响三法 · 开头 4 步 + 6 种写法",
  accessLevel: "free",
  accessible: true,
  sectionNav: {
    title: "本页",
    items: [
      { id: "slm-13-nav-1", label: "标题等式", targetBlockId: "slm-13-eq" },
      { id: "slm-13-nav-2", label: "影响三法", targetBlockId: "slm-13-parts" },
      { id: "slm-13-nav-3", label: "「以」字模板", targetBlockId: "slm-13-templates" },
      { id: "slm-13-nav-4", label: "开头 4 步", targetBlockId: "slm-13-open" },
      { id: "slm-13-nav-5", label: "6 种写法", targetBlockId: "slm-13-six" },
    ],
  },
  blocks: [
    {
      id: "slm-13-eq",
      type: "prose",
      title: "标题 = 总论点 = 开头最后一句 = 对策 + 影响",
      paragraphs: [
        p(
          t("三个位置写同一句话：", "strong"),
          t("标题、总论点、开头最后一句，意思必须一致，且都落成「对策 + 影响」。"),
        ),
        plain(
          "对策偏微观，落到具体动作；影响偏宏观，落到效果或局面。两者都虚或都实，读者就看不出你的主张。",
        ),
        plain(
          "双保险：题干关键词没写进标题的，尽量塞进总论点，两处合起来覆盖题干。",
        ),
      ],
    },
    {
      id: "slm-13-parts",
      type: "table",
      title: "对策与影响怎么写",
      columns: ["部分", "写法", "例"],
      rows: [
        [
          "对策",
          "动词 + 事情；动词 + 主题词",
          "以「三化」破局；筑牢产业根基",
        ],
        [
          "影响·主体法",
          "对谁有影响：个人、企业、社会、国家",
          "让消费者吃得放心",
        ],
        [
          "影响·关键词法",
          "对哪个词有影响：直接落在题干主题词上",
          "让便捷与安心同行",
        ],
        [
          "影响·万能影响",
          "背一句通用影响，考场直接用",
          "开创发展新局面；推动高质量发展",
        ],
      ],
      caption: "判断对策还是影响，看落点：偏微观是对策，偏宏观是影响。",
    },
    {
      id: "slm-13-dual",
      type: "tip",
      variant: "tip",
      title: "双保险：题干词别丢",
      content: [
        plain(
          "题干出现一句话加主题句时，主题句的内容更重要。标题装不下的关键词，写进总论点。",
        ),
        plain(
          "检查方法：把标题和总论点连起来读一遍，题干的关键词是否都出现了。",
        ),
      ],
    },
    {
      id: "slm-13-templates",
      type: "key-point",
      title: "6 个「以」字标题模板",
      points: [
        { content: plain("以 XX（主题词）+ 万能影响") },
        { content: plain("以 XX 破题，答好 XX 答卷") },
        { content: plain("以 XX 破局，促 XX 发展行远") },
        { content: plain("以 XX 为笔，绘 XX 长卷") },
        { content: plain("以 XX 之光，照 XX 之路") },
        { content: plain("以 XX 破题，绘 XX 新篇") },
      ],
    },
    {
      id: "slm-13-yi",
      type: "tip",
      variant: "tip",
      title: "想不出动词，就用「以」",
      content: [
        plain(
          "「以」字后面直接接主题词，前面不必再找一个动词。模板只解决标题的壳，壳里的主题词仍要来自题干。",
        ),
      ],
    },
    {
      id: "slm-13-open",
      type: "flow",
      title: "开头 4 步走",
      steps: [
        {
          title: "名言警句",
          description: "来源优先级：题干 → 材料 → 自身积累。",
        },
        {
          title: "影响",
          description: "主体法、关键词法或万能影响，选一个写一句。",
        },
        {
          title: "过渡句",
          description: "万能成功类名言或个性化衔接，把话接到总论点。",
        },
        {
          title: "总论点",
          description: "对策 + 影响，与标题完全一致。",
        },
      ],
    },
    {
      id: "slm-13-six",
      type: "accordion",
      title: "6 种开头：讲义 5 式 + 单主题模板",
      items: [
        {
          title: "① 基础式",
          summary: "名言 + 影响 + 过渡 + 总论点",
          content: [
            plain(
              "名言警句 + 影响 + 过渡句 + 总论点。要素最少，先把这个写顺。",
            ),
          ],
        },
        {
          title: "② 加背景",
          summary: "名言 + 背景 + 影响 + 过渡 + 总论点",
          content: [
            plain("在名言后补一句背景，交代事情发生在什么形势下，再写影响。"),
          ],
        },
        {
          title: "③ 加问题",
          summary: "名言 + 影响 + 问题 + 过渡 + 总论点",
          content: [
            plain(
              "影响之后直接点问题，适合材料以问题为主、需要转折的题目。",
            ),
          ],
        },
        {
          title: "④ 背景 + 问题",
          summary: "名言 + 背景 + 影响 + 问题 + 过渡 + 总论点",
          content: [
            plain(
              "背景与问题都写，信息最全，篇幅也最长；注意别把开头写成两段。",
            ),
          ],
        },
        {
          title: "⑤ 成绩 + 问题",
          summary: "名言 + 背景 + 影响 + 成绩 + 问题 + 过渡 + 总论点",
          content: [
            plain(
              "先肯定成绩再转折提问题，语气稳，适合政策类主题：「近年来……有了较大提高，但……问题仍时有发生」。",
            ),
          ],
        },
        {
          title: "⑥ 单主题模板（补充）",
          summary: "背景 + 成绩 + 问题 + 过渡 + 总论点",
          content: [
            plain(
              "来自同文件 5.5 单主题模板，不是讲义 5 行之一。单主题可以直接用这一式，不写名言也能成立；名言留着更稳，看篇幅决定。",
            ),
          ],
        },
      ],
    },
    {
      id: "slm-13-dualopen",
      type: "callout",
      variant: "note",
      title: "双主题开头模板",
      content: [
        plain(
          "骨架：古语起手 → 近些年来统筹 A 与 B 的进步 → 三个「事关」排比 → A 与 B 不冲突、相互统一。",
        ),
        plain(
          "短句示例：以「历尽天华成此景，人间万事出艰辛」起手；接「近些年来，我们在统筹把握 A 与 B 方面取得了长足的进步」；再连写三个「事关……」；最后落到「A 与 B 并不冲突，二者相互统一」。",
        ),
        plain(
          "用法：把 A、B 换成题干的两个概念，按骨架自己展开，不照抄整段。AB 型可以直接套骨架；ABC 型先用 4 步走，再把骨架里的 A、B 换成题干词。",
        ),
      ],
    },
  ],
};

const SLM14: RawPage = {
  id: "slm-14",
  nodeId: "slm-node-14",
  title: "分论点与论证",
  subtitle: "来源优先级 · 按文体找角度 · 论证 5 步",
  accessLevel: "free",
  accessible: true,
  sectionNav: {
    title: "本页",
    items: [
      { id: "slm-14-nav-1", label: "来源优先级", targetBlockId: "slm-14-source" },
      { id: "slm-14-nav-2", label: "按文体找角度", targetBlockId: "slm-14-angle" },
      { id: "slm-14-nav-3", label: "包装词", targetBlockId: "slm-14-pack" },
      { id: "slm-14-nav-4", label: "论证 5 步", targetBlockId: "slm-14-argue" },
      { id: "slm-14-nav-5", label: "问题对策型", targetBlockId: "slm-14-fallback" },
    ],
  },
  blocks: [
    {
      id: "slm-14-source",
      type: "table",
      title: "分论点从哪来：优先级",
      columns: ["优先级", "来源", "怎么用"],
      rows: [
        ["1", "题干（大王）", "题干给的主题词和句子，直接拆成分论点"],
        [
          "2",
          "材料（底层思维）",
          "粗读段首段尾、高频词、关联词；中观看总分 / 分总 / 并列 / 递进；微观选词组合",
        ],
        [
          "3",
          "客观题（目标导向）",
          "作为目标导向的补充，不替代题干和材料；不要把「前面小题材料」等同于客观题",
        ],
      ],
      caption:
        "题干 > 材料 > 客观题。题干能给全就不用往下找；材料是底座，客观题只补位。",
    },
    {
      id: "slm-14-angle",
      type: "table",
      title: "按文体找角度",
      columns: ["文体", "找什么", "操作"],
      rows: [
        ["策论文", "对策", "谁来干？怎么干？干哪方面？"],
        ["政论文", "影响", "对谁有影响、对哪个词有影响"],
        ["议论文", "对策 + 影响", "两种都找，优先落对策"],
      ],
    },
    {
      id: "slm-14-pack",
      type: "table",
      title: "包装词：让分论点句式统一",
      columns: ["文体", "可用包装", "例"],
      rows: [
        [
          "策论文",
          "两个字 / 「度」 / 三个字 / 四个字",
          "着眼、考量；温度、尺度、力度；下功夫、做文章；放在心上、抓在手上",
        ],
        ["政论文", "四个字", "登山之索、开山之镐、寻图之径"],
        ["议论文", "对策和影响选一个包装", "句式统一即可，不混用两套"],
      ],
      caption:
        "包装只统一句式，不改变论点本身；同一篇里不要一会儿两个字、一会儿四个字。",
    },
    {
      id: "slm-14-argue",
      type: "flow",
      title: "论证 5 步走",
      steps: [
        {
          title: "名言警句",
          description: "万能或分主题，考场直接调用。",
        },
        {
          title: "影响",
          description:
            "先问对哪个词有影响，再问对谁有影响：微观个人 → 中观企业 / 组织 → 宏观国家 / 政府。",
        },
        {
          title: "问题",
          description: "主要来自材料；不写问题，就写不出对策的由来。",
        },
        {
          title: "对策",
          description: "材料例子改写，或调用积累的万能对策。",
        },
        {
          title: "回扣分论点",
          description: "增加句子、改写句子或调换顺序，做到首尾呼应。",
        },
      ],
    },
    {
      id: "slm-14-fallback",
      type: "compare",
      title: "有案例用事例论证，没案例用问题对策型",
      leftTitle: "有案例：事例论证",
      rightTitle: "无案例：问题对策型",
      leftItems: [
        {
          content: plain(
            "链路：（问题 +）主体 + 对策 + 影响，也可倒装成（问题 +）对策 + 影响 + 主体。",
          ),
        },
        {
          content: plain(
            "改写材料例子后，一定要点评它的对策与影响，从微观升到中观 / 宏观。",
          ),
        },
        {
          content: p(
            t("风险：", "strong"),
            t("只举未证——例子讲完没有回到论点。"),
          ),
        },
      ],
      rightItems: [
        {
          content: plain(
            "链路：金句 → 现状肯定 → 转折提问题 → 分层对策 → 回扣分论点。",
          ),
        },
        {
          content: plain(
            "分层对策按主体或层面拆：政府牵头 / 企业发力 / 社会协同。",
          ),
        },
        {
          content: p(
            t("风险：", "strong"),
            t("流于空泛——对策没有落点，读起来像口号。"),
          ),
        },
      ],
    },
    {
      id: "slm-14-material",
      type: "callout",
      variant: "warning",
      title: "问题对策型也不能完全不扣材料",
      content: [
        plain(
          "真题通常要求「参考给定资料」。用问题对策型时，现状肯定与问题诊断尽量取自材料，外部素材只补位。",
        ),
        plain(
          "材料已经给了充分案例，就仍优先用事例论证。问题对策型是没案例时的兜底，不是首选。",
        ),
        plain(
          "检验：把材料盖上，这段还能不能看出是在答这道题？看不出来就是没扣材料。",
        ),
      ],
    },
    {
      id: "slm-14-q1",
      type: "example-reveal",
      title: "自测 11 · 分论点来源优先级",
      source: "本教程自测",
      isRealQuestion: false,
      wrongNotebookEligible: false,
      stem: "找分论点时，三个来源的优先级怎么排？",
      options: [
        { key: "A", text: "材料 > 题干 > 客观题" },
        { key: "B", text: "题干 > 材料 > 客观题" },
        { key: "C", text: "客观题 > 材料 > 题干" },
        { key: "D", text: "三者同等，哪个好写用哪个" },
      ],
      answer: "B",
      analysis: [
        plain(
          "题干是「大王」，材料是「小王」，客观题只做目标导向的补位。题干能给全，就不必往下找。",
        ),
      ],
    },
  ],
};

const SLM15: RawPage = {
  id: "slm-15",
  nodeId: "slm-node-15",
  title: "结尾、范文拆解与进阶档",
  subtitle: "结尾 3 步 · 范文逐段对应 · 补充段可选",
  accessLevel: "free",
  accessible: true,
  sectionNav: {
    title: "本页",
    items: [
      { id: "slm-15-nav-1", label: "结尾 3 步", targetBlockId: "slm-15-end" },
      { id: "slm-15-nav-2", label: "范文拆解", targetBlockId: "slm-15-table" },
      { id: "slm-15-nav-3", label: "进阶档", targetBlockId: "slm-15-advanced" },
      { id: "slm-15-nav-4", label: "自检清单", targetBlockId: "slm-15-checklist" },
    ],
  },
  blocks: [
    {
      id: "slm-15-end",
      type: "flow",
      title: "结尾 3 步走",
      steps: [
        {
          title: "名言警句",
          description: "万能或分主题；和开头第 1 句用同一套积累，不必另找。",
        },
        {
          title: "影响",
          description:
            "万能影响，或个性化：对哪个词、对谁有影响，仍按微观 → 中观 → 宏观。",
        },
        {
          title: "期待 / 呼吁 / 号召 / 展望 / 总结",
          description:
            "选一个收住。全段与开头首尾呼应，回到标题里的词。",
        },
      ],
    },
    {
      id: "slm-15-fanwen",
      type: "prose",
      title: "范文只用来看结构",
      paragraphs: [
        p(
          t("看《以「三化」破局预制菜困局 让便捷与安心同行》，", "strong"),
          t("只看每一段在做什么，不整篇照抄。"),
        ),
        plain(
          "它的价值是示范：标题怎么用「以」字模板、开头怎么排比、分论点怎么包装、没有案例时怎么把一段撑起来。句式可以学，内容要换成你的材料。",
        ),
      ],
    },
    {
      id: "slm-15-table",
      type: "table",
      title: "范文逐段对应",
      columns: ["位置", "范文怎么做", "对应规则"],
      rows: [
        [
          "标题",
          "以「三化」破局预制菜困局　让便捷与安心同行",
          "「以」字模板变体：以 XX 破局，促 XX 发展行远",
        ],
        [
          "开头",
          "首段用「从……到……」的排比起手，铺开早餐店、外卖、家庭餐桌、露营等场景",
          "开头 4 步：名言 / 背景 + 影响 + 过渡 + 总论点",
        ],
        [
          "分论点段（三段）",
          "三段分论点句同一句式；其中一句：「以『标准化』筑牢产业根基，破解『监管无据』难题」",
          "分论点 = 总论点 + 对策；三句句式统一，包装词不混用",
        ],
        [
          "论证段（问题对策型）",
          "以原理句「标准是产业发展的『度量衡』，也是保障安全的『防火墙』」代名言；接着写现状 / 问题、分层对策、回扣",
          "问题对策型：金句 / 原理 → 现状 / 问题 → 分层对策 → 回扣（以原理句代名言）",
        ],
        [
          "结尾",
          "名言化表述 + 影响（消费升级 / 农业现代化）+ 展望「在便捷与安心间找到平衡」",
          "结尾 3 步 + 首尾呼应，回到标题的「便捷与安心」",
        ],
      ],
      caption: "只引用范文里可核对的原句；其余按结构描述，不代写原文。",
    },
    {
      id: "slm-15-advanced",
      type: "key-point",
      title: "进阶档：可以偏离模板的三处",
      points: [
        {
          content: p(
            t("补充段可选：", "strong"),
            t("不是必需结构，缺了不扣分，有了加分；双主题或含辩证关系时效果最好。"),
          ),
        },
        {
          content: p(
            t("可省略名言警句：", "strong"),
            t("段首直接给分论点句，靠影响句撑住整段。"),
          ),
        },
        {
          content: p(
            t("可用对比论证替代问题句：", "strong"),
            t("用「反之……」「如果说……那么……」代替直白的问题陈述。"),
          ),
        },
        {
          content: p(
            t("判断依据不变：", "strong"),
            t("看结构是否自洽、论证是否有力，不看「像不像公式」。"),
          ),
        },
      ],
    },
    {
      id: "slm-15-checklist",
      type: "tip",
      variant: "tip",
      title: "写完先过一遍自检清单",
      content: [
        plain("标题与总论点是不是同一句意思？"),
        plain("三个分论点句式是否统一、包装是否同一套？"),
        plain("每段结尾有没有回扣本段分论点？"),
        plain("影响有没有从微观走到中观、宏观？"),
        plain("全文有没有扣材料，而不只是公知案例？"),
      ],
    },
    {
      id: "slm-15-q1",
      type: "example-reveal",
      title: "自测 12 · 补充段是否必需",
      source: "本教程自测",
      isRealQuestion: false,
      wrongNotebookEligible: false,
      stem: "进阶档里的补充段，是不是必须写？",
      options: [
        { key: "A", text: "必须写，不写直接掉一档" },
        { key: "B", text: "不是必需，缺了不扣分，有了加分" },
        { key: "C", text: "只有单主题作文才需要写" },
        { key: "D", text: "写了就一定进一类文" },
      ],
      answer: "B",
      analysis: [
        plain(
          "补充段属锦上添花：双主题或含辩证关系时效果最好，但没有它不扣分。判断仍看结构与论证本身。",
        ),
      ],
    },
  ],
};

const SLM16: RawPage = {
  id: "slm-16",
  nodeId: "slm-node-16",
  title: "错题库：记录、归因与复发提醒",
  subtitle: "A–H 分类 · 四类归因 · 复发状态",
  accessLevel: "free",
  accessible: true,
  sectionNav: {
    title: "本页",
    items: [
      { id: "slm-16-nav-1", label: "怎么记", targetBlockId: "slm-16-type" },
      { id: "slm-16-nav-2", label: "A–H 分类", targetBlockId: "slm-16-cat" },
      { id: "slm-16-nav-3", label: "归因与状态", targetBlockId: "slm-16-cause" },
      { id: "slm-16-nav-4", label: "三条纪律", targetBlockId: "slm-16-rules" },
      { id: "slm-16-nav-5", label: "记录写在哪", targetBlockId: "slm-16-scope" },
    ],
  },
  blocks: [
    {
      id: "slm-16-type",
      type: "prose",
      title: "错题库记类型，不记具体错误",
      paragraphs: [
        p(
          t("记「漏了『数据汇聚共享』这个点」，", "strong"),
          t("只对这一道题有用；记「A1 漏采分点」，才能跨题累积、看出短板。"),
        ),
        plain(
          "同一个类型在不同题目上反复出现，才说明是真问题。所以每条记录必须落到编号，而不是写一句「这题没答好」。",
        ),
      ],
    },
    {
      id: "slm-16-cat",
      type: "table",
      title: "A–H 分类",
      columns: ["维度", "编号", "失分点"],
      rows: [
        ["A 找点", "A1–A4", "漏采分点、找错位置、自我脑补、未用材料原词"],
        ["B 归并", "B1–B4", "无统一句式、分类逻辑混乱、条数不当、未按领域归类"],
        [
          "C 结构",
          "C1–C5",
          "总括句误用、总括与分论不对应、段落比例失衡、层次不分明、第三层展开不足",
        ],
        ["D 要素", "D1–D4", "漏要素、要素配对错乱、对策无来源、影响层级不足"],
        ["E 材料", "E1–E2", "未扣材料、范围找错"],
        ["F 表述", "F1–F3", "口语化、字数违规、未落实形式要求"],
        ["G 立意", "G1–G4", "偏题跑题、标题与总论点不一致、无明确中心论点、中心论点虚化"],
        ["H 论证", "H1 / H3 / H4", "只举未证、论证深度不足、素材陈旧"],
      ],
      caption:
        "H2「分论点并列无递进」已并入 C4「层次不分明」，不再单独使用，避免同一问题记两次。",
    },
    {
      id: "slm-16-cause",
      type: "table",
      title: "归因四类：为什么丢",
      columns: ["归因", "说明", "对策"],
      rows: [
        ["知识盲区", "不会这个方法，或不知道有这条规则", "重学规则，再找 2 道同类题验证"],
        ["技巧不熟", "知道怎么做，但写的时候忘了用", "集中 3–5 道同类题，只练这一点"],
        ["粗心大意", "会也熟，但看错题、写漏、算错字数", "建立交卷前自查清单"],
        ["时间不够", "做不完，仓促作答导致质量下降", "限时训练，先 1.2 倍时间再逐步压缩"],
      ],
      caption:
        "归因是推测不是事实。证据不足（比如只批过一篇）就标「暂不确定」，不要硬套四类，更不要轻易判知识盲区。",
    },
    {
      id: "slm-16-state",
      type: "flow",
      title: "状态与处理",
      steps: [
        {
          title: "1 次 · 初现",
          description: "正常记录，给单题改进建议。",
        },
        {
          title: "2 次 · 复发",
          description: "主动提醒，并指出上次出现在哪道题。",
        },
        {
          title: "≥3 次 · 顽固",
          description: "给专项训练方案：练什么、怎么练、练到什么标准。",
        },
      ],
    },
    {
      id: "slm-16-rules",
      type: "key-point",
      title: "三条执行纪律",
      points: [
        {
          content: p(
            t("同一篇不重复累加：", "strong"),
            t(
              "同一道题反复批改只更新该条记录，不按批改次数计数；只有新题目再出现同一类型，才计下一次。",
            ),
          ),
        },
        {
          content: p(
            t("误记要撤销：", "strong"),
            t(
              "标注「已撤销（原因：……）」保留痕迹，从计数中扣除，并向自己说明原因。",
            ),
          ),
        },
        {
          content: p(
            t("必须写改进动作：", "strong"),
            t(
              "一句具体可执行的话，例如「每条概括词控制在 4–6 字且句式一致」，不写「注意规范」。",
            ),
          ),
        },
      ],
    },
    {
      id: "slm-16-scope",
      type: "callout",
      variant: "note",
      title: "本页只讲方法，记录在作答页",
      content: [
        plain("本教程只说明分类口径与判定标准，不在这里存记录。"),
        plain(
          "项目内的复盘状态记在《申论 · 2025 江苏 A 卷》的申论作答页里，复盘以那边的记录为准。",
        ),
      ],
    },
    {
      id: "slm-16-q1",
      type: "example-reveal",
      title: "自测 13 · 累计 2 次",
      source: "本教程自测",
      isRealQuestion: false,
      wrongNotebookEligible: false,
      stem: "同一类失分点在错题库里累计到 2 次，状态是什么？",
      options: [
        { key: "A", text: "初现" },
        { key: "B", text: "复发" },
        { key: "C", text: "顽固" },
        { key: "D", text: "直接移出，不再记录" },
      ],
      answer: "B",
      analysis: [
        plain(
          "1 次初现、2 次复发（要主动提醒并指出上次出处）、≥3 次顽固（要给专项训练方案）。",
        ),
      ],
    },
  ],
};

const SLM17: RawPage = {
  id: "slm-17",
  nodeId: "slm-node-17",
  title: "命题预判与 4 周训练计划",
  subtitle: "三来源 · 按层级定角度 · 4 周计划",
  accessLevel: "free",
  accessible: true,
  sectionNav: {
    title: "本页",
    items: [
      { id: "slm-17-nav-1", label: "三来源", targetBlockId: "slm-17-sources" },
      { id: "slm-17-nav-2", label: "按层级定角度", targetBlockId: "slm-17-level" },
      { id: "slm-17-nav-3", label: "执行四步", targetBlockId: "slm-17-steps" },
      { id: "slm-17-nav-4", label: "4 周计划", targetBlockId: "slm-17-plan" },
      { id: "slm-17-nav-5", label: "下一步", targetBlockId: "slm-17-next" },
    ],
  },
  blocks: [
    {
      id: "slm-17-intro",
      type: "prose",
      title: "预判是概率研判，不是押题",
      paragraphs: [
        p(
          t("命题预判回答的是「今年大概往哪考」，", "strong"),
          t("不是「今年一定考什么」。方向对了，素材和结构能用上；方向错了，方法仍然用得上。"),
        ),
        plain(
          "所以预判的产出是 3–4 个方向，每个附概率、依据、切入角度和素材，而不是一份背诵清单。",
        ),
      ],
    },
    {
      id: "slm-17-sources",
      type: "key-point",
      title: "三个来源",
      points: [
        {
          content: p(
            t("历年真题主题演变：", "strong"),
            t("看趋势。近 3–5 年该考试考过什么，主题怎么变。"),
          ),
        },
        {
          content: p(
            t("当年政府工作报告：", "strong"),
            t("看重点。报告里的任务清单就是命题的素材库。"),
          ),
        },
        {
          content: p(
            t("领导人年内讲话：", "strong"),
            t("看高频关键词。反复出现的词，往往是题干主题词的来源。"),
          ),
        },
      ],
    },
    {
      id: "slm-17-mnemonic",
      type: "callout",
      variant: "note",
      title: "口诀",
      content: [p(t("看三年，定方向；看当年，定重点；看层级，定角度。", "strong"))],
    },
    {
      id: "slm-17-level",
      type: "table",
      title: "按层级定角度",
      columns: ["层级", "命题侧重"],
      rows: [
        ["国考副省级", "宏观政策、理论深度"],
        ["国考地市级", "基层治理、实操导向"],
        ["国考行政执法", "法治建设、执法规范化"],
        ["省考", "本省特色工作、区域发展"],
      ],
    },
    {
      id: "slm-17-steps",
      type: "flow",
      title: "执行四步",
      steps: [
        {
          title: "确认场景",
          description:
            "考试类型、层级、卷别：国考副省 / 地市 / 行政执法，或某省 A / B / C 卷。",
        },
        {
          title: "历年趋势（权重 60%）",
          description: "回顾近 3–5 年主题，标出反复出现的领域和演变规律。",
        },
        {
          title: "当年热点（权重 40%）",
          description:
            "重大政策、重要会议、领导人讲话；排除过于敏感、个案化、纯技术性话题。",
        },
        {
          title: "综合研判",
          description:
            "趋势与热点交叉，给 3–4 个方向，每个附概率、依据、切入角度、素材。",
        },
      ],
    },
    {
      id: "slm-17-output",
      type: "key-point",
      title: "输出格式：四块",
      sections: [
        {
          title: "趋势回顾",
          points: [{ content: plain("近 3–5 年主题回顾 + 演变规律。") }],
        },
        {
          title: "热点扫描",
          points: [{ content: plain("当年与申论相关的重大热点，注明出处。") }],
        },
        {
          title: "预判方向",
          points: [
            {
              content: plain(
                "每个方向写：概率（高 / 中 / 低）、判断依据、可能切入角度、核心素材。",
              ),
            },
          ],
        },
        {
          title: "备考建议",
          points: [{ content: plain("按方向安排练什么，落到周计划。") }],
        },
      ],
    },
    {
      id: "slm-17-plan",
      type: "table",
      title: "4 周计划",
      columns: ["周", "内容", "产出"],
      rows: [
        ["第 1 周", "通用方法 + 归纳概括", "每天 1 道归纳题，套「五步作答」"],
        ["第 2 周", "综合分析、对策启示、公文写作", "三种题型各 2 道，用双视角对照"],
        ["第 3 周", "大作文", "完整写 2 篇，按累进四类文自评"],
        ["第 4 周", "真题卷 + 复盘", "1 套限时卷，错题库按 A–H 归因"],
      ],
    },
    {
      id: "slm-17-limits",
      type: "callout",
      variant: "warning",
      title: "预判的三条边界",
      content: [
        plain("是概率不是押题：方向只给「高 / 中 / 低」，不写「必考」。"),
        plain(
          "不编造当年热点：热点必须有出处（报告、会议、讲话）；查不到就写「待补」，不要凭印象造。",
        ),
        plain("方向不超过 4 个：给多了等于没预判，也没法安排训练。"),
      ],
    },
    {
      id: "slm-17-next",
      type: "prose",
      title: "下一步：回到真题卷",
      paragraphs: [
        plain(
          "方法到这里讲完。接下来回教程首页，打开《申论 · 2025 江苏 A 卷》，按真实材料做一遍：先独立书写，再看参考答案与评分点。",
        ),
        plain(
          "做完把失分点按 A–H 记下来，回到第 16 节对一遍状态；下一轮预判时，再回本页更新方向。",
        ),
      ],
    },
    {
      id: "slm-17-cta",
      type: "cta-panel",
      title: "回到本教程",
      content: [plain("想重看总纲，回第 1 节；想做复盘，回第 16 节。")],
      actions: [
        { label: "回到第 1 节 · 课程导览", targetPageId: "slm-01" },
        { label: "回到第 16 节 · 错题库", targetPageId: "slm-16" },
      ],
    },
  ],
};

export const SHENLUN_FANGFA_CHAPTERS: readonly ShenlunFangfaChapter[] = [
  {
    id: "slm-c1",
    title: "通用方法",
    pages: [SLM01, SLM02, SLM03, SLM04, SLM05],
  },
  {
    id: "slm-c2",
    title: "小题方法",
    pages: [SLM06, SLM07, SLM08, SLM09, SLM10],
  },
  {
    id: "slm-c3",
    title: "大作文",
    pages: [SLM11, SLM12, SLM13, SLM14, SLM15],
  },
  {
    id: "slm-c4",
    title: "训练闭环",
    pages: [SLM16, SLM17],
  },
];
