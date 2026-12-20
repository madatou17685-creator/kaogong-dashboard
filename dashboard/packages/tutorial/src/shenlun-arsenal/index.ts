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

/** 小题实战速查卡 / 大作文结构参考卡 / 哲理治理机理卡：均为纯速查，默认不进 SRS 占用背诵精力 */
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

export const SHENLUN_ARSENAL_CARDS: readonly ShenlunArsenalCard[] = [
  ...BAILU_MANTRA_CARDS,
  ...YUANDONG_ESSAY_CARDS,
  ...BAILU_THEORY_CARDS,
  ...CASE_AND_QUOTE_CARDS,
  ...PHRASE_CONVERSION_CARDS,
];

const CARD_BY_ID = new Map(SHENLUN_ARSENAL_CARDS.map((c) => [c.id, c]));

export function getShenlunArsenalCard(id: string): ShenlunArsenalCard | null {
  return CARD_BY_ID.get(id) ?? null;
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
    if (options.category && options.category !== "all" && card.category !== options.category) {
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
