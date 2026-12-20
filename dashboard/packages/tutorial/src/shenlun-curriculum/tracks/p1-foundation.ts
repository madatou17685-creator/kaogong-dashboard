import { pickMethodBlock } from "../helpers.ts";
import type { ShenlunLesson } from "../types.ts";

const ALL_EXAMS = ["guokao", "jiangsu-a", "zhejiang-a", "guangdong"] as const;

/**
 * 篇 01 · 通用底层硬功（01–03）
 */
export const P1_FOUNDATION_LESSONS: readonly ShenlunLesson[] = [
  {
    slug: "sl-01-audit-elements",
    order: 1,
    code: "01",
    trackId: "foundation",
    title: "审题四要素与字数句数预判",
    shortTitle: "审题与句数预判",
    subtitle: "动词定题型 · 名词锁要素 · 25 字/行反推采分句数 · 作答要求翻译",
    durationMin: 8,
    mantra: "先看动词定母题，再按格子估句数，最后把「全面/准确/条理/具体」翻译成具体动作。",
    triggerCard: {
      summary:
        "落笔前花 30 秒拆完题干四要素（材料范围 / 动词题型 / 名词对象 / 形式与字数），就能避免写偏题、漏要素、超格三大致命失分。",
      signals: [
        "动词定题型：概括/梳理/列出 → 归纳概括；提出/建议 → 提出对策；理解/评析/认识 → 综合分析；拟写/草拟+文种 → 公文写作。",
        "行数反推粒度：答题卡 25 字/行，常规 2 行/句（200 字 ≈ 4 句，300 字 ≈ 5–6 句）；纯对策或案例展开约 3 行/句；150 字题通常只守 3 句。",
        "特殊形式词立刻高亮：「一段话」（不分条去序号）、「有针对性」（对策题必先简写问题）、「仅主要内容/不考虑格式」（免繁琐头尾）。",
      ],
      redLines: [
        "看到「概括主要做法」绝不能当成提出对策自己编，它本质仍是归纳概括题！",
        "材料范围明确写「根据给定资料 1–3」时，资料 4 的信息一字不抄，跨材直接变无效字数。",
        "把「做法/筹备过程」写进要求答「成效」的题里，会挤占真正采分点的格子。",
      ],
    },
    teachBlocks: [
      pickMethodBlock("m01-prose", "一、核心认知：申论是按指令提取信息，不是自由发挥"),
      pickMethodBlock("m01-table", "二、题干四要素与作答要求速判表"),
      {
        id: "sl01-line-predict",
        type: "rule-cards",
        title: "三、字数与句数预判公式（反推采分粒度）",
        subtitle: "读材料前先估句数，读材料时就知道哪些段落必须合并、哪些细节必须砍掉。",
        columns: 3,
        items: [
          {
            label: "150–200 字",
            title: "6–8 行 · 守 3–4 句",
            detail: "极限高密区。每句仅留核心动宾词与材料原词，坚决删掉背景与数字罗列。",
            example: "150 字题多为 3 句话，每句 2 行封顶。",
          },
          {
            label: "250–300 字",
            title: "10–12 行 · 常规 5–6 句",
            detail: "最常见小题区间。概括题约 2 行/句；若纯对策或需带具体措施则 3–4 行/句（约 3–4 条）。",
            example: "广东 Q2 限 300 字问题+对策，问题压 3–4 行、对策占 8 行。",
          },
          {
            label: "400–600 字",
            title: "16–24 行 · 必看总分层次",
            detail: "多见公文或短评。切忌流水账傻抄，要按总分关系分段并让「内容具体」（主语+动作+细节）。",
            example: "浙江 600 字短评 = 标题 + 4 个自然段叙议结合。",
          },
        ],
      },
      pickMethodBlock("m01-anatomy", "四、快速切片示意：问「成效」时，留什么、砍什么？"),
    ],
    guidedExample: {
      questionKey: "guangdong-shishi-2025/q1",
      kind: "small",
      focusNote:
        "重点跟学「动词定题型 + 200 字反推句数」：题干问「主要做法」仍属归纳概括，8 行格子如何高密装满全部科创举措？",
      writeTaskTitle: "亲手写出本题 200 字高密概括稿",
      writeTaskPrompt:
        "看着前 3 步拆出的审题边界与归并骨架，亲手把 S 市强化企业科技创新主体地位的主要做法压进 200 字内（不写空总括句，每条前置核心词）。",
      writeTargetChars: 200,
      writePlaceholder: "1. 前置词：具体做法……\n2. ……",
    },
    practiceKeys: ["guangdong-shishi-2024/q1", "zhejiang-a-2021/q1"],
    linkedArsenalIds: ["bl-m-01", "bl-m-02", "bl-m-03"],
    cheatsheetTabId: "audit-reading",
    highFreqFor: ALL_EXAMS,
    errorCauses: ["audit-drift", "process-as-result"],
    sourceNote: "融合审题四要素、行数句数预判与广东省考真题 4 步带练。",
  },
  {
    slug: "sl-02-reading-signals",
    order: 2,
    code: "02",
    trackId: "foundation",
    title: "信号词与逻辑速读（采点不漏）",
    shortTitle: "信号词与逻辑速读",
    subtitle: "8 大信号词精准定位 · 总分留总/并列全留 · 读不懂时的采点三补救",
    durationMin: 10,
    mantra: "总分留总不留分，并列全留或全扔；卡壳时抓主题词、高频词、首尾半句。",
    triggerCard: {
      summary:
        "申论材料动辄五六千字，不能像看小说一样逐字泛读：用「8 类信号词」盯住出题人埋采分点的路标，用「总分/并列结构」一秒决定留还是砍。",
      signals: [
        "强路标信号：段首/段尾总括句、转折词（但/然而）、递进词（更/进一步/不仅…还）、结论词（因此/种种/总之）、观点词（表示/强调/总结道）。",
        "标点信号：冒号与破折号后常为解释与核心规范词；引号内常是命题人给的专有原词；顿号加「等」多为细碎举例可略。",
        "采点三补救（遇到晦涩长段）：①带着题干主题词定位；②圈出本段重复 ≥2 次的高频词；③长难句只留逗号隔开的首半句+尾半句。",
      ],
      redLines: [
        "总分结构中，中间的人物对话细节和一串百分比数字仅起佐证作用，切忌抄细节丢总括句。",
        "并列结构（如三个分号、三个案例）要么全提炼，要么全跳过，漏掉并列中的 1 项就丢 1 个采分点。",
        "不在首尾、纯属华丽比喻的务虚对偶句，不要当成统领句照抄。",
      ],
    },
    teachBlocks: [
      pickMethodBlock("m02-table", "一、8 类高频出分信号词速查"),
      pickMethodBlock("m02-compare", "二、总分 vs 并列：两种段落关系，两种取舍原则"),
      {
        id: "sl02-rescue",
        type: "rule-cards",
        title: "三、卡壳兜底：遇到长难段时的「采点三补救」",
        columns: 3,
        items: [
          {
            label: "补救 ①",
            title: "主题词精准定位",
            detail: "把题干核心名词（如「融合」「非遗」）当雷达，扫到原词所在句的前后两句，往往一问一答直接出点。",
          },
          {
            label: "补救 ②",
            title: "高频词圈定",
            detail: "同一自然段或相邻两段反复出现 ≥2 次的实义词，几乎必为独立采分点。",
          },
          {
            label: "补救 ③",
            title: "长句首尾相接",
            detail: "遇到 80–100 字大长句读晕时，保留逗号隔开的首半句（主干动作）+ 尾半句（核心结果），砍掉中间修饰定语。",
          },
        ],
      },
      pickMethodBlock("m02-anatomy", "四、快速切片示意：从故事材料里剥出核心要点"),
    ],
    guidedExample: {
      questionKey: "jiangsu-a-2025/q1",
      kind: "small",
      focusNote:
        "重点跟学第 2 步「红绿找点透视」：观察长篇文旅故事材料里，哪些是必须砍掉的筹备细节、哪些是真正的「显著成效」信号句。",
      writeTaskTitle: "亲手写出 2025 江苏 A Q1 完整答案",
      writeTaskPrompt:
        "对照左栏原文与第 3 步归并骨架，亲手把文化创意与旅游深度融合的显著成效写进限字内（只留结果，砍掉过程废话）。",
      writeTargetChars: 250,
      writePlaceholder: "按本题要求直接列出全部核心成效要点……",
    },
    practiceKeys: ["guangdong-xianzhen-2025/q1", "jiangsu-a-2022/q1"],
    linkedArsenalIds: ["bl-m-04", "bl-m-05"],
    cheatsheetTabId: "audit-reading",
    highFreqFor: ALL_EXAMS,
    errorCauses: ["material-miss"],
    sourceNote: "融合 8 大信号词速读法、总分并列逻辑取舍与江苏真题实材带练。",
  },
  {
    slug: "sl-03-refine-compress",
    order: 3,
    code: "03",
    trackId: "foundation",
    title: "规范词转化、就近合并与四刀压字",
    shortTitle: "规范转化与压字归并",
    subtitle: "大白话变规范词 · 就近合并三范围 · 前置提炼三优先级 · 四刀压缩法",
    durationMin: 10,
    mantra: "不跨全篇硬分类，就近合并最稳妥；前置词先抄首尾、次择原词、慎自拟；四刀砍掉一切水词。",
    triggerCard: {
      summary:
        "找全要点只拿 60% 分数，把口语转成高密度规范词、合理合并归类并严丝合缝塞进字数格，才是小题稳上 80% 得分率的关键。",
      signals: [
        "就近合并三大合法范围：①同一自然段内合并 → ②相邻两段接续合并 → ③隔 1–2 段但同词源小跳跃合并。",
        "前置提炼三步优先级（不忌前后重复）：①优先抄合并范围首尾的中观总括词 → ②无总括词则拎本条最核心原词放冒号前 → ③仅材料全是极直白故事时才自拟 4–8 字短语。",
        "四刀压字法：第一刀去空帽（删「取得了以下成效」）；第二刀留果删程；第三刀去虚换实（砍「大力/进一步/不断」）；第四刀短句分号控节奏。",
      ],
      redLines: [
        "切忌盲目跨全篇硬套「思想/制度/监管」万能大框架，会把本来连贯的材料拆散、导致逻辑错位。",
        "规范转化必须贴合材料原意，禁止“过度拔高”。",
        "前置小标题绝不能写成抽象废话（如「效果显著：……」「做法很多：……」），每个字都必须有信息量。",
      ],
    },
    teachBlocks: [
      pickMethodBlock("m03-compare", "一、四组真题对比：口语冗长 vs 高分规范词"),
      pickMethodBlock("m03-callout", "二、提炼规范词的 3 个禁区"),
      {
        id: "sl03-merge-frontload",
        type: "rule-cards",
        title: "三、就近合并与前置提炼操作卡",
        columns: 2,
        items: [
          {
            label: "合并原则",
            title: "一段内 → 两段接 → 同词源小跳跃",
            detail: "按材料出场顺序就近并条最稳妥，既贴合参考答案出题顺序，又能避免遗漏段落。",
            example: "上段写生态种植、下段写三产文旅融合，相邻接续合并为「绿色与全产业链融合」。",
          },
          {
            label: "前置提炼",
            title: "①首尾原词 → ②条内择一 → ③极直白才自拟",
            detail: "冒号前拎出 4–8 字核心总括词，让阅卷老师 1 秒扫到采分点；冒号后紧跟具体原词细节。",
            example: "「优化政务审批：搭建数字平台，打通数据壁垒，推行网办提速增效。」",
          },
        ],
      },
      pickMethodBlock("m04-compare", "四、分类边界：何时就近合并 vs 何时跨段按逻辑重分类"),
      pickMethodBlock("m04-diff", "五、红笔压字演练：四刀法把 240 字水分挤干"),
    ],
    guidedExample: {
      questionKey: "jiangsu-a-2023/q1",
      kind: "small",
      focusNote:
        "重点跟学第 3 步「归并定类 + 四刀压字」：看如何砍掉张英让墙古代典故与村名杂细节，将多地现代治理案例高密压进 250 字。",
      writeTaskTitle: "亲手完成 2023 江苏 A Q1 极限压字全稿",
      writeTaskPrompt:
        "用四刀压字法（去空帽、留果删程、去虚换实、分号控节），在 250 字内写出传统文化智慧赋能社会治理的全部显著成效。",
      writeTargetChars: 250,
      writePlaceholder: "直接切入第一条核心要点，用分号串联高密表达……",
    },
    practiceKeys: ["jiangsu-a-2022/q1", "guangdong-shishi-2025/q1"],
    linkedArsenalIds: ["bl-m-05", "phrase-conv-gov-04", "phrase-conv-ind-02"],
    cheatsheetTabId: "compress-expr",
    highFreqFor: ALL_EXAMS,
    errorCauses: ["grouping-weak", "word-overflow"],
    sourceNote: "融合口语规范转化、就近合并前置提炼法与江苏真题四刀压字带练。",
  },
];
