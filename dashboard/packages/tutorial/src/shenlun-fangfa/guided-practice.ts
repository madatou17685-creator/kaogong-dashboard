/**
 * 申论方法论 · 真题分步带做（M23.1）
 *
 * 本文件只保存**教学脚本与题库引用**：
 *  - 题干、要求、材料、参考答案、评分点与证据一律通过 `questionKey` 从题库投影；
 *  - 本文件不复制第二份题干/材料/答案/证据，也不读取文件；
 *  - 客观步骤（single / multiple / sort）可即时判选项并给选项级解析；
 *  - 开放步骤（draft）只保存草稿、揭示参考中间产物，由学习者自对照，
 *    不包含任何自动判分、正确率或掌握度字段。
 *
 * 存储 key：`kg:shenlun-method-guide:v1`（见 apps/web/src/lib/shenlun-guided-learning.ts）
 */

import type { RawPage } from "../raw-types.ts";
import { isBlockOfType } from "../raw-types.ts";
import type { ShenlunBankPaper, ShenlunBankQuestion } from "../shenlun-bank.ts";

export const SHENLUN_GUIDE_VERSION = "2026-11-05.1";
export const SHENLUN_GUIDED_STORAGE_KEY = "kg:shenlun-method-guide:v1";
/** 7 节计划；自 M23.6 起 7 节全部接入，steps 为空仅作防御性状态。 */
export const SHENLUN_GUIDE_TOTAL = 7;
export const SHENLUN_GUIDE_MIN_STEPS = 4;
export const SHENLUN_GUIDE_MAX_STEPS = 6;

export type ShenlunGuideStepKind = "single" | "multiple" | "sort" | "draft";

export interface ShenlunGuideOption {
  key: string;
  text: string;
  /** 选项级解析：提交后逐项显示，不只给「对/错」 */
  note: string;
}

export interface ShenlunGuideSortItem {
  id: string;
  text: string;
}

interface ShenlunGuideStepBase {
  stepId: string;
  title: string;
  instruction: string;
  /** 这一步为什么这样做；提交/对照后显示 */
  methodExplanation: string;
  hints: [string, string];
  /** 本步参考中间产物，不是整题评分 */
  sample: string;
  /** 本步需要展示的材料段落；审题步骤可为空 */
  focusParagraphIds: string[];
  /**
   * focusParagraphIds 为空时必填：本步为什么不需要材料。
   * 由 validateShenlunGuides 强制，避免「有题无材」的步骤静默上线。
   */
  materialNote?: string;
  relatedPointIds: string[];
  relatedCriterionIds: string[];
}

export interface ShenlunGuideSingleStep extends ShenlunGuideStepBase {
  kind: "single";
  options: ShenlunGuideOption[];
  answer: string;
}

export interface ShenlunGuideMultipleStep extends ShenlunGuideStepBase {
  kind: "multiple";
  options: ShenlunGuideOption[];
  answers: string[];
}

export interface ShenlunGuideSortStep extends ShenlunGuideStepBase {
  kind: "sort";
  items: ShenlunGuideSortItem[];
  /** items id 的一个排列 */
  correctOrder: string[];
}

export interface ShenlunGuideDraftStep extends ShenlunGuideStepBase {
  kind: "draft";
  /** 自对照清单；不参与判分 */
  selfCheck: string[];
}

export type ShenlunGuideStep =
  | ShenlunGuideSingleStep
  | ShenlunGuideMultipleStep
  | ShenlunGuideSortStep
  | ShenlunGuideDraftStep;

export interface ShenlunGuideDefinition {
  guideId: string;
  guideVersion: string;
  methodPageId: string;
  /** course.ts 中对应块的 id，用于目录「继续带做」锚点 */
  blockId: string;
  /** 稳定关联键：`${paperId}/${questionId}` */
  questionKey: string;
  title: string;
  intro: string;
  steps: ShenlunGuideStep[];
  practiceHref: string;
}

// ---------------------------------------------------------------------------
// 7 节注册表（本会话只开放 Q1 三节）
// ---------------------------------------------------------------------------

