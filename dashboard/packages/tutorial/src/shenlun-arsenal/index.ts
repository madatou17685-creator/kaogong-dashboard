import { SHENLUN_COMPRESSION_DRILLS } from "../shenlun-course/micro-drills-data.ts";
import {
  ESSAY_AUTHORITATIVE_QUOTES,
  ESSAY_CLASSIC_CASES,
  type EssayMaterialTheme,
} from "../shenlun-essay-materials.ts";
import {
  SHENLUN_PHRASE_CONVERSIONS,
  type ShenlunPhraseConversion,
} from "../shenlun-expressions.ts";
import {
  BAILU_MANTRA_CARDS as RAW_BAILU_MANTRA_CARDS,
  BAILU_THEORY_CARDS as RAW_BAILU_THEORY_CARDS,
} from "./bailu-cards.ts";
import { YUANDONG_ESSAY_CARDS as RAW_YUANDONG_ESSAY_CARDS } from "./yuandong-cards.ts";
import {
  ARSENAL_CATEGORIES,
  type ArsenalCategory,
  type ArsenalDomain,
  type ShenlunArsenalCard,
} from "./types.ts";

export * from "./types.ts";

/** 保留旧导出兼容历史引用；主素材武器库已彻底移除重复方法口诀卡，只保留高 ROI 可直接产出素材 */
export const BAILU_MANTRA_CARDS: readonly ShenlunArsenalCard[] =
  RAW_BAILU_MANTRA_CARDS.map((card) => ({ ...card, srsEligible: false }));

export const BAILU_THEORY_CARDS: readonly ShenlunArsenalCard[] =
  RAW_BAILU_THEORY_CARDS.map((card) => ({ ...card, srsEligible: false }));

export const YUANDONG_ESSAY_CARDS: readonly ShenlunArsenalCard[] =
  RAW_YUANDONG_ESSAY_CARDS.map((card) => ({ ...card, srsEligible: false }));

function mapEssayThemeToDomain(theme: EssayMaterialTheme): ArsenalDomain {
  switch (theme) {
    case "政治民生":
      return "政治民生";
    case "新质生产力与产业":
    case "科技为民":
      return "科技创新";
    case "基层治理":
      return "基层治理";
    case "文旅融合":
      return "文化建设";
    case "营商环境":
      return "行政执法";
    case "乡村振兴":
      return "产业发展与乡村振兴";
    case "生态绿色":
      return "生态绿色";
    case "青年实干":
      return "青年实干";
  }
}

const PHRASE_DOMAIN_OVERRIDES: Readonly<Record<string, ArsenalDomain>> = {
  "conv-ind-04": "科技创新",
  "conv-ind-05": "科技创新",
  "conv-gd-01": "科技创新",
  "conv-gd-02": "科技创新",
  "conv-gd-03": "科技创新",
  "conv-gd-04": "生态绿色",
  "conv-gd-06": "生态绿色",
  "conv-gd-07": "产业发展与乡村振兴",
  "conv-gd-10": "产业发展与乡村振兴",
  "conv-sm-05": "基层治理",
  "conv-sm-08": "产业发展与乡村振兴",
  "conv-sm-09": "政治民生",
  "conv-sm-10": "政治民生",
  "conv-sm-11": "生态绿色",
  "conv-sm-15": "文化建设",
  "conv-sm-16": "行政执法",
  "conv-sm-20": "行政执法",
  "conv-gd-11": "产业发展与乡村振兴",
  "conv-gd-12": "产业发展与乡村振兴",
  "conv-gd-13": "产业发展与乡村振兴",
  "conv-gd-14": "产业发展与乡村振兴",
};

function mapPhraseToDomain(item: ShenlunPhraseConversion): ArsenalDomain {
  const explicit = PHRASE_DOMAIN_OVERRIDES[item.id];
  if (explicit) return explicit;
  switch (item.theme) {
    case "公文与短评衔接":
      return "应用文";
    case "产业升级":
      return "产业发展与乡村振兴";
    case "基层治理":
      return "基层治理";
    case "文旅融合":
      return "文化建设";
    case "营商环境":
      return "行政执法";
    case "科技为民":
      return "科技创新";
    case "青年实干":
      return "青年实干";
    case "小题通用概括":
      return "小题通用";
  }
}

