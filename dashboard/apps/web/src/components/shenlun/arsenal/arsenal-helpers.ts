import type { ShenlunEssayAssetRecord } from "@kg/db";
import type {
  ArsenalDomain,
  ShenlunArsenalCard,
} from "@kg/tutorial/shenlun-arsenal-meta";
import type { ArsenalSrsEntry } from "@/lib/shenlun-arsenal-srs";

export interface PersonalSrsReviewItem {
  id: string;
  kind: "mistake" | "starred-annotation";
  sourceLabel: string;
  questionKey: string;
  questionType?: string;
  front: string;
  back: string;
  insertText: string;
  badge: string;
}

export function resolvePersonalSrsDomain(questionType?: string): ArsenalDomain {
  if (!questionType) return "小题通用";
  if (questionType.includes("写作") || questionType.includes("作文")) {
    return "大作文通用";
  }
  if (questionType.includes("概括")) return "概括题";
  if (questionType.includes("对策")) return "对策题";
  if (questionType.includes("分析")) return "综合分析";
  if (questionType.includes("公文") || questionType.includes("短评")) {
    return "应用文";
  }
  return "小题通用";
}

export function buildPersonalSrsCards(
  items: readonly PersonalSrsReviewItem[],
): ShenlunArsenalCard[] {
  return items.map((item) => {
    const resolvedDomain = resolvePersonalSrsDomain(item.questionType);
    const isEssayItem = resolvedDomain === "大作文通用";
    return {
      id: item.id,
      category:
        item.kind === "mistake"
          ? isEssayItem
            ? "theory-effect"
            : "phrase-convert"
          : "case-quote",
      subCategory:
        item.kind === "mistake"
          ? `${isEssayItem ? "大作文漏点" : "个人真题漏点"} · ${item.badge}`
          : `星标材料好句 · ${item.badge}`,
      master: isEssayItem ? "克制政论" : "实证说理",
      domain: resolvedDomain,
      title: item.sourceLabel,
      mantra: item.badge,
      body: item.back,
      insertText: item.insertText,
      usageTip: `来源真题：${item.questionKey}`,
      flashcardFront: item.front,
      flashcardBack: item.back,
      tags: [item.sourceLabel, item.badge, item.questionKey, resolvedDomain],
      srsEligible: true,
    };
  });
}

export function buildPersonalAssetCards(
  assets: readonly ShenlunEssayAssetRecord[],
): ShenlunArsenalCard[] {
  return assets.map((a) => {
    let text = a.payloadJson;
    try {
      const parsed = JSON.parse(a.payloadJson) as { text?: string };
      if (parsed.text) text = parsed.text;
    } catch {
      // keep raw
    }
    return {
      id: `personal-${a.id}`,
      category: "case-quote",
      subCategory: `个人素材 · ${a.theme ?? "自建"}`,
      master: "克制政论",
      domain: "大作文通用",
      title: a.title,
      mantra: `我的个人专属模板（${a.theme ?? "通用"}）`,
      body: text,
      insertText: text,
      usageTip: "写作工作台「素材武器库侧栏 → 我的」中可直接一键插入光标处。",
      flashcardFront: `【个人母版 · ${a.theme ?? "自建"}】闭眼默背「${a.title}」的核心骨架或好句：`,
      flashcardBack: text,
      tags: [a.theme ?? "个人母版", a.title],
      srsEligible: true,
    };
  });
}

export async function saveArsenalPref(
  key: string,
  value: unknown,
): Promise<void> {
  await fetch("/api/shenlun", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "setPref", key, value }),
  });
}

export async function saveArsenalSrsCard(
  cardId: string,
  entry: ArsenalSrsEntry,
  mastered?: boolean,
): Promise<void> {
  await fetch("/api/shenlun", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "upsertArsenalSrsCard",
      cardId,
      entry,
      ...(typeof mastered === "boolean" ? { mastered } : {}),
    }),
  });
}