export const SHENLUN_GUIDES: readonly ShenlunGuideDefinition[] = [
  {
    guideId: "slm-03-q1-review",
    guideVersion: SHENLUN_GUIDE_VERSION,
    methodPageId: "slm-03",
    blockId: "slm-03-guided",
    questionKey: "jiangsu-a-2025/q1",
    title: "2025 江苏 A Q1 · 审题四要素",
    intro:
      "先用这道真题把题干拆成动词、名词、要求和分值字数；每一步都先自己判断，再看解析。带做不计入自测，也不会生成正式作答。",
    practiceHref: "/shenlun/q/jiangsu-a-2025/q1",
    steps: [
      {
        stepId: "slm-03-s1",
        kind: "single",
        title: "先看动词和名词",
        instruction:
          "读题干，判断它是什么题型、「显著成效」在作答里占什么位置。",
        methodExplanation:
          "动词定题型，名词定作答对象。题干动词是「归纳概括」，名词落点是「显著成效」，所以只概括效果，不分析原因、不提对策。",
        hints: [
          "先圈动词：概括、概述、归纳，都指向归纳概括题。",
          "再看名词落点：问的是「成效」，不是「做法」也不是「原因」。",
        ],
        sample:
          "题型：归纳概括题；作答对象：文化创意与地方旅游深度融合的显著成效（单一要素）。",
        focusParagraphIds: [],
        materialNote:
          "本步只拆题干：题型和作答对象都写在题干里，材料等到定位段落时再看。",
        relatedPointIds: [],
        relatedCriterionIds: [],
        options: [
          {
            key: "A",
            text: "分析题：分析文化创意与旅游融合的原因",
            note: "「归纳概括」不是「分析」；题干没有要求解释原因或谈看法。",
          },
          {
            key: "B",
            text: "归纳概括题：概括文化创意与旅游融合的显著成效",
            note: "动词是「归纳概括」，名词落点是「显著成效」，单一要素。",
          },
          {
            key: "C",
            text: "公文题：写一份文旅融合简报",
            note: "题干没有文种要求，不是公文题。",
          },
          {
            key: "D",
            text: "对策题：提出文旅融合建议",
            note: "题干没有「提出 / 建议」类动词，不是对策题。",
          },
        ],
        answer: "B",
      },
      {
        stepId: "slm-03-s2",
        kind: "multiple",
        title: "圈出作答边界",
        instruction:
          "下面哪些属于本题的硬约束？把符合题干的都选上，再提交。",
        methodExplanation:
          "范围、对象、形式、字数四项会直接变成采分边界：越界读资料会写进无效信息，分条编号会违背「一段话」，超字数会挤掉有效要点。",
        hints: [
          "题干里有三处硬信息：资料 1–4、「一段话」、不超过 250 字。",
          "资料 5–7 是同一张卷子的其他材料，不属于本题范围。",
        ],
        sample:
          "边界：资料 1–4；五个地区；每条落脚成效（做法只作铺垫）；一段话；不超过 250 字。",
        focusParagraphIds: [],
        materialNote:
          "本步只圈题干硬约束：范围、形式、字数都写在题干里；资料 5–7 属于同卷其他题，不必打开。",
        relatedPointIds: [],
        relatedCriterionIds: [],
        options: [
          {
            key: "A",
            text: "只读给定资料 1–4",
            note: "题干明确限定「给定资料1-4」。",
          },
          {
            key: "B",
            text: "五个地区都要覆盖",
            note: "资料 1–4 里的南京、西安、山西、自贡、苏州都要有点，不能只写自己熟的。",
          },
          {
            key: "C",
            text: "每条落脚在成效，做法只作铺垫",
            note: "题干问「显著成效」，做法要转成效果，不能停在流程。",
          },
          {
            key: "D",
            text: "资料 5–7 的 B 城、Z 城、H 城也要写",
            note: "资料 5–7 不在本题范围；写进去不加分，还占字数。",
          },
          {
            key: "E",
            text: "用序号分条，一条一行",
            note: "题干要求「用一段话」，分条编号不符合形式要求。",
          },
          {
            key: "F",
            text: "总字数不超过 250 字",
            note: "题干给的是「篇幅不超过250字」，是硬上限。",
          },
        ],
        answers: ["A", "B", "C", "F"],
      },
      {
        stepId: "slm-03-s3",
        kind: "single",
        title: "分清做法与成效",
        instruction: "下面哪一句写的是「成效」，而不是「做法」？",
        methodExplanation:
          "做法回答「怎么做的」，成效回答「做完之后带来了什么变化」。题目问成效时，每条都要落到游客、消费、产业链、城市品牌等变化上。",
        hints: [
          "找「带来了什么变化」的句子，而不是「建了什么、设置了多少」的句子。",
          "「决定回去重读原著」是体验之后的变化，属于成效。",
        ],
        sample:
          "「带动年轻人重读经典」才是成效；前面打造项目、设置展区、直播对诗都是做法。",
        focusParagraphIds: ["m1-p4", "m1-p5"],
        relatedPointIds: ["q1-p1"],
        relatedCriterionIds: [],
        options: [
          {
            key: "A",
            text: "南京打造《大梦·红楼》沉浸展陈，采用多线并行、穿插叙事。",
            note: "这是做法：说明项目怎么组织叙事。",
          },
          {
            key: "B",
            text: "一些原本对《红楼梦》了解不深的年轻人，体验后决定回去重读原著。",
            note: "这是成效：写体验之后的行为变化，直接对应「让经典走近年轻人」。",
          },
          {
            key: "C",
            text: "项目在 2000 平方米空间内设置 3 大展区、4 条观众动线。",
            note: "这是做法细节：说明空间和动线怎么设置。",
          },
          {
            key: "D",
            text: "西安市民自发加入「对诗人」行列，每晚在大唐不夜城直播。",
            note: "这是做法/现象：写市民怎么参与，还没落到效果。",
          },
        ],
        answer: "B",
      },
      {
        stepId: "slm-03-s4",
        kind: "draft",
        title: "写一句自己的作答约束",
        instruction:
          "用一句话写清：按什么组织、每条写到哪、哪些不写。写给自己看，不需要写成完整答案。",
        methodExplanation:
          "把四要素压成一句可执行的约束，考场上落笔前扫一眼，能同时防住三类错误：写做法、分条编号、越界读材料。",
        hints: [
          "从句数反推：250 字按 2 行一句估，大约 5–6 句，正好五个地区各一句。",
          "题干说「一段话」，所以约束里要写「一段」，不是「分条」。",
        ],
        sample:
          "按地区归并成五条，每条用「地区 + 做法 + 成效」写成一句话，落脚在文化或产业效果；不写流程细节、不写原因对策，全文一段、不超过 250 字。",
        focusParagraphIds: [],
        materialNote:
          "本步把题干四要素压成一句作答约束，不涉及材料内容。",
        relatedPointIds: ["q1-p1", "q1-p2", "q1-p3", "q1-p4", "q1-p5"],
        relatedCriterionIds: [],
        selfCheck: [
          "有没有写清「按地区」而不是按领域？",
          "有没有要求每条落脚在成效？",
          "有没有排除流程、原因、对策？",
        ],
      },
      {
        stepId: "slm-03-s5",
        kind: "single",
        title: "四要素里，哪一项决定不写做法",
        instruction:
          "对照四要素中间产物，判断哪一项直接决定「不能只写做法过程」。",
        methodExplanation:
          "四要素不是四个标签，最后要落到「答什么、答几点、写多长」。本题里名词「成效」决定答什么，也直接排除了纯做法；要求「一段话」决定形式；分值字数决定句数。",
        hints: [
          "「不能写做法」是内容层面的限制，先看名词问的是什么。",
          "「一段话」限制的是形式，「20 分」限制的是投入，不决定内容取舍。",
        ],
        sample:
          "四要素中间产物：① 动词「归纳概括」→ 归纳概括题；② 名词「显著成效」→ 只答成效；③ 要求「资料 1–4、紧扣资料、全面准确、一段话」→ 范围与形式；④ 分值字数「20 分、不超过 250 字」→ 约 5–6 句。",
        focusParagraphIds: [],
        materialNote:
          "本步判断四要素里哪一项决定内容取舍，依据是题干的名词落点，不需要材料。",
        relatedPointIds: ["q1-p1", "q1-p2", "q1-p3", "q1-p4", "q1-p5"],
        relatedCriterionIds: [],
        options: [
          {
            key: "A",
            text: "动词「归纳概括」",
            note: "动词决定题型和写法边界，但不直接决定「写成效还是写做法」。",
          },
          {
            key: "B",
            text: "名词「显著成效」",
            note: "正确。问成效就只写效果，纯做法过程自然被排除。",
          },
          {
            key: "C",
            text: "要求「用一段话」",
            note: "这决定形式（一段而不是分条），不决定内容写什么。",
          },
          {
            key: "D",
            text: "分值「20 分」",
            note: "分值影响投入时间和要点数量，不决定内容取舍。",
          },
        ],
        answer: "B",
      },
    ],
  },
  {
    guideId: "slm-04-q1-reading",
    guideVersion: SHENLUN_GUIDE_VERSION,
    methodPageId: "slm-04",
    blockId: "slm-04-guided",
    questionKey: "jiangsu-a-2025/q1",
    title: "2025 江苏 A Q1 · 信号词与证据取舍",
    intro:
      "同一道 Q1，换成阅读视角：先在段落里找信号词，再判断总分/并分，最后决定哪些原文回答「成效」。",
    practiceHref: "/shenlun/q/jiangsu-a-2025/q1",
    steps: [
      {
        stepId: "slm-04-s1",
        kind: "single",
        title: "在指定段落找信号词",
        instruction:
          "读 m1-p4 第一句，判断「全国首个」是哪类信号词、起什么作用。",
        methodExplanation:
          "「全国首个」是最高级/首位信号，提示这一句在给项目定性。但定性本身不是成效；问成效时，它只能当背景，不能当答案。",
        hints: [
          "「首个、最、第一、核心」都属于最高级/首位信号。",
          "信号词只提示重点位置，不代表它一定回答题干。",
        ],
        sample:
          "m1-p4 首句用「全国首个」给项目定性：它是全国首个《红楼梦》主题沉浸体验项目。",
        focusParagraphIds: ["m1-p4"],
        relatedPointIds: ["q1-p1"],
        relatedCriterionIds: [],
        options: [
          {
            key: "A",
            text: "转折信号：重点在后半句",
            note: "这一句没有「但、然而」类转折词。",
          },
          {
            key: "B",
            text: "最高级/首位信号：强调项目定位的独特性",
            note: "正确。「全国首个」提示这句在给项目定性，是重要信号。",
          },
          {
            key: "C",
            text: "并列信号：前后内容同等重要",
            note: "并列信号常见于「同时、另外、分号」，这一句不是。",
          },
          {
            key: "D",
            text: "结论信号：后面是总结",
            note: "结论信号常见于「因此、所以、总之」，这一句不是。",
          },
        ],
        answer: "B",
      },
      {
        stepId: "slm-04-s2",
        kind: "single",
        title: "判断总分还是并分",
        instruction:
          "m1-p4 首句给项目定性，后文用「3 大展区、4 条动线、20 个情节」说明怎么沉浸。这组材料是什么关系、该怎么取舍？",
        methodExplanation:
          "整段是总分：首句是总，后文是分。但「3 大展区、4 条动线、20 个情节」内部又是并列。问「是什么项目」留总句；问「怎么沉浸」这组并列细节就要全留，不能只挑一个数字。",
        hints: [
          "先看首句和后文是不是「总说—分说」的关系。",
          "再看分述内部：三个数字是并列，不是递进。",
        ],
        sample:
          "m1-p4 是总分：首句定性，后文用并列数字拆解「怎么沉浸」。问项目定位留总句；问沉浸方式则并列细节全留。",
        focusParagraphIds: ["m1-p4"],
        relatedPointIds: ["q1-p1"],
        relatedCriterionIds: [],
        options: [
          {
            key: "A",
            text: "总分：首句定性，后文并列拆解；问定位留总句，问沉浸方式则并列细节全留",
            note: "正确。先判总分，再判分述内部并列，取舍随题干变化。",
          },
          {
            key: "B",
            text: "并分：所有句子同等重要，全部照抄",
            note: "首句明显是总起，不是并列关系。",
          },
          {
            key: "C",
            text: "转折：重点在「但是」之后",
            note: "这一段没有转折词。",
          },
          {
            key: "D",
            text: "因果：前面是原因，后面是结果",
            note: "后文是「怎么实现」，不是「导致什么结果」。",
          },
        ],
        answer: "A",
      },
      {
        stepId: "slm-04-s3",
        kind: "multiple",
        title: "哪些原文回答「成效」",
        instruction:
          "从下面五条原文里，选出真正回答「显著成效」的句子；纯背景、纯流程、纯做法细节都不要选。",
        methodExplanation:
          "判断标准只有一条：这句话是不是在写「融合之后带来的变化」。项目定位、展区数量、领取披风流程都在写怎么做，不回答成效。",
        hints: [
          "先排除写「项目是什么、怎么设置、观众怎么走」的句子。",
          "留下写「参与、兴趣、重读」等变化的句子。",
        ],
        sample:
          "回答「成效」的是「吸引年轻市民和游客参与」「原本了解不深的年轻人回去重读原著」；项目定位、展区数字、领取披风流程都不是成效。",
        focusParagraphIds: ["m1-p3", "m1-p4", "m1-p5"],
        relatedPointIds: ["q1-p1"],
        relatedCriterionIds: [],
        options: [
          {
            key: "A",
            text: "《大梦·红楼》是全国首个以《红楼梦》为主题的全场域行进式近景沉浸体验项目。",
            note: "项目定位/背景，不是成效。",
          },
          {
            key: "B",
            text: "项目采用多线并行、穿插叙事，在 2000 平方米空间内设置 3 大展区、4 条动线。",
            note: "做法流程，不是成效。",
          },
          {
            key: "C",
            text: "这场文化盛宴吸引着众多年轻市民和游客参与。",
            note: "是成效：写参与人数的变化。",
          },
          {
            key: "D",
            text: "一些原本对《红楼梦》了解不深的年轻人体验后也决定回去重读原著。",
            note: "是成效：写体验后的行为变化，对应「让经典走近年轻人」。",
          },
          {
            key: "E",
            text: "观众先领取披风，依据对应的主题选择探索路径。",
            note: "参观流程，不是成效。",
          },
        ],
        answers: ["C", "D"],
      },
      {
        stepId: "slm-04-s4",
        kind: "sort",
        title: "把五条证据按材料顺序排好",
        instruction:
          "把这五条证据按它们在给定资料里出现的先后排序（提示：资料 1 有南京和西安，然后依次是资料 2、3、4）。",
        methodExplanation:
          "定位题先解决「这条证据在哪」。按材料顺序排一遍，等于把五个地区在资料里的位置走了一遍；考场上按这个顺序找点，不会漏地区。",
        hints: [
          "资料 1 同时写了南京和西安，南京在前、西安在后。",
          "资料 2 是山西，资料 3 是自贡，资料 4 是苏州。",
        ],
        sample:
          "南京（m1-p5）→ 西安（m1-p10）→ 山西（m2-p4）→ 自贡（m3-p3）→ 苏州（m4-p2）。",
        focusParagraphIds: ["m1-p5", "m1-p10", "m2-p4", "m3-p3", "m4-p2"],
        relatedPointIds: ["q1-p1", "q1-p2", "q1-p3", "q1-p4", "q1-p5"],
        relatedCriterionIds: [],
        items: [
          {
            id: "ev-shanxi",
            text: "山西：国庆游客增长 85%、消费翻番（m2-p4）",
          },
          {
            id: "ev-nanjing",
            text: "南京：年轻人体验后决定回去重读原著（m1-p5）",
          },
          {
            id: "ev-suzhou",
            text: "苏州：「为了一座馆，奔赴一座城」成为出行选择（m4-p2）",
          },
          {
            id: "ev-xian",
            text: "西安：对诗让诗词走出课本、活了起来（m1-p10）",
          },
          {
            id: "ev-zigong",
            text: "自贡：恐龙超级 IP 塑造城市灵魂与核心竞争力（m3-p3）",
          },
        ],
        correctOrder: [
          "ev-nanjing",
          "ev-xian",
          "ev-shanxi",
          "ev-zigong",
          "ev-suzhou",
        ],
      },
      {
        stepId: "slm-04-s5",
        kind: "draft",
        title: "写一句取舍解释",
        instruction:
          "用一两句话说明：为什么这些句子留下，流程细节丢掉？如果题干改成「如何融合」，取舍会怎么变？",
        methodExplanation:
          "同一段材料，题干一变，留与丢就变。把「为什么留」写出来，比记住某道题的答案更能迁移到下一题。",
        hints: [
          "先回答「这些句子共同写的是什么变化」。",
          "再想：如果问「怎么做」，哪些被丢掉的流程句会重新变成要点？",
        ],
        sample:
          "因为这些句子都落在游客参与、重读经典、消费增长、产业链和城市品牌的变化上，直接回答「成效」；展区数量、领披风、直播流程只是做法过程。如果题干改成「如何融合」，这些流程和做法就会变成要点，而部分成效句会退成佐证。",
        focusParagraphIds: ["m1-p4", "m1-p5", "m2-p4", "m4-p2"],
        relatedPointIds: ["q1-p1", "q1-p3", "q1-p5"],
        relatedCriterionIds: [],
        selfCheck: [
          "有没有说明这些句子共同回答「成效」？",
          "有没有指出被丢掉的句子属于做法/流程？",
          "有没有回答题干变化后取舍怎么变？",
        ],
      },
    ],
  },
  {
    guideId: "slm-06-q1-summary",
    guideVersion: SHENLUN_GUIDE_VERSION,
    methodPageId: "slm-06",
    blockId: "slm-06-guided",
    questionKey: "jiangsu-a-2025/q1",
    title: "2025 江苏 A Q1 · 归纳概括全流程",
    intro:
      "从定位、筛选、归并、概括词到成句，完整走一遍 Q1。最后一步才揭示题库里的完整参考答案。",
    practiceHref: "/shenlun/q/jiangsu-a-2025/q1",
    steps: [
      {
        stepId: "slm-06-s1",
        kind: "single",
        title: "先定位南京的有效证据",
        instruction:
          "哪一句最能支撑「南京：沉浸式展陈让经典走近年轻人」这个要点？",
        methodExplanation:
          "支撑要点的证据要直接写「成效」。「回去重读原著」是体验之后的行为变化；项目定性、展区数字、领披风流程都只说明怎么做。",
        hints: [
          "先找写「体验之后发生了什么」的句子。",
          "「决定回去重读原著」是行为变化，不是流程。",
        ],
        sample:
          "有效证据是「一些原本对《红楼梦》了解不深的年轻人体验后也决定回去重读原著」；其余三项都在写项目怎么做。",
        focusParagraphIds: ["m1-p4", "m1-p5"],
        relatedPointIds: ["q1-p1"],
        relatedCriterionIds: [],
        options: [
          {
            key: "A",
            text: "《大梦·红楼》是全国首个以《红楼梦》为主题的全场域行进式近景沉浸体验项目。",
            note: "项目定性，回答「是什么」，不是成效。",
          },
          {
            key: "B",
            text: "项目采用多线并行、穿插叙事的方式，在 2000 平方米的空间内设置了 3 大沉浸展区、4 条观众动线。",
            note: "做法细节，回答「怎么设置」，不是成效。",
          },
          {
            key: "C",
            text: "一些原本对《红楼梦》了解不深的年轻人体验后也决定回去重读原著。",
            note: "正确。写体验后的行为变化，直接支撑「让经典走近年轻人」。",
          },
          {
            key: "D",
            text: "观众先领取披风，依据对应的主题选择探索路径。",
            note: "参观流程，不是成效。",
          },
        ],
        answer: "C",
      },
      {
        stepId: "slm-06-s2",
        kind: "single",
        title: "剔除流程，留下成效",
        instruction: "下面哪一项应该写进「成效」，而不是「做法」？",
        methodExplanation:
          "做法是投入，成效是产出。概括题问成效时，动作本身不加分，动作带来的变化才加分。",
        hints: [
          "「游客增长、消费翻番」是结果，不是动作。",
          "「打造、发布、开发」都是动作开头。",
        ],
        sample:
          "「国庆游客增长 85%、消费翻番」是成效；打造展陈、发布线路、开发动画片都是做法。",
        focusParagraphIds: ["m2-p4", "m2-p5", "m3-p3"],
        relatedPointIds: ["q1-p3"],
        relatedCriterionIds: [],
        options: [
          {
            key: "A",
            text: "打造沉浸展陈",
            note: "做法，只有动作，没有结果。",
          },
          {
            key: "B",
            text: "发布线路、设打卡点、送通关文牒",
            note: "做法，写的是活动怎么落地。",
          },
          {
            key: "C",
            text: "国庆游客增长 85%、消费翻番",
            note: "正确。这是做法带来的结果，属于成效。",
          },
          {
            key: "D",
            text: "开发动画片、主题业态和动漫小镇",
            note: "做法，写的是产业链怎么搭。",
          },
        ],
        answer: "C",
      },
      {
        stepId: "slm-06-s3",
        kind: "sort",
        title: "按地区归并，不按领域自创分类",
        instruction:
          "看本步材料里每个地区第一次出现的位置，把五个地区按出现顺序排好；这就是本题最稳的归并顺序。",
        methodExplanation:
          "材料本身就是按地区组织的，题干也说「一些地区」。按地区归并，顺序跟着材料走，不会把同一地区的做法和成效拆到两个类别里。",
        hints: [
          "资料 1 同时写南京和西安，南京在前。",
          "资料 2 山西、资料 3 自贡、资料 4 苏州。",
        ],
        sample:
          "南京 → 西安（资料 1）→ 山西（资料 2）→ 自贡（资料 3）→ 苏州（资料 4）。按地区归并，顺序跟着材料走。",
        focusParagraphIds: ["m1-p1", "m1-p6", "m2-p1", "m3-p1", "m4-p1"],
        relatedPointIds: ["q1-p1", "q1-p2", "q1-p3", "q1-p4", "q1-p5"],
        relatedCriterionIds: [],
        items: [
          { id: "region-suzhou", text: "苏州" },
          { id: "region-nanjing", text: "南京" },
          { id: "region-zigong", text: "自贡" },
          { id: "region-xian", text: "西安" },
          { id: "region-shanxi", text: "山西" },
        ],
        correctOrder: [
          "region-nanjing",
          "region-xian",
          "region-shanxi",
          "region-zigong",
          "region-suzhou",
        ],
      },
      {
        stepId: "slm-06-s4",
        kind: "draft",
        title: "给南京写一条「概括词 + 做法 + 成效」",
        instruction:
          "不看后面的参考，先自己写南京这一条：一个概括词开头，做法压到半句，落脚在成效。",
        methodExplanation:
          "一条 = 上位概括词 + 具体内容。概括词来自材料，做法只作铺垫，句尾必须落到变化；这样既保住采分点，又不会变成流程复述。",
        hints: [
          "概括词可以用「沉浸展陈」「经典活化」这类材料里已有的上位词。",
          "句式参考：「南京：打造……，以……，带动……」。",
        ],
        sample:
          "南京：打造《大梦·红楼》沉浸展陈，以数字化、行进式体验还原情节，带动年轻人重读经典。",
        focusParagraphIds: ["m1-p3", "m1-p4", "m1-p5"],
        relatedPointIds: ["q1-p1"],
        relatedCriterionIds: [],
        selfCheck: [
          "有没有一个来自材料的上位概括词？",
          "做法有没有压到半句以内？",
          "落脚是不是成效，而不是流程？",
        ],
      },
      {
        stepId: "slm-06-s5",
        kind: "draft",
        title: "换自贡，再写一条",
        instruction:
          "用同一种句式处理自贡：概括词 + 做法 + 成效。写完再对照参考。",
        methodExplanation:
          "同一道题里每条句式要统一，读起来才像一组并列条目。自贡的难点是做法多（动画片、业态、小镇），要用一个概括词把它们收住，再落到产业链和城市品牌。",
        hints: [
          "先找自贡材料里反复出现的核心词：恐龙、超级 IP。",
          "做法可以合并成「动画片、主题业态和动漫小镇」，不要逐项展开。",
        ],
        sample:
          "自贡：以恐龙为核心打造超级 IP，用动画片、主题业态和动漫小镇延伸产业链，塑造城市灵魂与核心竞争力。",
        focusParagraphIds: ["m3-p1", "m3-p2", "m3-p3"],
        relatedPointIds: ["q1-p4"],
        relatedCriterionIds: [],
        selfCheck: [
          "概括词有没有收住三种做法？",
          "有没有写到产业链或城市品牌这类成效？",
          "和南京那条的句式是否一致？",
        ],
      },
      {
        stepId: "slm-06-s6",
        kind: "single",
        title: "比较组织方式，最后揭示完整答案",
        instruction:
          "这道题最稳的组织方式是哪一种？选完并提交后，页面才会给出题库里的完整参考答案。",
        methodExplanation:
          "按地区归并最贴合材料，也不会把同一地区的做法和成效拆散。按领域分是自创分类，容易让一条成效同时落进两个类别；按时间、按做法类型都不如按地区稳。",
        hints: [
          "看题干：「一些地区」已经把组织单位说出来了。",
          "再想：哪种分法最不容易把同一地区的材料拆开？",
        ],
        sample:
          "最终结构：五条按地区并列，每条「地区 + 概括词 + 做法 + 成效」；开头不写总括句，结尾可以一句收束，但不占新采分点。完整参考答案由题库投影，在本步提交后揭示。",
        focusParagraphIds: [],
        materialNote:
          "本步比较归并方式，依据是题干「一些地区」和上一步已经读过的材料顺序；需要复查时可展开下方「本题材料」。",
        relatedPointIds: ["q1-p1", "q1-p2", "q1-p3", "q1-p4", "q1-p5"],
        relatedCriterionIds: [],
        options: [
          {
            key: "A",
            text: "按地区归并（南京、西安、山西、自贡、苏州）",
            note: "正确。材料按地区组织，题干也说「一些地区」，这样最稳。",
          },
          {
            key: "B",
            text: "按领域分（文化、科技、消费）",
            note: "自创分类：同一地区的做法和成效容易被拆到两个领域。",
          },
          {
            key: "C",
            text: "按时间顺序（活动前、中、后）",
            note: "材料没有统一时间线，硬排会打乱地区。",
          },
          {
            key: "D",
            text: "按做法类型（建项目、做活动、卖文创）",
            note: "会把同一地区的完整做法拆开，也不符合材料结构。",
          },
        ],
        answer: "A",
      },
    ],
  },
  {
    guideId: "slm-07-q2-analysis",
    guideVersion: SHENLUN_GUIDE_VERSION,
    methodPageId: "slm-07",
    blockId: "slm-07-guided",
    questionKey: "jiangsu-a-2023/q2",
    title: "2023 江苏 A Q2 · 综合分析「游必有方」",
    intro:
      "用「游必有方」走一遍综合分析：先写句意，再认三个事例，判断材料支持到哪一步，最后按「总括—分层—收束」组织。带做不判分，完整答案只在最后一步揭示。",
    practiceHref: "/shenlun/q/jiangsu-a-2023/q2",
    steps: [
      {
        stepId: "slm-07-s1",
        kind: "draft",
        title: "先写「游必有方」的当代句意",
        instruction:
          "先不看参考，用一句话写出这句话在当代的句意。不要逐字翻译，要写出它今天在说什么。",
        methodExplanation:
          "综合分析的第一步是阐释对象，不是翻译古文。句意要落在「孝亲敬老仍是前提，但尽孝方式可以随时代调整；『方』是安顿与安排，不是地理禁令」。一句话说清，不展开成背景介绍。",
        hints: [
          "先拆三个成分：「父母在」是情感前提，「不远游」在今天不再是地理禁令，「游必有方」的「方」是安顿之方。",
          "材料 5 的三个人物都在回答同一个问题：今天的子女怎样尽孝。句意要能罩住这三种做法。",
        ],
        sample:
          "这句话今天强调的是孝亲敬老仍是前提，但尽孝不必固守「不远游」的地理形式；「游必有方」的「方」，是子女在事业、国家需要与父母晚年之间作出可沟通、可安排的安顿。",
        focusParagraphIds: ["m5-p1"],
        relatedPointIds: ["q2-p1", "q2-p5"],
        relatedCriterionIds: [],
        selfCheck: [
          "有没有写出「孝亲敬老仍是前提」，而不是否定原句？",
          "有没有把「方」解释成安排、安顿，而不是死守「不远游」？",
          "有没有一句话收住，没有写成背景介绍？",
        ],
      },
      {
        stepId: "slm-07-s2",
        kind: "multiple",
        title: "三个人物各撑起哪一层",
        instruction:
          "读 m5 的三个人物，选出对事例与含义对应正确的选项；材料没写到的不要选。",
        methodExplanation:
          "三个事例不是三个平行故事，而是三层递进：小万把陪伴放在优先位置；黄旭华把对国家尽忠视为对父母尽孝；周先生证明忠孝可以两全。概括时要保留人物和做法的差别，不能压成一句「都要孝顺」。",
        hints: [
          "先按人物分段：小万在 m5-p8，黄旭华在 m5-p3、m5-p4，周先生在 m5-p6。",
          "每个人物只回答一个问题：他或她怎么处理「陪伴父母」与「事业、国家需要」的关系？",
        ],
        sample:
          "小万：辞职回家陪伴爷爷，把陪伴放在优先位置；黄旭华：隐姓埋名三十年，以对国家尽忠回报父母；周先生：回乡工作，为国为家乡尽忠，也为老人尽孝，忠孝两全。",
        focusParagraphIds: ["m5-p3", "m5-p4", "m5-p6", "m5-p8"],
        relatedPointIds: ["q2-p2", "q2-p3", "q2-p4"],
        relatedCriterionIds: [],
        options: [
          {
            key: "A",
            text: "小万辞职回家陪爷爷，体现「陪伴父母应当优先考量」",
            note: "正确。材料写她经过再三思考决定辞职回家陪爷爷，并帮爷爷完成去北京的心愿。",
          },
          {
            key: "B",
            text: "黄旭华隐姓埋名三十年，体现「对国家尽忠就是对父母尽孝」",
            note: "正确。母亲读到报道后理解了他，材料原句就是「对国家的忠，就是对父母最大的孝敬」。",
          },
          {
            key: "C",
            text: "周先生回乡工作，既为家乡尽忠又为老人尽孝，体现忠孝可以两全",
            note: "正确。材料写他「为国、为家乡尽忠，为老人尽孝，我心安无愧」。",
          },
          {
            key: "D",
            text: "小万带爷爷去北京走红，说明尽孝必须放弃事业",
            note: "过度推论。材料结尾爷爷希望孙女「规划好自己的事业和生活」，没有要求放弃事业。",
          },
          {
            key: "E",
            text: "黄旭华的父母始终支持他，说明忠孝之间没有矛盾",
            note: "与材料相反。黄旭华长期被亲人误解为不孝，母亲是 1987 年读到报道后才理解。",
          },
        ],
        answers: ["A", "B", "C"],
      },
      {
        stepId: "slm-07-s3",
        kind: "single",
        title: "哪些「怎么办」材料真的支持",
        instruction:
          "综合分析也要收束，但收束不能反推材料。下面哪一条是材料明确支持、可以写进结尾的？",
        methodExplanation:
          "材料里的「怎么办」只有周先生那句「子女在做事业选择时首先要考虑父母晚年的生活安排，不能离太远」，以及小万爷爷「希望孙女规划好自己的事业和生活」。参考答案的收束是「兼顾事业、国家需要与父母实际，做好平衡取舍」，不是另造政策建议。",
        hints: [
          "先在材料里找「应该」「不能」「希望」这类表态句，只有它们能当收束。",
          "周先生的原话在 m5-p6 末尾；小万爷爷的希望在 m5-p8 末尾。",
        ],
        sample:
          "可写的收束：子女做事业选择时要考虑父母晚年的生活安排；同时也要规划好自己的事业和生活。两者合起来，就是「平衡与取舍」，不是「必须回乡」或「国家应出台政策」。",
        focusParagraphIds: ["m5-p6", "m5-p8"],
        relatedPointIds: ["q2-p4", "q2-p5"],
        relatedCriterionIds: [],
        options: [
          {
            key: "A",
            text: "子女在做事业选择时首先要考虑父母晚年的生活安排",
            note: "正确。这是周先生的原话，材料直接支持。",
          },
          {
            key: "B",
            text: "国家应出台政策，要求青年一律回乡工作",
            note: "材料没有政策建议，也不能从个例推出「一律」。",
          },
          {
            key: "C",
            text: "尽孝必须辞职回家陪伴",
            note: "小万只是其中一种选择；黄旭华和周先生都提供了反例。",
          },
          {
            key: "D",
            text: "应建立社区养老服务体系",
            note: "材料没有提到社区养老，属于外部知识。",
          },
        ],
        answer: "A",
      },
      {
        stepId: "slm-07-s4",
        kind: "sort",
        title: "把答案骨架排成「总括—分层—收束」",
        instruction: "把下面五块排成一条完整的综合分析答案骨架。",
        methodExplanation:
          "综合分析的结构是「总括句 + 分层分析 + 收束」。分层顺序按逻辑递进：先小万的陪伴，再黄旭华的尽忠，最后周先生的忠孝两全；收束回到「平衡取舍」。这不是 3W 模板，而是材料本身支撑的三层。",
        hints: [
          "第一块是总括、阐释句，最后一块是收束句，中间三块按「陪伴—尽忠—两全」递进。",
          "小万是「陪伴优先」，黄旭华是「尽忠即尽孝」，周先生是「忠孝两全」；这个顺序在两版参考答案里一致。",
        ],
        sample:
          "总括：孝亲敬老仍是前提，尽孝方式可以多元 → 小万：辞职回家陪伴爷爷，陪伴优先 → 黄旭华：隐姓埋名，对国家尽忠即对父母尽孝 → 周先生：回乡工作，忠孝可以两全 → 收束：兼顾事业、国家需要与父母实际，做好平衡取舍。",
        focusParagraphIds: ["m5-p1", "m5-p3", "m5-p4", "m5-p6", "m5-p8"],
        relatedPointIds: ["q2-p1", "q2-p2", "q2-p3", "q2-p4", "q2-p5"],
        relatedCriterionIds: [],
        items: [
          {
            id: "structure-close",
            text: "收束：兼顾事业、国家需要与父母实际，做好平衡取舍",
          },
          {
            id: "structure-xiaowan",
            text: "分层一：小万辞职回家陪伴爷爷，陪伴优先",
          },
          {
            id: "structure-total",
            text: "总括：孝亲敬老仍是前提，尽孝方式可以多元",
          },
          {
            id: "structure-zhou",
            text: "分层三：周先生回乡工作，忠孝可以两全",
          },
          {
            id: "structure-huang",
            text: "分层二：黄旭华隐姓埋名，对国家尽忠即对父母尽孝",
          },
        ],
        correctOrder: [
          "structure-total",
          "structure-xiaowan",
          "structure-huang",
          "structure-zhou",
          "structure-close",
        ],
      },
      {
        stepId: "slm-07-s5",
        kind: "draft",
        title: "写一句自己的收束",
        instruction:
          "用一句话写收束：既扣住三个人物，又不把「怎么办」写成一段对策。",
        methodExplanation:
          "收束句的功能是回答「所以今天该怎么理解这句话」，不是另起炉灶提对策。把材料里的「考虑父母晚年」「规划事业和生活」压成「平衡取舍」，就够 250 字里的结尾。",
        hints: [
          "先写「所以」，再写「兼顾、平衡」，最后落到「不留遗憾」或「可安排的陪伴」。",
          "不要写「国家应」「社会应」；材料没有这些主体。",
        ],
        sample:
          "所以，当代青年尽孝，应把父母晚年的安顿、事业发展和国家需要放在一起权衡，做出适合自己的安排，让「游必有方」落在可沟通、可托付的陪伴上。",
        focusParagraphIds: ["m5-p6", "m5-p8"],
        relatedPointIds: ["q2-p4", "q2-p5"],
        relatedCriterionIds: [],
        selfCheck: [
          "有没有扣住「平衡、兼顾」，而不是只重复「要孝顺」？",
          "有没有出现材料没有的政策主体或硬性要求？",
          "是不是一句话收住，没有展开成第二段对策？",
        ],
      },
      {
        stepId: "slm-07-s6",
        kind: "single",
        title: "3W 不是硬框架",
        instruction:
          "最后判断：关于「是什么—为什么—怎么办」在这道题里的用法，哪一项正确？选完提交后，页面才给出题库里的完整参考答案。",
        methodExplanation:
          "3W 只能当检查清单。这道题的材料没有单独的对策段，参考答案也没有按 3W 三段展开；真正稳定的结构是「总括—三层分析—收束」。不硬凑「怎么办」，才不会把 250 字浪费在材料没支持的对策上。",
        hints: [
          "看参考答案的段落：开头一句总括，中间三个人物，结尾一句收束，没有独立的对策段。",
          "材料里只有周先生和爷爷的两句表态，撑不起一整段「怎么办」。",
        ],
        sample:
          "判断：3W 可以参考，但不是本题框架。本题按「总括—陪伴、尽忠、两全—收束」组织；「怎么办」只在收束句里带一句，不单独展开。完整参考答案由题库投影，在本步提交后揭示。",
        focusParagraphIds: ["m5-p1", "m5-p6", "m5-p8"],
        relatedPointIds: ["q2-p1", "q2-p2", "q2-p3", "q2-p4", "q2-p5"],
        relatedCriterionIds: [],
        options: [
          {
            key: "A",
            text: "必须按「是什么—为什么—怎么办」三段写，缺一段就扣分",
            note: "参考答案没有三段式，材料和评分点也不要求独立对策段。",
          },
          {
            key: "B",
            text: "3W 可作检查清单，但本题按「总括—三层分析—收束」组织，「怎么办」只在收束句带一句",
            note: "正确。结构跟着材料和参考答案走，不硬凑模板。",
          },
          {
            key: "C",
            text: "综合分析不需要总括句，直接写三个事例",
            note: "综合分析开头要有总括、阐释句；这是它与归纳概括的题型差异。",
          },
          {
            key: "D",
            text: "「怎么办」要写满一段，材料没有就自己补",
            note: "对策必须有材料来源，不能反推。",
          },
        ],
        answer: "B",
      },
    ],
  },
  {
    guideId: "slm-09-q3-briefing",
    guideVersion: SHENLUN_GUIDE_VERSION,
    methodPageId: "slm-09",
    blockId: "slm-09-guided",
    questionKey: "jiangsu-a-2025/q3",
    title: "2025 江苏 A Q3 · 简讯写作",
    intro:
      "用「扬州市第三届大运河青年文创产业合作大会」走一遍简讯：先判文种格式，再选事实要素与三个亮点，写导语，最后按「标题—导语—主体—意义」成文。带做不判分，完整答案只在最后一步揭示。",
    practiceHref: "/shenlun/q/jiangsu-a-2025/q3",
    steps: [
      {
        stepId: "slm-09-s1",
        kind: "single",
        title: "先判文种和格式",
        instruction: "题干要求写「简讯」。下面哪一种格式骨架是简讯的？",
        methodExplanation:
          "文种决定格式。简讯是新闻文体，按「标题—导语—主体—意义」组织，不写称谓和落款；倡议书才要标题、称谓、落款，报告、通知要主送机关和落款。不能把三种文种套成同一副骨架。",
        hints: [
          "先看题干动词「写一则简讯」，再想简讯是给谁看的：新闻读者，不是特定单位。",
          "简讯没有明确的收文对象，所以不需要称谓；也不是正式发文，所以不需要落款。",
        ],
        sample:
          "简讯骨架：标题 + 导语（时间、地点、事件、与会人员）+ 主体（三个亮点）+ 意义收束；无称谓、无落款。",
        focusParagraphIds: [],
        materialNote:
          "本步只判文种格式：题干已给「简讯」，格式由文种决定；大会事实要素在下一步从 m6 里选。",
        relatedPointIds: ["q3-p1"],
        relatedCriterionIds: [],
        options: [
          {
            key: "A",
            text: "标题 + 导语 + 主体 + 意义；不写称谓、落款",
            note: "正确。简讯按新闻结构组织，格式表里也没有称谓和落款。",
          },
          {
            key: "B",
            text: "标题 + 称谓 + 正文 + 落款",
            note: "这是倡议书、公开信的骨架，不是简讯。",
          },
          {
            key: "C",
            text: "标题 + 主送机关 + 正文 + 落款",
            note: "这是报告、通知等正式发文的骨架。",
          },
          {
            key: "D",
            text: "只写正文，不写标题",
            note: "简讯也要有标题；题干要求「要素齐全」，标题是要素之一。",
          },
        ],
        answer: "A",
      },
      {
        stepId: "slm-09-s2",
        kind: "multiple",
        title: "导语要哪些事实要素",
        instruction:
          "从 m6-p1 里选出导语必须交代的事实要素；背景和评论不算。",
        methodExplanation:
          "简讯导语回答「何时、何地、何事、何人」。m6-p1 一句话给全了：2024 年 5 月 28 日上午、扬州广陵公共文化中心、第三届大运河青年文创产业合作大会举行、青商会青年创客与院校企业产业基金嘉宾。背景（申遗十年）放意义，不塞进导语。",
        hints: [
          "先找时间、地点、事件、人物四类信息，各挑一条。",
          "m6-p1 第一句有时间、地点、事件；第二句有与会人员。",
        ],
        sample:
          "导语事实：2024 年 5 月 28 日上午；扬州广陵公共文化中心；扬州市第三届大运河青年文创产业合作大会举行；市青商会青年创客及相关院校、企业、产业基金嘉宾参加。",
        focusParagraphIds: ["m6-p1"],
        relatedPointIds: ["q3-p1"],
        relatedCriterionIds: [],
        options: [
          {
            key: "A",
            text: "2024 年 5 月 28 日上午",
            note: "正确。这是材料给出的时间。",
          },
          {
            key: "B",
            text: "扬州广陵公共文化中心",
            note: "正确。这是材料给出的地点。",
          },
          {
            key: "C",
            text: "扬州市第三届大运河青年文创产业合作大会举行",
            note: "正确。这是导语的核心事件。",
          },
          {
            key: "D",
            text: "市青商会青年创客，以及院校、企业、产业基金嘉宾参加",
            note: "正确。这是与会人员，导语要交代。",
          },
          {
            key: "E",
            text: "大运河申遗成功 10 周年",
            note: "背景信息，适合放意义段，不是导语必备的事实要素。",
          },
          {
            key: "F",
            text: "大会于当天下午举行",
            note: "与材料不符：材料写的是上午，工作坊在上午 10 点启动。",
          },
        ],
        answers: ["A", "B", "C", "D"],
      },
      {
        stepId: "slm-09-s3",
        kind: "multiple",
        title: "三个亮点，只选材料有的",
        instruction: "本届大会现场落地了哪些亮点？只选 m6 明确写到的。",
        methodExplanation:
          "简讯主体要突出亮点，但亮点必须是材料里的事实。m6 写了三件：发布版权服务平台、文创展厅授牌、研究生工作坊启动。「运河青创」生态体系是 2021 年起的背景，不是本届大会现场发布；基金签约材料没写。",
        hints: [
          "按 m6-p3、m6-p4 的顺序找「发布」「授牌」「启动」三个动作。",
          "「打造品牌、构建体系」出现在 m6-p3 前半段，是 2021 年以来的背景，不要混成本届亮点。",
        ],
        sample:
          "三个亮点：① 发布大运河青澜文创湾知识产权（版权）服务平台；② 扬州市大运河青年文创展厅授牌；③「行走扬州城：文创产品设计与体验研究生工作坊」启动。",
        focusParagraphIds: ["m6-p3", "m6-p4"],
        relatedPointIds: ["q3-p2", "q3-p3", "q3-p4"],
        relatedCriterionIds: [],
        options: [
          {
            key: "A",
            text: "发布大运河青澜文创湾知识产权（版权）服务平台",
            note: "正确。m6-p3 明确写到本届大会活动现场发布。",
          },
          {
            key: "B",
            text: "扬州市大运河青年文创展厅授牌",
            note: "正确。m6-p3 写到授牌仪式顺利举行。",
          },
          {
            key: "C",
            text: "「行走扬州城：文创产品设计与体验研究生工作坊」启动",
            note: "正确。m6-p4 写到工作坊在大会现场启动。",
          },
          {
            key: "D",
            text: "发布「运河青创」生态体系",
            note: "材料写的是 2021 年开始打造品牌、构建体系，不是本届大会发布。",
          },
          {
            key: "E",
            text: "签署大运河文旅产业基金合作协议",
            note: "材料只提到产业基金嘉宾参会，没有签约。",
          },
        ],
        answers: ["A", "B", "C"],
      },
      {
        stepId: "slm-09-s4",
        kind: "draft",
        title: "写一句导语",
        instruction:
          "用一句话写导语：时间、地点、事件、与会人员齐全，不超过两行。",
        methodExplanation:
          "导语是简讯的第一段，先把 5W 交代清楚，后面主体才有空间写亮点。不要把三个亮点都塞进导语，也不要在导语里发议论。",
        hints: [
          "句式：时间 + 地点 + 事件 + 与会人员。",
          "与会人员可以合并写「市青商会青年创客及相关院校、企业、产业基金嘉宾」，不必逐一点名。",
        ],
        sample:
          "2024 年 5 月 28 日上午，扬州市第三届大运河青年文创产业合作大会在扬州广陵公共文化中心举行，市青商会青年创客及相关院校、企业、产业基金嘉宾相聚京杭大运河畔共谋发展。",
        focusParagraphIds: ["m6-p1"],
        relatedPointIds: ["q3-p1"],
        relatedCriterionIds: [],
        selfCheck: [
          "时间、地点、事件、与会人员四类信息是否齐全？",
          "有没有把三个亮点提前塞进导语？",
          "有没有在导语里写评论或意义？",
        ],
      },
      {
        stepId: "slm-09-s5",
        kind: "sort",
        title: "把简讯骨架排好",
        instruction: "把标题、导语、三个亮点和意义排成简讯的结构顺序。",
        methodExplanation:
          "简讯按「标题—导语—主体—意义」展开；主体内部按材料顺序列三个亮点。标题点事件，导语给事实，主体写亮点，意义收束。这个顺序不是倡议书的「称谓—正文—落款」，也不是报告的「主送—正文—落款」。",
        hints: [
          "第一块是标题，第二块是导语，最后一块是意义；中间三块按 m6 的出现顺序。",
          "m6-p3 先写版权平台，再写展厅授牌；m6-p4 写工作坊启动。",
        ],
        sample:
          "标题「大会举行」→ 导语「时间、地点、事件、与会人员」→ 主体一「版权服务平台」→ 主体二「文创展厅授牌」→ 主体三「研究生工作坊」→ 意义「促进交流合作，展望文创发展」。",
        focusParagraphIds: ["m6-p1", "m6-p3", "m6-p4"],
        relatedPointIds: ["q3-p1", "q3-p2", "q3-p3", "q3-p4", "q3-p5"],
        relatedCriterionIds: [],
        items: [
          {
            id: "brief-workshop",
            text: "主体三：研究生工作坊启动",
          },
          {
            id: "brief-title",
            text: "标题：点明大会举行",
          },
          {
            id: "brief-meaning",
            text: "意义：促进交流合作，展望文创发展",
          },
          {
            id: "brief-lead",
            text: "导语：时间、地点、事件、与会人员",
          },
          {
            id: "brief-hall",
            text: "主体二：文创展厅授牌",
          },
          {
            id: "brief-platform",
            text: "主体一：发布版权服务平台",
          },
        ],
        correctOrder: [
          "brief-title",
          "brief-lead",
          "brief-platform",
          "brief-hall",
          "brief-workshop",
          "brief-meaning",
        ],
      },
      {
        stepId: "slm-09-s6",
        kind: "single",
        title: "结尾按文种收",
        instruction:
          "下面哪一句适合做这则简讯的结尾？选完提交后，页面才给出题库里的完整参考答案。",
        methodExplanation:
          "结尾要跟文种匹配。简讯用意义、展望收束；「请认真落实」「特此通知」是下行文要求，「让我们行动起来」是倡议书号召。三种文种不能共用一个结尾。",
        hints: [
          "先判断这句话在对谁说话：简讯对读者报道事实，不对下级提要求，也不发号召。",
          "m6-p2 的「新时代《清明上河图》」是材料现成的意义表述，可以直接用来收束。",
        ],
        sample:
          "推荐结尾：此次大会促进了扬州青年文创人才的交流与合作，一幅新时代的《清明上河图》正徐徐展开。完整参考答案由题库投影，在本步提交后揭示。",
        focusParagraphIds: ["m6-p2"],
        relatedPointIds: ["q3-p5"],
        relatedCriterionIds: [],
        options: [
          {
            key: "A",
            text: "此次大会促进了扬州青年文创人才的交流与合作，一幅新时代的《清明上河图》正徐徐展开。",
            note: "正确。意义、展望收束，符合简讯。",
          },
          {
            key: "B",
            text: "请各有关单位认真落实会议精神，于月底前报送总结。",
            note: "下行文要求，简讯不承担布置工作的功能。",
          },
          {
            key: "C",
            text: "广大青年朋友们，让我们积极行动起来！",
            note: "倡议书号召，简讯不这样结尾。",
          },
          {
            key: "D",
            text: "特此通知。",
            note: "通知结尾，不是简讯。",
          },
        ],
        answer: "A",
      },
    ],
  },
  {
    guideId: "slm-13-q4-opening",
    guideVersion: SHENLUN_GUIDE_VERSION,
    methodPageId: "slm-13",
    blockId: "slm-13-guided",
    questionKey: "jiangsu-a-2025/q4",
    title: "2025 江苏 A Q4 · 标题、总论点与开头",
    intro:
      "用这道大作文真题走一遍「标题—总论点—开头」：先圈出题干的一个主题与两个落点，再自己拟标题、写总论点，最后把开头成分排成一条线。标题和总论点只对照参考，不判唯一正确；完整范文只在最后一步揭示。",
    practiceHref: "/shenlun/q/jiangsu-a-2025/q4",
    steps: [
      {
        stepId: "slm-13-s1",
        kind: "multiple",
        title: "圈出总主题与两个落点",
        instruction:
          "题干的主题句里，哪几个词是真正的写作对象？只选题干直接给出的，不选材料里的论据词。",
        methodExplanation:
          "题干是一个主题句，不是两个并列主题：主语是「文化创新创造」，两个落点是它作用的「新质生产力」和「奋进新征程」。硬套 AB 或 ABC，会把「赋能」「助力」的关系拆成两个概念，反而丢了重点。",
        hints: [
          "先找句子主语：谁在做什么？「文化创新创造」是主语，「赋能」「助力」是动作。",
          "两个落点在动作后面：新质生产力、奋进新征程；数字技术、政策保障是材料里的分论点素材。",
        ],
        sample:
          "主题类型：单主题（文化创新创造）+ 双落点（新质生产力、奋进新征程）；不是 AB，也不是 ABC。",
        focusParagraphIds: [],
        materialNote:
          "本步只拆题干：选项里的数字技术、政策保障是材料论据词，本题故意不给材料，避免把材料分论点当成题干落点。",
        relatedPointIds: ["q4-p1"],
        relatedCriterionIds: ["q4-e1"],
        options: [
          {
            key: "A",
            text: "文化创新创造",
            note: "正确。这是题干主题句的主语，也是全文总主题。",
          },
          {
            key: "B",
            text: "新质生产力",
            note: "正确。这是「赋能」的落点一，必须进标题或总论点。",
          },
          {
            key: "C",
            text: "奋进新征程",
            note: "正确。这是「助力」的落点二，和落点一合起来才是完整主题。",
          },
          {
            key: "D",
            text: "数字技术",
            note: "不选。它是材料 m7 里的论据和分论点素材，不是题干主题。",
          },
          {
            key: "E",
            text: "政策保障",
            note: "不选。它是材料 m6、m7 支撑分论点的做法，不能当题干落点。",
          },
        ],
        answers: ["A", "B", "C"],
      },
      {
        stepId: "slm-13-s2",
        kind: "draft",
        title: "拟一个「对策 + 影响」标题",
        instruction:
          "用「动作 / 对策 + 影响」拟一个标题，至少覆盖「文化创新创造」和一个题干落点。先自己写，再对照参考。",
        methodExplanation:
          "标题的壳可以套「以……」模板，但内容必须来自题干：对策是「激发文化创新创造活力」，影响落到「新质生产力」或「新征程」。标题不要求同时出现所有关键词，缺的那个由总论点补。",
        hints: [
          "先写动作：激发、激活、以……赋能；再写影响：新质生产力、新征程。",
          "不要只并置两个名词（「文化创新与新质生产力」）；加一个动词，关系才出来。",
        ],
        sample:
          "参考标题（两版范文，不是唯一答案）：以文化创新创造，激活新质生产力动能；以文化创新之笔，绘新质生产力蓝图。你的标题只要动作清楚、落点准确即可，不必和范文一样。",
        focusParagraphIds: [],
        materialNote:
          "本步只拟标题，依据是题干主题与落点；材料里的数字技术、政策保障留给分论点步骤。",
        relatedPointIds: ["q4-p1"],
        relatedCriterionIds: ["q4-e2"],
        selfCheck: [
          "标题里有没有一个动作或关系词，而不只是两个名词？",
          "有没有覆盖「文化创新创造」和至少一个题干落点？",
          "读起来是否和你要写的总论点同义？",
        ],
      },
      {
        stepId: "slm-13-s3",
        kind: "draft",
        title: "写一句总论点，和标题同义",
        instruction:
          "写一句总论点：说清「激发文化创新创造活力」带来什么，必须和标题同义呼应。",
        methodExplanation:
          "总论点不是标题的重复，而是把标题展开成一句完整判断：对策 + 影响。标题没装下的题干词，在这里补上，两处合起来覆盖题干。",
        hints: [
          "句式：新征程上，唯有……，方能……；前半句是对策，后半句是影响。",
          "检查：把标题和总论点连起来读，题干的两个落点是否都出现了。",
        ],
        sample:
          "参考总论点（q4-r2）：新征程上，唯有激发文化创新创造活力，让资源活起来、业态新起来、机制顺起来，方能赋能新质生产力、助力奋进新征程。q4-r1 的「以文化创新赋能，用文化创造助力，方能在奋进新征程中奏响华彩乐章」也成立。",
        focusParagraphIds: [],
        materialNote:
          "本步只写总论点，要求在题干范围内与标题同义；不引入材料论据。",
        relatedPointIds: ["q4-p1"],
        relatedCriterionIds: ["q4-e1", "q4-e2"],
        selfCheck: [
          "有没有同时出现「文化创新创造」和至少一个题干落点？",
          "是不是「对策 + 影响」的完整判断，而不是口号？",
          "和标题是否同义，而不是各说各话？",
        ],
      },
      {
        stepId: "slm-13-s4",
        kind: "sort",
        title: "把开头成分排成一条线",
        instruction:
          "把四个开头成分排成「名言 → 背景 / 指示 → 影响 → 总论点」的顺序。",
        methodExplanation:
          "开头先立得住，再落到总论点。名言负责起势，背景 / 指示负责扣题，影响负责解释「为什么重要」，总论点最后收口。q4-r2 的第 2、3 句都算影响层，所以四步是检查清单，不是句子配额。",
        hints: [
          "名言在最前，总论点在最后；中间先背景 / 指示，再影响。",
          "「惟创新者进」是名言；「要着力激发……」是指示；「生命线 / 源头水」是影响；「方能赋能……」是总论点。",
        ],
        sample:
          "开头顺序：名言 → 背景 / 指示 → 影响 → 总论点。q4-r2 用四句完成；也可以把背景和影响合成一句，不必机械凑四句。",
        focusParagraphIds: [],
        materialNote:
          "本步排开头成分，四个成分都已写进排序项，属结构练习，不需要材料。",
        relatedPointIds: ["q4-p1"],
        relatedCriterionIds: ["q4-e2"],
        items: [
          {
            id: "open-thesis",
            text: "总论点：激发文化创新创造活力，赋能新质生产力、助力奋进新征程",
          },
          {
            id: "open-impact",
            text: "影响：文化创新创造，既是文化繁荣的生命线，也是动能接续转换的源头水",
          },
          {
            id: "open-quote",
            text: "名言：惟创新者进，惟创新者强，惟创新者胜",
          },
          {
            id: "open-bg",
            text: "背景 / 指示：要着力激发全民族文化创新创造活力",
          },
        ],
        correctOrder: ["open-quote", "open-bg", "open-impact", "open-thesis"],
      },
      {
        stepId: "slm-13-s5",
        kind: "single",
        title: "标题与开头：一致，但不背模板",
        instruction:
          "最后判断：关于标题、总论点和开头的关系，哪一项正确？选完提交后，页面才给出题库里的完整参考答案。",
        methodExplanation:
          "标题、总论点、开头最后一句要同义呼应；标题装不下的题干词，由总论点补。开头成分是检查清单，不是句子配额：q4-r2 第 2、3 句都算影响层，实际是「名言 → 背景 / 影响 → 总论点」三步。",
        hints: [
          "先看「标题和总论点是否同义」，再看「开头是不是必须四句」。",
          "「双保险」的意思是两处合起来覆盖题干，不是每一处都写满所有关键词。",
        ],
        sample:
          "判断：标题与总论点同义呼应，题干词两处合起来覆盖；开头按「名言 → 背景 / 影响 → 总论点」组织，句数可变。完整参考答案由题库投影，在本步提交后揭示。",
        focusParagraphIds: [],
        materialNote:
          "本步判断标题、总论点、开头三者的关系，是方法辨析，不需要材料。",
        relatedPointIds: ["q4-p1"],
        relatedCriterionIds: ["q4-e1", "q4-e2"],
        options: [
          {
            key: "A",
            text: "标题必须一次写全题干所有关键词，总论点再重复一遍",
            note: "不是。标题装不下的词可以由总论点补，两处合起来覆盖即可；两处都写满是浪费字数。",
          },
          {
            key: "B",
            text: "标题与总论点同义呼应；标题装不下的题干词由总论点补，开头成分是检查清单，不是句子配额",
            note: "正确。三处同义，成分齐全，但句数可以变。",
          },
          {
            key: "C",
            text: "标题和总论点可以各写各的，只要开头有文采",
            note: "不是。三处必须同义，否则阅卷看不到稳定主张。",
          },
          {
            key: "D",
            text: "开头必须凑满名言、影响、过渡、总论点四句，少一句就扣分",
            note: "不是。q4-r2 第 2、3 句都算影响层；成分齐全比句数重要。",
          },
        ],
        answer: "B",
      },
    ],
  },
  {
    guideId: "slm-14-q4-argument",
    guideVersion: SHENLUN_GUIDE_VERSION,
    methodPageId: "slm-14",
    blockId: "slm-14-guided",
    questionKey: "jiangsu-a-2025/q4",
    title: "2025 江苏 A Q4 · 分论点与论证",
    intro:
      "同一道 Q4，换成论证视角：自己写一个分论点，为它挑真实材料例证，补一句例后解释，再判断段末有没有回扣。带做不判分，完整范文只在最后一步揭示。",
    practiceHref: "/shenlun/q/jiangsu-a-2025/q4",
    steps: [
      {
        stepId: "slm-14-s1",
        kind: "draft",
        title: "写一个与总论点一致的分论点",
        instruction:
          "为「资源活化」这一层写一个段首分论点：用「以……，让……」的句式，前半句是对策，后半句是影响。先自己写，再对照。",
        methodExplanation:
          "分论点是总论点的下一层，不是另一个主题。它要回答「靠什么激发文化创新创造活力」，并且段首句单独读也要成立。句式统一只是包装，论点本身要能接回总论点。",
        hints: [
          "先定这一层的手段：资源活化，把沉睡的文化资源变成可体验的内容。",
          "再定影响：让文化创新「有根可依」；用「以……，让……」把两层连起来。",
        ],
        sample:
          "参考分论点（q4-r2）：以资源活化固本，让文化创新「有根可依」。另两层是「以融合创新强筋，让新质生产力『有势可乘』」「以机制创新聚力，让创造活力『有渠可泄』」。",
        focusParagraphIds: [],
        materialNote:
          "本步只写段首分论点，不选例证；例证留到下一步从材料里挑，避免先看材料再倒推论点。",
        relatedPointIds: ["q4-p1"],
        relatedCriterionIds: ["q4-e3"],
        selfCheck: [
          "段首句是不是一个完整判断，而不是「文化很重要」？",
          "有没有「对策 + 影响」两层？",
          "能不能接回总论点「激发文化创新创造活力」？",
        ],
      },
      {
        stepId: "slm-14-s2",
        kind: "multiple",
        title: "选能支撑「资源活化」的例子",
        instruction:
          "下面哪些例子可以直接支撑「资源活化」这一层？只选材料里真实出现、且例子本身在写「把文化资源变成体验」的。",
        methodExplanation:
          "例子必须服务本段分论点。南京《大梦·红楼》和苏州吴王夫差剑文创都在写「把沉睡资源变成可感知、可参与、可消费的体验」；扬州版权平台属于机制创新，苏州 VR 展更偏数字融合，硬塞进这一层会脱节。",
        hints: [
          "先问：这个例子证明的是「资源活化」，还是「数字技术」「政策机制」？",
          "南京在 m1-p4 / m1-p5，苏州文创在 m4-p2；扬州版权平台在 m6-p3。",
        ],
        sample:
          "可用例子：南京《大梦·红楼》用数字化、行进式体验还原情节，年轻人重读经典；苏州把吴王夫差剑卡通化，做成抱枕、挂件、玩偶。两个例子都落在「资源 → 体验」。",
        focusParagraphIds: ["m1-p4", "m1-p5", "m4-p2", "m6-p3"],
        relatedPointIds: ["q4-p1"],
        relatedCriterionIds: ["q4-e4"],
        options: [
          {
            key: "A",
            text: "南京：打造《大梦·红楼》，以数字化、行进式体验还原情节，年轻人体验后重读经典",
            note: "正确。写的是把《红楼梦》资源变成可体验的内容，直接支撑资源活化。",
          },
          {
            key: "B",
            text: "苏州：把吴王夫差剑卡通化，做成抱枕、挂件、玩偶，让镇馆之宝走进日常",
            note: "正确。写的是把文物资源变成可消费的文创，同样支撑资源活化。",
          },
          {
            key: "C",
            text: "扬州：发布版权服务平台，为青年创客提供知识产权保护",
            note: "不选。这是机制创新，支撑第三层，不是资源活化。",
          },
          {
            key: "D",
            text: "某市投入 10 亿元建设文化产业园，游客增长 300%",
            note: "不选。材料没有这组数据，属于编造；申论例子必须可核实。",
          },
          {
            key: "E",
            text: "苏州博物馆：VR 展「宇宙猜想·启程」近三万人参观、门票收入 255 万元",
            note: "不选。这更偏数字技术和融合创新；放在资源活化段会与论点错位。",
          },
        ],
        answers: ["A", "B"],
      },
      {
        stepId: "slm-14-s3",
        kind: "draft",
        title: "补一句例后解释",
        instruction:
          "两个例子写完后，用一句话解释它们的共性，把例子接回「资源活化」这个分论点。",
        methodExplanation:
          "例子本身不构成论证，例子后的解释才完成论证。解释要回答「这两个例子共同做对了什么」，而不是再复述一遍例子。",
        hints: [
          "先找共性：两件事都把「沉睡的资源」变成了观众能感知、能参与、能消费的东西。",
          "句式：其共性是把……转化为……；或「这说明，资源活化不是……而是……」。",
        ],
        sample:
          "参考解释（q4-r2）：其共性是把沉睡的文化资源转化为可感知、可参与、可消费的体验。",
        focusParagraphIds: ["m1-p4", "m1-p5", "m4-p2"],
        relatedPointIds: ["q4-p1"],
        relatedCriterionIds: ["q4-e4"],
        selfCheck: [
          "有没有回答「两个例子共同说明什么」？",
          "有没有把解释落回「资源活化」或「文化创新」？",
          "是不是又复述了一遍例子？",
        ],
      },
      {
        stepId: "slm-14-s4",
        kind: "single",
        title: "判断哪一句完成了论证",
        instruction:
          "下面哪一句放在段末，才算完成论证而不是重复例子或喊口号？",
        methodExplanation:
          "段末要回扣分论点，并把例子升成判断。再讲一遍南京细节是重复例子；「文化创新很重要」是空泛口号；只评价「例子很好」没有回到论点。",
        hints: [
          "先排除又讲一遍例子的选项，再排除只有评价词的选项。",
          "好的段末会从例子抽出一条可执行的对策或判断，并扣回「资源活化」。",
        ],
        sample:
          "参考段末（q4-r2）：激活文化创新，须先读懂脚下的土地：深挖文化内核，用数字技术还原场景，用艺术表达传递温度，让创意在本土土壤里扎根。",
        focusParagraphIds: ["m1-p4", "m4-p2"],
        relatedPointIds: ["q4-p1"],
        relatedCriterionIds: ["q4-e3", "q4-e4"],
        options: [
          {
            key: "A",
            text: "再写一遍南京项目的展区数量、动线和披风领取流程",
            note: "重复例子，没有完成论证。",
          },
          {
            key: "B",
            text: "文化创新很重要，我们要高度重视文化创新",
            note: "空泛口号，没有回到本段分论点。",
          },
          {
            key: "C",
            text: "激活文化创新，须先读懂脚下的土地：深挖文化内核，用数字技术还原场景，用艺术表达传递温度",
            note: "正确。从例子抽出对策，回扣「资源活化」。",
          },
          {
            key: "D",
            text: "南京和苏州的例子都很好，说明这两个城市很重视文化",
            note: "只评价例子，没有把例子接回分论点。",
          },
        ],
        answer: "C",
      },
      {
        stepId: "slm-14-s5",
        kind: "single",
        title: "论证不是五步打卡",
        instruction:
          "最后判断：关于这道题的论证方式，哪一项正确？选完提交后，页面才给出题库里的完整参考答案。",
        methodExplanation:
          "论证是否成立，看例子后有没有解释、段末有没有回扣，而不是五步是否齐全。q4-r2 的资源活化段用原理句「文化之新，不在推倒重来，而在返本开新」替代名言，照样成立；三段结构也不必长一个样。",
        hints: [
          "先看这一段有没有名言开头：没有，但它用原理句立住了分论点。",
          "再看三段是不是同一套五步：不是；判断标准是论证成立，不是步数。",
        ],
        sample:
          "判断：五步只是检查清单，不是评分公式。可以用原理句替代名言，也可以调整段落内部顺序；例子、解释、回扣三件事不能少。完整参考答案由题库投影，在本步提交后揭示。",
        focusParagraphIds: ["m1-p4", "m4-p2"],
        relatedPointIds: ["q4-p1", "q4-p2", "q4-p3", "q4-p4"],
        relatedCriterionIds: ["q4-e3", "q4-e4"],
        options: [
          {
            key: "A",
            text: "每段必须按名言→影响→问题→对策→回扣五步写，缺一步就扣分",
            note: "不是。q4-r2 资源活化段没有名言，用原理句开头，论证仍成立。",
          },
          {
            key: "B",
            text: "论证看例子后有没有解释、段末有没有回扣；可以用原理句替代名言，段落结构也不必相同",
            note: "正确。论证成立比步数齐全重要。",
          },
          {
            key: "C",
            text: "例子越多论证越充分，不需要解释",
            note: "不是。只举未证，例子再多也不构成论证。",
          },
          {
            key: "D",
            text: "三段必须用同一种句式开头，否则结构不完整",
            note: "不是。句式统一是为了清楚，不是评分公式；三段可以各自组织。",
          },
        ],
        answer: "B",
      },
    ],
  },
];

