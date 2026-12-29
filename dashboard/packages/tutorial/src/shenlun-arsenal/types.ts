export type ArsenalCategory =
  | "phrase-convert"
  | "paragraph-compress"
  | "case-quote"
  | "theory-effect"
  // 保留旧值联合以兼容历史调用与 URL，但不再在主目录展示冗余方法口诀卡
  | "bailu-mantra"
  | "yuandong-essay";

export type ArsenalMaster =
  | "白鹭"
  | "袁东"
  | "双师融合"
  | "治理机理"
  | "大作文审题"
  | "克制政论"
  | "结构脚手架"
  | "实证说理"
  | "政策论述"
  | "压字实训";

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
  /** 极简一句话记忆锚点 */
  mantra: string;
  /** 正文 / 完整句式 / 原理与解读 */
  body: string;
  /** 可直接点击插入写作框的落地表达/压缩示范 */
  insertText: string;
  /** 适用场景与用法提示 */
  usageTip: string;
  /** 闪卡背诵：正面提示（主动产出提问） */
  flashcardFront: string;
  /** 闪卡背诵：背面核心答案 */
  flashcardBack: string;
  /** 规范词卡专用：真题短句嵌入示范（嵌入核心采分句语境） */
  examSentenceDemo?: string;
  /** 规范词卡专用：冗长病句 vs 压字高分句对比 */
  beforeAfterContrast?: { bloated: string; compact: string };
  /** 段落压字卡片专用：建议目标字数上限 */
  targetMaxChars?: number;
  /** 额外标签，便于搜索 */
  tags: readonly string[];
  /** 是否进入 SRS 间隔复习（规范词/段落压字/鲜活案例/个人漏点进 SRS） */
  srsEligible?: boolean;
}

export interface ArsenalCategoryMeta {
  id: Exclude<ArsenalCategory, "bailu-mantra" | "yuandong-essay">;
  label: string;
  shortLabel: string;
  description: string;
  master: ArsenalMaster;
}

/**
 * 纯化后的 4 大高 ROI 素材分类（彻底清空与 15 讲课节重复的纯口诀卡）：
 * 规范词主动转化 / 段落极限压字 / 鲜活事例与金句 / 哲理与治理机理
 */
export const ARSENAL_CATEGORIES: readonly ArsenalCategoryMeta[] = [
  {
    id: "phrase-convert",
    label: "大白话→规范词",
    shortLabel: "规范词",
    description:
      "56 组高频口语→采分规范词主动默写 + 24 组公文/短评克制衔接表达（规范词进 SRS 手打校验）",
    master: "白鹭",
  },
  {
    id: "paragraph-compress",
    label: "真题段落压字",
    shortLabel: "段落压字",
    description:
      "8 组高频材料长段→30 字极限压缩主动实训（原微训高价值动手压字迁入 SRS 记忆池）",
    master: "压字实训",
  },
  {
    id: "case-quote",
    label: "鲜活事例与金句",
    shortLabel: "事例金句",
    description:
      "覆盖政治民生/基层治理/科技/生态/文化等 8 大领域的鲜活实证案例（进 SRS）与权威金句",
    master: "实证说理",
  },
  {
    id: "theory-effect",
    label: "哲理与治理机理",
    shortLabel: "治理机理",
    description:
      "10 大唯物辩证法原理 + 10 大公共治理机理（摒弃鸡汤定律，专供大作文深层说理）",
    master: "治理机理",
  },
];

/**
 * 高 ROI SRS 准入判定（纯函数，零静态卡片数据依赖，供客户端安全引入）：
 * 仅允许「个人真题漏点 / 星标材料好句 / 个人自建 / 规范词转化 / 段落压字 / 鲜活案例 / 用户手动星标」进入 SRS。
 */
export function isShenlunArsenalCardSrsEligible(
  card: Pick<ShenlunArsenalCard, "id" | "srsEligible">,
  starredSet?: ReadonlySet<string>,
): boolean {
  if (card.srsEligible === true) return true;
  if (
    card.id.startsWith("personal-") ||
    card.id.startsWith("mistake-") ||
    card.id.startsWith("anno-")
  ) {
    return true;
  }
  return starredSet ? starredSet.has(card.id) : false;
}
