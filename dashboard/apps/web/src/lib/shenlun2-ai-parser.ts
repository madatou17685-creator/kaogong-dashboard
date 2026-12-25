import {
  ERROR_CAUSE_SET,
  type ShenlunReviewItemKind,
  type ShenlunReviewStatus,
  type ShenlunUnifiedErrorCause,
} from "@kg/db/shenlun-constants";
import type { ShenlunUnifiedQuestionProjection } from "./shenlun2-types.ts";

export interface ParsedAiReviewItem {
  itemKind: ShenlunReviewItemKind;
  itemId: string;
  label: string;
  status: ShenlunReviewStatus;
  errorCauses: ShenlunUnifiedErrorCause[];
  note: string | null;
}

export interface ParsedShenlunAiFeedback {
  hasStructured: boolean;
  estimatedScore: number | null;
  tier: string | null;
  summary: string | null;
  topActions: string[];
  items: ParsedAiReviewItem[];
  rawText: string;
  parsedJson: string | null;
  parseWarning: string | null;
}

function extractJsonCandidate(rawText: string): string | null {
  const taggedMatch =
    /```shenlun-grading-json\s*([\s\S]*?)```/iu.exec(rawText) ??
    /```json\s*([\s\S]*?)```/iu.exec(rawText);
  if (taggedMatch?.[1]) {
    return taggedMatch[1].trim();
  }
  // Fallback: locate the last top-level JSON object containing "items" or "summary"
  const lastBrace = rawText.lastIndexOf("}");
  if (lastBrace < 0) return null;
  let depth = 0;
  for (let i = lastBrace; i >= 0; i -= 1) {
    const ch = rawText[i];
    if (ch === "}") depth += 1;
    else if (ch === "{") {
      depth -= 1;
      if (depth === 0) {
        const slice = rawText.slice(i, lastBrace + 1);
        if (
          slice.includes('"items"') ||
          slice.includes('"points"') ||
          slice.includes('"summary"')
        ) {
          return slice;
        }
        break;
      }
    }
  }
  return null;
}

function normalizeStatus(
  rawStatus: unknown,
  isEssay: boolean,
): ShenlunReviewStatus | null {
  if (typeof rawStatus !== "string") return null;
  const s = rawStatus.trim().toLowerCase();
  if (isEssay) {
    if (s === "strong" || s === "covered" || s === "优秀" || s === "表现较好") {
      return "strong";
    }
    if (
      s === "adequate" ||
      s === "partial" ||
      s === "中等" ||
      s === "达标" ||
      s === "基本达标" ||
      s === "基本达成"
    ) {
      return "adequate";
    }
    if (
      s === "needs-work" ||
      s === "missed" ||
      s === "待改" ||
      s === "待改进" ||
      s === "不足"
    ) {
      return "needs-work";
    }
    return null;
  }
  if (s === "covered" || s === "strong" || s === "覆盖" || s === "命中") {
    return "covered";
  }
  if (s === "partial" || s === "adequate" || s === "部分" || s === "部分提及") {
    return "partial";
  }
  if (s === "missed" || s === "needs-work" || s === "遗漏" || s === "漏点") {
    return "missed";
  }
  return null;
}

function normalizeCauses(rawCauses: unknown): ShenlunUnifiedErrorCause[] {
  if (!Array.isArray(rawCauses)) return [];
  const out = new Set<ShenlunUnifiedErrorCause>();
  for (const c of rawCauses) {
    if (typeof c === "string" && ERROR_CAUSE_SET.has(c.trim())) {
      out.add(c.trim() as ShenlunUnifiedErrorCause);
    }
  }
  return [...out];
}