// ---------------------------------------------------------------------------
// 查询
// ---------------------------------------------------------------------------

export function isShenlunGuideAvailable(guide: ShenlunGuideDefinition): boolean {
  return guide.steps.length > 0;
}

export function getShenlunGuide(guideId: string): ShenlunGuideDefinition | null {
  return SHENLUN_GUIDES.find((guide) => guide.guideId === guideId) ?? null;
}

export function getShenlunGuideForPage(
  pageId: string,
): ShenlunGuideDefinition | null {
  return SHENLUN_GUIDES.find((guide) => guide.methodPageId === pageId) ?? null;
}

export function parseShenlunQuestionKey(
  questionKey: string,
): { paperId: string; questionId: string } | null {
  const match = /^([a-z0-9-]+)\/(q[1-4])$/u.exec(questionKey);
  if (!match) return null;
  const paperId = match[1];
  const questionId = match[2];
  if (!paperId || !questionId) return null;
  return { paperId, questionId };
}

export function expectedShenlunPracticeHref(questionKey: string): string | null {
  const parsed = parseShenlunQuestionKey(questionKey);
  if (!parsed) return null;
  return `/shenlun/q/${parsed.paperId}/${parsed.questionId}`;
}

// ---------------------------------------------------------------------------
// 题库索引与校验（纯函数）
// ---------------------------------------------------------------------------

