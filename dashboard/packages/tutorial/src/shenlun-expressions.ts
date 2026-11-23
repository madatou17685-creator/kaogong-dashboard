/**
 * 申论 2.0 规范词与材料转化库（直面江苏 A / 浙江 A 高频主题）
 *
 * 摒弃“以XX为笔绘就新篇”类八股套话，聚焦真正能提分的两种表达：
 *  1. 材料大白话 → 申论规范词（压缩字数、精准踩分）
 *  2. 精准政论衔接/收束句（克制、有逻辑、可无缝融入短评与大作文）
 */

export const SHENLUN_EXPRESSION_THEMES = [
  "产业升级",
  "基层治理",
  "文旅融合",
  "营商环境",
  "科技为民",
  "青年实干",
] as const;

export type ShenlunExpressionTheme = (typeof SHENLUN_EXPRESSION_THEMES)[number];

export interface ShenlunPhraseConversion {
  id: string;
  theme: ShenlunExpressionTheme;
  /** 材料中常见的口语/冗长表述 */
  colloquial: string;
  /** 压缩后的申论规范词 */
  formal: string;
  /** 适用场景（小题压字 / 短评 / 大作文） */
  usage: string;
}

export const SHENLUN_PHRASE_CONVERSIONS: readonly ShenlunPhraseConversion[] = [
  // 产业升级 / 新质生产力
  {
    id: "conv-ind-01",
    theme: "产业升级",
    colloquial: "把制造厂和搞设计、搞物流的服务公司紧密连在一起，互相配合",
    formal: "推动先进制造业与现代服务业深度融合（两业融合）",
    usage: "浙江 2025 生产性服务业、产业转型类高频核心词",
  },
  {
    id: "conv-ind-02",
    theme: "产业升级",
    colloquial: "帮企业省下电费、物流费和办事时间，让企业赚得更多、更有竞争力",
    formal: "为实体经济降本增效，筑牢产业核心竞争力",
    usage: "浙江 2026 电力自由、营商环境与经济题高频落脚词",
  },
  {
    id: "conv-ind-03",
    theme: "产业升级",
    colloquial: "不再只是卖便宜货或代工，而是自己定规则、卖成套技术和品牌",
    formal: "从产品出口向技术输出、标准引领和品牌出海跃升",
    usage: "浙江 2026 Q2 短评、对外开放与高端制造类",
  },
  {
    id: "conv-ind-04",
    theme: "产业升级",
    colloquial: "银行给科技小公司专门设计贷款，解决研发前期缺钱的难题",
    formal: "创新科技金融产品，引金融活水精准滴灌科创主体",
    usage: "科技金融、中小企业融资类",
  },
  {
    id: "conv-ind-05",
    theme: "产业升级",
    colloquial: "把实验室里的科研成果真正拿到工厂里生产出来、卖出去",
    formal: "打通科技成果转化“最后一公里”，推动产学研深度协同",
    usage: "浙江 2021 创新综合体、科技自立自强类",
  },
  // 基层治理
  {
    id: "conv-gov-01",
    theme: "基层治理",
    colloquial: "不再等老百姓投诉了再去处理，而是提前发现问题主动上门解决",
    formal: "推动基层治理从被动响应向主动治理、未诉先办转变",
    usage: "江苏/浙江基层治理、城市精细化管理类",
  },
  {
    id: "conv-gov-02",
    theme: "基层治理",
    colloquial: "不要让村干部整天填表、应付检查、拍照留痕，多留时间干实事",
    formal: "整治指尖上的形式主义，为基层松绑减负、赋能增效",
    usage: "江苏 2021 实干主题、基层减负类",
  },
  {
    id: "conv-gov-03",
    theme: "基层治理",
    colloquial: "光靠政府管不过来，把居民、物业、商户、志愿者都动员起来一起商量着办",
    formal: "构建党建引领、多元共治、协商议事的基层治理共同体",
    usage: "社区治理、乡村治理类",
  },
  {
    id: "conv-gov-04",
    theme: "基层治理",
    colloquial: "把各个部门分散的数据打通，老百姓不用来回跑窗口交重复材料",
    formal: "打破数据壁垒、推动业务协同，实现政务服务“一网通办”",
    usage: "数字政府、数字乡村类",
  },
  // 文旅融合
  {
    id: "conv-cul-01",
    theme: "文旅融合",
    colloquial: "用 VR、实景演出、互动打卡把书本和博物馆里的老文化变好玩，吸引年轻人",
    formal: "以数实融合、沉浸式体验活化传统文化资源，激发年轻群体情感共鸣",
    usage: "江苏 2025 Q1 文旅融合核心规范表述",
  },
  {
    id: "conv-cul-02",
    theme: "文旅融合",
    colloquial: "靠一个爆款游戏或动画带火整座城市，游客来了还买周边、住酒店",
    formal: "依托超级 IP 延伸文旅产业链，推动文化流量转化为消费增量与城市辨识度",
    usage: "江苏 2025 山西悟空/自贡恐龙/苏博案例",
  },
  {
    id: "conv-cul-03",
    theme: "文旅融合",
    colloquial: "既把老街区、老手艺保护下来，又不把它封死，让它继续赚钱养活自己",
    formal: "坚持保护与活化并重，推动文化遗产创造性转化、创新性发展",
    usage: "非遗传承、历史街区更新类",
  },
  // 营商环境
  {
    id: "conv-biz-01",
    theme: "营商环境",
    colloquial: "政府平时不乱插手、不打扰企业，企业有困难的时候随叫随到帮忙解决",
    formal: "秉持“无事不扰、有求必应”理念，打造法治化、可预期的营商环境",
    usage: "江苏/浙江优化营商环境、民营经济类",
  },
  {
    id: "conv-biz-02",
    theme: "营商环境",
    colloquial: "对新出现的行业先观察观察、别一上来就一刀切管死，但也守住安全底线",
    formal: "坚持包容审慎监管，在守牢安全底线前提下为新业态留足成长空间",
    usage: "平台经济、新业态治理类",
  },
  // 科技为民
  {
    id: "conv-tech-01",
    theme: "科技为民",
    colloquial: "高科技不能只追求炫酷参数，还要照顾到老人、残障人士和普通百姓的实际方便",
    formal: "坚持科技向善与为民导向，兼顾技术硬实力与人文关怀温度",
    usage: "浙江 2024 科技造福社会、适老化改造类",
  },
  {
    id: "conv-tech-02",
    theme: "科技为民",
    colloquial: "把智能设备、大数据用到种地、看病、养老这些具体生活场景里",
    formal: "拓宽人工智能与数字技术应用场景，以科技赋能公共服务提质增效",
    usage: "智慧农业、数字民生类",
  },
  // 青年实干
  {
    id: "conv-youth-01",
    theme: "青年实干",
    colloquial: "年轻人找工作既考虑收入安稳，也愿意去基层锻炼、实现自己的社会价值",
    formal: "兼顾现实关切与家国情怀，推动个人择业需求与社会发展需要同频共振",
    usage: "浙江 2023 择业观大作文核心辩证表述",
  },
  {
    id: "conv-youth-02",
    theme: "青年实干",
    colloquial: "不喊空口号、不急于求成，一步一个脚印把难事干成",
    formal: "摒弃浮躁虚功，以“功成不必在我”的定力和钉钉子精神务实笃行",
    usage: "江苏 2021 实干、浙江 2021 梦想创新实干类",
  },
];
