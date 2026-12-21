import type { ParagraphMeta } from "./shenlun-layout/types.ts";

export type GongwenFormatTierId =
  | "full-4"
  | "three-elem"
  | "half-2"
  | "title-only"
  | "content-only";

export interface GongwenGridRegionAnnotation {
  /** 对应段落索引（与文本按 \n 切分后的行序对应） */
  paragraphIndex: number;
  label: string;
  rule: string;
  tone: "mark" | "accent" | "positive" | "negative";
}

export interface GongwenGenreVariant {
  id: string;
  name: string;
  frequency: string;
  toneAndNuance: string;
  pitfall: string;
  sampleQuestionKey?: string;
  sampleTitle: string;
  sampleWordLimit: number;
  sampleText: string;
  sampleParagraphMetas: readonly Partial<ParagraphMeta>[];
  sampleAnnotations: readonly GongwenGridRegionAnnotation[];
}

export interface GongwenFormatTierSpecimen {
  id: GongwenFormatTierId;
  ordinal: string;
  tierLabel: string;
  shortLabel: string;
  triggerRule: string;
  elements: {
    title: boolean;
    salutation: boolean;
    signature: boolean;
    date: boolean;
  };
  gridRules: readonly string[];
  skeletonCapacity: number;
  skeletonText: string;
  skeletonParagraphMetas: readonly Partial<ParagraphMeta>[];
  skeletonAnnotations: readonly GongwenGridRegionAnnotation[];
  genres: readonly GongwenGenreVariant[];
}

/**
 * 申论公文与应用文 · 5 档 25 格标准视觉格式图鉴
 * 主打「记 5 套版式通吃所有文种」，每档均附红笔占格骨架与江浙粤真题满格示范，
 * 直接交由 `@kg/tutorial/shenlun-layout` 在 25 列考场方格纸上精确排布。
 */