export interface ShenlunGuideBankIndexEntry {
  questionKey: string;
  paragraphIds: ReadonlySet<string>;
  pointIds: ReadonlySet<string>;
  criterionIds: ReadonlySet<string>;
}

export type ShenlunGuideBankIndex = ReadonlyMap<
  string,
  ShenlunGuideBankIndexEntry
>;

export interface ShenlunGuideBankSnapshot {
  paper: Pick<ShenlunBankPaper, "paperId" | "title" | "year" | "materials">;
  entry: ShenlunBankQuestion;
}

export function buildShenlunGuideBankIndex(
  snapshots: readonly ShenlunGuideBankSnapshot[],
): ShenlunGuideBankIndex {
  const index = new Map<string, ShenlunGuideBankIndexEntry>();
  for (const { paper, entry } of snapshots) {
    const paragraphIds = new Set<string>();
    const materials = [
      ...paper.materials,
      ...entry.materials.filter(
        (material) =>
          !paper.materials.some(
            (paperMaterial) => paperMaterial.materialId === material.materialId,
          ),
      ),
    ];
    for (const material of materials) {
      for (const paragraph of material.paragraphs) {
        paragraphIds.add(paragraph.paragraphId);
      }
    }
    const pointIds = new Set(
      entry.question.rubric.points.map((point) => point.pointId),
    );
    const criterionIds = new Set(
      entry.question.rubric.essayCriteria.map(
        (criterion) => criterion.criterionId,
      ),
    );
    index.set(entry.questionKey, {
      questionKey: entry.questionKey,
      paragraphIds,
      pointIds,
      criterionIds,
    });
  }
  return index;
}

