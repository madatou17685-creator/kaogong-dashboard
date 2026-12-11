import type { ShenlunMicroDrillSkillKind } from "@kg/db";
import type { ShenlunMethodModel } from "@kg/tutorial/shenlun-method-model";
import { SHENLUN_PHRASE_CONVERSIONS } from "@kg/tutorial/shenlun-expressions";

export interface TrapHuntMicroItem {
  id: string;
  skillKind: "trap-hunt";
  questionKey: string;
  questionContext: string;
  quote: string;
  isPoint: boolean;
  label: string;
  explanation: string;
}

export interface CompressMicroItem {
  id: string;
  skillKind: "compress";
  theme: string;
  colloquial: string;
  formal: string;
  usage: string;
  distractors: string[];
}

export interface GroupingMicroItem {
  id: string;
  skillKind: "grouping";
  questionKey: string;
  questionType: string;
  sampleQuotes: string[];
  correctLabel: string;
  options: string[];
  rationale: string;
}

export interface GongwenFormatMicroItem {
  id: string;
  skillKind: "gongwen-format";
  questionKey: string;
  genreName: string;
  promptSnippet: string;
  requiredElements: Array<"title" | "salutation" | "signature" | "date">;
  forbidBullets: boolean;
  explanation: string;
}

export type ShenlunMicroDrillPool = {
  trapHunt: TrapHuntMicroItem[];
  compress: CompressMicroItem[];
  grouping: GroupingMicroItem[];
  gongwenFormat: GongwenFormatMicroItem[];
};

export const GONGWEN_FORMAT_ELEMENT_LABELS: Record<
  "title" | "salutation" | "signature" | "date",
  string
> = {
  title: "标题",
  salutation: "称谓",
  signature: "落款",
  date: "日期",
};

export const MICRO_SKILL_META: Record<
  ShenlunMicroDrillSkillKind,
  {
    title: string;
    subtitle: string;
    durationLabel: string;
    targetError: string;
  }
> = {
  "trap-hunt": {
    title: "陷阱排雷快刷",
    subtitle: "真题原句秒判「采分句 vs 流程/背景干扰」",
    durationLabel: "约 2 分钟 · 5 题",
    targetError: "治「要素混淆 / 抄流程丢格」",
  },
  compress: {
    title: "大白话压字转化",
    subtitle: "口语长句自写或辨析 15 字高分规范词",
    durationLabel: "约 3 分钟 · 5 题",
    targetError: "治「表达冗余 / 大白话超字」",
  },
  grouping: {
    title: "归并上位词定类",
    subtitle: "根据材料骨架选出不拆散、源自材料的概括词",
    durationLabel: "约 2 分钟 · 5 题",
    targetError: "治「归并失序 / 生造伪概念」",
  },
  "gongwen-format": {
    title: "公文与短评格式速判",
    subtitle: "江浙粤高频文种 15 秒卡准标题/称谓/落款红线",
    durationLabel: "约 2 分钟 · 5 题",
    targetError: "治「格式结构缺漏」",
  },
};