function mapCompressionDomain(tag: string): ArsenalDomain {
  if (tag.includes("科技")) return "科技创新";
  if (tag.includes("基层")) return "基层治理";
  if (tag.includes("乡村")) return "产业发展与乡村振兴";
  if (tag.includes("营商") || tag.includes("执法")) return "行政执法";
  if (tag.includes("文旅")) return "文化建设";
  if (tag.includes("生态")) return "生态绿色";
  if (tag.includes("民生")) return "政治民生";
  return "小题通用";
}

const CASE_AND_QUOTE_CARDS: readonly ShenlunArsenalCard[] = [
  ...ESSAY_CLASSIC_CASES.map<ShenlunArsenalCard>((item) => ({
    id: `case-${item.id}`,
    category: "case-quote",
    subCategory: "经典案例论证卡",
    master: "实证说理",
    domain: mapEssayThemeToDomain(item.theme),
    title: item.title,
    mantra: item.summary,
    body: `【适用角度】${item.angle}\n【90字论证示范】${item.argumentDemo}`,
    insertText: item.argumentDemo,
    usageTip: `可直接嵌入「${item.theme}」分论点段的事例论证环节，注意结合本题关键词微调尾句回扣。`,
    flashcardFront: `【鲜活案例 · ${item.theme}】「${item.title}」的核心做法与适用论点角度是什么？`,
    flashcardBack: `速记：${item.summary}\n适用角度：${item.angle}`,
    tags: [item.theme, "案例", item.title],
    srsEligible: true,
  })),
  ...ESSAY_AUTHORITATIVE_QUOTES.map<ShenlunArsenalCard>((item) => ({
    id: `quote-${item.id}`,
    category: "case-quote",
    subCategory: `权威金句 · ${item.position}`,
    master: "政策论述",
    domain: mapEssayThemeToDomain(item.theme),
    title: item.quote,
    mantra: `${item.source} · 适用：${item.position}`,
    body: `【衔接示范】${item.usageDemo}`,
    insertText: item.usageDemo,
    usageTip: `适合用于「${item.position}」，契合「${item.theme}」类大作文（星标后自动加入个人 SRS 闪卡）。`,
    flashcardFront: `【金句 · ${item.theme} / ${item.position}】出处「${item.source}」的经典名言是什么？`,
    flashcardBack: `${item.quote}\n示范：${item.usageDemo}`,
    tags: [item.theme, item.position, "金句", item.source],
    srsEligible: false,
  })),
];

const PHRASE_CONVERSION_CARDS: readonly ShenlunArsenalCard[] =
  SHENLUN_PHRASE_CONVERSIONS.map<ShenlunArsenalCard>((item) => {
    const isGongwenConnector = item.theme === "公文与短评衔接";
    return {
      id: `phrase-${item.id}`,
      category: "phrase-convert",
      subCategory: isGongwenConnector
        ? "公文/短评衔接"
        : `规范词 · ${item.theme}`,
      master: isGongwenConnector ? "克制政论" : "白鹭",
      domain: mapPhraseToDomain(item),
      title: `${item.colloquial} → ${item.formal}`,
      mantra: item.formal,
      body: isGongwenConnector
        ? `【场景痛点】${item.colloquial}\n【克制衔接】${item.formal}\n【适用题型】${item.usage}`
        : `【材料大白话】${item.colloquial}\n【规范采分词】${item.formal}\n【适用场景】${item.usage}`,
      insertText: item.formal,
      usageTip: isGongwenConnector
        ? `公文/短评自然过渡句，按需速查套用（不强制背诵）。`
        : `压字省格必备：把材料口语压缩为「${item.formal}」。`,
      flashcardFront: isGongwenConnector
        ? `【公文/短评衔接】遇到「${item.colloquial}」如何写得克制有力？`
        : `【规范词转化 · ${item.theme}】材料口语「${item.colloquial}」如何压缩为申论规范词？`,
      flashcardBack: `${item.formal}（适用：${item.usage}）`,
      tags: isGongwenConnector
        ? [item.theme, "公文衔接", "短评"]
        : [item.theme, "规范词", "压字", item.formal],
      srsEligible: !isGongwenConnector,
    };
  });

