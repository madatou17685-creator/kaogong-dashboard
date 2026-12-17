import {
  ESSAY_AUTHORITATIVE_QUOTES,
  ESSAY_CLASSIC_CASES,
  type EssayMaterialTheme,
} from "../shenlun-essay-materials.ts";
import { SHENLUN_PHRASE_CONVERSIONS } from "../shenlun-expressions.ts";
import { BAILU_MANTRA_CARDS, BAILU_THEORY_CARDS } from "./bailu-cards.ts";
import { YUANDONG_ESSAY_CARDS } from "./yuandong-cards.ts";
import {
  ARSENAL_CATEGORIES,
  type ArsenalCategory,
  type ArsenalDomain,
  type ShenlunArsenalCard,
} from "./types.ts";

export * from "./types.ts";
export { BAILU_MANTRA_CARDS, BAILU_THEORY_CARDS, YUANDONG_ESSAY_CARDS };

function mapEssayThemeToDomain(theme: EssayMaterialTheme): ArsenalDomain {
  switch (theme) {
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

const CASE_AND_QUOTE_CARDS: readonly ShenlunArsenalCard[] = [
  ...ESSAY_CLASSIC_CASES.map<ShenlunArsenalCard>((item) => ({
    id: `case-${item.id}`,
    category: "case-quote",
    subCategory: "经典案例论证卡",
    master: "双师融合",
    domain: mapEssayThemeToDomain(item.theme),
    title: item.title,
    mantra: item.summary,
    body: `【适用角度】${item.angle}\n【90字论证示范】${item.argumentDemo}`,
    insertText: item.argumentDemo,
    usageTip: `可直接嵌入「${item.theme}」分论点段的事例论证环节，注意结合本题关键词微调尾句回扣。`,
    flashcardFront: `【经典案例 · ${item.theme}】「${item.title}」的核心事件和适用论点角度是什么？`,
    flashcardBack: `速记：${item.summary}。适用角度：${item.angle}。`,
    tags: [item.theme, "案例", item.title],
  })),
  ...ESSAY_AUTHORITATIVE_QUOTES.map<ShenlunArsenalCard>((item) => ({
    id: `quote-${item.id}`,
    category: "case-quote",
    subCategory: `权威金句 · ${item.position}`,
    master: "袁东",
    domain: mapEssayThemeToDomain(item.theme),
    title: item.quote,
    mantra: `${item.source} · 适用：${item.position}`,
    body: `【衔接示范】${item.usageDemo}`,
    insertText: item.usageDemo,
    usageTip: `适合用于「${item.position}」，契合「${item.theme}」类大作文。`,
    flashcardFront: `【金句 · ${item.theme} / ${item.position}】出处「${item.source}」的经典名言是什么？`,
    flashcardBack: `${item.quote}\n示范：${item.usageDemo}`,
    tags: [item.theme, item.position, "金句", item.source],
  })),
];

const PHRASE_CONVERSION_CARDS: readonly ShenlunArsenalCard[] =
  SHENLUN_PHRASE_CONVERSIONS.map<ShenlunArsenalCard>((item) => ({
    id: `phrase-${item.id}`,
    category: "phrase-convert",
    subCategory: `规范词 · ${item.theme}`,
    master: "白鹭",
    domain: "小题通用",
    title: `${item.colloquial} → ${item.formal}`,
    mantra: item.formal,
    body: `【材料大白话】${item.colloquial}\n【规范采分词】${item.formal}\n【适用场景】${item.usage}`,
    insertText: item.formal,
    usageTip: `压字省格必备：把材料口语压缩为「${item.formal}」。`,
    flashcardFront: `【规范词转化 · ${item.theme}】材料口语「${item.colloquial}」如何压缩为申论规范词？`,
    flashcardBack: `${item.formal}（适用：${item.usage}）`,
    tags: [item.theme, "规范词", "压字", item.formal],
  }));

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