export const GONGWEN_FORMAT_SPECIMENS: readonly GongwenFormatTierSpecimen[] = [
  {
    id: "full-4",
    ordinal: "一档",
    tierLabel: "一档 · 全格式（4 要素）",
    shortLabel: "全格式 · 4要素",
    triggerRule:
      "面向特定受文对象且要求格式规范的正式书信、倡议与发文（感谢信、公开信、倡议书、通知、报告、回复函、特定群体招新宣传单）。",
    elements: {
      title: true,
      salutation: true,
      signature: true,
      date: true,
    },
    gridRules: [
      "标题居中占满 1 行，严禁外加书名号《》；超 25 字自然居中折行。",
      "称谓顶格书写，末尾必带中文冒号「：」。",
      "正文每自然段首行空 2 格；书信类「此致」另起一行空 2 格、「敬礼！」再另起一行顶格。",
      "右下落款严格「先发文单位/署名，下一行再写日期」，均右对齐（距右边留 0–2 格即可）。",
    ],
    skeletonCapacity: 250,
    skeletonText: [
      "关于……的倡议书（或感谢信）",
      "尊敬的×××（特定受众称谓）：",
      "开篇1–2句交代背景、身份与事由，自然引出下文要点。",
      "一、核心要点一：前置提炼词 + 具体事迹或倡议举措。",
      "二、核心要点二：前置提炼词 + 具体事迹或倡议举措。",
      "结尾简洁致谢或发出诚挚号召（书信类可另起写此致敬礼）。",
      "发文单位或署名",
      "XXXX年XX月XX日",
    ].join("\n"),
    skeletonParagraphMetas: [
      { kind: "title", align: "center", indentCells: 0 },
      { kind: "normal", align: "left", indentCells: 0 },
      { kind: "normal", align: "left", indentCells: 2 },
      { kind: "normal", align: "left", indentCells: 2 },
      { kind: "normal", align: "left", indentCells: 2 },
      { kind: "normal", align: "left", indentCells: 2 },
      { kind: "normal", align: "right", indentCells: 0 },
      { kind: "normal", align: "right", indentCells: 0 },
    ],
    skeletonAnnotations: [
      {
        paragraphIndex: 0,
        label: "① 居中标题",
        rule: "居中书写，不加《》和句末标点",
        tone: "mark",
      },
      {
        paragraphIndex: 1,
        label: "② 顶格称谓",
        rule: "第 1 格顶格起笔，末尾加冒号",
        tone: "accent",
      },
      {
        paragraphIndex: 2,
        label: "③ 正文分层",
        rule: "段首空 2 格，对策/事迹分条清晰",
        tone: "positive",
      },
      {
        paragraphIndex: 6,
        label: "④ 右下落款",
        rule: "先单位/署名、下一行写日期，严禁颠倒",
        tone: "negative",
      },
    ],
    genres: [
      {
        id: "thanks-letter",
        name: "感谢信 / 公开信",
        frequency: "2018 江苏 A Q3",
        toneAndNuance:
          "必须从材料第三方采访口吻切换为第一人称视角；敬语可用“此致（空2格）/敬礼！（顶格）”或诚挚致谢句收尾。",
        pitfall: "切忌照抄“据记者采访得知……”，暴露未切换身份视角。",
        sampleQuestionKey: "jiangsu-a-2018/q3",
        sampleTitle: "2018 江苏 A Q3 · 致 W 市第一人民医院的感谢信",
        sampleWordLimit: 400,
        sampleText: [
          "致W市第一人民医院的感谢信",
          "W市第一人民医院：",
          "我是贵院患者李XX的女儿小张。母亲曾深受“干燥综合征”困扰，如今顺利痊愈，全家由衷感谢贵院皮肤科刘医生的悉心守护。",
          "刘医生谦和耐心、医术精湛。650天治疗中，他通过5000余条微信问询指导，深夜突发胸痛时精准辨症缓解病痛；他更建起300余人病友群无私答疑，屡次婉拒谢礼，尽显医者仁心。",
          "谨代表全家向刘医生及贵院致以最诚挚的谢意！",
          "此致",
          "敬礼！",
          "患者家属 小张",
          "XXXX年XX月XX日",
        ].join("\n"),
        sampleParagraphMetas: [
          { kind: "title", align: "center", indentCells: 0 },
          { kind: "normal", align: "left", indentCells: 0 },
          { kind: "normal", align: "left", indentCells: 2 },
          { kind: "normal", align: "left", indentCells: 2 },
          { kind: "normal", align: "left", indentCells: 2 },
          { kind: "normal", align: "left", indentCells: 2 },
          { kind: "normal", align: "left", indentCells: 0 },
          { kind: "normal", align: "right", indentCells: 0 },
          { kind: "normal", align: "right", indentCells: 0 },
        ],
        sampleAnnotations: [
          {
            paragraphIndex: 0,
            label: "居中标题",
            rule: "点明受文对象与文种，无《》",
            tone: "mark",
          },
          {
            paragraphIndex: 1,
            label: "顶格称谓",
            rule: "收信单位顶格 + 冒号",
            tone: "accent",
          },
          {
            paragraphIndex: 5,
            label: "敬语占格",
            rule: "“此致”空 2 格，“敬礼！”换行顶格",
            tone: "positive",
          },
          {
            paragraphIndex: 7,
            label: "先署名后日期",
            rule: "落款两行右对齐",
            tone: "negative",
          },
        ],
      },
      {
        id: "recruit-flyer",
        name: "特定受众宣传单 / 倡议书",
        frequency: "2022 江苏 A Q3",
        toneAndNuance:
          "面向具体群体（如“从事新职业的工友们：”）写全格式更有对象感；正标题可用生动号召句，结尾给明确行动呼吁（倡议书一般不写此致敬礼）。",
        pitfall: "招新宣传类删掉材料里的内部抱怨与管理痛点，只留核心利好与参与方式。",
        sampleQuestionKey: "jiangsu-a-2022/q3",
        sampleTitle: "2022 江苏 A Q3 · 新业态群体招新宣传单",
        sampleWordLimit: 400,
        sampleText: [
          "工会纳新送温暖 你的需要我来管",
          "从事新职业的工友们：",
          "大家好！为解决维权难、休息难等烦心事，市总工会围绕新业态打造多元化普惠服务体系，诚邀加入：",
          "一、暖心活动常伴：发放御寒物资，提供免费体检与健康科普。",
          "二、服务驿站覆盖：建成55家站点，解决休息充电与进小区难题。",
          "三、关爱平台护航：开展安全培训，提供24小时心理与法律咨询。",
          "下载注册“暖心工惠APP”即可在线入会，快来加入工会大家庭吧！",
          "W市总工会",
          "XXXX年XX月XX日",
        ].join("\n"),
        sampleParagraphMetas: [
          { kind: "title", align: "center", indentCells: 0 },
          { kind: "normal", align: "left", indentCells: 0 },
          { kind: "normal", align: "left", indentCells: 2 },
          { kind: "normal", align: "left", indentCells: 2 },
          { kind: "normal", align: "left", indentCells: 2 },
          { kind: "normal", align: "left", indentCells: 2 },
          { kind: "normal", align: "left", indentCells: 2 },
          { kind: "normal", align: "right", indentCells: 0 },
          { kind: "normal", align: "right", indentCells: 0 },
        ],
        sampleAnnotations: [
          {
            paragraphIndex: 0,
            label: "吸睛居中标题",
            rule: "宣传类可用对偶短句替代“关于…的…”",
            tone: "mark",
          },
          {
            paragraphIndex: 1,
            label: "亲切顶格称谓",
            rule: "精准呼应受众群体",
            tone: "accent",
          },
          {
            paragraphIndex: 6,
            label: "行动指引+号召",
            rule: "给出报名方式，不写此致敬礼",
            tone: "positive",
          },
          {
            paragraphIndex: 7,
            label: "主办单位+日期",
            rule: "右对齐先单位、下行日期",
            tone: "negative",
          },
        ],
      },
      {
        id: "notice-reply",
        name: "通知 / 报告 / 回复函",
        frequency: "国省通用高频",
        toneAndNuance:
          "正式下行/上行/平行公务文书：标题首选「关于+事由+的+文种」；回复函开头先致谢回应，结尾写明办结时限与联系方式。",
        pitfall: "报告/请示严禁混用；回复群众信函忌官僚推诿腔。",
        sampleTitle: "正式公务发文 · 标准四要素骨架示范",
        sampleWordLimit: 350,
        sampleText: [
          "关于开展社区适老化改造专项排查的通知",
          "各街道办事处、社区居委会：",
          "为切实提升老年群体居家安全与便利水平，经研究，决定开展全区适老化改造专项排查。现将有关事项通知如下：",
          "一、排查重点：聚焦独居高龄老人家庭卫生间防滑、无障碍扶手及照明改造需求。",
          "二、进度安排：本月20日前完成入户建档，月底前报送分类改造清单。",
          "请各单位高度重视、抓紧落实，确保改造精准惠民。",
          "XX区民政局",
          "XXXX年XX月XX日",
        ].join("\n"),
        sampleParagraphMetas: [
          { kind: "title", align: "center", indentCells: 0 },
          { kind: "normal", align: "left", indentCells: 0 },
          { kind: "normal", align: "left", indentCells: 2 },
          { kind: "normal", align: "left", indentCells: 2 },
          { kind: "normal", align: "left", indentCells: 2 },
          { kind: "normal", align: "left", indentCells: 2 },
          { kind: "normal", align: "right", indentCells: 0 },
          { kind: "normal", align: "right", indentCells: 0 },
        ],
        sampleAnnotations: [
          {
            paragraphIndex: 0,
            label: "规范公文标题",
            rule: "关于 + 事由 + 的 + 文种",
            tone: "mark",
          },
          {
            paragraphIndex: 1,
            label: "主送机关顶格",
            rule: "对象明确且顶格带冒号",
            tone: "accent",
          },
          {
            paragraphIndex: 2,
            label: "过渡承启句",
            rule: "“现将有关事项通知如下：”自然切入",
            tone: "positive",
          },
          {
            paragraphIndex: 6,
            label: "发文机关+日期",
            rule: "右下两行规范落款",
            tone: "negative",
          },
        ],
      },
    ],
  },
  {
    id: "three-elem",
    ordinal: "二档",
    tierLabel: "二档 · 三要素（免称谓）",
    shortLabel: "三要素 · 免称谓",
    triggerRule:
      "面向不特定社会公众或内部执行的工作文件：征集启事、公告通告、工作方案、活动计划（若主办单位已在正文首条列明且字数紧，可进一步省落款）。",
    elements: {
      title: true,
      salutation: false,
      signature: true,
      date: true,
    },
    gridRules: [
      "标题居中写清主体、主题与文种（如《××微视频作品征集启事》或《关于××的工作方案》）。",
      "省去顶格称谓！面向社会大众不写“各位市民：”，标题下行直接空 2 格开篇正文。",
      "正文按实用要素分条列明（时间、对象、条件/要求、投稿方式或实施步骤）。",
      "常规末尾右下写主办单位 + 日期（如题干字数极紧且首条已单列“一、主办单位”，可省落款把格子让给干货）。",
    ],
    skeletonCapacity: 250,
    skeletonText: [
      "关于开展×××活动的征集启事（或工作方案）",
      "为……（一句话交代背景与目的），现面向社会公开征集（或制定方案如下）：",
      "一、时间与对象：即日起至×月×日，面向全体市民。",
      "二、核心要求（或主要举措）：1.……；2.……。",
      "三、参与方式（或保障机制）：发送至指定邮箱或按流程报送。",
      "XX市主办单位",
      "XXXX年XX月XX日",
    ].join("\n"),
    skeletonParagraphMetas: [
      { kind: "title", align: "center", indentCells: 0 },
      { kind: "normal", align: "left", indentCells: 2 },
      { kind: "normal", align: "left", indentCells: 2 },
      { kind: "normal", align: "left", indentCells: 2 },
      { kind: "normal", align: "left", indentCells: 2 },
      { kind: "normal", align: "right", indentCells: 0 },
      { kind: "normal", align: "right", indentCells: 0 },
    ],
    skeletonAnnotations: [
      {
        paragraphIndex: 0,
        label: "① 居中标题",
        rule: "点明活动名 + 启事/方案",
        tone: "mark",
      },
      {
        paragraphIndex: 1,
        label: "② 免称谓直入正文",
        rule: "不写“各位市民：”，首行直接空 2 格开篇",
        tone: "positive",
      },
      {
        paragraphIndex: 5,
        label: "③ 视格数落款",
        rule: "常规右下单位+日期；正文已列主办单位时可省",
        tone: "accent",
      },
    ],
    genres: [
      {
        id: "solicitation-notice",
        name: "征集启事 / 公告",
        frequency: "2023 江苏 A Q3",
        toneAndNuance:
          "最看重「要素零遗漏」：背景目的、主办方、时间、对象、作品要求、参考范例、投稿方式逐条清清楚楚。",
        pitfall: "切忌给面向全社会的启事乱加“尊敬的各位领导：”顶格称谓。",
        sampleQuestionKey: "jiangsu-a-2023/q3",
        sampleTitle: "2023 江苏 A Q3 · “清风廉韵”微视频征集启事",
        sampleWordLimit: 350,
        sampleText: [
          "Y市“清风廉韵”微视频大赛作品征集启事",
          "为弘扬“廉文化”、用现代方式讲好古今廉政故事，我市特举办本次微视频大赛。现将征集事项公告如下：",
          "一、主办单位：Y市文明办、市妇联、市教育局。",
          "二、时间与对象：即日起至X月X日，面向全体市民。",
          "三、作品要求：可用手机/DV等终端拍摄，时长30秒至10分钟；内容发人深省、富教育意义，纪录片与动漫不限（可参考《棋局人生 勿忘初心》）。",
          "四、投稿方式：发送至邮箱xxxxx@xxxxx.com。",
          "Y市大赛组委会",
          "XXXX年XX月XX日",
        ].join("\n"),
        sampleParagraphMetas: [
          { kind: "title", align: "center", indentCells: 0 },
          { kind: "normal", align: "left", indentCells: 2 },
          { kind: "normal", align: "left", indentCells: 2 },
          { kind: "normal", align: "left", indentCells: 2 },
          { kind: "normal", align: "left", indentCells: 2 },
          { kind: "normal", align: "left", indentCells: 2 },
          { kind: "normal", align: "right", indentCells: 0 },
          { kind: "normal", align: "right", indentCells: 0 },
        ],
        sampleAnnotations: [
          {
            paragraphIndex: 0,
            label: "居中标题",
            rule: "完整含主题与“征集启事”",
            tone: "mark",
          },
          {
            paragraphIndex: 1,
            label: "无称谓直开篇",
            rule: "面向全社会，绝不写个人称谓",
            tone: "positive",
          },
          {
            paragraphIndex: 6,
            label: "右对齐落款",
            rule: "单位 + 日期（格紧可略）",
            tone: "accent",
          },
        ],
      },
      {
        id: "work-plan",
        name: "工作方案 / 评选方案",
        frequency: "2017 江苏 A Q1",
        toneAndNuance:
          "围绕「组织架构 → 范围条件 → 实施步骤/评选模式 → 保障表彰」展开，强调可操作性与时间/流程清晰。",
        pitfall: "把工作方案写成空泛表态发言，漏掉具体报名渠道、评选环节和名额规则。",
        sampleQuestionKey: "jiangsu-a-2017/q1",
        sampleTitle: "2017 江苏 A Q1 · “最美基层文化人”评选工作方案",
        sampleWordLimit: 350,
        sampleText: [
          "关于评选“最美基层文化人”的工作方案",
          "为鼓励基层文化工作者、弘扬基层文化，特制定本评选方案：",
          "一、组织者：省文化厅、网信办、报业集团主办，各市州文广新局承办。",
          "二、范围与条件：面向长期扎根基层、贡献突出且有影响力的文化、艺术、传承与文创工作者。",
          "三、评选模式：1.广泛宣传，融合线上线下自荐、推荐与群众举荐；2.经专家评审、网络投票、集体决定与社会公示产生入选者；3.分设候选人、获奖者与提名奖，举办颁奖典礼宣传先进事迹。",
          "XX省文化厅",
          "XXXX年XX月XX日",
        ].join("\n"),
        sampleParagraphMetas: [
          { kind: "title", align: "center", indentCells: 0 },
          { kind: "normal", align: "left", indentCells: 2 },
          { kind: "normal", align: "left", indentCells: 2 },
          { kind: "normal", align: "left", indentCells: 2 },
          { kind: "normal", align: "left", indentCells: 2 },
          { kind: "normal", align: "right", indentCells: 0 },
          { kind: "normal", align: "right", indentCells: 0 },
        ],
        sampleAnnotations: [
          {
            paragraphIndex: 0,
            label: "规范方案标题",
            rule: "关于……的工作方案",
            tone: "mark",
          },
          {
            paragraphIndex: 1,
            label: "免称谓开篇",
            rule: "内部执行方案不写称谓",
            tone: "positive",
          },
          {
            paragraphIndex: 4,
            label: "流程条块清晰",
            rule: "按前中后顺序排清执行细则",
            tone: "accent",
          },
        ],
      },
    ],
  },
  {
    id: "half-2",
    ordinal: "三档",
    tierLabel: "三档 · 半格式（免落款）",
    shortLabel: "半格式 · 免落款",
    triggerRule:
      "现场口头宣讲场景：发言稿、讲话稿、致辞、推介词、座谈会总结发言（即席口头总结可进一步省略大标题，直入问候称谓）。",
    elements: {
      title: true,
      salutation: true,
      signature: false,
      date: false,
    },
    gridRules: [
      "正式发言稿/讲话稿写居中标题 + 顶格称谓（如「各位嘉宾、朋友们：」）；题干若问“座谈会结束前你会说些什么”可省标题直接称谓开讲。",
      "开头 1–2 句自然问候、亮明身份并引出主旨，保持口语与书面语平衡。",
      "主体围绕核心经验/建议分 2–4 层展开，逻辑衔接流畅。",
      "严禁在结尾写右下角发文单位与成文日期！以一句号召展望 +「谢谢大家！」利落收尾。",
    ],
    skeletonCapacity: 250,
    skeletonText: [
      "在×××经验交流会上的发言",
      "各位领导、各位同仁：",
      "大家好！非常荣幸受邀分享我市在……方面的探索体会。",
      "第一，前置提炼词。围绕材料具体做法与成效凝练展开。",
      "第二，前置提炼词。围绕材料核心经验与下一步举措展开。",
      "展望未来，让我们携手共进、久久为功，再创佳绩。谢谢大家！",
    ].join("\n"),
    skeletonParagraphMetas: [
      { kind: "title", align: "center", indentCells: 0 },
      { kind: "normal", align: "left", indentCells: 0 },
      { kind: "normal", align: "left", indentCells: 2 },
      { kind: "normal", align: "left", indentCells: 2 },
      { kind: "normal", align: "left", indentCells: 2 },
      { kind: "normal", align: "left", indentCells: 2 },
    ],
    skeletonAnnotations: [
      {
        paragraphIndex: 0,
        label: "① 居中标题（即席可省）",
        rule: "正式发言写标题；即席口语问答可直入称谓",
        tone: "mark",
      },
      {
        paragraphIndex: 1,
        label: "② 顶格现场称谓",
        rule: "契合听众身份，顶格加冒号",
        tone: "accent",
      },
      {
        paragraphIndex: 5,
        label: "③ 口语致谢收尾 · 无落款",
        rule: "严禁写右下单位与日期，直接“谢谢大家！”封口",
        tone: "negative",
      },
    ],
    genres: [
      {
        id: "symposium-speech",
        name: "座谈会发言 / 讲座总结",
        frequency: "2023 浙江 A Q1 · 2026 江苏 A Q3",
        toneAndNuance:
          "面向青年学生、参会代表等具体现场听众，口吻亲切恳切、有共鸣感，用“首先/其次/最后”或过渡句自然切层。",
        pitfall: "现场说话末尾硬塞“XX人社局 2023年X月X日”落款，既违背口头场景又白白浪费 2 行格子。",
        sampleQuestionKey: "zhejiang-a-2023/q1",
        sampleTitle: "2023 浙江 A Q1 · 座谈会结束前对应届毕业生的发言",
        sampleWordLimit: 350,
        sampleText: [
          "同学们：",
          "感谢大家的真诚分享！听完各位的发言我深受触动。关于择业就业，临别前我想送给大家三点建议：",
          "一要树牢“风向标”，主动到基层一线施展抱负。广阔乡村大有可为，扎根基层既能发挥专业所长，更能助力乡村振兴。",
          "二要涵养好心态，冷静定位、坚决拒绝“躺平”。面对竞争压力要理性审视自身优势，以实干把焦虑化为底气。",
          "三要立足长远需求，把个人理想融入国家与社会需要，在持续学习中锻造核心竞争力。",
          "愿各位毕业生脚踏实地、逐梦前行，祝大家前程似锦！谢谢大家！",
        ].join("\n"),
        sampleParagraphMetas: [
          { kind: "normal", align: "left", indentCells: 0 },
          { kind: "normal", align: "left", indentCells: 2 },
          { kind: "normal", align: "left", indentCells: 2 },
          { kind: "normal", align: "left", indentCells: 2 },
          { kind: "normal", align: "left", indentCells: 2 },
          { kind: "normal", align: "left", indentCells: 2 },
        ],
        sampleAnnotations: [
          {
            paragraphIndex: 0,
            label: "顶格称谓直开讲",
            rule: "题干问“你会说些什么”，省大标题更自然",
            tone: "accent",
          },
          {
            paragraphIndex: 1,
            label: "现场互动开场",
            rule: "先回应分享再亮建议，体现“语言得体”",
            tone: "positive",
          },
          {
            paragraphIndex: 5,
            label: "祝福致谢 · 免落款",
            rule: "结尾无落款无日期",
            tone: "negative",
          },
        ],
      },
    ],
  },
  {
    id: "title-only",
    ordinal: "四档",
    tierLabel: "四档 · 仅居中标题（1 要素）",
    shortLabel: "仅标题 · 1要素",
    triggerRule:
      "江浙省考最高频版式！简讯、简报、展览/发言提纲、公众号推文、约稿文章、600 字新闻短评、200 字微评论——全部省去称谓与落款，把 95% 格子全留给要点密度。",
    elements: {
      title: true,
      salutation: false,
      signature: false,
      date: false,
    },
    gridRules: [
      "首行仅写一行居中标题（题目给了标题就直接照抄；未给则自拟观点鲜明的克制短题，绝不加《》）。",
      "严禁写称谓（不写“各位读者：”），严禁写落款与日期。",
      "简讯/简报/提纲按核心板块清晰分段；600 字新闻短评彻底去掉“1.2.3.”编号，用 4 个自然段夹叙夹议。",
      "200 字微评论格数极紧：一行极简短题（或直接破题）+ 1 个自然段一气呵成。",
    ],
    skeletonCapacity: 250,
    skeletonText: [
      "点明对象与核心判断的克制居中标题",
      "第一段（导语/破题）：1–2句交代核心事件或亮明鲜明观点。",
      "第二段（主体展开）：按材料事实与逻辑分层展开（短评去编号、提纲可小标题）。",
      "第三段（主体延伸）：紧扣材料硬核数据与实践，补足深层机理或亮点。",
      "第四段（务实收束）：1–2句点透时代价值或下步展望，干脆封口。",
    ].join("\n"),
    skeletonParagraphMetas: [
      { kind: "title", align: "center", indentCells: 0 },
      { kind: "normal", align: "left", indentCells: 2 },
      { kind: "normal", align: "left", indentCells: 2 },
      { kind: "normal", align: "left", indentCells: 2 },
      { kind: "normal", align: "left", indentCells: 2 },
    ],
    skeletonAnnotations: [
      {
        paragraphIndex: 0,
        label: "① 仅留居中标题",
        rule: "免称谓、免落款、免日期，省出 40+ 格",
        tone: "mark",
      },
      {
        paragraphIndex: 1,
        label: "② 破题 / 导语",
        rule: "首行空 2 格直入主旨",
        tone: "accent",
      },
      {
        paragraphIndex: 2,
        label: "③ 高密主体段",
        rule: "短评去编号叙议结合；简讯/提纲重事实层次",
        tone: "positive",
      },
    ],
    genres: [
      {
        id: "short-review-600",
        name: "600 字新闻短评（浙江高频）",
        frequency: "2023/2025/2026 浙江 A Q2",
        toneAndNuance:
          "彻底砍掉“一、二、三、1.2.3.”归纳概括清单体！采用「克制锐利标题 + 破题亮观点 + 2–3 段夹叙夹议（段首小论点+压缩硬事实+本质评析）+ 务实展望」。",
        pitfall: "写成“一、做法：1…2… 二、成效：1…2…”清单体，直接扣 6–10 分文体分！",
        sampleQuestionKey: "zhejiang-a-2026/q2",
        sampleTitle: "2026 浙江 A Q2 · 中国电力“扬帆出海”600 字短评（结构节选）",
        sampleWordLimit: 600,
        sampleText: [
          "电力“扬帆出海” 点亮共赢之路",
          "中国电力凭借全产业链竞争优势加速“扬帆出海”，不仅彰显硬核实力，更以务实合作践行共建“一带一路”倡议。",
          "中国电力出海，为伙伴点亮民生福祉。巴西美丽山特高压惠及2200万人，秘鲁“万家灯火”既照亮社区又带动经营、改善治安，把清洁电能化作触手可及的获得感。",
          "中国电力出海，为世界注入绿色与发展动能。苏里南微电网赋能旅游，柬埔寨电网打破电力瓶颈，卡塔尔光伏助力“碳平衡”世界杯，为全球低碳转型贡献中国方案。",
          "更难得的是，中国坚持“授人以渔”。莱索托光伏项目培养本土技能人才、共享管理经验，让合作成果真正扎根当地。行稳致远，中国电力必将以更强担当照亮人类命运共同体新征程。",
        ].join("\n"),
        sampleParagraphMetas: [
          { kind: "title", align: "center", indentCells: 0 },
          { kind: "normal", align: "left", indentCells: 2 },
          { kind: "normal", align: "left", indentCells: 2 },
          { kind: "normal", align: "left", indentCells: 2 },
          { kind: "normal", align: "left", indentCells: 2 },
        ],
        sampleAnnotations: [
          {
            paragraphIndex: 0,
            label: "锐利短评标题",
            rule: "居中 1 行，亮明对象+判断",
            tone: "mark",
          },
          {
            paragraphIndex: 1,
            label: "破题亮观点",
            rule: "免称谓，80 字定调",
            tone: "accent",
          },
          {
            paragraphIndex: 2,
            label: "去编号叙议结合",
            rule: "段首小论点 + 硬事实 + 意义评析，无 1.2.3.",
            tone: "positive",
          },
        ],
      },
      {
        id: "micro-review-200",
        name: "200 字微评论（浙江高频）",
        frequency: "2024 浙江 A Q1",
        toneAndNuance:
          "字数红线极紧！写极简居中短题 + 1 个紧凑自然段（1 句总评 + 分号串联 2–3 层硬核事实 + 1 句展望点睛），严控 180–198 字。",
        pitfall: "分成 4–5 段空行写，物理占格瞬间突破 200 格红线。",
        sampleQuestionKey: "zhejiang-a-2024/q1",
        sampleTitle: "2024 浙江 A Q1 · 杭州亚运 200 字微评论",
        sampleWordLimit: 200,
        sampleText: [
          "智绘亚运盛会 彰显数字动能",
          "Z省将前沿科技深度融入亚运与城市肌理，迸发无限活力。开幕式上数实互动点燃主火炬，拓展科技想象；赛场内数字指挥、低轨卫星与无人设备高效护航；赛场外数字生活街与智慧基建升级惠及全民。科技赋能不仅惊艳世界，更为城市现代化注入持久动能！",
        ].join("\n"),
        sampleParagraphMetas: [
          { kind: "title", align: "center", indentCells: 0 },
          { kind: "normal", align: "left", indentCells: 2 },
        ],
        sampleAnnotations: [
          {
            paragraphIndex: 0,
            label: "极简居中短题",
            rule: "只占 1 行，绝不铺张",
            tone: "mark",
          },
          {
            paragraphIndex: 1,
            label: "单段一气呵成",
            rule: "总评 + 3 层硬事实 + 点睛，省格不超 200 格",
            tone: "positive",
          },
        ],
      },
      {
        id: "news-brief-outline",
        name: "简讯 / 简报 / 展览提纲 / 公众号",
        frequency: "2025 江苏 Q3 · 2026 浙江 Q1 · 2020 江苏 Q3",
        toneAndNuance:
          "均属「仅居中标题」阵营：简讯重导语+亮点+意义；展览提纲用「一、二、三」板块小标题分层；公众号重亲切导语与干货亮点。",
        pitfall: "写简讯或公众号推文时套红头文件格式写“特此报告”和落款日期。",
        sampleQuestionKey: "jiangsu-a-2025/q3",
        sampleTitle: "2025 江苏 A Q3 · 大运河青年文创大会简讯（精简示范）",
        sampleWordLimit: 350,
        sampleText: [
          "第三届大运河青年文创产业合作大会在扬州举行",
          "近日，第三届大运河青年文创产业合作大会在扬州举办，汇集政产学研青年力量，为运河文化焕新注入动能。",
          "大会亮点纷呈：一是搭建交流平台，发布青年文创扶持计划，激发原创活力；二是推进产学研融合，为大运河青年文创展厅授牌，落地高校联合研究生工作坊，聚焦多场景探索设计转化路径。",
          "此次大会深化了青年文创人才协同合作，推动大运河文化在新时代绽放新光彩。",
        ].join("\n"),
        sampleParagraphMetas: [
          { kind: "title", align: "center", indentCells: 0 },
          { kind: "normal", align: "left", indentCells: 2 },
          { kind: "normal", align: "left", indentCells: 2 },
          { kind: "normal", align: "left", indentCells: 2 },
        ],
        sampleAnnotations: [
          {
            paragraphIndex: 0,
            label: "新闻标题居中",
            rule: "交代核心事件，无称谓无落款",
            tone: "mark",
          },
          {
            paragraphIndex: 1,
            label: "新闻导语",
            rule: "1 句交代时间地点主体与意义",
            tone: "accent",
          },
          {
            paragraphIndex: 2,
            label: "核心亮点主体",
            rule: "事实密度优先，客观平实不抒情",
            tone: "positive",
          },
        ],
      },
    ],
  },
  {
    id: "content-only",
    ordinal: "五档",
    tierLabel: "五档 · 局部免头尾（0 格式）",
    shortLabel: "免头尾 · 0格式",
    triggerRule:
      "题干明示「仅写主要内容 / 不必考虑格式 / 谈谈开展思路」时立刻触发（如广东县镇 Q2 调研汇报主要内容、江苏评委点评主要内容）。",
    elements: {
      title: false,
      salutation: false,
      signature: false,
      date: false,
    },
    gridRules: [
      "免标题、免称谓、免客套寒暄、免落款日期——首行直接空 2 格进入核心板块。",
      "广东 300 字局部调研汇报：省掉 50+ 格头尾与成绩吹捧，全部篇幅留给「存在问题（简）+ 针对性对策（详）」或逐条问题对策配对。",
      "用醒目小标题（如「一、存在问题」「二、对策建议」）把板块切开，让阅卷人 1 秒抓到得分点。",
    ],
    skeletonCapacity: 250,
    skeletonText: [
      "一、存在问题：1.短词定性痛点一；2.短词定性痛点二；3.短词定性痛点三。",
      "二、对策建议：",
      "1.前置提炼词：针对痛点一给出具体可落地抓手。",
      "2.前置提炼词：针对痛点二给出具体可落地抓手。",
      "3.前置提炼词：针对痛点三给出具体可落地抓手。",
    ].join("\n"),
    skeletonParagraphMetas: [
      { kind: "normal", align: "left", indentCells: 2 },
      { kind: "normal", align: "left", indentCells: 2 },
      { kind: "normal", align: "left", indentCells: 2 },
      { kind: "normal", align: "left", indentCells: 2 },
      { kind: "normal", align: "left", indentCells: 2 },
    ],
    skeletonAnnotations: [
      {
        paragraphIndex: 0,
        label: "① 零头尾直入干货",
        rule: "不写标题/称谓/成绩客套，省出 50+ 有效格",
        tone: "negative",
      },
      {
        paragraphIndex: 1,
        label: "② 清晰板块分层",
        rule: "问题简写定性、对策详写实招（或逐条配对）",
        tone: "positive",
      },
    ],
    genres: [
      {
        id: "guangdong-report-main",
        name: "广东调研汇报 / 报告「主要内容」",
        frequency: "2024/2025 广东县镇 Q2",
        toneAndNuance:
          "向上级汇报工作症结与整改实招：客观务实、直指痛点、零客套，按镇街/领域归并痛点并一一给出可执行对策。",
        pitfall: "硬补“关于…的调研汇报 / 尊敬的市领导 / 调研组 2024年X月”再夸半段成绩，直接挤掉 2 个核心采分点。",
        sampleQuestionKey: "guangdong-xianzhen-2024/q2",
        sampleTitle: "2024 广东县镇 Q2 · “百千万工程”调研汇报主要内容",
        sampleWordLimit: 300,
        sampleText: [
          "存在问题：1.风貌管护缺位，占道乱摆、乱搭乱建反弹；2.镇校医院配套弱致人口外流；3.园区企业小弱、带农有限；4.村落规划滞后，缺资金与指导；5.古建年久失修，零工业镇经费缺口大。",
          "对策建议：1.健全长效管护与常态巡查处罚机制；2.补齐教育医疗配套，推动县城优质资源下沉；3.助企纾困，培育龙头、延链补链增强带农力；4.上级专业指导修编规划，安排专项经费；5.摸底修缮古建，整合资金并引入社会资本合作开发。",
        ].join("\n"),
        sampleParagraphMetas: [
          { kind: "normal", align: "left", indentCells: 2 },
          { kind: "normal", align: "left", indentCells: 2 },
        ],
        sampleAnnotations: [
          {
            paragraphIndex: 0,
            label: "首行直入问题",
            rule: "免标题/称谓/寒暄，短词集齐 5 组痛点",
            tone: "accent",
          },
          {
            paragraphIndex: 1,
            label: "一一配对实策",
            rule: "无落款日期，220 字高密装满全部采分点",
            tone: "positive",
          },
        ],
      },
      {
        id: "ideas-comment-main",
        name: "评委点评主要内容 / 活动思路",
        frequency: "2024 江苏 A Q3 · 2021 江苏 A Q3",
        toneAndNuance:
          "看到「草拟点评的主要内容」「谈谈开展活动的思路」，同样触发免头尾省格开关，直接分板块呈现核心观点或落地思路。",
        pitfall: "无视“主要内容/思路”限定，画蛇添足写完整红头发文格式。",
        sampleQuestionKey: "jiangsu-a-2024/q3",
        sampleTitle: "2024 江苏 A Q3 · “品诗词之美”阅读案例点评主要内容",
        sampleWordLimit: 350,
        sampleText: [
          "一、成果亮点：参与覆盖面广，涵盖老中青多群体；激发群众读诗写诗热情，涵养城市书香底蕴。",
          "二、活动特色：线上线下联动创新形式，打破时空限制；融合专家导读与大众分享，兼顾专业深度与亲民趣味。",
          "三、短板及建议：1.深化内容挖掘，避免活动流于浅层打卡；2.拓展基层社区与校园覆盖，推动诗词阅读常态长效开展。",
        ].join("\n"),
        sampleParagraphMetas: [
          { kind: "normal", align: "left", indentCells: 2 },
          { kind: "normal", align: "left", indentCells: 2 },
          { kind: "normal", align: "left", indentCells: 2 },
        ],
        sampleAnnotations: [
          {
            paragraphIndex: 0,
            label: "免头尾三板块",
            rule: "直入亮点→特色→建议，零格浪费",
            tone: "positive",
          },
        ],
      },
    ],
  },
];

const SPECIMEN_BY_ID = new Map(
  GONGWEN_FORMAT_SPECIMENS.map((s) => [s.id, s]),
);

export function getGongwenFormatSpecimen(
  id: GongwenFormatTierId,
): GongwenFormatTierSpecimen {
  return SPECIMEN_BY_ID.get(id) ?? GONGWEN_FORMAT_SPECIMENS[0]!;
}