function hasDuplicate(values: readonly string[]): boolean {
  return new Set(values).size !== values.length;
}

function checkStep(step: ShenlunGuideStep, label: string): string[] {
  const problems: string[] = [];
  if (step.stepId.trim().length === 0) problems.push(`${label} stepId 为空`);
  if (step.title.trim().length === 0) problems.push(`${label} 标题为空`);
  if (step.instruction.trim().length === 0) {
    problems.push(`${label} instruction 为空`);
  }
  if (step.methodExplanation.trim().length === 0) {
    problems.push(`${label} 缺少「为什么」解释`);
  }
  if (step.sample.trim().length === 0) problems.push(`${label} sample 为空`);
  if (step.hints.length !== 2 || step.hints.some((hint) => hint.trim().length === 0)) {
    problems.push(`${label} 必须是两级提示，且两级都不能为空`);
  }
  if (hasDuplicate(step.focusParagraphIds)) {
    problems.push(`${label} focusParagraphIds 重复`);
  }
  if (step.focusParagraphIds.length === 0 && !step.materialNote?.trim()) {
    problems.push(
      `${label} 没有材料段落，必须写 materialNote 说明本步为何不需要材料`,
    );
  }
  if (step.focusParagraphIds.length > 0 && step.materialNote?.trim()) {
    problems.push(`${label} 已有材料段落，不要再写 materialNote`);
  }
  if (hasDuplicate(step.relatedPointIds)) {
    problems.push(`${label} relatedPointIds 重复`);
  }
  if (hasDuplicate(step.relatedCriterionIds)) {
    problems.push(`${label} relatedCriterionIds 重复`);
  }

  if (step.kind === "single" || step.kind === "multiple") {
    if (step.options.length < 2) {
      problems.push(`${label} 至少需要 2 个选项`);
    }
    const keys = step.options.map((option) => option.key);
    if (hasDuplicate(keys)) problems.push(`${label} 选项 key 重复`);
    for (const option of step.options) {
      if (option.key.trim().length === 0) {
        problems.push(`${label} 存在空选项 key`);
      }
      if (option.text.trim().length === 0) {
        problems.push(`${label} 选项 ${option.key} 文本为空`);
      }
      if (option.note.trim().length === 0) {
        problems.push(`${label} 选项 ${option.key} 缺少选项级解析`);
      }
    }
    if (step.kind === "single") {
      if (!keys.includes(step.answer)) {
        problems.push(`${label} answer=${step.answer} 不在选项中`);
      }
    } else {
      if (step.answers.length === 0) {
        problems.push(`${label} answers 为空`);
      }
      if (hasDuplicate(step.answers)) {
        problems.push(`${label} answers 重复`);
      }
      for (const answer of step.answers) {
        if (!keys.includes(answer)) {
          problems.push(`${label} answers 含不存在的选项 ${answer}`);
        }
      }
    }
  }

  if (step.kind === "sort") {
    if (step.items.length < 2) {
      problems.push(`${label} 排序项至少 2 个`);
    }
    const ids = step.items.map((item) => item.id);
    if (hasDuplicate(ids)) problems.push(`${label} 排序项 id 重复`);
    for (const item of step.items) {
      if (item.text.trim().length === 0) {
        problems.push(`${label} 排序项 ${item.id} 文本为空`);
      }
    }
    if (step.correctOrder.length !== ids.length) {
      problems.push(`${label} correctOrder 长度与排序项不一致`);
    }
    if (hasDuplicate(step.correctOrder)) {
      problems.push(`${label} correctOrder 重复`);
    }
    for (const id of step.correctOrder) {
      if (!ids.includes(id)) {
        problems.push(`${label} correctOrder 含不存在的排序项 ${id}`);
      }
    }
  }

  if (step.kind === "draft" && step.selfCheck.length === 0) {
    problems.push(`${label} 开放步骤需要至少 1 条自对照项`);
  }

  return problems;
}