export function parseShenlunAiFeedback(input: {
  rawText: string;
  question: Pick<
    ShenlunUnifiedQuestionProjection,
    "isEssay" | "maxScore" | "points" | "essayCriteria"
  >;
}): ParsedShenlunAiFeedback {
  const rawText = input.rawText.trim();
  const { question } = input;
  const candidate = extractJsonCandidate(rawText);

  if (!candidate) {
    return {
      hasStructured: false,
      estimatedScore: null,
      tier: null,
      summary: null,
      topActions: [],
      items: [],
      rawText,
      parsedJson: null,
      parseWarning:
        "未检测到 shenlun-grading-json 结构化代码块，已完整保存批改原文；下次附带 JSON 块即可自动回填要点。",
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(candidate);
  } catch {
    return {
      hasStructured: false,
      estimatedScore: null,
      tier: null,
      summary: null,
      topActions: [],
      items: [],
      rawText,
      parsedJson: null,
      parseWarning: "结构化 JSON 格式不完整，已完整保存批改原文。",
    };
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return {
      hasStructured: false,
      estimatedScore: null,
      tier: null,
      summary: null,
      topActions: [],
      items: [],
      rawText,
      parsedJson: null,
      parseWarning: "结构化结果不是合法 JSON 对象，已保存原文。",
    };
  }

  const obj = parsed as Record<string, unknown>;
  const rawScore = obj.estimatedScore;
  const maxAllowed = question.maxScore ?? (question.isEssay ? 50 : 30);
  const estimatedScore =
    typeof rawScore === "number" &&
    Number.isFinite(rawScore) &&
    rawScore >= 0 &&
    rawScore <= maxAllowed
      ? Math.round(rawScore * 10) / 10
      : null;
  const tier =
    typeof obj.tier === "string" && obj.tier.trim().length > 0
      ? obj.tier.trim().slice(0, 32)
      : null;
  const summary =
    typeof obj.summary === "string" && obj.summary.trim().length > 0
      ? obj.summary.trim().slice(0, 300)
      : null;
  const topActions = Array.isArray(obj.topActions)
    ? obj.topActions
        .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
        .map((x) => x.trim().slice(0, 200))
        .slice(0, 5)
    : [];

  const targetDefs = question.isEssay
    ? question.essayCriteria.map((c) => ({
        itemKind: "essay_criterion" as const,
        itemId: c.criterionId,
        label: c.label,
      }))
    : question.points.map((p) => ({
        itemKind: "point" as const,
        itemId: p.pointId,
        label: p.label,
      }));
  const byId = new Map(targetDefs.map((d) => [d.itemId, d]));
  const byLabel = new Map(targetDefs.map((d) => [d.label, d]));

  const items: ParsedAiReviewItem[] = [];
  const seenIds = new Set<string>();
  const rawItemList = Array.isArray(obj.items)
    ? obj.items
    : Array.isArray(obj.points)
      ? obj.points
      : null;
  if (rawItemList) {
    for (const rawItem of rawItemList) {
      if (typeof rawItem !== "object" || rawItem === null) continue;
      const rec = rawItem as Record<string, unknown>;
      const idCandidates = [rec.itemId, rec.id, rec.label, rec.name]
        .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
        .map((v) => v.trim());
      let def =
        idCandidates.map((c) => byId.get(c) ?? byLabel.get(c)).find(Boolean) ??
        undefined;
      if (!def) {
        const numericCand = idCandidates.find((c) => /^\d{1,2}$/u.test(c));
        if (numericCand) {
          const idx = Number(numericCand) - 1;
          if (idx >= 0 && idx < targetDefs.length) {
            def = targetDefs[idx];
          }
        }
      }
      if (!def || seenIds.has(def.itemId)) continue;
      const status = normalizeStatus(
        rec.status ?? rec.verdict ?? rec.rating,
        question.isEssay,
      );
      if (!status) continue;
      seenIds.add(def.itemId);
      const isWeakOrEssayAdequate =
        status === "partial" ||
        status === "missed" ||
        status === "needs-work" ||
        (question.isEssay && status === "adequate");
      const rawNote =
        typeof rec.note === "string"
          ? rec.note
          : typeof rec.comment === "string"
            ? rec.comment
            : "";
      items.push({
        itemKind: def.itemKind,
        itemId: def.itemId,
        label: def.label,
        status,
        errorCauses: isWeakOrEssayAdequate
          ? normalizeCauses(rec.errorCauses)
          : [],
        note: rawNote.trim().length > 0 ? rawNote.trim().slice(0, 240) : null,
      });
    }
  }

  const partialWarning =
    targetDefs.length > 0 && items.length < targetDefs.length
      ? `结构化 JSON 仅覆盖 ${items.length}/${targetDefs.length} 项（其余 ${targetDefs.length - items.length} 项未返回，回填后请在自评清单手动补标）。`
      : null;

  return {
    hasStructured: true,
    estimatedScore,
    tier,
    summary,
    topActions,
    items,
    rawText,
    parsedJson: JSON.stringify({
      estimatedScore,
      tier,
      summary,
      topActions,
      items,
    }),
    parseWarning: partialWarning,
  };
}
