export type ArsenalCategory =
  | "bailu-mantra"
  | "yuandong-essay"
  | "theory-effect"
  | "case-quote"
  | "phrase-convert";

export type ArsenalMaster =
  | "白鹭"
  | "袁东"
  | "双师融合"
  | "治理机理"
  | "大作文审题"
  | "克制政论"
  | "结构脚手架"
  | "实证说理"
  | "政策论述";

export type ArsenalDomain =
  | "小题通用"
  | "概括题"
  | "对策题"
  | "综合分析"
  | "应用文"
  | "大作文通用"
  | "政治民生"
  | "基层治理"
  | "科技创新"
  | "生态绿色"
  | "产业发展与乡村振兴"
  | "文化建设"
  | "行政执法"
  | "青年实干";

export interface ShenlunArsenalCard {
  id: string;
  category: ArsenalCategory;
  subCategory: string;
  master: ArsenalMaster;
  domain: ArsenalDomain;
  title: string;
  /** 极简一句话记忆锚点 / 口诀 */
  mantra: string;
  /** 正文 / 完整句式 / 原理与解读 */
  body: string;
  /** 可直接点击插入写作框的落地模板/示范句 */
  insertText: string;
  /** 适用场景与用法提示 */
  usageTip: string;
  /** 闪卡背诵：正面提示（挖空或提问） */
  flashcardFront: string;
  /** 闪卡背诵：背面核心答案 */
  flashcardBack: string;
  /** 额外标签，便于搜索 */
  tags: readonly string[];
  /** 是否进入 SRS 间隔复习（口诀与结构参考卡默认为纯速查 false，规范词/案例/个人错点进 SRS） */
  srsEligible?: boolean;
}

export interface ArsenalCategoryMeta {
  id: ArsenalCategory;
  label: string;
  shortLabel: string;
  description: string;
  master: ArsenalMaster;
}

export const ARSENAL_CATEGORIES: readonly ArsenalCategoryMeta[] = [
  {
    id: "bailu-mantra",
    label: "小题实战速查",
    shortLabel: "小题速查",
    description: "审题四要素、信号词与逻辑阅读、四刀压字与五大题型实战原则（纯速查，不占背诵精力）",
    master: "白鹭",
  },
  {
    id: "yuandong-essay",
    label: "大作文结构参考",
    shortLabel: "大作文参考",
    description: "克制政论风格标题、开头入题、分论点拆解、主体说理与政策论述视角（纯速查，不套八股）",
    master: "克制政论",
  },
  {
    id: "theory-effect",
    label: "哲理与治理机理",
    shortLabel: "哲理机理",
    description: "10 大哲学思辨原理 + 10 大公共治理机理（摒弃网红鸡汤定律，专供大作文深层说理）",
    master: "治理机理",
  },
  {
    id: "case-quote",
    label: "鲜活案例与名言",
    shortLabel: "案例名言",
    description: "覆盖政治民生/基层治理/科技/生态/文化等 8 大领域的鲜活实证案例与权威金句（进 SRS）",
    master: "双师融合",
  },
  {
    id: "phrase-convert",
    label: "大白话→规范词",
    shortLabel: "规范转化",
    description: "56 组高频口语→采分规范词主动转换 + 24 组公文/短评过渡表达（规范词进 SRS 主动回想）",
    master: "白鹭",
  },
];