/**
 * 校验 7 条 guide 的契约。
 *
 * `bank` 可选：传入时额外校验 questionKey / paragraphId / pointId / criterionId
 * 都真实存在；不传时只做结构校验（用于纯结构单测）。
 */
export function validateShenlunGuides(
  guides: readonly ShenlunGuideDefinition[] = SHENLUN_GUIDES,
  bank?: ShenlunGuideBankIndex,
): string[] {
  const problems: string[] = [];
  const guideIds = new Set<string>();
  const methodPageIds = new Set<string>();
  const blockIds = new Set<string>();

  if (guides.length !== SHENLUN_GUIDE_TOTAL) {
    problems.push(
      `guide 注册 ${guides.length} 条，应为 ${SHENLUN_GUIDE_TOTAL} 条`,
    );
  }

  for (const guide of guides) {
    const label = `guide ${guide.guideId}`;
    if (guide.guideId.trim().length === 0) problems.push("存在空 guideId");
    if (guideIds.has(guide.guideId)) problems.push(`guideId 重复：${guide.guideId}`);
    guideIds.add(guide.guideId);

    if (guide.guideVersion.trim().length === 0) {
      problems.push(`${label} guideVersion 为空`);
    }
    if (methodPageIds.has(guide.methodPageId)) {
      problems.push(`methodPageId 重复：${guide.methodPageId}`);
    }
    methodPageIds.add(guide.methodPageId);
    if (blockIds.has(guide.blockId)) {
      problems.push(`blockId 重复：${guide.blockId}`);
    }
    blockIds.add(guide.blockId);
    if (guide.title.trim().length === 0) problems.push(`${label} 标题为空`);
    if (guide.intro.trim().length === 0) problems.push(`${label} intro 为空`);

    const parsed = parseShenlunQuestionKey(guide.questionKey);
    if (!parsed) {
      problems.push(`${label} questionKey 非法：${guide.questionKey}`);
    }
    const expectedHref = expectedShenlunPracticeHref(guide.questionKey);
    if (expectedHref === null || guide.practiceHref !== expectedHref) {
      problems.push(
        `${label} practiceHref=${guide.practiceHref}，应为 ${expectedHref ?? "(非法 questionKey)"}`,
      );
    }

    if (guide.steps.length === 0) {
      // 未开放：允许 0 步，但不允许残留半套字段
      continue;
    }
    if (
      guide.steps.length < SHENLUN_GUIDE_MIN_STEPS ||
      guide.steps.length > SHENLUN_GUIDE_MAX_STEPS
    ) {
      problems.push(
        `${label} 步骤 ${guide.steps.length} 个，应为 ${SHENLUN_GUIDE_MIN_STEPS}–${SHENLUN_GUIDE_MAX_STEPS} 个`,
      );
    }
    const stepIds = new Set<string>();
    for (const step of guide.steps) {
      if (stepIds.has(step.stepId)) {
        problems.push(`${label} stepId 重复：${step.stepId}`);
      }
      stepIds.add(step.stepId);
      problems.push(...checkStep(step, `${label}#${step.stepId}`));
    }

    if (bank) {
      const entry = bank.get(guide.questionKey);
      if (!entry) {
        problems.push(`${label} questionKey ${guide.questionKey} 不在题库`);
        continue;
      }
      for (const step of guide.steps) {
        for (const paragraphId of step.focusParagraphIds) {
          if (!entry.paragraphIds.has(paragraphId)) {
            problems.push(
              `${label}#${step.stepId} paragraphId ${paragraphId} 不在题库`,
            );
          }
        }
        for (const pointId of step.relatedPointIds) {
          if (!entry.pointIds.has(pointId)) {
            problems.push(`${label}#${step.stepId} pointId ${pointId} 不在题库`);
          }
        }
        for (const criterionId of step.relatedCriterionIds) {
          if (!entry.criterionIds.has(criterionId)) {
            problems.push(
              `${label}#${step.stepId} criterionId ${criterionId} 不在题库`,
            );
          }
        }
      }
    }
  }

  return problems;
}