const BUILTIN_GONGWEN_CASES: readonly GongwenFormatMicroItem[] = [
  {
    id: "gw-case-1",
    skillKind: "gongwen-format",
    questionKey: "jiangsu-a-2025/q3",
    genreName: "简讯（活动报道）",
    promptSnippet:
      "为扬州市第三届大运河青年文创产业合作大会拟写一则新闻简讯，向社会公众发布。（不超过350字）",
    requiredElements: ["title"],
    forbidBullets: false,
    explanation:
      "新闻简讯只需保留「标题 + 正文（导语+亮点+意义）」，不需要称谓、落款与日期。",
  },
  {
    id: "gw-case-2",
    skillKind: "gongwen-format",
    questionKey: "zhejiang-a-2026/q1",
    genreName: "政务简报",
    promptSnippet:
      "以“‘缺电大省’不再缺电 电力结构面貌一新”为题，写一份简报，梳理浙江电力蝶变轨迹，介绍电力结构概况。（20分，不超过350字）",
    requiredElements: ["title"],
    forbidBullets: false,
    explanation:
      "题干已明确给出标题，简报只需写「标题 + 正文（概况/亮点）」，不加「各位领导：」称谓与右下角落款日期。",
  },
  {
    id: "gw-case-3",
    skillKind: "gongwen-format",
    questionKey: "zhejiang-a-2023/q1",
    genreName: "座谈会发言稿",
    promptSnippet:
      "假设你是与会干部，请在座谈会结束前对应届毕业生代表作总结发言。（20分，不超过350字）",
    requiredElements: ["title", "salutation"],
    forbidBullets: false,
    explanation:
      "现场发言稿必须写「标题 + 称谓（如各位同学：）」，结尾致谢，不写右下角落款和日期。",
  },
  {
    id: "gw-case-4",
    skillKind: "gongwen-format",
    questionKey: "jiangsu-a-2026/q3",
    genreName: "专题讲座总结发言",
    promptSnippet:
      "就标准化专题讲座作一篇总结发言，要求条理清晰，语言得体。（20分，不超过350字）",
    requiredElements: ["title", "salutation"],
    forbidBullets: false,
    explanation:
      "总结发言面向对象明确，需标题与现场称谓，不写发文落款与日期。",
  },
  {
    id: "gw-case-5",
    skillKind: "gongwen-format",
    questionKey: "zhejiang-a-2026/q2",
    genreName: "600字新闻短评",
    promptSnippet:
      "围绕“中国电力‘扬帆出海’”话题，为媒体写一则短评。（30分，不超过600字）",
    requiredElements: ["title"],
    forbidBullets: true,
    explanation:
      "新闻短评只需自拟克制标题（无称谓无落款），且严禁写成「1. 2. 3.」清单体，必须夹叙夹议。",
  },
  {
    id: "gw-case-6",
    skillKind: "gongwen-format",
    questionKey: "zhejiang-a-2024/q1",
    genreName: "200字微评论",
    promptSnippet:
      "就杭州亚运中的科技元素写一则微评论。（20分，不超过200字）",
    requiredElements: ["title"],
    forbidBullets: true,
    explanation:
      "微评论与短评同理，忌用「1.2.3.」罗列要点，建议标题（或极简首句）+ 一段夹叙夹议收束。",
  },
  {
    id: "gw-case-7",
    skillKind: "gongwen-format",
    questionKey: "jiangsu-a-2018/q3",
    genreName: "正式感谢信",
    promptSnippet:
      "请以“给定资料5”中李阿姨女儿的名义，给刘医生所在的W市第一人民医院写一封感谢信。（25分，400字左右）",
    requiredElements: ["title", "salutation", "signature", "date"],
    forbidBullets: false,
    explanation:
      "感谢信、倡议书、公开信、通知、报告属于典型四件套公文：标题 + 称谓 + 落款 + 日期缺一不可。",
  },
  {
    id: "gw-case-8",
    skillKind: "gongwen-format",
    questionKey: "jiangsu-a-2023/q3",
    genreName: "征集启事",
    promptSnippet:
      "假如你是Y市文明办的一名工作人员，请你为即将举办的“微视频大赛”拟写一则微视频作品征集启事。（20分，350字左右）",
    requiredElements: ["title", "signature", "date"],
    forbidBullets: false,
    explanation:
      "启事类通常不写特定个人称谓（面向社会公众可省略称谓），但标题、发文主办单位落款与日期必须齐全。",
  },
  {
    id: "gw-case-9",
    skillKind: "gongwen-format",
    questionKey: "jiangsu-a-2022/q3",
    genreName: "招新宣传单",
    promptSnippet:
      "W市总工会在新业态群体中发展新会员，请你为招新工作拟定一份宣传单。（20分，350字左右）",
    requiredElements: ["title", "salutation", "signature", "date"],
    forbidBullets: false,
    explanation:
      "面向明确受众群体（快递员/外卖员/网约车司机）的工会宣传单，须含吸睛标题、工友称谓、福利条款、APP 操作与落款日期。",
  },
  {
    id: "gw-case-10",
    skillKind: "gongwen-format",
    questionKey: "jiangsu-a-2020/q3",
    genreName: "展览内容提纲",
    promptSnippet:
      "围绕“‘小巷总理’在基层”展览板块，拟定该板块的展览内容提纲。（25分，350字左右）",
    requiredElements: ["title"],
    forbidBullets: false,
    explanation:
      "展览提纲/大纲属于展示策划类文本，只保留板块标题 + 前言/分单元/结语框架，不需要称谓和发文落款。",
  },
  {
    id: "gw-case-11",
    skillKind: "gongwen-format",
    questionKey: "jiangsu-a-2021/q3",
    genreName: "活动落实工作思路",
    promptSnippet:
      "围绕领导“保持特色、创新形式、扩大影响、做出品牌”要求，谈谈开展第三届青年干部论坛的思路。（25分，350字左右）",
    requiredElements: ["title"],
    forbidBullets: false,
    explanation:
      "工作思路类题建议加简洁标题和导语，按四大限定要求分条作答，不需要信件称谓与发文日期。",
  },
  {
    id: "gw-case-12",
    skillKind: "gongwen-format",
    questionKey: "jiangsu-a-2017/q1",
    genreName: "活动工作方案",
    promptSnippet:
      "借鉴H省评选“最美基层文化人”成功做法，拟定一份J省开展类似活动的工作方案。（25分，350字左右）",
    requiredElements: ["title", "signature", "date"],
    forbidBullets: false,
    explanation:
      "工作方案一般不写收文称谓，直接用方案标题 + 目的 + 分条机制，并在文末署发文单位与日期。",
  },
  {
    id: "gw-case-13",
    skillKind: "gongwen-format",
    questionKey: "guangdong-xianzhen-2024/q2",
    genreName: "调研汇报主要内容（广东县镇）",
    promptSnippet:
      "调研组拟向领导汇报调研发现的问题，并提出对策建议。假如你是调研组成员，请草拟汇报的主要内容。（30分，不超过300字）",
    requiredElements: [],
    forbidBullets: false,
    explanation:
      "题干明确限定草拟「汇报的主要内容」，属于局部公文，免写标题、称谓与落款日期，把全部 300 格留给「问题+对策」分条对应。",
  },
  {
    id: "gw-case-14",
    skillKind: "gongwen-format",
    questionKey: "guangdong-xianzhen-2025/q2",
    genreName: "调研报告两部分内容（广东县镇）",
    promptSnippet:
      "G市专题调研组准备提交关于“科技赋能农业产业建设情况”的调研报告，请拟写报告中“存在问题”和“对策建议”两部分的主要内容。（30分，不超过300字）",
    requiredElements: [],
    forbidBullets: false,
    explanation:
      "只要求拟写报告中的「存在问题」和「对策建议」两部分主要内容，严禁盲目套用完整报告标题与落款，直接分条一一对应作答。",
  },
  {
    id: "gw-case-15",
    skillKind: "gongwen-format",
    questionKey: "guangdong-shishi-2024/q2",
    genreName: "座谈会问题+对策建议（广东省市）",
    promptSnippet:
      "假如你是G市高质量发展座谈会组织人员，请根据与会代表发言，梳理问题并提出相应对策建议。（30分，不超过300字）",
    requiredElements: [],
    forbidBullets: false,
    explanation:
      "虽带“座谈会组织人员”角色限定，但任务是直接“梳理问题并提出对策建议”，不属于正式公文，不需要标题、称谓和落款，可分条对应书写。",
  },
  {
    id: "gw-case-16",
    skillKind: "gongwen-format",
    questionKey: "zhejiang-a-2025/q1",
    genreName: "晚报专题约稿",
    promptSnippet:
      "《J县晚报》拟编辑一期《以旧换新，我来献策》专版，社区干部小赵参与调研后被约稿，请你完成这篇约稿。（20分，不超过350字）",
    requiredElements: ["title"],
    forbidBullets: false,
    explanation:
      "报刊专题约稿属于媒体实用文，只需拟出简洁贴切的标题并分条/分层写实调研问题与对策建议，不需要公文称谓和落款日期。",
  },
  {
    id: "gw-case-17",
    skillKind: "gongwen-format",
    questionKey: "zhejiang-a-2025/q2",
    genreName: "服务型制造短评",
    promptSnippet:
      "根据资料4、5，聚焦“服务型制造的浙江实践”话题，写一则短评。（30分，不超过600字）",
    requiredElements: ["title"],
    forbidBullets: true,
    explanation:
      "浙江 30 分短评仅保留标题（无称谓、无落款），且严禁使用「1. 2. 3.」清单体，必须先亮观点再以浙江材料事实夹叙夹议。",
  },
  {
    id: "gw-case-18",
    skillKind: "gongwen-format",
    questionKey: "zhejiang-a-2024/q2",
    genreName: "公众号推介文章",
    promptSnippet:
      "宣传部门想在公众号推介数字乡村引领建设成果展，请你以“一起来见证Z省数字与乡村的精彩蝶变”为题，写一篇文章。（30分，不超过600字）",
    requiredElements: ["title"],
    forbidBullets: false,
    explanation:
      "给定题目的公众号推介文章只需按题干标题居中起首，用网感导语 + 分块亮点的结构展示成果，不需要公文称谓与正式落款。",
  },
  {
    id: "gw-case-19",
    skillKind: "gongwen-format",
    questionKey: "zhejiang-a-2023/q2",
    genreName: "报刊同步配发短评",
    promptSnippet:
      "“资料7”是《N市日报》拟刊发的一篇新闻报道，请你围绕这篇报道写一则短评，与该报道一同刊发。（30分，不超过600字）",
    requiredElements: ["title"],
    forbidBullets: true,
    explanation:
      "随新闻报道配发的报刊短评仅需标题，不需要称谓和落款，忌写成「一、二、三、」机械提纲，要体现评论锐度与材料立足点。",
  },
  {
    id: "gw-case-20",
    skillKind: "gongwen-format",
    questionKey: "jiangsu-a-2024/q3",
    genreName: "评委点评主要内容",
    promptSnippet:
      "假如你是J省文旅厅评比活动的一名评委，将对紫金图书馆党支部“最美阅读案例”进行点评，请草拟点评的主要内容。（20分，350字左右）",
    requiredElements: [],
    forbidBullets: false,
    explanation:
      "题干明确限定草拟点评的「主要内容」，无需强行套用完整发言稿称谓与落款，直接分条评析特色亮点与可推广启示即可。",
  },
  {
    id: "gw-case-21",
    skillKind: "gongwen-format",
    questionKey: "guangdong-shishi-2025/q2",
    genreName: "科研转化问题+对策（广东省市）",
    promptSnippet:
      "如果你是G市科技局工作人员，请根据材料5中与会者发言摘录，梳理G市科研成果转化中存在的问题，并提出对策建议。（30分，不超过300字）",
    requiredElements: [],
    forbidBullets: false,
    explanation:
      "广东“问题+对策”Q2 虽交代了G市科技局工作人员身份，但未要求写成文种公文，不要加称谓落款挤占 300 格，直接逐条对应问题与对策。",
  },
  {
    id: "gw-case-22",
    skillKind: "gongwen-format",
    questionKey: "guangdong-shishi-2026/q2",
    genreName: "零碳园区问题+对策（广东省市）",
    promptSnippet:
      "假如你是S市发展和改革局工作人员，请根据材料5，梳理S市零碳园区建设遇到的问题，并就进一步推进零碳园区建设提出对策建议。（30分，不超过300字）",
    requiredElements: [],
    forbidBullets: false,
    explanation:
      "广东问题+对策题以要点对齐为核心，不需要写公文标题、主送单位或日期落款，应把全部 300 字用于精准定性与落地对策。",
  },
  {
    id: "gw-case-23",
    skillKind: "gongwen-format",
    questionKey: "guangdong-xianzhen-2026/q2",
    genreName: "古树保护问题+对策（广东县镇）",
    promptSnippet:
      "假如你是S市调研组成员，请根据材料7，梳理S市古树名木保护遇到的问题，并就做好全市古树名木保护工作提出对策建议。（30分，不超过300字）",
    requiredElements: [],
    forbidBullets: false,
    explanation:
      "虽以调研组成员视角梳理问题并提出建议，但非正式公文，免标题称谓落款，用「小标题：问题…对策…」压缩至 300 字以内最稳。",
  },
];

