/**
 * 超格小题 · 25 格物理控格示范稿（P1-8，独立覆盖层）
 *
 * 为保护全部 61 道真题的历史 `questionHash`（尤其 `jiangsu-a-2025/q3,q4` 往返保真），
 * 本文件严禁改动 `shenlun-bank/source/questions/*.json`，而是在投影层（哈希计算之后）
 * 追加 1 份严格 ≤ 物理 25 格红线的本地控格示范稿，使 44/44 小题均具备合规控格示范。
 */
import type { ShenlunReference } from "./shenlun-quote.ts";

export interface ShenlunCompactDemo {
  questionKey: string;
  referenceId: string;
  /** 物理占格上限（与 resolveEffectiveGridCap 口径严格一致） */
  gridCap: number;
  answerText: string;
  notes: string;
}

export const SHENLUN_COMPACT_DEMO_GROUP = "local-compact-demo" as const;

export const SHENLUN_COMPACT_CONTROLLED_DEMOS: readonly ShenlunCompactDemo[] = [
  {
    questionKey: "zhejiang-a-2026/q1",
    referenceId: "q1-compact-demo",
    gridCap: 350,
    answerText: [
      "“缺电大省”不再缺电 电力结构面貌一新",
      "本世纪初，浙江拉闸限电严重，一次能源自给率不足10%。此后浙江出台政策并实施“风光倍增计划”，优化电源结构，支撑绿色转型。",
      "一方面，“电从远方来”。建输煤码头打通“海上煤田”，年供煤超6000万吨；建成浙北—福州、白鹤滩—浙江等特高压通道，与7省签长期协议外购电1920亿千瓦时。另一方面，“电从身边来”“创新来”。近10年核电、水电、光伏、抽蓄、风电陆续投产。",
      "截至10月底，全省总装机1.74亿千瓦，其中光伏6183万、煤电5773万、核电920万、抽蓄988万、水电731万、风电655万千瓦，形成多元并存的装机结构。",
    ].join("\n"),
    notes:
      "保留给定标题与全部采分要点，删减空泛修辞与重复单位词，严格控在 350 物理格以内（第 10 讲带练示范）。",
  },
  {
    questionKey: "zhejiang-a-2026/q2",
    referenceId: "q2-compact-demo",
    gridCap: 600,
    answerText: [
      "中国电力“扬帆出海” 共享发展与绿色新机遇",
      "依托技术、装备与全链条优势，中国电力行业加速“扬帆出海”，为世界铺就互联互通、共同繁荣之路。",
      "出海首先点亮民生福祉。巴西美丽山特高压输电将北部电能送至南部经济中心，惠及2200万人；秘鲁“万家灯火”工程解决社区照明，便利经营、改善治安。",
      "出海同步创造发展机遇。苏里南微电网光伏稳定供电，改善环境并带动旅游业；柬埔寨电力设施投入缓解紧缺、降低用电成本，破解经济发展瓶颈。",
      "出海持续驱动绿色转型。卡塔尔阿尔卡萨光伏电站支撑“碳平衡”世界杯，显著提升该国可再生能源占比。",
      "出海更坚持共享技术经验。莱索托光伏项目培训本土工程师并输出管理方法，助力独立运维；“一带一路”电力能源高级研讨项目搭建多国交流新平台。",
      "从点亮灯火到授人以渔，中国电力出海以务实合作丰富人类命运共同体实践。",
    ].join("\n"),
    notes:
      "保留短评自然段夹叙夹议结构，压缩各案例过程描写与重复句式，去套壳结尾，物理占格严格 ≤ 600 格。",
  },
  {
    questionKey: "zhejiang-a-2024/q1",
    referenceId: "q1-compact-demo",
    gridCap: 200,
    answerText: [
      "智能亚运彰显数字动能",
      "Z省以科技赋能亚运与城市，激发出蓬勃活力。开幕式数实互动与AR点燃火炬，延伸科技想象力；赛场内数字指挥平台、低轨卫星与智能机器人提升办赛服务水平；赛场外数字生活街与基础设施升级，助推城市现代化跃级。Z省拥抱科技，城市治理与算力持续进阶，未来可期。",
    ].join("\n"),
    notes:
      "200 格微评论极限控格：标题居中+正文一段收束，省掉多余分段换行浪费的空尾格，完整覆盖五项要点。",
  },
  {
    questionKey: "zhejiang-a-2021/q1",
    referenceId: "q1-compact-demo",
    gridCap: 250,
    answerText: [
      "以综合体整合创新资源，服务产业发展：",
      "1.加强组织领导。党委政府领导，多部门协同，配套政策财政支持。",
      "2.市场化运作。注册实体公司，综合考核，实行有进有出动态管理。",
      "3.聚焦优势产业。补齐做强优化产业链，培育地方主导特色产业。",
      "4.打造创新生态。集聚创新要素，多方合作、成果共享、风险共担。",
      "5.优化营商环境。数字赋能协同，提供全链条、一站式、个性化服务。",
    ].join("\n"),
    notes:
      "每条严格压成一行高密度动宾短语，避开换行吃尾格，保留全部 6 项采分点且物理占格 ≤ 250 格。",
  },
  {
    questionKey: "jiangsu-a-2023/q3",
    referenceId: "q3-compact-demo",
    gridCap: 385,
    answerText: [
      "Y市“清风廉韵”微视频征集启事",
      "为以现代方式讲好古今廉政故事，特举办大赛，面向全体市民征集作品，现启事如下：",
      "一、主办单位：Y市文明办、市妇联、市教育局。",
      "二、征集时间：即日起至XXXX年XX月XX日。",
      "三、作品要求：可用PC、手机等终端摄录；时长30秒至10分钟；内容发人深省、具教育意义；体裁含纪录片、DV、动画等。",
      "四、展播投稿：优秀作品依托廉政教育基地及公众号展播。请投稿至xxxxx@xxxxx.com。",
      "Y市文明办",
      "XXXX年XX月XX日",
    ].join("\n"),
    notes:
      "压缩导语与重复条目，补齐主办单位、作品时长、展播渠道、投稿邮箱及落款日期，严格控在 385 格（350 字左右）以内。",
  },
  {
    questionKey: "jiangsu-a-2020/q3",
    referenceId: "q3-compact-demo",
    gridCap: 385,
    answerText: [
      "“小巷总理”在基层",
      "前言：“小巷总理”是居委会主任的尊称，体现人民当家作主与为民服务理念。",
      "一、传统代表黄大妈：走家串户、集思广益，钻研基层治理“土办法”办实事。",
      "二、新一代代表小高：善用互联网创新治理。1.设网上“民生议事厅”定期研讨治安等事务，建“党员代办中心”便民服务；2.推微信“一网一格多功能”，建网格群及时沟通，开发小程序提供信息查询与预警推送，凝聚合力宣传政策、化解难题。",
      "结语：“小巷总理”促进干群双向互动，推动基层治理现代化。",
    ].join("\n"),
    notes:
      "展览提纲紧凑版：保留标题+前言+新旧代表对比+结语骨架，压缩长段换行尾格，物理占格严格 ≤ 385 格。",
  },
  {
    questionKey: "jiangsu-a-2024/q3",
    referenceId: "q3-compact-demo",
    gridCap: 385,
    answerText: [
      "一、成果：紫金图书馆“品诗词之美 扬文化自信”主题党日紧跟古典诗歌热潮，提升党员素质、激发读书热情，值得肯定。",
      "二、特色：1.理论学习聚焦文化传承重要讲话，领悟文化使命；2.诗词品评形式多样，引导青年结合岗位谈感悟、扛责任；3.总结点评指明方向并荐书派任务。",
      "三、不足与建议：本次仅青年参与、形式偏传统、影响有限。建议多部门联办，动员全员参与，创新载体，并用融媒体推广成果，引领全民阅读。",
    ].join("\n"),
    notes:
      "评委点评主要内容免多余头尾，压缩重复形容，完整保留成果—特色—问题建议三段结构，物理占格 ≤ 385 格。",
  },
  {
    questionKey: "jiangsu-a-2022/q3",
    referenceId: "q3-compact-demo",
    gridCap: 385,
    answerText: [
      "工会纳新送温暖 你的需要我来管",
      "从事新职业的工友们：",
      "我市新职业人数突破百万，针对维权难等痛点，总工会推出普惠服务：",
      "一、暖心活动：冬季送御寒物资，提供免费体检与健康科普。",
      "二、服务驿站：建55家驿站供休息充电，缓解用房紧、进小区难。",
      "三、关爱平台：开展交通安全培训，设24小时心理法律咨询。",
      "下载注册“暖心工惠APP”即可在线入会！",
      "W市总工会",
      "XXXX年XX月XX日",
    ].join("\n"),
    notes:
      "保留宣传单标题+称谓+背景+三项服务+APP入会+落款日期全要素，每条单行控格，严格 ≤ 385 格。",
  },
];

const COMPACT_DEMO_BY_KEY = new Map(
  SHENLUN_COMPACT_CONTROLLED_DEMOS.map((item) => [item.questionKey, item]),
);

export function getShenlunCompactDemo(
  questionKey: string,
): ShenlunCompactDemo | null {
  return COMPACT_DEMO_BY_KEY.get(questionKey) ?? null;
}

export function toCompactDemoReference(
  demo: ShenlunCompactDemo,
): ShenlunReference {
  return {
    referenceId: demo.referenceId,
    organization: "考场控格示范稿（本地）",
    answerText: demo.answerText,
    sourceName: "本地 25 格物理控格示范",
    sourceUrl: null,
    sourceKind: "teacher",
    independence: "same-source",
    referenceGroup: SHENLUN_COMPACT_DEMO_GROUP,
    reviewed: true,
    notes: demo.notes,
  };
}