/**
 * 页面块校验：每个 `shenlun-guided` 块必须指向已注册 guide，
 * guide 的 methodPageId / blockId 必须与所在页面一致。
 */
export function validateShenlunGuideBlocks(
  pages: readonly RawPage[],
  guides: readonly ShenlunGuideDefinition[] = SHENLUN_GUIDES,
): string[] {
  const problems: string[] = [];
  const byId = new Map(guides.map((guide) => [guide.guideId, guide]));

  for (const page of pages) {
    const blocks = page.blocks.filter((block) =>
      isBlockOfType(block, "shenlun-guided"),
    );
    if (blocks.length > 1) {
      problems.push(`${page.id} 有 ${blocks.length} 个 shenlun-guided 块，最多 1 个`);
    }
    for (const block of blocks) {
      const guide = byId.get(block.guideId);
      if (!guide) {
        problems.push(`${page.id}#${block.id} guideId ${block.guideId} 未注册`);
        continue;
      }
      if (guide.methodPageId !== page.id) {
        problems.push(
          `${page.id}#${block.id} 指向 ${guide.guideId}，但该 guide 属于 ${guide.methodPageId}`,
        );
      }
      if (guide.blockId !== block.id) {
        problems.push(
          `${page.id}#${block.id} 与 guide.blockId ${guide.blockId} 不一致`,
        );
      }
    }
  }

  return problems;
}

