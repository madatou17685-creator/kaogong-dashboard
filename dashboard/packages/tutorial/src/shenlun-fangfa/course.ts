/**
 * 申论方法论 · 唯一内容源（M18.5a / M18.5b / M18.5c）
 *
 * 结构：章 → 页 → 块。页 id 固定为 slm-01 … slm-17，不随标题变化。
 * 当前进度：4 章 17 页 / 19 道自测，17 页齐全。
 *
 * 内容口径（任务书 §3）：
 *  - 只把 skill 标 ✅ 的条目写成规则
 *  - ⚠️ 标「参考 / 待验证」，不作为硬性判据
 *  - ❌ 只进「常见误区」，明确「不作为规则」
 *  - 自测一律 source="本教程自测" / isRealQuestion=false，非真题
 */
import type {
  RawBlock,
  RawPage,
  RawRichParagraph,
  RawRichToken,
} from "../raw-types.ts";
import {
  SHENLUN_ERROR_CATEGORIES,
  SHENLUN_ERROR_PAPER_ID,
  SHENLUN_ERROR_QUESTIONS,
  SHENLUN_ERROR_RETIRED_CODES,
  SHENLUN_PLAN_WEEKS,
} from "./checklists.ts";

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

/**
 * 每页方法底部的来源与边界（M63）。
 * 只陈述验证状态，不把待验证条目写成硬规则。
 */
