export type ArsenalCategory =
  | "bailu-mantra"
  | "yuandong-essay"
  | "theory-effect"
  | "case-quote"
  | "phrase-convert";

export type ArsenalMaster = "白鹭" | "袁东" | "双师融合";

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
    label: "白鹭小题口诀",
    shortLabel: "小题口诀",
    description: "审题四要素、行数句数预判、信号词与逻辑阅读、四大题型实战口诀",
    master: "白鹭",
  },
  {
    id: "yuandong-essay",
    label: "袁东大作文句库",
    shortLabel: "大作文句库",
    description: "标题动词、三字比喻、开头四步、分论点润色、五位一体万能影响与结尾",
    master: "袁东",
  },
  {
    id: "theory-effect",
    label: "10 哲理 & 10 效应",
    shortLabel: "哲理与效应",
    description: "白鹭大概率命题的 10 个哲学原理 + 10 个管理学效应，大作文理证提档神器",
    master: "白鹭",
  },
  {
    id: "case-quote",
    label: "案例与名言",
    shortLabel: "案例名言",
    description: "微观/中观/宏观经典事例卡与高频权威金句，支持一键插入主体论证段",
    master: "双师融合",
  },
  {
    id: "phrase-convert",
    label: "大白话→规范词",
    shortLabel: "规范转化",
    description: "材料口语与事例一键压缩为阅卷采分规范词，省格子提密度",
    master: "白鹭",
  },
];