// ---------------------------------------------------------------------------
// 服务端投影（纯函数）
// ---------------------------------------------------------------------------

export interface ShenlunGuidedParagraphProjection {
  paragraphId: string;
  text: string;
}

export interface ShenlunGuidedMaterialProjection {
  materialId: string;
  ordinal: number;
  label: string;
  title: string | null;
  paragraphs: ShenlunGuidedParagraphProjection[];
}

export interface ShenlunGuidedEvidenceProjection {
  pointId: string;
  pointLabel: string;
  quotes: Array<{
    materialId: string;
    materialLabel: string;
    paragraphId: string;
    quote: string;
  }>;
}

export interface ShenlunGuidedReferenceProjection {
  referenceId: string;
  organization: string;
  answerText: string;
  sourceKind: string;
  independence: string;
  referenceGroup: string | null;
}

export type ShenlunGuidedStepProjection = ShenlunGuideStep & {
  evidence: ShenlunGuidedEvidenceProjection[];
};

export interface ShenlunGuidedProjection {
  guideId: string;
  guideVersion: string;
  methodPageId: string;
  blockId: string;
  questionKey: string;
  title: string;
  intro: string;
  practiceHref: string;
  paper: { paperId: string; title: string; year: number };
  question: {
    questionId: string;
    ordinal: number;
    questionType: string;
    title: string;
    prompt: string;
    requirements: string[];
    wordLimit: { min: number | null; max: number | null; label: string } | null;
    maxScore: number | null;
  };
  materials: ShenlunGuidedMaterialProjection[];
  references: ShenlunGuidedReferenceProjection[];
  steps: ShenlunGuidedStepProjection[];
  guideTotal: number;
  guideAvailable: number;
}

export interface ShenlunGuidedBuildResult {
  projection: ShenlunGuidedProjection | null;
  error: string | null;
}

/**
 * 把 guide + 题库快照投影成客户端可渲染的数据。
 *
 * 任何引用失效都返回中文错误，不静默丢字段、不生成 mock。
 */
export function buildShenlunGuidedProjection(
  guide: ShenlunGuideDefinition,
  paper: Pick<ShenlunBankPaper, "paperId" | "title" | "year" | "materials">,
  entry: ShenlunBankQuestion,
): ShenlunGuidedBuildResult {
  const label = `带做 ${guide.guideId}`;
  if (!isShenlunGuideAvailable(guide)) {
    return { projection: null, error: `${label} 还没有可操作的步骤。` };
  }
  const parsed = parseShenlunQuestionKey(guide.questionKey);
  if (!parsed) {
    return { projection: null, error: `${label} 的 questionKey 非法：${guide.questionKey}` };
  }
  if (
    paper.paperId !== parsed.paperId ||
    entry.paperId !== parsed.paperId ||
    entry.question.questionId !== parsed.questionId
  ) {
    return {
      projection: null,
      error: `${label} 引用的题目与题库不一致：${guide.questionKey}`,
    };
  }
  if (entry.questionKey !== guide.questionKey) {
    return {
      projection: null,
      error: `${label} 的 questionKey 与题库条目不一致：${entry.questionKey}`,
    };
  }

  const materialById = new Map(
    paper.materials.map((material) => [material.materialId, material]),
  );
  const paragraphIds = new Set<string>();
  for (const material of paper.materials) {
    for (const paragraph of material.paragraphs) {
      paragraphIds.add(paragraph.paragraphId);
    }
  }

  const pointById = new Map(
    entry.question.rubric.points.map((point) => [point.pointId, point]),
  );
  const criterionById = new Map(
    entry.question.rubric.essayCriteria.map((criterion) => [
      criterion.criterionId,
      criterion,
    ]),
  );

  for (const step of guide.steps) {
    for (const paragraphId of step.focusParagraphIds) {
      if (!paragraphIds.has(paragraphId)) {
        return {
          projection: null,
          error: `${label} 的步骤「${step.title}」引用了不存在的 paragraphId：${paragraphId}`,
        };
      }
    }
    for (const pointId of step.relatedPointIds) {
      if (!pointById.has(pointId)) {
        return {
          projection: null,
          error: `${label} 的步骤「${step.title}」引用了不存在的 pointId：${pointId}`,
        };
      }
    }
    for (const criterionId of step.relatedCriterionIds) {
      if (!criterionById.has(criterionId)) {
        return {
          projection: null,
          error: `${label} 的步骤「${step.title}」引用了不存在的 criterionId：${criterionId}`,
        };
      }
    }
  }

  const neededMaterialIds = new Set(entry.question.materialIds);
  for (const step of guide.steps) {
    for (const paragraphId of step.focusParagraphIds) {
      const material = paper.materials.find((candidate) =>
        candidate.paragraphs.some(
          (paragraph) => paragraph.paragraphId === paragraphId,
        ),
      );
      if (material) neededMaterialIds.add(material.materialId);
    }
  }
  for (const point of entry.question.rubric.points) {
    for (const evidence of point.materialEvidence) {
      if (materialById.has(evidence.materialId)) {
        neededMaterialIds.add(evidence.materialId);
      }
    }
  }

  const materials: ShenlunGuidedMaterialProjection[] = paper.materials
    .filter((material) => neededMaterialIds.has(material.materialId))
    .map((material) => ({
      materialId: material.materialId,
      ordinal: material.ordinal,
      label: material.label,
      title: material.title,
      paragraphs: material.paragraphs.map((paragraph) => ({
        paragraphId: paragraph.paragraphId,
        text: paragraph.text,
      })),
    }));

  const steps: ShenlunGuidedStepProjection[] = guide.steps.map((step) => ({
    ...step,
    evidence: step.relatedPointIds.flatMap((pointId) => {
      const point = pointById.get(pointId);
      if (!point) return [];
      return [
        {
          pointId: point.pointId,
          pointLabel: point.label,
          quotes: point.materialEvidence.map((evidence) => ({
            materialId: evidence.materialId,
            materialLabel:
              materialById.get(evidence.materialId)?.label ?? evidence.materialId,
            paragraphId: evidence.paragraphId,
            quote: evidence.quote,
          })),
        },
      ];
    }),
  }));

  return {
    projection: {
      guideId: guide.guideId,
      guideVersion: guide.guideVersion,
      methodPageId: guide.methodPageId,
      blockId: guide.blockId,
      questionKey: guide.questionKey,
      title: guide.title,
      intro: guide.intro,
      practiceHref: guide.practiceHref,
      paper: {
        paperId: paper.paperId,
        title: paper.title,
        year: paper.year,
      },
      question: {
        questionId: entry.question.questionId,
        ordinal: entry.question.ordinal,
        questionType: entry.question.questionType,
        title: entry.question.title,
        prompt: entry.question.prompt,
        requirements: [...entry.question.requirements],
        wordLimit: entry.question.wordLimit,
        maxScore: entry.question.maxScore,
      },
      materials,
      references: entry.question.references.map((reference) => ({
        referenceId: reference.referenceId,
        organization: reference.organization,
        answerText: reference.answerText,
        sourceKind: reference.sourceKind,
        independence: reference.independence,
        referenceGroup: reference.referenceGroup,
      })),
      steps,
      guideTotal: SHENLUN_GUIDES.length,
      guideAvailable: SHENLUN_GUIDES.filter(isShenlunGuideAvailable).length,
    },
    error: null,
  };
}