function sourceBoundary(id: string): RawBlock {
  return {
    id,
    type: "callout",
    variant: "note",
    title: "本页依据与边界",
    content: [
      plain(
        "依据：小马哥 / 白鹭方法笔记改写。✅ 已验证：题干四要素、8 类信号词、总分留总 / 并分全留或全丢、归纳概括不写总括句、综合分析必须有总括句、概括词来自材料、对策三来源。",
      ),
      plain(
        "⚠️ 仅参考：就近合并、自拟概括词、条件 / 假设关系、公文五把钥匙。❌ 不作规则：3W 十六字方针、按领域归类、字数 85%–95%、第一句必须总括句。",
      ),
      plain(
        "最近校对 2026-11-19。本页是方法改写，不是老师原答案，也不是官方评分标准；与题库冲突时，以材料与题目要求为准。",
      ),
    ],
  };
}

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
      { id: "slm-01-nav-4", label: "从这里开始", targetBlockId: "slm-01-entry" },
      { id: "slm-01-nav-5", label: "学习中心入口", targetBlockId: "slm-01-hub" },
      { id: "slm-01-nav-6", label: "真题带做", targetBlockId: "slm-01-guided" },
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
      id: "slm-01-entry",
      type: "flow",
      title: "从这里开始：按当前状态选入口",
      steps: [
        {
          title: "第一次系统学",
          description:
            "先走 slm-02～slm-05 通用方法，再进小题（slm-06～slm-10）和大作文（slm-11～slm-15）。不要一上来背模板。",
        },
        {
          title: "小题总漏点",
          description:
            "先回 slm-03 审题、slm-04 阅读，再用 slm-06 的五步作答练「找点—合并—写句」；练完用 slm-16 记失分类型。",
        },
        {
          title: "大作文没框架",
          description:
            "先看 slm-11 累进四类文，再用 slm-12 判主题类型；标题与开头看 slm-13，分论点与论证看 slm-14。",
        },
        {
          title: "练完不复盘",
          description:
            "先看 slm-16 的 A–H 分类，再回《申论 · 2025 江苏 A 卷》的作答页逐点自评；复盘记录以真题卷为准。",
        },
      ],
    },
    {
      id: "slm-01-hub",
      type: "callout",
      variant: "note",
      title: "入口：首页的申论学习中心",
      content: [
        plain(
          "回 /tutorials，点「申论 · 方法 + 真题」合并卡，进入 /tutorials/shenlun-hub；hub 汇总方法阅读与真题进度，并给下一步动作。",
        ),
        plain(
          "也可以直接从 /tutorials/shenlun-fangfa 进入本教程。方法页与真题页是两条入口，不是两套内容：方法讲怎么答，真题卷用来练。",
        ),
      ],
    },
    {
      id: "slm-01-guided",
      type: "tip",
      variant: "tip",
      title: "真题带做：先看示范，再独立作答",
      content: [
        plain(
          "带做只出现在有真题支撑的方法页：先自己判断一步，再看两级提示、证据和参考中间产物；开放步骤只保存草稿，不自动判分。",
        ),
        plain(
          "带做进度单独存在本机，不计入 19 道自测，也不会生成正式作答记录。",
        ),
        plain(
          "带做完成不等于掌握。每个带做最后都会指向同一道题的独立实战，必须自己从头写一遍，再回作答页逐点自评。",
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
      { id: "slm-02-nav-5", label: "差/好对照", targetBlockId: "slm-02-diff" },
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
      id: "slm-02-diff",
      type: "compare",
      title: "同一道 Q1：照抄细节，还是概括成效",
      leftTitle: "差（细节很多，没回答「成效」）",
      rightTitle: "好（概括词 + 成效）",
      leftItems: [
        {
          content: plain(
            "南京江宁织造博物馆有一个《大梦·红楼》项目，在2000平方米空间内设置3大展区、4条动线、20个情节，观众领披风、选路径、自由行走。",
          ),
        },
        {
          content: plain(
            "西安大唐不夜城、钟鼓楼广场有穿古装的“对诗人”，游客可以和他们比拼诗词，市民也自发参与直播。",
          ),
        },
      ],
      rightItems: [
        {
          content: p(
            t("南京：沉浸式展陈让经典走近年轻人。", "strong"),
            t("以《大梦·红楼》行进式体验还原情节，带动年轻人重读原著。"),
          ),
        },
        {
          content: p(
            t("西安：对诗潮玩让诗词走出课本。", "strong"),
            t("以古装对诗、直播互动增强游客情感共鸣。"),
          ),
        },
      ],
    },
    {
      id: "slm-02-diff-tip",
      type: "tip",
      variant: "tip",
      title: "判断差异只看两个问题",
      content: [
        plain(
          "这句话回答题干问的「成效」了吗？只写展区面积、动线数量、游客怎么走，回答的是「怎么做的」，不是「取得了什么成效」。",
        ),
        plain(
          "这句话能在采分点上得分吗？右栏把「沉浸展陈」「对诗潮玩」和「走近年轻人」「走出课本」连起来，才是采分点要的「做法 + 成效」。",
        ),
        plain(
          "左栏是本教程按材料细节改写的对照稿，不是考生原答；右栏据 Q1 参考答案（粉笔系同源 · 同源组 1）改写。",
        ),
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
      { id: "slm-03-nav-6", label: "真题带做", targetBlockId: "slm-03-guided" },
      { id: "slm-03-nav-7", label: "Q1 易错点", targetBlockId: "slm-03-q1-tip" },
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
      id: "slm-03-guided",
      type: "shenlun-guided",
      guideId: "slm-03-q1-review",
    },
    {
      id: "slm-03-q1-tip",
      type: "tip",
      variant: "tip",
      title: "Q1 最容易看错的两处",
      content: [
        plain(
          "把「成效」写成「做法」：材料里的做法要转成效果，例如「打造沉浸展陈」要落到「让经典走近年轻人」。",
        ),
        plain(
          "把「一段话」写成分条：题干要求一段话，就不要用序号分条；用分号或句号把几条串起来。",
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
    sourceBoundary("slm-03-source"),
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
      { id: "slm-04-nav-5", label: "真题带做", targetBlockId: "slm-04-guided" },
      { id: "slm-04-nav-6", label: "标色只是入口", targetBlockId: "slm-04-demo-tip" },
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
    {
      id: "slm-04-guided",
      type: "shenlun-guided",
      guideId: "slm-04-q1-reading",
    },
    {
      id: "slm-04-demo-tip",
      type: "tip",
      variant: "tip",
      title: "标色只是入口，取舍看题干",
      content: [
        plain(
          "总分关系：总句已经回答了题干，就留总句；题干问的是分述里的细节，就不能只留总句。",
        ),
        plain(
          "并分关系：同一层级的并列要点，要么都写，要么都不写；不能只挑自己顺手的。",
        ),
        plain(
          "递进关系：「更 / 尤其 / 关键是」后面的内容，往往是重点后移。",
        ),
        plain(
          "信号词只提示重点位置，不替你判断取舍；同一段材料换个题干，留与丢就会变。",
        ),
      ],
    },
    sourceBoundary("slm-04-source"),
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
      { id: "slm-05-nav-5", label: "为什么好", targetBlockId: "slm-05-why" },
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
      title: "差句与好句：四组同一件事，两种写法",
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
        {
          content: plain(
            "针对乡村旅游产品同质化、基础设施不完善等问题，应采取有效措施，加强统筹协调，推动乡村旅游高质量发展。",
          ),
        },
        {
          content: plain(
            "加强宣传引导，营造良好氛围，切实提高广大群众对垃圾分类工作的知晓率和参与度。",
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
        {
          content: plain(
            "补齐乡村旅游基础设施短板。完善停车、住宿、导览标识，提升接待能力。",
          ),
        },
        {
          content: plain(
            "开展垃圾分类入户宣传，按小区设置投放点并配备督导员。",
          ),
        },
      ],
    },
    {
      id: "slm-05-why",
      type: "table",
      title: "四组对照：为什么好，不只是换措辞",
      columns: ["组", "差在哪", "好在哪", "可迁移的规则"],
      rows: [
        [
          "停车",
          "「加大力度 / 从根本上 / 群众反映强烈」是空话，没有可执行动作",
          "「纳入城市更新专项资金 / 重点投向老旧小区」给出资金去向和对象",
          "动词开头，写清「把什么资源投到哪里」",
        ],
        [
          "绿色出行",
          "「加强意识教育 / 引导尽量」不可核对",
          "「优化公交微循环 / 引导短途转移」是动作 + 对象 + 结果",
          "不写「要 / 应该 / 需要」，写可执行动作",
        ],
        [
          "乡村旅游",
          "「采取有效措施 / 加强统筹协调」没有具体动作",
          "「补齐设施 / 完善标识 / 提升接待」可逐项核对",
          "一条只说一件事，不堆口号",
        ],
        [
          "垃圾分类",
          "「营造氛围 / 提高知晓率」是结果口号",
          "「入户宣传 / 设置投放点 / 配督导员」是动作",
          "结果要能由动作直接推出",
        ],
      ],
      caption:
        "第 3、4 组为本教程示例，不是考生原答；第 1、2 组沿用 M18.5 的短例。四组的共同规则：动词开头、对象具体、结果可核对。",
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
    sourceBoundary("slm-05-source"),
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
      { id: "slm-06-nav-6", label: "归并三问", targetBlockId: "slm-06-group" },
      { id: "slm-06-nav-7", label: "真题带做", targetBlockId: "slm-06-guided" },
      { id: "slm-06-nav-8", label: "方法工作台", targetBlockId: "slm-06-workbench" },
      { id: "slm-06-nav-9", label: "Q1 只问成效", targetBlockId: "slm-06-example-tip" },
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
      id: "slm-06-group",
      type: "key-point",
      title: "归并三问：同义？同主体？材料骨架？",
      points: [
        {
          content: p(
            t("同义合并：", "strong"),
            t("两句话说的是同一件事，只是换了说法，合并成一条。"),
          ),
        },
        {
          content: p(
            t("同主体合并：", "strong"),
            t("同一地区 / 同一主体的做法和成效放在一条里；不要把做法和成效拆成两个类别。"),
          ),
        },
        {
          content: p(
            t("跟材料骨架：", "strong"),
            t("材料按地区写就按地区，按时间写就按时间；不要按文化 / 科技 / 消费等领域自创分类。"),
          ),
        },
        {
          content: p(
            t("条数校验：", "strong"),
            t("合并后 3–6 条最常见；一条只写一件事，超过 40 字考虑拆条。"),
          ),
        },
      ],
    },
    {
      id: "slm-06-guided",
      type: "shenlun-guided",
      guideId: "slm-06-q1-summary",
    },
    {
      id: "slm-06-workbench",
      type: "shenlun-workbench",
      province: "jiangsu-a",
      questionKey: "jiangsu-a-2025/q1",
      title: "半独立练习：2025 江苏 A Q1「文化创意与旅游融合」",
      description:
        "老师带做之后，用工作台自己走一次：审题 → 找点 → 归并 → 成句 → 复盘。每一步都有两级提示和对照，不计分。",
    },
    {
      id: "slm-06-workbench-2026",
      type: "shenlun-workbench",
      province: "jiangsu-a",
      questionKey: "jiangsu-a-2026/q1",
      title: "换一道：2026 江苏 A Q1「中国品牌讲好故事」",
      description:
        "同一套五步，换成三个品牌的材料：审题先分清「创新方式＋相应成效」，找点注意 D 品牌拆成登顶实测与冰雪国风两个采分点。",
    },
    {
      id: "slm-06-workbench-2024",
      type: "shenlun-workbench",
      province: "jiangsu-a",
      questionKey: "jiangsu-a-2024/q1",
      title: "换一道：2024 江苏 A Q1「阅读活动的新现象与群体收获」",
      description:
        "同一套五步，换成四个阅读群体：审题先分清「群体＋方式＋收获」，找点注意一个群体一组，别把新现象本身当答案。",
    },
    {
      id: "slm-06-workbench-zj-2021",
      type: "shenlun-workbench",
      province: "zhejiang-a",
      questionKey: "zhejiang-a-2021/q1",
      title: "半独立练习：2021 浙江 A Q1「产业创新服务综合体」",
      description:
        "浙江归纳题：总括点可选，五个做法分条；只有一版参考答案，只做单版本对照；不计分。",
    },
    {
      id: "slm-06-next",
      type: "shenlun-question-links",
      title: "同题型迁移：再走一道归纳概括",
      description:
        "工作台已覆盖 2024 / 2025 / 2026 Q1；下面 2022 Q1 还没建模型，可以去作答页，用同一套五步自己走一遍。",
      items: [
        {
          questionKey: "jiangsu-a-2022/q1",
          label: "2022 江苏 A Q1 · 归纳概括",
          note: "新职业的积极作用",
        },
      ],
    },
    {
      id: "slm-06-example-tip",
      type: "tip",
      variant: "tip",
      title: "Q1 只问「成效」",
      content: [
        plain(
          "每条落脚在效果：吸引年轻人、增强共鸣、游客增长、延伸产业链、升级消费。",
        ),
        plain(
          "不要顺手写原因、对策、意义；写多了不加分，还占字数。",
        ),
        plain(
          "答案里的地区名不是必须逐字照抄；题干没要求具体地名时，泛化到方向也可以，但这道题按地区写更清楚。",
        ),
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
    sourceBoundary("slm-06-source"),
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
      { id: "slm-07-nav-6", label: "真题带做", targetBlockId: "slm-07-guided" },
      {
        id: "slm-07-nav-7",
        label: "方法工作台",
        targetBlockId: "slm-07-workbench-heading",
      },
      {
        id: "slm-07-nav-8",
        label: "2025 Q2 对照",
        targetBlockId: "slm-07-example-intro",
      },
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
      id: "slm-07-guided",
      type: "shenlun-guided",
      guideId: "slm-07-q2-analysis",
    },
    {
      id: "slm-07-workbench-heading",
      type: "section-heading",
      title: "方法工作台",
      subtitle:
        "双省综合分析：江苏 2023 Q2 / 2024 Q2 / 2025 Q2 / 2026 Q2 / 浙江 2021 Q2",
    },
    {
      id: "slm-07-workbench-js-2023",
      type: "shenlun-workbench",
      province: "jiangsu-a",
      questionKey: "jiangsu-a-2023/q2",
      title: "带做同题：2023 江苏 A Q2「游必有方」",
      description:
        "刚在老师带做里拆过的题，再用工作台独立走一遍：表态 → 陪伴 / 尽忠 / 两全 → 结论；江苏 Q2 有三版参考，不计分。",
    },
    {
      id: "slm-07-workbench-js",
      type: "shenlun-workbench",
      province: "jiangsu-a",
      questionKey: "jiangsu-a-2025/q2",
      title: "半独立练习：2025 江苏 A Q2「流量经济」",
      description:
        "五阶段：审题 → 找点 → 归并 → 成句 → 复盘。江苏 Q2 有三版参考，可做「我的答案 / 小马哥 / 白鹭」覆盖矩阵；不计分。",
    },
    {
      id: "slm-07-workbench-js-2024",
      type: "shenlun-workbench",
      province: "jiangsu-a",
      questionKey: "jiangsu-a-2024/q2",
      title: "半独立练习：2024 江苏 A Q2「阅读推广与阅读推销」",
      description:
        "两类现象各成一条：先归类问题，再谈认识与对策；材料 5–6，三版参考，不计分。",
    },
    {
      id: "slm-07-workbench-js-2026",
      type: "shenlun-workbench",
      province: "jiangsu-a",
      questionKey: "jiangsu-a-2026/q2",
      title: "半独立练习：2026 江苏 A Q2「标准是桥梁」",
      description:
        "从政府职能角度理解画线句：技术—市场—世界三栏；每条都要落到「政府做了什么」，三版参考，不计分。",
    },
    {
      id: "slm-07-workbench-zj",
      type: "shenlun-workbench",
      province: "zhejiang-a",
      questionKey: "zhejiang-a-2021/q2",
      title: "半独立练习：2021 浙江 A Q2「新型举国体制」",
      description:
        "五阶段同上。浙江 Q2 题库只有一版参考答案：只做单版本对照，不伪造小马哥/白鹭第二版；不计分。",
    },
    {
      id: "slm-07-example-intro",
      type: "prose",
      title: "2025 Q2 参考答案：另一种「综合分析」示范",
      paragraphs: [
        p(
          t("上面带做的是 2023 Q2「游必有方」，下面这段是《申论 · 2025 江苏 A 卷》Q2 的参考答案", "strong"),
          t(
            "（粉笔题库版，同源组 1；referenceGroup=fenbi，independence=same-source）。页面只称参考答案，同源组内不构成独立机构共识。",
          ),
        ),
        plain(
          "这是另一道综合分析题，用来对照「总括—分层—收束」；不是上面带做的答案，也不提前泄露「游必有方」的完整答案。",
        ),
        plain(
          "2025 Q2 问「如何让流量经济健康发展，谈谈你的理解和认识」，参考答案先总起，再按 B / Z / H 三城分述，最后收束。",
        ),
      ],
    },
    {
      id: "slm-07-example",
      type: "callout",
      variant: "note",
      title: "Q2 参考答案（粉笔题库版，同源组 1）",
      content: [
        plain("各地“流量经济”发展的案例，有经验有教训，须理性分析："),
        plain(
          "1.B城的案例值得肯定学习。要做好充分准备，在充分挖掘城市独特资源的基础上，在创意上下足功夫，持续优化、增添旅游项目，满足游客的个性化需求；同时及时整改问题，号召市民配合，实现持续爆火。",
        ),
        plain(
          "2.Z城的案例既有经验也有教训。要打造创意爆品，同时政府要有高效细致的执行力和浓厚的人文关怀。但因为消费形式同质化，流量渐失，因此要不断丰富消费形式，持续调动消费者好奇心，让消费热情可持续。",
        ),
        plain(
          "3.H城的案例值得反思。虽然对待纷至沓来的网友，政府部门迅速反应，加强服务和保障，但因未做好规划，影响到群众生活，因此要合理规划个人IP的直播时间、地点，兼顾好群众生活，让城市话题更持久。",
        ),
        plain(
          "因此，城市“流量经济”发展需全面考量，要抓住机遇，扬长补短，做好规划。",
        ),
      ],
    },
    {
      id: "slm-07-example-map",
      type: "table",
      title: "Q2 答案与采分点对照",
      columns: ["采分点", "答案里的对应", "方法点"],
      rows: [
        [
          "q2-p1 总论：流量有冷热，须理性分析、全面考量",
          "开头「有经验有教训，须理性分析」；结尾「需全面考量，扬长补短」",
          "总括句在开头，收束句在结尾；一头一尾都扣「理性」",
        ],
        [
          "q2-p2 B 城经验：立足独特资源，持续创意与整改",
          "「充分挖掘城市独特资源……在创意上下足功夫……及时整改问题」",
          "正面经验：先写做法，再写「持续爆火」的结果",
        ],
        [
          "q2-p3 Z 城教训：创意爆品后须丰富消费形式",
          "「既有经验也有教训……消费形式同质化……丰富消费形式」",
          "辩证：先肯定创意，再写同质化问题，最后给方向",
        ],
        [
          "q2-p4 H 城反思：快速反应之外须兼顾居民生活",
          "「值得反思……迅速反应……未做好规划，影响到群众生活」",
          "反面反思：先写可取之处，再写问题，最后写「兼顾」",
        ],
      ],
      caption:
        "先总起，再按 B / Z / H 三城分述，最后收束；得分主体在「为什么」（经验 / 教训 / 原因），「怎么办」只在每条末尾带一句。",
    },
    {
      id: "slm-07-example-tip",
      type: "tip",
      variant: "tip",
      title: "这道题的「怎么办」没有单独展开",
      content: [
        plain(
          "B 城「实现持续爆火」、Z 城「丰富消费形式」、H 城「兼顾群众生活」，都是收在每条末尾的一句，不是另起一段的对策。",
        ),
        plain(
          "综合分析不要把对策写成主体；材料有对策就照抄，没有就一句话收束，不反推一大段。",
        ),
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
    {
      id: "slm-07-next",
      type: "shenlun-question-links",
      title: "同题型迁移：再走三道综合分析",
      description:
        "先判断材料的偏向，再写总括 / 阐释句；不要硬套 3W。",
      items: [
        {
          questionKey: "jiangsu-a-2025/q2",
          label: "2025 江苏 A Q2 · 综合分析",
          note: "流量经济健康发展",
        },
        {
          questionKey: "jiangsu-a-2024/q2",
          label: "2024 江苏 A Q2 · 综合分析",
          note: "阅读推广与阅读推销",
        },
        {
          questionKey: "jiangsu-a-2023/q2",
          label: "2023 江苏 A Q2 · 综合分析",
          note: "游必有方",
        },
      ],
    },
    sourceBoundary("slm-07-source"),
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
      { id: "slm-08-nav-5", label: "Q3 迁移练习", targetBlockId: "slm-08-example-intro" },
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
      id: "slm-08-example-intro",
      type: "prose",
      title: "先校准题型：Q3 是公文，不是对策题",
      paragraphs: [
        p(
          t("Q3 原题是「写一则简讯」，属于公文写作，不是对策启示题。", "strong"),
          t(
            "下面只借用 Q3 参考答案里的「大会亮点」，练习对策来源中的「概括现成做法」；不要因此把 Q3 答成对策清单。",
          ),
        ),
        plain(
          "对策题的动词通常是「提出 / 建议」，Q3 的动词是「写」，名词是「简讯」；题型先判错，后面全偏。",
        ),
      ],
    },
    {
      id: "slm-08-example",
      type: "table",
      title: "Q3 里的「现成做法」怎么概括",
      columns: ["Q3 答案里的现成做法", "如果改成对策题，怎么用", "方法点"],
      rows: [
        [
          "发布大运河青澜文创湾知识产权（版权）服务平台",
          "搭建版权服务平台，保护创作者权益",
          "材料有现成做法，直接抄，保留原词",
        ],
        [
          "扬州市大运河青年文创展厅授牌",
          "建设文创展厅，提供常设展示窗口",
          "做法转成动作 + 对象",
        ],
        [
          "「行走扬州城」研究生工作坊启动，联合 5 所高校",
          "联合高校设工作坊，聚焦场景做设计实践",
          "保留主体和做法，不换关键词",
        ],
      ],
      caption:
        "Q3 原题要求写简讯，不是对策题；这张表只做「概括来源」的方法迁移，不是 Q3 的标准答法。",
    },
    {
      id: "slm-08-example-tip",
      type: "tip",
      variant: "tip",
      title: "三种来源，在本卷里怎么找",
      content: [
        plain(
          "概括：Q3 的现成做法（版权平台 / 展厅授牌 / 工作坊）——直接抄。",
        ),
        plain(
          "借鉴：Q1 的南京 / 西安 / 山西 / 自贡 / 苏州经验——转化成对策，如「用沉浸式体验活化文化资源」。",
        ),
        plain(
          "提出：Q2 的 Z 城同质化、H 城扰民——问题反推，如「培育多元业态」「统筹游客与居民」。",
        ),
        plain(
          "注意：Q1 / Q2 / Q3 原题都不是对策题，这里是方法迁移，不是它们的标准答法。",
        ),
      ],
    },
    {
      id: "slm-08-example-callout",
      type: "callout",
      variant: "warning",
      title: "题型先判：Q3 是公文，不是对策",
      content: [
        plain(
          "Q3 的动词是「写」，名词是「简讯」，所以它是公文写作；对策题的动词通常是「提出 / 建议」。",
        ),
        plain(
          "如果把 Q3 答成「一、加大……二、加强……」，格式分和要点分都会丢。",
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
    {
      id: "slm-08-no-real",
      type: "tip",
      variant: "warning",
      title: "题库现状：暂无提出对策真题",
      content: [
        plain(
          "当前江苏 A、浙江 A 题库都是 0 道提出对策题；本页只做方法迁移，不伪造真题。",
        ),
        plain(
          "补题前，先用归纳概括里的「问题 + 措施」题练「问题反推」：把材料里的问题名词改成动作，再补主体和目的。跨省例题会在后续单独标注，不计入江苏 / 浙江分母。",
        ),
      ],
    },
    sourceBoundary("slm-08-source"),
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
      { id: "slm-09-nav-7", label: "真题带做", targetBlockId: "slm-09-guided" },
      {
        id: "slm-09-nav-8",
        label: "方法工作台",
        targetBlockId: "slm-09-workbench-heading",
      },
      {
        id: "slm-09-nav-9",
        label: "Q3 结构对照",
        targetBlockId: "slm-09-example-intro",
      },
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
      columns: ["文种", "标题", "称谓", "落款", "怎么记"],
      rows: [
        [
          "报告、通告、意见、通知",
          "✓",
          "✓",
          "✓",
          "正式发文，三件套齐全",
        ],
        [
          "倡议书、公开信、宣传稿",
          "✓",
          "✓",
          "✓",
          "对公众说话，标题 + 称谓 + 落款",
        ],
        [
          "经验发言稿、事件处理发言稿",
          "✓",
          "✓",
          "✗",
          "上台发言，不落款",
        ],
        ["短评、新闻稿、提纲", "✓", "✗", "✗", "只留标题"],
        ["调查问卷、活动方案", "✓", "✗", "✗", "方案类只留标题"],
        ["编者按、内容要点", "✗", "✗", "✗", "按语 / 要点，不加格式"],
        ["不要求格式", "可有可无", "✗", "✗", "标题仍建议写"],
      ],
      caption:
        "先按文种查表，再按题干优先级取舍；表里「✓」是最低要求，不是写得越多越好。",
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
      type: "table",
      title: "语言风格跟着行文方向走",
      columns: ["行文方向", "对谁", "语气", "结尾 / 用语"],
      rows: [
        [
          "上行文",
          "上级",
          "克制、请示",
          "「请指示」「请批示」，不替上级下结论",
        ],
        [
          "平行文",
          "平级 / 公众",
          "平等，可生动",
          "题干要求生动 / 号召 / 感染力时，结尾做简单号召或祝福，结合主题词",
        ],
        [
          "下行文",
          "下级",
          "明确、带要求",
          "用「要」「必须」「请落实」等明确措辞",
        ],
      ],
      caption:
        "语言风格跟着行文方向走；不要上行文写成命令，下行文写成请示。",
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
      id: "slm-09-guided",
      type: "shenlun-guided",
      guideId: "slm-09-q3-briefing",
    },
    {
      id: "slm-09-workbench-heading",
      type: "section-heading",
      title: "方法工作台",
      subtitle:
        "双省公文：江苏 2024/2025/2026 Q3 + 浙江 2023–2026 Q1/Q2（共 11 题）",
    },
    {
      id: "slm-09-workbench-js-2025",
      type: "shenlun-workbench",
      province: "jiangsu-a",
      questionKey: "jiangsu-a-2025/q3",
      title: "带做同题：2025 江苏 A Q3「大运河文创大会简讯」",
      description:
        "刚在老师带做里拆过的简讯，再用工作台独立走一遍：标题 → 导语 → 三个亮点 → 意义；格式自检按简讯定制，无称谓、无结束语。",
    },
    {
      id: "slm-09-workbench-js-2024",
      type: "shenlun-workbench",
      province: "jiangsu-a",
      questionKey: "jiangsu-a-2024/q3",
      title: "半独立练习：2024 江苏 A Q3「品诗词之美点评」",
      description:
        "评委点评：成果—特色—建议；标题可选，格式自检按点评定制；三版参考，不计分。",
    },
    {
      id: "slm-09-workbench-js",
      type: "shenlun-workbench",
      province: "jiangsu-a",
      questionKey: "jiangsu-a-2026/q3",
      title: "半独立练习：2026 江苏 A Q3「讲座总结」",
      description:
        "五阶段 + 公文格式自检：标题、称谓、分条总结、结束语；江苏 Q3 有小马哥/白鹭两版结构对照；不计分。",
    },
    {
      id: "slm-09-workbench-zj-2023q1",
      type: "shenlun-workbench",
      province: "zhejiang-a",
      questionKey: "zhejiang-a-2023/q1",
      title: "半独立练习：2023 浙江 A Q1「座谈会结束发言」",
      description:
        "发言稿：称谓＋开场感谢＋三个主题＋号召致谢；p1 只查开场，结尾归 p5，避免重复；单版本参考，不计分。",
    },
    {
      id: "slm-09-workbench-zj-2023q2",
      type: "shenlun-workbench",
      province: "zhejiang-a",
      questionKey: "zhejiang-a-2023/q2",
      title: "半独立练习：2023 浙江 A Q2「毕设与乡村」短评",
      description:
        "短评：标题＋评论对象/表态＋文化/实践/需求/资本四方面＋结尾；单版本参考，不计分。",
    },
    {
      id: "slm-09-workbench-zj-2024q1",
      type: "shenlun-workbench",
      province: "zhejiang-a",
      questionKey: "zhejiang-a-2024/q1",
      title: "半独立练习：2024 浙江 A Q1「智能亚运」微评论",
      description:
        "200 字微评论：标题＋概括/评价＋开幕式/赛场内/赛场外三段＋展望；单版本参考，不计分。",
    },
    {
      id: "slm-09-workbench-zj-2024q2",
      type: "shenlun-workbench",
      province: "zhejiang-a",
      questionKey: "zhejiang-a-2024/q2",
      title: "半独立练习：2024 浙江 A Q2「数字乡村」公众号文章",
      description:
        "公众号文章：给定标题＋开头宗旨＋农业/治理/农民三段＋结尾；单版本参考，不计分。",
    },
    {
      id: "slm-09-workbench-zj-2025q1",
      type: "shenlun-workbench",
      province: "zhejiang-a",
      questionKey: "zhejiang-a-2025/q1",
      title: "半独立练习：2025 浙江 A Q1「以旧换新」献策",
      description:
        "献策约稿：标题＋开头问题＋五条对策＋结尾；350 字内 7 个点，单版本参考，不计分。",
    },
    {
      id: "slm-09-workbench-zj-2025q2",
      type: "shenlun-workbench",
      province: "zhejiang-a",
      questionKey: "zhejiang-a-2025/q2",
      title: "半独立练习：2025 浙江 A Q2「服务型制造」短评",
      description:
        "短评：标题＋成绩/评价＋XA/LB/HY/YQ 四案例＋结尾；单版本参考，不计分。",
    },
    {
      id: "slm-09-workbench-zj-2026q2",
      type: "shenlun-workbench",
      province: "zhejiang-a",
      questionKey: "zhejiang-a-2026/q2",
      title: "半独立练习：2026 浙江 A Q2「电力出海」短评",
      description:
        "短评：标题＋概况/评价＋民生/发展/绿色/共享四个「为……」＋结尾；单版本参考，不计分。",
    },
    {
      id: "slm-09-workbench-zj",
      type: "shenlun-workbench",
      province: "zhejiang-a",
      questionKey: "zhejiang-a-2026/q1",
      title: "半独立练习：2026 浙江 A Q1「电力简报」",
      description:
        "五阶段 + 公文格式自检：给定标题、蝶变轨迹、现今结构概况；浙江 Q1 只有一版参考答案，只做单版本对照；不计分。",
    },
    {
      id: "slm-09-example-intro",
      type: "prose",
      title: "Q3 简讯结构对照（完整答案见上方带做）",
      paragraphs: [
        plain(
          "上面带做的最后一步已经给出题库里的完整参考答案；这里不再维护第二份全文，只用结构表检查「标题—导语—主体—意义」是否对齐。",
        ),
        plain(
          "简讯不是四段公文：它按「标题—导语—主体—意义」组织，格式表里简讯没有称谓、落款，正好对应。",
        ),
      ],
    },
    {
      id: "slm-09-example-map",
      type: "table",
      title: "Q3 简讯结构与参考答案对照",
      columns: ["结构", "Q3 答案对应", "方法点"],
      rows: [
        [
          "标题",
          "「扬州市第三届大运河青年文创产业合作大会胜利召开」",
          "事件式标题，点明事件；不写「关于 XX 的 XX」也可以",
        ],
        [
          "导语",
          "「2024年5月28日上午……在扬州广陵公共文化中心举行。来自……嘉宾们相聚在……」",
          "时间、地点、事件、与会人员齐全",
        ],
        [
          "主体",
          "「大会亮点纷呈。首先……此外……大会现场还……」",
          "按材料顺序列三个亮点，不平均用力",
        ],
        [
          "意义",
          "「此次大会促进了……一幅新时代的《清明上河图》正徐徐展开。」",
          "意义 / 展望，一句话收住",
        ],
      ],
      caption:
        "简讯按「标题—导语—主体—意义」组织；格式表里简讯没有称谓 / 落款，正好对应。",
    },
    {
      id: "slm-09-example-tip",
      type: "tip",
      variant: "tip",
      title: "Q3 的标题不是「关于 XX 的 XX」",
      content: [
        plain(
          "题干给的是一个事件，标题就可以直接写事件；「关于 XX 的 XX」是没有给定标题时的兜底写法。",
        ),
        plain(
          "格式表是查缺补漏，不是套模板：先看文种，再看题干有没有给出标题、要不要称谓和落款。",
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
    {
      id: "slm-09-next",
      type: "shenlun-question-links",
      title: "同题型迁移：再走三道公文",
      description:
        "先判文种和格式，再按文种目的筛材料要点；格式分是采分点。",
      items: [
        {
          questionKey: "jiangsu-a-2026/q3",
          label: "2026 江苏 A Q3 · 公文写作",
          note: "标准化专题讲座总结",
        },
        {
          questionKey: "jiangsu-a-2025/q3",
          label: "2025 江苏 A Q3 · 公文写作",
          note: "大运河文创大会简讯",
        },
        {
          questionKey: "jiangsu-a-2024/q3",
          label: "2024 江苏 A Q3 · 公文写作",
          note: "品诗词之美点评",
        },
      ],
    },
    sourceBoundary("slm-09-source"),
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
      { id: "slm-10-nav-6", label: "Q1 两版对照", targetBlockId: "slm-10-q1-intro" },
      { id: "slm-10-nav-7", label: "采分点落位", targetBlockId: "slm-10-q1-map" },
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
      id: "slm-10-q1-intro",
      type: "prose",
      title: "同一道 Q1，两版参考答案并列",
      paragraphs: [
        p(
          t("下面两份都来自《申论 · 2025 江苏 A 卷》Q1 的参考答案，", "strong"),
          t(
            "同属粉笔系同源组 1（referenceGroup=fenbi，independence=same-source）。左栏 q1-r2 是粉笔·小马哥版对照稿，右栏 q1-r3 是粉笔·白鹭版对照稿；本页只做结构对照，不把它们当作两位老师的原话，同源组内不构成独立机构共识。",
          ),
        ),
        plain(
          "读法：先看两版各自怎么分条，再看同一组采分点落在哪一条；不要先判断谁更好。",
        ),
        plain("两段都是全文，不是节选；只调整了分段，没有改字。"),
      ],
    },
    {
      id: "slm-10-q1-compare",
      type: "compare",
      title: "Q1 两版：同一组采分点，两种组织方式",
      leftTitle: "按小马哥结构整理（q1-r2）",
      rightTitle: "按白鹭结构整理（q1-r3）",
      leftItems: [
        {
          content: plain(
            "南京在江宁织造博物馆打造《大梦·红楼》沉浸展陈，以数字化、行进式体验还原情节，带动年轻人重读经典；",
          ),
        },
        {
          content: plain(
            "西安兴起“对诗人”潮玩，市民自发参与，让诗词走出课本、增强情感共鸣；",
          ),
        },
        {
          content: plain(
            "山西借《黑神话：悟空》推出“跟着悟空游山西”，发布线路、设打卡点、送通关文牒和文创，听取建议优化服务，国庆游客增长85%、消费翻番；",
          ),
        },
        {
          content: plain(
            "自贡以恐龙为核心打造超级IP，用动画片、主题业态和动漫小镇延伸产业链；",
          ),
        },
        {
          content: plain(
            "苏州博物馆以互动文创和VR沉浸体验升级消费，“为一座馆奔赴一座城”渐成潮流。",
          ),
        },
        {
          content: plain(
            "创意与旅游融合，让资源活起来、品牌亮起来、消费旺起来。",
          ),
        },
      ],
      rightItems: [
        {
          content: p(
            t("活化文化资源：", "strong"),
            t(
              "南京以《大梦·红楼》行进式沉浸展陈还原原著情节，西安以“对诗人”潮玩让诗词走出课本，吸引年轻人亲近经典、增强情感共鸣。",
            ),
          ),
        },
        {
          content: p(
            t("打造文化IP：", "strong"),
            t(
              "山西借《黑神话：悟空》设打卡点、送通关文牒、推特色文创，国庆游客增长85%、消费翻番；自贡以恐龙为核心开发动画片、主题业态和动漫文旅小镇，延伸产业链、塑造城市灵魂。",
            ),
          ),
        },
        {
          content: p(
            t("创新文创产品：", "strong"),
            t(
              "苏州博物馆以互动体验、情绪价值和VR沉浸展陈升级消费，“为一座馆奔赴一座城”渐成潮流。",
            ),
          ),
        },
        {
          content: plain(
            "创意与旅游深度融合，文化资源正加快转化为城市竞争力和消费增量。",
          ),
        },
      ],
    },
    {
      id: "slm-10-q1-map",
      type: "table",
      title: "同一组采分点，在两版里落在哪",
      columns: ["采分点", "按小马哥结构整理", "按白鹭结构整理"],
      rows: [
        [
          "q1-p1 南京：沉浸式展陈让经典走近年轻人",
          "第 1 条（南京）",
          "第 1 类「活化文化资源」",
        ],
        [
          "q1-p2 西安：对诗潮玩让诗词走出课本",
          "第 2 条（西安）",
          "第 1 类「活化文化资源」",
        ],
        [
          "q1-p3 山西：借游戏 IP 打造文旅新赛道",
          "第 3 条（山西）",
          "第 2 类「打造文化IP」",
        ],
        [
          "q1-p4 自贡：恐龙超级 IP 延伸产业链",
          "第 4 条（自贡）",
          "第 2 类「打造文化IP」",
        ],
        [
          "q1-p5 苏州：互动文创与 VR 升级消费",
          "第 5 条（苏州）",
          "第 3 类「创新文创产品」",
        ],
      ],
      caption:
        "两版都覆盖 5 个采分点；差异不是谁漏点，而是「按地区分条」还是「按做法归类」。",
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
      title: "诚实边界：同源、对照，不为凑差异编造",
      content: [
        plain(
          "同源组：q1-r1 / q1-r2 / q1-r3 均为 referenceGroup=fenbi、independence=same-source；页面只称「参考答案」，同源组内不构成独立机构共识。",
        ),
        plain(
          "标注：左栏 / 右栏是「按小马哥结构整理 / 按白鹭结构整理」，不是两位老师原答案；只看结构，不冒充作者。",
        ),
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
    {
      id: "slm-10-q2",
      type: "example-reveal",
      title: "自测 8A · 常漏点怎么选",
      source: "本教程自测",
      isRealQuestion: false,
      wrongNotebookEligible: false,
      stem: "你做题常漏点、答案写得很干，先练哪种结构更合适？",
      options: [
        { key: "A", text: "按白鹭式分栏，先把栏分细" },
        { key: "B", text: "按小马哥式固定结构：每条概括词 + 具体做法" },
        { key: "C", text: "两种都不学，凭感觉写" },
        { key: "D", text: "只背标题模板" },
      ],
      answer: "B",
      analysis: [
        plain(
          "先解决「写不全」：固定结构强迫每条都有概括词和具体做法；熟练后再考虑按题干分栏。",
        ),
      ],
    },
    {
      id: "slm-10-q3",
      type: "example-reveal",
      title: "自测 8B · 要点齐但平淡怎么选",
      source: "本教程自测",
      isRealQuestion: false,
      wrongNotebookEligible: false,
      stem: "要点基本齐，但答案平淡、字数撑不满，可以试哪种调整？",
      options: [
        { key: "A", text: "把每条概括词写得更长" },
        { key: "B", text: "按题干要素分栏，举措与成效配对，把同一批要点铺开" },
        { key: "C", text: "加更多「要 / 应该 / 需要」" },
        { key: "D", text: "删掉材料原词，换成四字术语" },
      ],
      answer: "B",
      analysis: [
        plain(
          "白鹭式分栏能把同一批要点铺开，答案更饱满；但栏别分得过细，栏内仍要保留材料关键词。",
        ),
      ],
    },
    {
      id: "slm-10-q4",
      type: "example-reveal",
      title: "自测 8C · 两种结构能不能混用",
      source: "本教程自测",
      isRealQuestion: false,
      wrongNotebookEligible: false,
      stem: "多要素题想混用两种结构，正确做法是什么？",
      options: [
        { key: "A", text: "一半分栏、一半融合，怎么顺手怎么来" },
        { key: "B", text: "先按题干定栏目，栏内仍用「概括词 + 具体内容」" },
        { key: "C", text: "只看字数，哪种写得多用哪种" },
        { key: "D", text: "把两种结构从头到尾各写一遍" },
      ],
      answer: "B",
      analysis: [
        plain(
          "先定栏目，再在栏内用统一结构；不要一半分栏一半融合，否则阅卷人找不到对应关系。",
        ),
      ],
    },
    sourceBoundary("slm-10-source"),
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
      { id: "slm-11-nav-6", label: "Q4 判分演示", targetBlockId: "slm-11-q4" },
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
      id: "slm-11-q4",
      type: "table",
      title: "用 Q4 走一遍累进四类文",
      columns: ["档次", "判据", "Q4 范文表现（q4-r2）", "自检结论"],
      rows: [
        [
          "四类文",
          "跑题",
          "标题、总论点扣住「文化创新创造」与「新质生产力 / 新征程」；三个分论点分别回答「靠什么创新」",
          "不跑题",
        ],
        [
          "三类文",
          "标题 + 开头（前+后）+ 总论点 + 分论点正确",
          "标题与首段末句同义；三个分论点句分别落在资源、融合、机制",
          "过三类门槛",
        ],
        [
          "二类文",
          "三类文基础 + 开头、结尾写得好",
          "开头名言→指示→影响→总论点；结尾名言→影响→展望，首尾呼应",
          "达到二类文要求",
        ],
        [
          "一类文",
          "二类文基础 + 分论点论证写得好",
          "三段都有例子 + 解释 + 回扣，不是只举未证",
          "达到一类文论证要求",
        ],
      ],
      caption:
        "只演示累进判断的逻辑，不给具体分数；「写得好」是自检判断，不是阅卷结论，也不做 AI 评分。",
    },
    {
      id: "slm-11-q4-callout",
      type: "callout",
      variant: "warning",
      title: "这不是判分，是自检",
      content: [
        plain(
          "本页不给出 Q4 得分，也不预测考试分数；累进四类文只用来看「先过哪道门槛、下一步补什么」。",
        ),
        plain(
          "四类文的判据只有「跑题」；不要因为没套模板就判四类。真实阅卷标准以考场要求为准。",
        ),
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
  subtitle: "单/双/多 · AB 与 ABC · 特殊 ABC · 四种模板",
  accessLevel: "free",
  accessible: true,
  sectionNav: {
    title: "本页",
    items: [
      { id: "slm-12-nav-1", label: "判主题类型", targetBlockId: "slm-12-flow" },
      { id: "slm-12-nav-2", label: "AB 与 ABC", targetBlockId: "slm-12-compare" },
      { id: "slm-12-nav-3", label: "特殊 ABC", targetBlockId: "slm-12-special" },
      { id: "slm-12-nav-4", label: "四种模板", targetBlockId: "slm-12-templates" },
      { id: "slm-12-nav-5", label: "第 4 段不是总结", targetBlockId: "slm-12-4th" },
      { id: "slm-12-nav-6", label: "第三层两种问题", targetBlockId: "slm-12-third" },
      { id: "slm-12-nav-7", label: "Q4 判定演示", targetBlockId: "slm-12-q4" },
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
      id: "slm-12-special",
      type: "table",
      title: "特殊 ABC：题干另给一个领域 C",
      columns: ["题干形态", "怎么判", "例子", "写法"],
      rows: [
        [
          "两个并列对策 + 一个领域",
          "A、B 是手段，C 是题干指定的落点",
          "轻车 / 壮马 → 执法工作",
          "A→C / B→C / A+B→C；C 不能改写成「基层治理」",
        ],
        [
          "递进关系",
          "题干出现「不仅……而且……」「更要」",
          "治已病 / 治未病 → 法治建设",
          "标题用「为基 / 为要」体现递进，不写成平均并列",
        ],
        [
          "两个动作 + 一个目标",
          "A、B 是做法，C 是目标",
          "知来处 / 明去处 → 乡村",
          "C 放标题后半句；三条分论点都要回到 C",
        ],
      ],
      caption:
        "特殊 ABC 最容易错在把 C 写宽：题干给「执法工作」，就不能写成「基层治理」。判不准时，把题干原词写进总论点，宁窄勿宽。",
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
      id: "slm-12-q4",
      type: "table",
      title: "Q4 题干：先判类型，不硬套",
      columns: ["判定项", "Q4 题干 / 范文证据", "结论"],
      rows: [
        [
          "关键词数量",
          "「文化创新」「文化创造」是近义动作；「新质生产力」「新征程」是两个落点",
          "不是典型 AB（两个概念互相作用），也不是典型 ABC（A、B 共同作用于一个 C）",
        ],
        [
          "第三个大目标 C",
          "题干没有单一大目标 C；两个落点并列",
          "不套 ABC 模板",
        ],
        [
          "处理",
          "按单主题多维度展开：分论点回答「靠什么创新」（资源、融合、机制）",
          "每个分论点都回扣「文化创新创造→新质生产力 / 新征程」",
        ],
      ],
      caption:
        "判类型是为了选结构，不是为了贴标签；判不出 AB / ABC 时，按单主题多维度写，不硬套。",
    },
    {
      id: "slm-12-q4-callout",
      type: "callout",
      variant: "note",
      title: "Q4 不是 AB / ABC 的典型题",
      content: [
        plain(
          "Q4 的主题句是「文化创新赋能新质生产力，文化创造助力奋进新征程」；两个分句是并列关系，不是 A 与 B 互相作用。",
        ),
        plain(
          "所以本页的 AB / ABC 模板在这道题上不适用；不代表模板错，只代表题干不属于那两类。",
        ),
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
  subtitle: "标题等式 · 关键词定位 · 标题三方案 · 开头 4 步 + 6 种写法",
  accessLevel: "free",
  accessible: true,
  sectionNav: {
    title: "本页",
    items: [
      { id: "slm-13-nav-1", label: "标题等式", targetBlockId: "slm-13-eq" },
      { id: "slm-13-nav-2", label: "关键词定位", targetBlockId: "slm-13-keywords" },
      { id: "slm-13-nav-3", label: "影响三法", targetBlockId: "slm-13-parts" },
      { id: "slm-13-nav-4", label: "万能影响", targetBlockId: "slm-13-universal" },
      { id: "slm-13-nav-5", label: "标题三方案", targetBlockId: "slm-13-title3" },
      { id: "slm-13-nav-6", label: "开头 4 步", targetBlockId: "slm-13-open" },
      { id: "slm-13-nav-7", label: "6 种写法", targetBlockId: "slm-13-six" },
      { id: "slm-13-nav-8", label: "真题带做", targetBlockId: "slm-13-guided" },
      { id: "slm-13-nav-9", label: "Q4 标题开头", targetBlockId: "slm-13-q4" },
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
      id: "slm-13-keywords",
      type: "flow",
      title: "关键词定位：先找词，再判位置",
      steps: [
        {
          title: "找题干核心词",
          description:
            "优先用题干原词；有「就近原则」时，选离主题句最近的词，不自己换成近义词。",
        },
        {
          title: "判对策还是影响",
          description:
            "动作、手段、做法 → 对策，放标题前半句；目标、局面、结果 → 影响，放后半句。",
        },
        {
          title: "查题干有没有 C",
          description:
            "两个词并列且另给领域或目标，按 ABC 处理；判不出就按单主题多维度写，不硬套。",
        },
        {
          title: "补万能影响",
          description:
            "题干没有宏观影响词时，从储备里选一条；能就近提取材料影响时，优先用材料的。",
        },
        {
          title: "回读一遍",
          description:
            "标题和总论点连起来读，题干关键词是否都出现；缺一个就补进去，不先改文采。",
        },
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
      id: "slm-13-universal",
      type: "key-point",
      title: "题干没有影响词：6 条万能影响",
      points: [
        { content: plain("推动高质量发展") },
        { content: plain("共创美好未来") },
        { content: plain("构建发展新格局") },
        { content: plain("谱写发展新篇") },
        { content: plain("开创事业新局面") },
        { content: plain("绽放青春新光彩（青年主题优先）") },
      ],
    },
    {
      id: "slm-13-universal-tip",
      type: "tip",
      variant: "tip",
      title: "万能影响只补后半句",
      content: [
        plain(
          "万能影响不能替代题干主题词，也不能拿来当分论点。它只解决「标题后半句没词可用」这一件事。",
        ),
        plain(
          "材料里已经有现成的影响表述（如「高质量发展」「乡村振兴」）时，优先用材料的，万能影响只兜底。",
        ),
      ],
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
      id: "slm-13-title3",
      type: "table",
      title: "标题三方案：先选壳，再填词",
      columns: ["方案", "句式", "适合", "例"],
      rows: [
        [
          "常规式",
          "动词 + 主题词 + 影响",
          "题干动词明确",
          "以产业振兴为钥，开启乡村全面振兴之门",
        ],
        [
          "万能式",
          "以 XX 破题 / 为笔 + 影响",
          "想不出动词",
          "以成长破题，谱写化解烦恼新篇",
        ],
        [
          "比喻式",
          "以 XX 为基 / 炬 / 钥 + 影响",
          "需要形象但不过度",
          "以科技为炬，照亮公益之路",
        ],
      ],
      caption:
        "三种只是壳；主题词必须来自题干，不能为了对仗换词。标题花哨但关键词丢了，仍然按跑题风险处理。",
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
      id: "slm-13-redline",
      type: "callout",
      variant: "warning",
      title: "标题的三个跑题信号",
      content: [
        plain("题干关键词一个都没进标题，也没进总论点。"),
        plain("对策和影响写反：把目标当手段，或把手段当目标。"),
        plain("标题只有两个名词并置，读者看不出主张。"),
        p(
          t("出现任意一条，", "strong"),
          t("先回题干重找关键词，不要先改文采。"),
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
    {
      id: "slm-13-guided",
      type: "shenlun-guided",
      guideId: "slm-13-q4-opening",
    },
    {
      id: "slm-13-q4",
      type: "table",
      title: "Q4 标题与开头对照（q4-r2）",
      columns: ["位置", "原文（q4-r2）", "作用", "对应规则"],
      rows: [
        [
          "标题",
          "以文化创新创造，激活新质生产力动能",
          "以 + 主题词 + 影响；标题即总论点",
          "标题等式：对策 + 影响",
        ],
        [
          "开头第 1 句",
          "“惟创新者进，惟创新者强，惟创新者胜。”",
          "名言警句，先声夺人",
          "开头第 1 步：名言（题干→材料→积累）",
        ],
        [
          "开头第 2 句",
          "习近平总书记在中共中央政治局第十七次集体学习时强调，“要着力激发全民族文化创新创造活力”。",
          "权威背景，扣住题干指示",
          "开头第 2 步：背景 / 影响",
        ],
        [
          "开头第 3 句",
          "文化创新创造，既是文化繁荣的生命线，也是动能接续转换的源头水。",
          "影响：关键词法 + 比喻",
          "开头第 2 步：影响",
        ],
        [
          "开头第 4 句",
          "新征程上，唯有激发文化创新创造活力，让资源活起来、业态新起来、机制顺起来，方能赋能新质生产力、助力奋进新征程。",
          "总论点：对策 + 影响，与标题同义",
          "开头第 4 步：总论点",
        ],
      ],
      caption:
        "开头 4 步在这段里是「名言→背景 / 影响→影响→总论点」；第 2、3 句都算「影响」层，不必机械数句子。",
    },
    {
      id: "slm-13-q4-tip",
      type: "tip",
      variant: "tip",
      title: "标题是壳，关系才是内容",
      content: [
        plain(
          "Q4 标题没有用「以……为笔」，而是「以……，激活……」；模板只提供壳，主题词和关系才是内容。",
        ),
        plain(
          "总论点同时出现「文化创新创造」和「新质生产力 / 新征程」，这就是题干两个落点都扣住。",
        ),
        plain(
          "如果你写「以文化创新之笔，绘新质生产力蓝图」，也可以；不要因为和范文不一样就改。",
        ),
      ],
    },
    {
      id: "slm-13-q2",
      type: "example-reveal",
      title: "自测 11 · 题干没有影响词",
      source: "本教程自测",
      isRealQuestion: false,
      wrongNotebookEligible: false,
      stem: "题干只给了一个主题词，没有给宏观影响词，标题后半句应该怎么写？",
      options: [
        { key: "A", text: "空着，只写主题词" },
        { key: "B", text: "从万能影响储备里选一条，贴住主题" },
        { key: "C", text: "随便造一个更大的目标" },
        { key: "D", text: "把主题词再写一遍" },
      ],
      answer: "B",
      analysis: [
        plain(
          "万能影响用来补后半句，不能替代主题词；能就近提取材料影响时，优先用材料的。",
        ),
      ],
    },
  ],
};

const SLM14: RawPage = {
  id: "slm-14",
  nodeId: "slm-node-14",
  title: "分论点与论证",
  subtitle: "找分论点 4 步 · 三句式 · 事例四要素 · 论证 5 步",
  accessLevel: "free",
  accessible: true,
  sectionNav: {
    title: "本页",
    items: [
      { id: "slm-14-nav-1", label: "来源优先级", targetBlockId: "slm-14-source" },
      { id: "slm-14-nav-2", label: "找分论点 4 步", targetBlockId: "slm-14-find" },
      { id: "slm-14-nav-3", label: "3 个例子", targetBlockId: "slm-14-examples" },
      { id: "slm-14-nav-4", label: "文体与句式", targetBlockId: "slm-14-angle" },
      { id: "slm-14-nav-5", label: "论证 5 步", targetBlockId: "slm-14-argue" },
      { id: "slm-14-nav-6", label: "事例四要素", targetBlockId: "slm-14-evidence" },
      { id: "slm-14-nav-7", label: "真题带做", targetBlockId: "slm-14-guided" },
      { id: "slm-14-nav-8", label: "Q4 段落拆解", targetBlockId: "slm-14-q4" },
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
      id: "slm-14-find",
      type: "flow",
      title: "找分论点 4 步：从题干到三条",
      steps: [
        {
          title: "判主题类型",
          description:
            "单主题、双主题还是多主题；双主题再判 AB / ABC。类型决定分论点怎么排。",
        },
        {
          title: "拆题干",
          description:
            "圈出 A、B、C；对策词和影响词分开；题干原词优先，不急着换近义词。",
        },
        {
          title: "材料定位",
          description:
            "首尾段找总括句，段首段尾找高频词，关联词找逻辑，主体（政府/企业/社会/个人）找角度。",
        },
        {
          title: "组合成三条",
          description:
            "并列或递进；每条都必须是总论点的必要条件；不重复、不交叉、不平均分配篇幅。",
        },
        {
          title: "回读题干",
          description:
            "三条合起来能不能覆盖题干所有关键词；缺一个就补，不靠文采遮过去。",
        },
      ],
    },
    {
      id: "slm-14-examples",
      type: "table",
      title: "3 个江苏 A 例子：从题干到分论点",
      columns: ["真题", "主题类型", "题干线索", "3 个分论点"],
      rows: [
        [
          "2022 新职业",
          "单主题 · 策论文",
          "政府服务管理；材料给职业名录、职称、社保",
          "引导职业观念 / 探索职称制度 / 加强社会保障",
        ],
        [
          "2026 品牌与标准",
          "双主题 ABC",
          "品牌、标准 → 中国式现代化 / 高质量发展",
          "品牌建设 / 标准引领 / 政策联动",
        ],
        [
          "2021 重实干",
          "单主题",
          "牡丹 / 麦花比喻；青年干部",
          "为民服务 / 学习提升 / 扎根基层",
        ],
      ],
      caption:
        "三个例子只示范「怎么找」，不规定必须写这三条；考场以材料和题干为准。完整提纲训练在 /shenlun/essay。",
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
      id: "slm-14-polish",
      type: "table",
      title: "三种分论点句式：先定文体，再选句式",
      columns: ["文体", "句式", "例", "注意"],
      rows: [
        [
          "策论文",
          "总论点 + 对策",
          "推动农业高质量发展，需在质量兴农上下功夫",
          "三条分论点必须都是对策",
        ],
        [
          "政论文",
          "总论点 + 影响",
          "做好民生小事，有利于增进人民幸福",
          "三条分论点必须都是影响",
        ],
        [
          "议论文",
          "总论点 + 对策 + 影响",
          "推进基层治理现代化，需坚持人民中心，提升治理温度",
          "题干不限文体时优先",
        ],
      ],
      caption:
        "常备包装只选一套：二字（着眼 / 考量）、三字（下功夫 / 动真格）、四字（放在心上 / 抓在手上）。同一篇混用两套，句式就散了。",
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
      id: "slm-14-evidence",
      type: "flow",
      title: "事例论证四要素：问题 → 主体 → 对策 → 影响",
      steps: [
        {
          title: "问题",
          description:
            "这个例子针对什么痛点或背景；没有问题的例子，先补一句，不然读者不知道它为什么出现。",
        },
        {
          title: "主体",
          description: "谁做的：政府、企业、个人还是组织；一个例子只留一个主体。",
        },
        {
          title: "对策",
          description: "具体做了什么，动词开头；材料里的专有名词和数字尽量保留。",
        },
        {
          title: "影响",
          description:
            "产生了什么效果；从微观个人升到中观组织，再升到宏观国家 / 社会。",
        },
        {
          title: "解释回扣",
          description:
            "用「这说明 / 其共性 / 可见」把例子接回分论点；没有这一句，就是只举未证。",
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
      id: "slm-14-objective",
      type: "tip",
      variant: "tip",
      title: "客观题也能当论据：改写三步",
      content: [
        plain(
          "从前面小题的答案里找「主体 + 对策 + 影响」三要素；概括题、公文题里已经写好的要点，可以直接搬。",
        ),
        plain(
          "把要点句改成叙述句，保留材料里的专有名词和数字；不要换成外部案例。",
        ),
        plain(
          "后面补一句「这启示我们……」，接回本节分论点；只搬例子、不接论点，仍然是只举未证。",
        ),
      ],
    },
    {
      id: "slm-14-guided",
      type: "shenlun-guided",
      guideId: "slm-14-q4-argument",
    },
    {
      id: "slm-14-q4",
      type: "table",
      title: "Q4 分论点段对照（q4-r2 · 资源活化段）",
      columns: ["段落成分", "原文（q4-r2）", "作用"],
      rows: [
        [
          "分论点句",
          "以资源活化固本，让文化创新“有根可依”。",
          "段首立论，句式与另两段统一",
        ],
        [
          "原理句",
          "文化之新，不在推倒重来，而在返本开新。",
          "用对比讲道理，代替名言",
        ],
        [
          "例子 1",
          "南京在江宁织造博物馆打造《大梦·红楼》……不少年轻人由此重读经典",
          "材料例子，证明「资源活化」",
        ],
        [
          "例子 2",
          "苏州把吴王夫差剑卡通化，做成抱枕、挂件、玩偶，让镇馆之宝走进日常",
          "第二个例子，扩大覆盖面",
        ],
        [
          "解释",
          "其共性是把沉睡的文化资源转化为可感知、可参与、可消费的体验。",
          "例子后解释，完成论证",
        ],
        [
          "反面",
          "反观一些地方，重开发轻阐释、重形似轻神似……热闹过后难留余味。",
          "反面论证，增强说服力",
        ],
        [
          "回扣",
          "激活文化创新，须先读懂脚下的土地：深挖文化内核，用数字技术还原场景，用艺术表达传递温度，让创意在本土土壤里扎根。",
          "段末回扣分论点",
        ],
      ],
      caption:
        "这段没有机械按「名言→影响→问题→对策→回扣」五步排；它用原理句开头、例子后解释、反面收束、段末回扣。判断标准是论证成立，不是步数齐全。",
    },
    {
      id: "slm-14-q4-callout",
      type: "callout",
      variant: "note",
      title: "三段不必长一个样",
      content: [
        plain(
          "另两段结构不同：融合创新段用 AI / XR / VR 数据和案例；机制创新段用扬州政策 / 版权 / 产学研做法。不要要求每段都长一个样。",
        ),
        plain(
          "例子后没有「其共性 / 这说明 / 可见」这类解释句，就是只举未证；先把例子接回分论点，再谈文采。",
        ),
      ],
    },
    {
      id: "slm-14-q1",
      type: "example-reveal",
      title: "自测 12 · 分论点来源优先级",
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
    {
      id: "slm-14-q2",
      type: "example-reveal",
      title: "自测 13 · 只举未证",
      source: "本教程自测",
      isRealQuestion: false,
      wrongNotebookEligible: false,
      stem: "下面哪种情况属于「只举未证」？",
      options: [
        { key: "A", text: "例子后写「其共性是把资源转化为体验」，再回扣分论点" },
        { key: "B", text: "例子讲完直接进入下一段" },
        { key: "C", text: "例子前先写问题，再写主体和对策" },
        { key: "D", text: "例子后写「这说明」，把效果升到宏观" },
      ],
      answer: "B",
      analysis: [
        plain(
          "例子讲完没有解释、没有回扣，读者不知道它证明了什么；至少要有一句「这说明 / 其共性 / 可见」把例子接回分论点。",
        ),
      ],
    },
  ],
};

const SLM15: RawPage = {
  id: "slm-15",
  nodeId: "slm-node-15",
  title: "结尾、范文拆解与进阶档",
  subtitle: "结尾 3 步 + 3 模板 · 范文逐段对应 · 7 天提纲计划",
  accessLevel: "free",
  accessible: true,
  sectionNav: {
    title: "本页",
    items: [
      { id: "slm-15-nav-1", label: "结尾 3 步", targetBlockId: "slm-15-end" },
      { id: "slm-15-nav-2", label: "结尾 3 模板", targetBlockId: "slm-15-end3" },
      { id: "slm-15-nav-3", label: "预制菜范文", targetBlockId: "slm-15-table" },
      { id: "slm-15-nav-4", label: "进阶档", targetBlockId: "slm-15-advanced" },
      { id: "slm-15-nav-5", label: "自检 8 问", targetBlockId: "slm-15-checklist" },
      { id: "slm-15-nav-6", label: "7 天计划", targetBlockId: "slm-15-plan7" },
      { id: "slm-15-nav-7", label: "Q4 维度映射", targetBlockId: "slm-15-q4-intro" },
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
      id: "slm-15-end3",
      type: "table",
      title: "结尾 3 模板：三选一，不叠用",
      columns: ["模板", "结构", "适合", "短例"],
      rows: [
        [
          "名言收束",
          "名言 + 影响 + 展望",
          "有贴题名言",
          "「追风赶月莫停留。」让……在……中行稳致远。",
        ],
        [
          "回扣标题",
          "回扣标题词 + 影响 + 号召",
          "标题有明确主题词",
          "让……真正落地，还需……；唯此，才能……。",
        ],
        [
          "问题对策",
          "问题 + 对策 + 展望",
          "没有合适名言",
          "……仍是短板。唯有……，才能……。",
        ],
      ],
      caption:
        "结尾三选一，不把三种叠在一起；最后一句回到标题里的词，形成首尾呼应。",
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
      title: "另一篇范文：预制菜（只看结构）",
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
      id: "slm-15-q4-intro",
      type: "prose",
      title: "Q4 范文对应 5 个篇章维度",
      paragraphs: [
        p(
          t("下面用 Q4 范文（q4-r2，粉笔·袁东版，同源组 1）做 5 个篇章维度的自检映射。", "strong"),
        ),
        plain(
          "5 个维度来自《申论 · 2025 江苏 A 卷》Q4 的 essayCriteria（q4-e1..e5）：审题与立意、标题与开头、结构与分论点、材料使用与论证、语言与卷面。",
        ),
        plain(
          "这是人工复盘框架，不是阅卷分值，不做 AI 评分，也不是唯一正确结构。",
        ),
      ],
    },
    {
      id: "slm-15-q4-map",
      type: "table",
      title: "Q4 范文 ↔ 5 个篇章维度",
      columns: ["篇章维度", "范文对应（q4-r2）", "这段在做什么", "自检问题"],
      rows: [
        [
          "审题与立意（q4-e1）",
          "标题 + 第 1 段末句总论点 + 第 2/3/4 段段首三个分论点句",
          "标题、总论点扣住「文化创新创造→新质生产力 / 新征程」；三个分论点都回答「靠什么创新」",
          "能否一句话说清「谁通过什么文化创新，推动什么新质生产力」？",
        ],
        [
          "标题与开头（q4-e2）",
          "标题 + 第 1 段：「名言→总书记指示→影响→总论点」",
          "标题有动作和关系；开头三句内交代背景、总论点和方向",
          "标题是否只有两个名词并置？开头有没有总论点？",
        ],
        [
          "结构与分论点（q4-e3）",
          "第 2/3/4 段段首：「以资源活化固本」「以融合创新强筋」「以机制创新聚力」",
          "三条分论点分别落在资源、融合、机制三个层面，句式统一",
          "每个分论点是否是总论点的必要条件？段首句能否单独读成完整判断？",
        ],
        [
          "材料使用与论证（q4-e4）",
          "第 2 段南京《大梦·红楼》/ 苏州吴王夫差剑；第 3 段江苏展区 AI / XR、苏州博物馆 VR 数据；第 4 段扬州广陵版权平台 / 五所高校；例子后有「其共性……」「文化创新不是……而是……」「机制顺了……」",
          "例子来自给定资料，例子后有解释，不是只举未证",
          "每个例子后有没有一句「这说明……」？有没有编造数据？",
        ],
        [
          "语言与卷面（q4-e5）",
          "书面语、排比、引号；正文 5 段，约 1100 字，符合 1000 字左右要求",
          "语言准确，段落清楚，字数接近要求；没有连续空泛口号",
          "有没有连续两句只有评价词？段落 / 字数是否接近要求？教程看不到字迹，不评卷面分。",
        ],
      ],
      caption:
        "同一段可能同时服务多个维度，表中只标最直接的一项；映射是「可以这样看」，不是「只能这样写」。",
    },
    {
      id: "slm-15-q4-callout",
      type: "callout",
      variant: "note",
      title: "映射边界：自检框架，不是评分表",
      content: [
        plain(
          "这不是阅卷分值表：5 个维度不作加权求和，也不给分数、不做 AI 评分、不预测考试分数。",
        ),
        plain(
          "文无定式：补充段可选，缺了不扣分；不因偏离模板扣分。",
        ),
        plain(
          "如果真实阅卷标准与这里不同，以考场要求为准。",
        ),
      ],
    },
    {
      id: "slm-15-q4-tip",
      type: "tip",
      variant: "tip",
      title: "先判门槛，再看细节",
      content: [
        plain(
          "先用「是否跑题」做门槛，再看标题 / 开头 / 总论点 / 分论点是否一致，最后看例子有没有被解释；不要反过来先数修辞。",
        ),
        plain(
          "语言与卷面在教程里只能自检段落、字数、标点、可读性；字迹和真实卷面分不评。",
        ),
      ],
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
      title: "写完先过一遍：袁东 8 问",
      content: [
        plain("标题、总论点、开头末句是不是同一句意思？"),
        plain("题干关键词是否都进了标题或总论点？"),
        plain("主题类型判对了吗（单/双/多，AB/ABC）？"),
        plain("三个分论点是否都是总论点的必要条件？"),
        plain("三个分论点句式是否统一、包装是否同一套？"),
        plain("每段是否有解释 / 例子 / 回扣，而不是只举未证？"),
        plain("结尾是否回扣标题，完成「名言 → 影响 → 展望」？"),
        plain("字数、段落、卷面是否接近要求？"),
      ],
    },
    {
      id: "slm-15-plan7",
      type: "flow",
      title: "7 天提纲训练：只练审题和结构",
      steps: [
        {
          title: "第 1–2 天",
          description:
            "2021、2022：只列提纲，15 分钟/题；先写标题、总论点、3 个分论点，不写开头结尾。",
        },
        {
          title: "第 3–4 天",
          description:
            "2023、2024：列完对照参考，标出「关键词漏了 / 分论点重复 / 句式不统一」。",
        },
        {
          title: "第 5–6 天",
          description:
            "2025、2026：先判主题类型，再列提纲；判不出的回 slm-12 重看 AB/ABC。",
        },
        {
          title: "第 7 天",
          description:
            "回看 6 份提纲，归纳 3 个高频问题；选最弱的一篇写成文，再按 5 维自评。",
        },
        {
          title: "之后每周",
          description:
            "1 篇完整成文 + 5 维自评；不再每天写全文，把时间留给提纲和复盘。",
        },
      ],
    },
    {
      id: "slm-15-q1",
      type: "example-reveal",
      title: "自测 14 · 补充段是否必需",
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
    {
      id: "slm-15-q2",
      type: "example-reveal",
      title: "自测 15 · 7 天提纲训练",
      source: "本教程自测",
      isRealQuestion: false,
      wrongNotebookEligible: false,
      stem: "7 天提纲训练，每天最应该先写哪三项？",
      options: [
        { key: "A", text: "标题、总论点、3 个分论点" },
        { key: "B", text: "开头、结尾、名言" },
        { key: "C", text: "三个例子、数据、对策" },
        { key: "D", text: "全文 1000 字" },
      ],
      answer: "A",
      analysis: [
        plain(
          "提纲训练只练审题和结构：先定标题、总论点、3 个分论点；例子和成文放到后续。",
        ),
      ],
    },
  ],
};

const SLM16: RawPage = {
  id: "slm-16",
  nodeId: "slm-node-16",
  title: "浙江高频：短评与微评论写作",
  subtitle: "200 字微评论 vs 600 字新闻短评 · 夹叙夹议",
  accessLevel: "free",
  accessible: true,
  sectionNav: {
    title: "本页",
    items: [
      { id: "slm-16-nav-1", label: "为什么必考", targetBlockId: "slm-16-intro" },
      { id: "slm-16-nav-2", label: "微评论 vs 短评", targetBlockId: "slm-16-compare" },
      { id: "slm-16-nav-3", label: "四步骨架", targetBlockId: "slm-16-flow" },
      { id: "slm-16-nav-4", label: "避坑铁律", targetBlockId: "slm-16-rules" },
      { id: "slm-16-nav-5", label: "真题直达", targetBlockId: "slm-16-links" },
    ],
  },
  blocks: [
    {
      id: "slm-16-intro",
      type: "prose",
      title: "浙江 A 卷的“半壁江山”：新闻短评与微评论",
      paragraphs: [
        p(
          t("在近 5 套浙江 A 真题（15 题）中，公文写作占 8 题，其中「短评 / 微评论」独占 4 题", "strong"),
          t("（2023 Q2、2024 Q1、2025 Q2、2026 Q2），分值高达 20–30 分。它不是普通归纳概括，而是“带观点、有温度、夹叙夹议”的新闻评论。"),
        ),
        plain(
          "写短评最常见的丢分，是把它写成干巴巴的“1. 2. 3. 做法清单”，或者脱离材料纯喊口号。高分短评必须做到：事实来自材料，观点立在段首，评论紧扣事实。",
        ),
      ],
    },
    {
      id: "slm-16-compare",
      type: "table",
      title: "200 字微评论 vs 600 字新闻短评",
      columns: ["维度", "微评论（约 200 字，如 2024 Q1 杭州亚运）", "新闻短评（约 600 字，如 2023/2025/2026 Q2）"],
      rows: [
        ["篇幅与段落", "通常 1 段成篇，不写冗长标题或仅用极简短标题", "独立标题 + 3–4 个自然段（开篇破题 + 主体评析 + 结尾升华）"],
        ["核心动作", "一句话亮立场 + 2–3 个材料高频亮点浓缩 + 一句点睛收束", "亮明总观点 + 2–3 层夹叙夹议（先叙材料事实/数据，再评意义/价值） + 展望号召"],
        ["语言风格", "短句为主、节奏明快、一针见血", "平实大气、有新闻时评的锐度与画面感，善用短句与精准动词"],
      ],
    },
    {
      id: "slm-16-flow",
      type: "flow",
      title: "浙江短评四步骨架",
      steps: [
        {
          title: "1. 拟好吸睛但克制的标题",
          description: "点明核心对象 + 价值判断（如《服务型制造点亮“浙江智造”》《中国电力“扬帆出海”底气何来》），切忌假大空。",
        },
        {
          title: "2. 开篇由事入评，亮明主旨",
          description: "用 2–3 句话交代新闻由头（材料中的标志性事件/数据），顺势抛出整篇短评的核心观点。",
        },
        {
          title: "3. 主体分层“夹叙夹议”",
          description: "每一层先用一句话高度概括材料事实（叙），紧跟一句剖析其背后的规律、经验或价值（议）；要点全覆盖且自然融入行文，不生硬列“一、二、三”。",
        },
        {
          title: "4. 结尾立足当下、面向未来",
          description: "用 2 句话拔高意义或发出务实倡议，回扣标题与材料主题，干净收束。",
        },
      ],
    },
    {
      id: "slm-16-rules",
      type: "key-point",
      title: "浙江短评三条避坑铁律",
      points: [
        {
          content: p(
            t("严禁写成机械分条概括：", "strong"),
            t("短评重行文流畅与评论感，把采分点编织进自然段与过渡句中，不要满篇“（1）（2）（3）”。"),
          ),
        },
        {
          content: p(
            t("严禁脱离材料空发议论：", "strong"),
            t("浙江短评依然按材料采分点给分！600 字里至少 60% 的信息量必须锚定材料中的具体做法、成效与亮点，再用评论句串联拔高。"),
          ),
        },
        {
          content: p(
            t("严控字数红线：", "strong"),
            t("600 字短评建议控制在 540–590 字，200 字微评论控制在 175–195 字；用二稿精修反复练“删形容词、留关键词”。"),
          ),
        },
      ],
    },
    {
      id: "slm-16-links",
      type: "shenlun-question-links",
      title: "直接进入 4 道浙江短评真题精练",
      description: "点击直达双栏精练工作台，先独立限字成文，再逐点对照与二稿精修。",
      items: [
        { questionKey: "zhejiang-a-2026/q2", label: "2026 浙江 A Q2 · 600字短评", note: "中国电力“扬帆出海”短评" },
        { questionKey: "zhejiang-a-2025/q2", label: "2025 浙江 A Q2 · 600字短评", note: "服务型制造的浙江实践短评" },
        { questionKey: "zhejiang-a-2024/q1", label: "2024 浙江 A Q1 · 200字微评论", note: "关于杭州亚运的微评论" },
        { questionKey: "zhejiang-a-2023/q2", label: "2023 浙江 A Q2 · 600字短评", note: "为《N市日报》新闻报道配发短评" },
      ],
    },
  ],
};

const SLM17: RawPage = {
  id: "slm-17",
  nodeId: "slm-node-17",
  title: "江浙双省考情策略与一段话压缩",
  subtitle: "江苏一段话铁律 · 150 分钟配速 · 二稿精修法",
  accessLevel: "free",
  accessible: true,
  sectionNav: {
    title: "本页",
    items: [
      { id: "slm-17-nav-1", label: "双省差异", targetBlockId: "slm-17-diff" },
      { id: "slm-17-nav-2", label: "一段话压缩", targetBlockId: "slm-17-compress" },
      { id: "slm-17-nav-3", label: "150 分钟配速", targetBlockId: "slm-17-pace" },
      { id: "slm-17-nav-4", label: "提分闭环", targetBlockId: "slm-17-loop" },
    ],
  },
  blocks: [
    {
      id: "slm-17-diff",
      type: "table",
      title: "江苏 A vs 浙江 A 考情核心差异",
      columns: ["维度", "江苏省考 A 卷", "浙江省考 A 卷"],
      rows: [
        ["题量与分值", "4 题（20 + 20 + 20 + 40 = 100 分）", "3 题（20 + 30 + 50 = 100 分）"],
        ["小题特色", "Q1 常考「一段话」归纳概括（250–300 字）；Q2 偏深度综合分析；Q3 偏务实公文", "前两题高频考公文/短评/微评论（15 题中占 8 题），要求语言流畅且评论感强"],
        ["大作文特色", "40 分，1000 字左右，重基层治理、文化与实干主题，反空泛套话", "50 分，1000–1200 字，极重经济产业与时代主旨转化，决定总分成败"],
        ["对策题考频", "独立提出对策题极少（库内 0 题），对策能力主要融入综合分析与公文写作", "独立提出对策题极少（库内 0 题），对策多作为公文/大作文的落脚层出现"],
      ],
    },
    {
      id: "slm-17-compress",
      type: "key-point",
      title: "江苏高频：一段话限字压缩四刀法",
      points: [
        {
          content: p(
            t("第一刀·去空帽：", "strong"),
            t("题干要求「用一段话归纳概括」时，直接切入要点，不写占 20 字却零采分点的空泛总起句。"),
          ),
        },
        {
          content: p(
            t("第二刀·留果删程：", "strong"),
            t("题干问“成效”就死盯变化、数据与影响，大刀砍掉“召开会议、投入资金、领取披风”等流程动作。"),
          ),
        },
        {
          content: p(
            t("第三刀·去虚换实：", "strong"),
            t("把“非常显著地提升了广大群众的……”压缩为“显著提升群众……”，把修饰形容词换成材料里的硬核动词与名词。"),
          ),
        },
        {
          content: p(
            t("第四刀·分号控节：", "strong"),
            t("一段话不分自然段、不加小标题，用分号（；）清晰隔开不同地区或维度，让阅卷人一眼数清你的 5–6 个采分点。"),
          ),
        },
      ],
    },
    {
      id: "slm-17-pace",
      type: "table",
      title: "150 分钟整卷考场配速参考",
      columns: ["阶段", "江苏 A（4 题）", "浙江 A（3 题）"],
      rows: [
        ["通读审题 + 划要素", "10 分钟", "10 分钟"],
        ["Q1 + Q2 + Q3（小题/公文）", "75 分钟（25 + 25 + 25）", "65 分钟（Q1 25 分 + Q2 40 分）"],
        ["大作文（立意 + 成文）", "60 分钟（40 分，1000 字）", "70 分钟（50 分，1100 字）"],
        ["检查字数与格式", "5 分钟", "5 分钟"],
      ],
    },
    {
      id: "slm-17-loop",
      type: "flow",
      title: "申论真正提分的四步闭环",
      steps: [
        {
          title: "1. 带题划词",
          description: "在双栏工作台左栏用四色荧光笔标出问题/原因/做法/成效/金句，自动汇入右侧要点草稿箱。",
        },
        {
          title: "2. 限时限格写一稿",
          description: "切到 25 格答题纸（或纸笔模式），在字数红线与倒计时内独立完成一稿。",
        },
        {
          title: "3. 多版对照 + 统一错因",
          description: "对比粉笔/小马哥/白鹭多版答案，逐点三态自评并标记 6 类错因；需要深度点评时一键复制外部 AI 精批 Prompt。",
        },
        {
          title: "4. 红笔二稿精修看 Diff",
          description: "写 10 道新题不如改 3 遍旧题！钉住漏点进入二稿删改，用逐字 Diff 亲眼验证字数压缩与要点补齐。",
        },
      ],
    },
    {
      id: "slm-17-links",
      type: "shenlun-question-links",
      title: "立刻实战：江浙代表真题",
      description: "挑一道代表真题进入双栏工作台，走完「划词 → 限格写 → 多版对照 → 二稿精修」闭环。",
      items: [
        { questionKey: "jiangsu-a-2026/q1", label: "2026 江苏 A Q1 · 一段话归纳", note: "不超过 300 字限字压缩实战" },
        { questionKey: "jiangsu-a-2025/q1", label: "2025 江苏 A Q1 · 一段话归纳", note: "三版名师对照（粉笔/小马哥/白鹭）" },
        { questionKey: "zhejiang-a-2026/q3", label: "2026 浙江 A Q3 · 50分大作文", note: "“电力自由”带来产业竞争优势" },
        { questionKey: "jiangsu-a-2025/q4", label: "2025 江苏 A Q4 · 40分大作文", note: "大作文立意与材料案例转化" },
      ],
    },
  ],
};

const SLM18: RawPage = {
  id: "slm-18",
  nodeId: "slm-node-18",
  title: "广东专题：省市/县镇分卷与对策精写",
  subtitle: "200/300 字极限控字 · 问题＋对策配对 · 广东双卷大作文",
  accessLevel: "free",
  accessible: true,
  sectionNav: {
    title: "本页",
    items: [
      { id: "slm-18-nav-1", label: "双卷差异", targetBlockId: "slm-18-diff" },
      { id: "slm-18-nav-2", label: "小题铁律", targetBlockId: "slm-18-rules" },
      { id: "slm-18-nav-3", label: "150 分钟配速", targetBlockId: "slm-18-pace" },
      { id: "slm-18-nav-4", label: "代表真题", targetBlockId: "slm-18-links" },
    ],
  },
  blocks: [
    {
      id: "slm-18-diff",
      type: "table",
      title: "广东省市卷 vs 县镇卷核心差异（3 题 100 分）",
      columns: ["维度", "广东省市卷", "广东县镇卷"],
      rows: [
        ["高频主题", "产业科技创新、科研成果转化、绿色工厂与零碳园区高质量发展", "“百千万工程”、荔枝土特产与科技兴农、古树保护与绿美广东生态建设"],
        ["Q1（20分 · ≤200字）", "产业科创举措、企业创新主体做法、“绿色工厂”之“绿”等归纳", "荔枝“土特产”主要做法、绿色与产业共性做法提炼"],
        ["Q2（30分 · ≤300字）", "高频考「问题＋对策」建议，要求把圆桌/座谈多方发言去重并配对", "高频考「免头尾调研汇报主要内容」（百千万工程）或古树保护/农业科技对策"],
        ["Q3（50分 · 大作文）", "政论＋策论兼修（1000字左右），紧扣高水平科技自立自强与绿色发展", "实干策论＋民生情怀（800–1000字），紧扣产业振兴、百千万与绿美民生"],
      ],
    },
    {
      id: "slm-18-rules",
      type: "key-point",
      title: "广东小题与公文三条考场铁律",
      points: [
        {
          content: p(
            t("Q1（200 字）绝不写总括废话：", "strong"),
            t("200 字红线只够放 4–5 组「概括词：硬核动宾短语」；砍掉“主要举措包括如下几个方面”，首句直接切分点。"),
          ),
        },
        {
          content: p(
            t("Q2（300 字）问题＋对策一一配对：", "strong"),
            t("先用极简短语定性材料痛点，再紧跟「主体＋数字/制度抓手＋闭环成效」，严禁“加强宣传、高度重视”式空话。"),
          ),
        },
        {
          content: p(
            t("县镇调研汇报免写称谓落款：", "strong"),
            t("凡题干明确「仅写出主要内容 / 不考虑格式」，只留短标题并直接分「一、问题/现状」「二、对策建议」两层展开。"),
          ),
        },
      ],
    },
    {
      id: "slm-18-pace",
      type: "flow",
      title: "广东 150 分钟实战配速流程",
      steps: [
        { title: "00–10 min · 审全卷定卷型", description: "通览 3 题题干与材料范围，判定 Q2 为纯对策还是免头尾基层公文。" },
        { title: "10–35 min · Q1 ≤200 字压缩", description: "剥离调研与活动过程描写，高密度提炼 4–5 组动宾规范短语。" },
        { title: "35–70 min · Q2 ≤300 字精写", description: "逐条核对「痛点与对策配对」或「问题/对策」双板块比例，严防超格。" },
        { title: "70–150 min · Q3 50 分大作文与终检", description: "12 min 锁定立意与 3 分论点，58 min 写成足字政论/策论，留 5 min 终检。" },
      ],
    },
    {
      id: "slm-18-links",
      type: "shenlun-question-links",
      title: "直达广东代表性真题精练",
      description: "建议按省市卷与县镇卷成组精练，重点打磨 200/300 字控格与大作文扣材论证。",
      items: [
        { questionKey: "guangdong-shishi-2026/q1", label: "2026 广东省市 Q1 · 绿色工厂之“绿”", note: "≤200 字高密度归纳与环保/能源实词压缩" },
        { questionKey: "guangdong-shishi-2025/q2", label: "2025 广东省市 Q2 · G市科研成果转化", note: "≤300 字 6 人圆桌发言去重与问题对策配对" },
        { questionKey: "guangdong-xianzhen-2024/q2", label: "2024 广东县镇 Q2 · “百千万工程”汇报", note: "≤300 字免头尾局部公文与 5 组镇街对策" },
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
    title: "江浙粤省考专题",
    pages: [SLM16, SLM17, SLM18],
  },
];
