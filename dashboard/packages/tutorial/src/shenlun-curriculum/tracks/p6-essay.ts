import { pickReferenceBlock } from "../helpers.ts";
import type { ShenlunLesson } from "../types.ts";

const ALL_PROVINCES = ["jiangsu-a", "zhejiang-a", "guangdong"] as const;

/**
 * 篇 06 · 申论大作文（12–15）
 * 带练统一提供完整 1000/1200 字 25 格/纸笔自由篇幅编辑器：默认完成本讲核心模块即可过关，有余力可直接写完全篇
 */
export const P6_ESSAY_LESSONS: readonly ShenlunLesson[] = [
  {
    slug: "sl-12-essay-thesis-subpoints",
    order: 12,
    code: "12",
    trackId: "essay",
    title: "审题立意与搭建 3 分论点骨架",
    shortTitle: "立意与分论点骨架",
    subtitle: "单/双/多主题不跑题 · 全卷材料抽 3 条正交分论点 · 内嵌 10 分钟写提纲训练",
    durationMin: 14,
    mantra: "题干原词进标题与总论点锁死二类上；先看题干小题再扫剩余材料，搭出 3 条不交叉分论点。",
    actionStrip: {
      principle: "大作文 40–50 分定生死，前 10 分钟把「主题词 + 总论点 + 3 条正交分论点」立稳，整篇就不会散架跑题。",
      steps: [
        "① 判单/双/多主题锁死全部原词",
        "② 扫描未用材料抽出 3 条正交维度",
        "③ 用「总+抓手+影响」统一句式包装",
        "④ 检验标题与总论点同向咬合",
      ],
      redLine: "双主题只写一半丢另一半，或 3 条分论点逻辑包含交叉、把具体小例子直接当分论点。",
    },
    workedExamples: [
      {
        questionKey: "guangdong-xianzhen-2026/q3",
        kind: "essay",
        label: "例 1 · 双主题 ABC（广东县镇）",
        provinceHint: "guangdong",
        essayFocusSection: "thesis",
        focusNote:
          "典型 A→B+C 结构（绿美广东生态建设 → 长远发展 + 民生福祉）：看如何锁死三词关系、不漏任一端。",
      },
      {
        questionKey: "jiangsu-a-2026/q4",
        kind: "essay",
        label: "例 2 · 品牌与标准双核（江苏 A）",
        provinceHint: "jiangsu-a",
        essayFocusSection: "subpoints",
        focusNote:
          "看如何把全卷材料拆成互不交叉的三条分论点骨架，并用克制政论句式放上段首。",
      },
    ],
    embedEssayOutlineTool: true,
    referenceBlocks: [
      pickReferenceBlock("m10-table-tiers", "附表 1 · 大作文四档评分红线（先保不跑题，再冲一类）"),
      pickReferenceBlock("m10-compare", "附表 2 · 双主题核心分水岭：AB 互动型 vs ABC 共促型"),
    ],
    guidedExample: {
      questionKey: "zhejiang-a-2025/q3",
      kind: "essay",
      essayFocusSection: "subpoints",
      focusNote:
        "换题实战「2025 浙江 A Q3 · 做强生产性服务业 赋能新质生产力」：先完成立意与 3 分论点槽位校验，再在完整 1000 字格纸写下标题、总论点与 3 条段首分论点（有余力可直接写完全篇）。",
      writeTaskTitle: "亲手写下本题「标题 + 总论点 + 3 条分论点」（支持自由续写全篇）",
      writeTaskPrompt:
        "本讲达标线：在格纸写清克制标题、总论点与 3 条正交排比段首分论点（≥120 字即过关）；有余力可直接展开写完 1000–1200 字全篇。",
      writeTargetChars: 1100,
      minPassChars: 120,
      writePlaceholder:
        "（克制政论标题，锁死“生产性服务业”与“新质生产力”）\n\n总论点：……\n1. 分论点一：……\n2. 分论点二：……\n3. 分论点三：……\n（可继续展开写完全篇）",
    },
    practiceKeys: [
      "zhejiang-a-2026/q3",
      "guangdong-shishi-2026/q3",
      "jiangsu-a-2025/q4",
    ],
    linkedArsenalIds: ["case-ec-ind-01", "bl-p-02", "bl-p-04"],
    cheatsheetTabId: "essay-skeleton",
    highFreqFor: ALL_PROVINCES,
    errorCauses: ["thesis-drift", "logic-overlap", "audit-drift"],
    sourceNote: "整合审题立意红线与分论点正交拆解，内嵌 10 分钟大作文写提纲训练。",
  },
  {
    slug: "sl-13-essay-opening",
    order: 13,
    code: "13",
    trackId: "essay",
    title: "标题拟定与三步稳入题开头（5–7 行稳写）",
    shortTitle: "标题与克制开头",
    subtitle: "克制政论好标题拒烂套壳 · 130–180 字三步稳入题 · 严守 5–7 行红线",
    durationMin: 10,
    mantra: "标题克制留原词，三步稳写 150 字开头：材料或题干切入、现实过渡引总论，绝不超 8 行。",
    actionStrip: {
      principle: "阅卷扫完标题和第一段基本定档：用「动词+对象+价值」写克制标题，5–7 行干净入题亮总论点。",
      steps: [
        "① 留题干原词拟克制政论标题",
        "② 第 1 句材料/题干直接破题",
        "③ 1–2 句现实意义或痛点过渡",
        "④ 末句总论点与标题严格同向",
      ],
      redLine: "“随着改革开放不断深入……”空转超 10 行还不入题，或滥用“以XX为笔绘就画卷”八股套壳。",
    },
    workedExamples: [
      {
        questionKey: "guangdong-shishi-2026/q3",
        kind: "essay",
        label: "例 1 · 标题与三步稳开头（广东省市）",
        provinceHint: "guangdong",
        essayFocusSection: "opening",
        focusNote:
          "看《绿色发展是高质量发展的底色》如何用 6 行 150 字干净破题、精准咬合标题与总论点。",
      },
    ],
    referenceBlocks: [
      pickReferenceBlock("m11-compare", "附表 · 标题升级对照：告别八股套壳，转向克制政论风"),
    ],
    guidedExample: {
      questionKey: "guangdong-shishi-2025/q3",
      kind: "essay",
      essayFocusSection: "opening",
      focusNote:
        "换题实战「2025 广东省市 Q3 · 继续做好创新这篇大文章」：先核对立意，再在 1000 字格纸上写透标题与 5–7 行高分开头（≥150 字即过关，支持无缝续写全篇）。",
      writeTaskTitle: "亲手写透本题「克制标题 + 5–7 行开头段」（支持续写全篇）",
      writeTaskPrompt:
        "本讲达标线：写出留原词的克制标题 + 140–190 字三步稳入题开头段（≥150 字即过关）；有余力可继续完成 1000 字全篇。",
      writeTargetChars: 1000,
      minPassChars: 150,
      writePlaceholder:
        "（居中克制标题）\n    （第 1 句紧扣“创新大文章”破题……第 2–3 句现实意义过渡……末句亮明总论点。）",
    },
    practiceKeys: [
      "guangdong-xianzhen-2025/q3",
      "jiangsu-a-2024/q4",
      "zhejiang-a-2024/q3",
    ],
    linkedArsenalIds: ["case-ec-ind-02", "bl-p-03", "bl-e-04"],
    cheatsheetTabId: "essay-skeleton",
    highFreqFor: ALL_PROVINCES,
    errorCauses: ["thesis-drift", "tone-mismatch"],
    sourceNote: "2026 广东真题开头解剖 + 2025 广东真题自由篇幅格纸带练。",
  },
  {
    slug: "sl-14-essay-argument",
    order: 14,
    code: "14",
    trackId: "essay",
    title: "主体段深度论证（事例压缩 + 机理剖析 + 辩证理证）",
    shortTitle: "主体段深度论证",
    subtitle: "230 字一类主体段五层解剖 · 案例压 3 行反「只举未证」 · 治理机理打出纵深",
    durationMin: 12,
    mantra: "段首亮论点，痛点机理打底，材料案例压 3 行加剖析外拓，变式回扣收尾。",
    actionStrip: {
      principle: "区分二类（26 分）与一类（34+ 分）的核心在于主体段把道理讲透：说理占大半，案例压缩到 3 行内且紧跟机理剖析。",
      steps: [
        "① 段首第一句亮明分论点",
        "② 痛点或治理机理定深度",
        "③ 材料案例压缩改写 ≤3 行",
        "④ 剖析共性 + 变式回扣论点",
      ],
      redLine: "原样抄材料讲故事占 70% 篇幅，或通篇“政府要…部门应…”写成纯对策清单。",
    },
    workedExamples: [
      {
        questionKey: "jiangsu-a-2025/q4",
        kind: "essay",
        label: "例 1 · 文化创新赋能新质生产力（江苏 A）",
        provinceHint: "jiangsu-a",
        essayFocusSection: "argument",
        focusNote:
          "逐层拆解一类主力主体段：看如何把长篇文旅材料压成 3 行硬核例证、再接入治理机理与变式回扣。",
      },
    ],
    referenceBlocks: [
      pickReferenceBlock("m12-compare", "附表 · 主体段例证与理证的分工策略"),
    ],
    guidedExample: {
      questionKey: "guangdong-shishi-2024/q3",
      kind: "essay",
      essayFocusSection: "argument",
      focusNote:
        "换题实战「2024 广东省市 Q3 · 高水平科技自立自强」：任选 1 条分论点，在 1000 字格纸上用「分论点+机理+压缩材料案例≤3行+剖析回扣」写透主力论证段（≥220 字即过关，可续写全篇）。",
      writeTaskTitle: "亲手写透 1 个一类主力主体论证段（支持续写全篇）",
      writeTaskPrompt:
        "本讲达标线：任选一条分论点完成 200–260 字深度论证段（≥200 字即过关）；有余力可直接补齐其余段落写完 1000 字全篇。",
      writeTargetChars: 1000,
      minPassChars: 200,
      writePlaceholder:
        "    （段首第一句亮明分论点）……（痛点与机理剖析）……（3 行内压缩材料事例）……（析因外拓 + 变式回扣本段分论点。）",
    },
    practiceKeys: [
      "guangdong-xianzhen-2024/q3",
      "zhejiang-a-2023/q3",
      "jiangsu-a-2022/q4",
    ],
    linkedArsenalIds: ["bl-p-08", "bl-e-03", "bl-e-06", "case-ec-ind-01"],
    cheatsheetTabId: "essay-skeleton",
    highFreqFor: ALL_PROVINCES,
    errorCauses: ["hollow-argument", "material-copy"],
    sourceNote: "2025 江苏主体段五层解剖 + 2024 广东科技自立自强自由篇幅格纸带练。",
  },
  {
    slug: "sl-15-essay-ending-diagnosis",
    order: 15,
    code: "15",
    trackId: "essay",
    title: "克制收束结尾与考场病文诊改升格",
    shortTitle: "结尾收束与病文升格",
    subtitle: "4–6 行克制回扣不新起炉灶 · 纵式应急骨架 · 病段红笔升格与五维范文透视",
    durationMin: 12,
    mantra: "结尾紧扣总分论点 5 行干脆封口；写完必过四雷自检：反纯对策、反空转、反长故事、反断尾。",
    actionStrip: {
      principle: "大作文最后一公里：用 120–150 字克制回扣封口，并在交卷前快速排查纯对策、长故事、空转开头与跑题四类病根。",
      steps: [
        "① 查纯对策/空转/长故事/断尾四雷",
        "② 凑不出 3 分论点切五段纵式救场",
        "③ 结尾大回扣总论点+串收分论点",
        "④ 110–150 字务实展望干脆封口",
      ],
      redLine: "结尾突然抛出前文从未提过的新领域新建议，或总字数不足红线跌入四类文。",
    },
    workedExamples: [
      {
        questionKey: "zhejiang-a-2026/q3",
        kind: "essay",
        label: "例 1 · 病段升格示范（浙江 A）",
        provinceHint: "zhejiang-a",
        essayFocusSection: "revision",
        focusNote:
          "直击《“电力自由”带来产业竞争优势》高频病根对照：看如何把空泛对策病段红笔升格成一类议论段。",
      },
      {
        questionKey: "jiangsu-a-2023/q4",
        kind: "essay",
        label: "例 2 · 克制收束结尾（江苏 A）",
        provinceHint: "jiangsu-a",
        essayFocusSection: "ending",
        focusNote:
          "看双主题《从传统文化中汲取青春力量》如何用 5 行 140 字完成大小回扣与克制升华，零新炉灶。",
      },
    ],
    referenceBlocks: [
      pickReferenceBlock("m13-anatomy", "附表 1 · 整篇一类范文五维交互透视（点击切换维度）"),
      {
        id: "sl15-vertical-compare",
        type: "compare",
        title: "附表 2 · 主力五段并列式 vs 考场纵式救场骨架",
        leftTitle: "主力 · 5 段三分论点并列式（85% 考题）",
        rightTitle: "应急 · 5 段起承转合纵式（遇抽象题救场）",
        leftTone: "positive",
        rightTone: "neutral",
        pairs: [
          {
            label: "中间三段结构",
            left: "分论点 1 + 分论点 2 + 分论点 3（段首清晰、阅卷扫视最省力）。",
            right: "第 2 段破题阐释（承）+ 第 3 段反面痛点过渡（转）+ 第 4 段案例对策落地（合）。",
          },
        ],
      },
    ],
    guidedExample: {
      questionKey: "jiangsu-a-2021/q4",
      kind: "essay",
      essayFocusSection: "revision",
      focusNote:
        "换题实战「2021 江苏 A Q4 · 重实干、忌形式主义」：先将下方“纯对策口号病段”升格为有说理有实证的一类段，并补写一段 5 行克制结尾（≥180 字即过关，支持扩展写完全篇）。",
      writeTaskTitle: "升格下方「实干病段」+ 补写克制收束结尾（支持写完全篇）",
      writeTaskPrompt:
        "本讲达标线：把下方空洞口号病段改写成一类说理段，并续写 120 字左右克制收束结尾（合计 ≥180 字即过关）；有余力可直接写完 1000 字全篇。",
      writeTargetChars: 1000,
      minPassChars: 180,
      writePlaceholder:
        "（升格主体段：段首亮明重实干分论点 + 机理剖析 + 材料实证 + 回扣）\n\n（克制结尾段：大小回扣总分论点 + 务实升华，4–6 行封口）",
      flawedDraftForRevision:
        "重实干非常重要。首先，干部们要高度重视实干，坚决反对形式主义，不能只开会发文件。其次，政府应当完善考核机制，加大监督力度，对搞面子工程的人严肃处理。最后，大家要努力拼搏、脚踏实地，只要共同努力，我们的事业就一定会蒸蒸日上，明天更加美好！",
    },
    practiceKeys: ["zhejiang-a-2021/q3"],
    linkedArsenalIds: ["bl-p-01", "bl-p-10", "bl-e-01"],
    cheatsheetTabId: "essay-skeleton",
    highFreqFor: ALL_PROVINCES,
    errorCauses: ["hollow-argument", "word-shortfall", "tone-mismatch"],
    sourceNote: "2026 浙江病段升格 + 2023 江苏克制结尾双示范，2021 江苏真题亲手升格与收尾带练。",
  },
];