/**
 * 基于真实方法模型与规范词库构建小题 3 分钟微练题池（纯函数、确定性、无虚构题）。
 */
export function buildShenlunMicroDrillPool(
  models: readonly ShenlunMethodModel[],
): ShenlunMicroDrillPool {
  // 1. 陷阱排雷：均衡抽取正向采分句与流程/背景/范围外干扰陷阱
  const trapHunt: TrapHuntMicroItem[] = [];
  for (const m of models) {
    const traps = m.candidates.filter(
      (c) =>
        c.trap === "process" ||
        c.trap === "background" ||
        c.trap === "out-of-scope",
    );
    const positives = m.candidates.filter(
      (c) => c.pointId !== null && c.trap === null,
    );
    const pairs = Math.min(traps.length, positives.length, 2);
    for (let i = 0; i < pairs; i += 1) {
      const pos = positives[i]!;
      const tr = traps[i]!;
      trapHunt.push({
        id: `th-${m.questionKey}-${pos.candidateId}`,
        skillKind: "trap-hunt",
        questionKey: m.questionKey,
        questionContext: `【${m.questionType}】作答对象：${m.audit.expected.object}`,
        quote: pos.quote,
        isPoint: true,
        label: "有效采分依据（保留并提炼）",
        explanation: pos.note,
      });
      trapHunt.push({
        id: `th-${m.questionKey}-${tr.candidateId}`,
        skillKind: "trap-hunt",
        questionKey: m.questionKey,
        questionContext: `【${m.questionType}】作答对象：${m.audit.expected.object}`,
        quote: tr.quote,
        isPoint: false,
        label:
          tr.trap === "process"
            ? "过程/做法细节陷阱（删减）"
            : tr.trap === "out-of-scope"
              ? "偏离作答对象/范围外干扰（删减）"
              : "背景铺垫干扰（删减）",
        explanation: tr.note,
      });
    }
  }

  // 2. 大白话压字转化（优先同主题或近义转化作为高区分度干扰项，过滤不相关公文套话）
  const phrasesByTheme = new Map<string, string[]>();
  for (const c of SHENLUN_PHRASE_CONVERSIONS) {
    const list = phrasesByTheme.get(c.theme) ?? [];
    list.push(c.formal);
    phrasesByTheme.set(c.theme, list);
  }
  const compressablePool = SHENLUN_PHRASE_CONVERSIONS.filter(
    (c) => c.theme !== "公文与短评衔接",
  ).map((c) => c.formal);
  const WATERY_FALLBACK_DISTRACTORS = [
    "不断加大力度高度重视相关工作落实",
    "持续推进各项工作深入开展取得实效",
    "进一步提升整体工作水平与群众满意度",
    "积极主动抓紧抓实各个环节具体任务",
  ];
  const compress: CompressMicroItem[] = SHENLUN_PHRASE_CONVERSIONS.map(
    (item, idx) => {
      const distractors: string[] = [];
      const sameTheme = (phrasesByTheme.get(item.theme) ?? []).filter(
        (f) => f !== item.formal,
      );
      for (let i = 0; i < sameTheme.length && distractors.length < 2; i += 1) {
        const pick = sameTheme[(idx + i) % sameTheme.length]!;
        if (!distractors.includes(pick)) distractors.push(pick);
      }
      // Inject 1 plausible watery/colloquial distractor so students distinguish crisp norm vs filler
      const watery =
        WATERY_FALLBACK_DISTRACTORS[idx % WATERY_FALLBACK_DISTRACTORS.length]!;
      if (watery !== item.formal && !distractors.includes(watery)) {
        distractors.push(watery);
      }
      for (
        let step = 1;
        step < compressablePool.length && distractors.length < 3;
        step += 1
      ) {
        const pick = compressablePool[(idx + step * 3) % compressablePool.length]!;
        if (pick !== item.formal && !distractors.includes(pick)) {
          distractors.push(pick);
        }
      }
      return {
        id: `cp-${item.id}`,
        skillKind: "compress",
        theme: item.theme,
        colloquial: item.colloquial,
        formal: item.formal,
        usage: item.usage,
        distractors: distractors.slice(0, 3),
      };
    },
  );

  // 3. 归并上位词定类（同主题/同题干内的低质上位词陷阱，而非跨题随机拉词）
  const grouping: GroupingMicroItem[] = [];
  const HOLLOW_CAP_TRAPS = [
    "相关工作稳步推进",
    "总体情况良好态势",
    "全面加强高度重视",
    "多项举措同步开展",
  ];
  const PROCESS_TRAPS = [
    "召开会议筹备推进",
    "具体流程与步骤明细",
    "调研摸底情况汇总",
    "资金投入与场地布置",
  ];
  const SLOGAN_TRAPS = [
    "实现全面跨越式跃升",
    "绘就高质量发展新画卷",
    "全面提升整体综合实力",
    "筑牢新时代发展总根基",
  ];
  for (const m of models) {
    const contentBuckets = m.buckets.filter(
      (b) =>
        !/格式|标题|开头|结尾/u.test(b.label) && b.candidateIds.length > 0,
    );
    const candMap = new Map(m.candidates.map((c) => [c.candidateId, c.quote]));
    for (const b of contentBuckets.slice(0, 2)) {
      const quotes = b.candidateIds
        .map((cid) => candMap.get(cid))
        .filter((q): q is string => Boolean(q))
        .slice(0, 2);
      if (quotes.length === 0) continue;

      const idxSeed = grouping.length;
      const candidateDistractors = [
        HOLLOW_CAP_TRAPS[idxSeed % HOLLOW_CAP_TRAPS.length]!,
        PROCESS_TRAPS[(idxSeed + 1) % PROCESS_TRAPS.length]!,
        SLOGAN_TRAPS[(idxSeed + 2) % SLOGAN_TRAPS.length]!,
      ];
      // Add one sibling bucket from the SAME question if available and distinct, replacing slogan trap
      const sibling = contentBuckets.find((other) => other.bucketId !== b.bucketId);
      if (sibling && sibling.label !== b.label && idxSeed % 2 === 0) {
        candidateDistractors[2] = `${sibling.label}（偏离本组原句）`;
      }
      const distractors = [...new Set(candidateDistractors)].filter(
        (d) => d !== b.label,
      );
      if (distractors.length < 3) continue;

      const options = [b.label, ...distractors.slice(0, 3)];
      // 确定性旋转位置避免全选 A
      const shift = grouping.length % options.length;
      const rotated = [
        ...options.slice(shift),
        ...options.slice(0, shift),
      ];
      grouping.push({
        id: `grp-${m.questionKey}-${b.bucketId}`,
        skillKind: "grouping",
        questionKey: m.questionKey,
        questionType: m.questionType,
        sampleQuotes: quotes,
        correctLabel: b.label,
        options: rotated,
        rationale: b.rationale,
      });
    }
  }

  return {
    trapHunt,
    compress,
    grouping,
    gongwenFormat: [...BUILTIN_GONGWEN_CASES],
  };
}

export function pickMicroDrillBatch<T extends { id: string }>(
  items: readonly T[],
  seed: number,
  size = 5,
): T[] {
  if (items.length <= size) return [...items];
  const copy = [...items];
  let state = (seed % 2147483647) || 1;
  for (let i = copy.length - 1; i > 0; i -= 1) {
    state = (state * 48271) % 2147483647;
    const j = state % (i + 1);
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy.slice(0, size);
}