/** 从原专项微训迁入的 8 组真题段落极限压字（直接进入 SRS 主动动手产出池） */
export const PARAGRAPH_COMPRESS_CARDS: readonly ShenlunArsenalCard[] =
  SHENLUN_COMPRESSION_DRILLS.map<ShenlunArsenalCard>((item) => ({
    id: `compress-${item.id}`,
    category: "paragraph-compress",
    subCategory: `段落极限压字 · ≤${item.targetMaxChars}字`,
    master: "压字实训",
    domain: mapCompressionDomain(item.tag),
    title: `${item.tag}（${item.source}）`,
    mantra: item.modelCompressed,
    body: [
      `【待压原段】${item.rawMaterial}`,
      `【高分压字示范（≤${item.targetMaxChars}字）】${item.modelCompressed}`,
      `【压字动作】${item.keyTransformations.join("；")}`,
    ].join("\n"),
    insertText: item.modelCompressed,
    usageTip: `目标把 ${item.rawMaterial.replace(/\s+/gu, "").length} 字长段压缩到 ${item.targetMaxChars} 字内，留核心动宾原词砍故事数字。`,
    flashcardFront: `【段落极限压字 · 限 ${item.targetMaxChars} 字】\n${item.rawMaterial}`,
    flashcardBack: `${item.modelCompressed}\n\n关键改刀：\n• ${item.keyTransformations.join("\n• ")}`,
    targetMaxChars: item.targetMaxChars,
    tags: [item.tag, item.source, "段落压字", "四刀法"],
    srsEligible: true,
  }));

/** 纯化后的主素材库：规范词转化 + 段落极限压字 + 鲜活事例与金句 + 哲理与治理机理 */
export const SHENLUN_ARSENAL_CARDS: readonly ShenlunArsenalCard[] = [
  ...PHRASE_CONVERSION_CARDS,
  ...PARAGRAPH_COMPRESS_CARDS,
  ...CASE_AND_QUOTE_CARDS,
  ...BAILU_THEORY_CARDS,
];

const CARD_BY_ID = new Map(SHENLUN_ARSENAL_CARDS.map((c) => [c.id, c]));
const LEGACY_CARD_BY_ID = new Map([
  ...BAILU_MANTRA_CARDS.map((c) => [c.id, c] as const),
  ...YUANDONG_ESSAY_CARDS.map((c) => [c.id, c] as const),
]);

export function getShenlunArsenalCard(id: string): ShenlunArsenalCard | null {
  return CARD_BY_ID.get(id) ?? LEGACY_CARD_BY_ID.get(id) ?? null;
}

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

export function filterShenlunArsenal(options: {
  category?: ArsenalCategory | "all";
  domain?: ArsenalDomain | "all";
  query?: string;
}): ShenlunArsenalCard[] {
  const q = (options.query ?? "").trim().toLowerCase();
  return SHENLUN_ARSENAL_CARDS.filter((card) => {
    if (
      options.category &&
      options.category !== "all" &&
      options.category !== "bailu-mantra" &&
      options.category !== "yuandong-essay" &&
      card.category !== options.category
    ) {
      return false;
    }
    if (options.domain && options.domain !== "all" && card.domain !== options.domain) {
      return false;
    }
    if (!q) return true;
    const hay = [
      card.title,
      card.mantra,
      card.body,
      card.subCategory,
      card.domain,
      card.master,
      ...card.tags,
    ]
      .join(" ")
      .toLowerCase();
    return hay.includes(q);
  });
}

export { ARSENAL_CATEGORIES };
