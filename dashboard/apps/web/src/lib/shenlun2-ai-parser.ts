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
  // Fallback: locate the last top-level JSON object containing known grading keys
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
          slice.includes('"criteria"') ||
          slice.includes('"dimensions"') ||
          slice.includes('"summary"') ||
          slice.includes('"estimatedScore"')
        ) {
          return slice;
        }
        break;
      }
    }
  }
  return null;
}

const ESSAY_STRONG_STATUSES = new Set([
  "strong",
  "covered",
  "hit",
  "hits",
  "matched",
  "match",
  "excellent",
  "good",
  "great",
  "pass",
  "passed",
  "high",
  "优秀",
  "表现较好",
  "突出",
  "扎实",
  "准确",
  "命中",
  "完全覆盖",
]);

const ESSAY_ADEQUATE_STATUSES = new Set([
  "adequate",
  "partial",
  "partial_hit",
  "partial-hit",
  "partialhit",
  "ok",
  "fair",
  "medium",
  "average",
  "中等",
  "达标",
  "基本达标",
  "基本达成",
  "尚可",
  "一般",
  "部分命中",
]);

const ESSAY_NEEDS_WORK_STATUSES = new Set([
  "needs-work",
  "needs_work",
  "needswork",
  "missed",
  "miss",
  "unhit",
  "unmatched",
  "weak",
  "poor",
  "fail",
  "failed",
  "low",
  "improve",
  "待改",
  "待改进",
  "不足",
  "偏弱",
  "欠缺",
  "待提升",
  "漏点",
  "遗漏",
  "未达标",
  "未命中",
]);

const SMALL_COVERED_STATUSES = new Set([
  "covered",
  "strong",
  "hit",
  "hits",
  "matched",
  "match",
  "full",
  "pass",
  "passed",
  "yes",
  "true",
  "complete",
  "completed",
  "ok",
  "覆盖",
  "命中",
  "完全覆盖",
  "完全命中",
  "已覆盖",
  "已命中",
  "达标",
  "完整",
  "准确",
]);

const SMALL_PARTIAL_STATUSES = new Set([
  "partial",
  "adequate",
  "partial_hit",
  "partial-hit",
  "partialhit",
  "half",
  "part",
  "incomplete",
  "weak",
  "部分",
  "部分提及",
  "部分覆盖",
  "部分命中",
  "半命中",
  "基本覆盖",
  "不够完整",
  "欠完整",
]);

const SMALL_MISSED_STATUSES = new Set([
  "missed",
  "miss",
  "needs-work",
  "needs_work",
  "unhit",
  "unmatched",
  "missing",
  "fail",
  "failed",
  "no",
  "false",
  "none",
  "absent",
  "遗漏",
  "漏点",
  "未覆盖",
  "未命中",
  "缺失",
  "未提及",
]);

function normalizeStatus(
  rawStatus: unknown,
  isEssay: boolean,
  fallbackBool?: unknown,
): ShenlunReviewStatus | null {
  if (typeof rawStatus === "boolean") {
    return isEssay
      ? rawStatus
        ? "strong"
        : "needs-work"
      : rawStatus
        ? "covered"
        : "missed";
  }
  if (typeof rawStatus === "string") {
    const s = rawStatus.trim().toLowerCase();
    if (isEssay) {
      if (ESSAY_STRONG_STATUSES.has(s)) return "strong";
      if (ESSAY_ADEQUATE_STATUSES.has(s)) return "adequate";
      if (ESSAY_NEEDS_WORK_STATUSES.has(s)) return "needs-work";
      return null;
    }
    if (SMALL_COVERED_STATUSES.has(s)) return "covered";
    if (SMALL_PARTIAL_STATUSES.has(s)) return "partial";
    if (SMALL_MISSED_STATUSES.has(s)) return "missed";
    return null;
  }
  if (typeof fallbackBool === "boolean") {
    return isEssay
      ? fallbackBool
        ? "strong"
        : "needs-work"
      : fallbackBool
        ? "covered"
        : "missed";
  }
  return null;
}

function normalizeLabelForMatch(raw: string): string {
  return raw
    .trim()
    .replace(
      /^(?:第\s*[一二三四五六七八九十\d]+\s*[点条项维度：:、.．\s]*|[一二三四五六七八九十]+[、.．:：\s]+|[（(][一二三四五六七八九十\d]+[)）]\s*|\d{1,2}\s*[、.．:：)）\s]+)/u,
      "",
    )
    .replace(/[\s，。、；：！？“”‘’"'（）()【】[\]《》—\-·:.,;!?/]+/gu, "")
    .toLowerCase();
}

function computeFuzzySimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 2;
  const shorter = a.length <= b.length ? a : b;
  const longer = a.length > b.length ? a : b;
  if (shorter.length >= 2 && longer.includes(shorter)) {
    return 1 + shorter.length / longer.length;
  }
  const setA = new Set([...a]);
  const setB = new Set([...b]);
  let shared = 0;
  for (const ch of setA) {
    if (setB.has(ch)) shared += 1;
  }
  if (shared < 2) return 0;
  const dice = (2 * shared) / (setA.size + setB.size);
  return dice >= 0.45 ? dice : 0;
}

function extractNumericOrdinalFromValue(val: unknown): number | null {
  if (typeof val === "number" && Number.isInteger(val) && val >= 0 && val <= 99) {
    return val;
  }
  if (typeof val !== "string") return null;
  const trimmed = val.trim();
  if (/^\d{1,2}$/u.test(trimmed)) {
    return Number(trimmed);
  }
  const ordinalMatch =
    /^(?:第\s*(\d{1,2})\s*[点条项维度]?|(?:要点|采分点|维度|point|criterion|item|p|e)[_\-\s#:：]*(\d{1,2}))$/iu.exec(
      trimmed,
    );
  if (ordinalMatch) {
    const rawNum = ordinalMatch[1] ?? ordinalMatch[2];
    if (rawNum !== undefined) return Number(rawNum);
  }
  return null;
}

function extractRecordOrdinal(rec: Record<string, unknown>): number | null {
  const candidates = [
    rec.index,
    rec.pointIndex,
    rec.criterionIndex,
    rec.no,
    rec.seq,
    rec.order,
    rec.num,
    rec.pointId,
    rec.criterionId,
    rec.itemId,
    rec.id,
  ];
  for (const c of candidates) {
    const num = extractNumericOrdinalFromValue(c);
    if (num !== null) return num;
  }
  return null;
}

function parseEstimatedScore(
  rawScore: unknown,
  maxAllowed: number,
): number | null {
  let num: number | null = null;
  if (typeof rawScore === "number" && Number.isFinite(rawScore)) {
    num = rawScore;
  } else if (typeof rawScore === "string") {
    const match = /^\s*(\d+(?:\.\d+)?)\s*(?:分)?\s*$/u.exec(rawScore);
    if (match?.[1]) {
      num = Number(match[1]);
    }
  }
  if (num === null || !Number.isFinite(num) || num < 0 || num > maxAllowed) {
    return null;
  }
  return Math.round(num * 10) / 10;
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
  const maxAllowed = question.maxScore ?? (question.isEssay ? 50 : 30);
  const estimatedScore = parseEstimatedScore(
    obj.estimatedScore ?? obj.score ?? obj.totalScore,
    maxAllowed,
  );
  const tier =
    typeof obj.tier === "string" && obj.tier.trim().length > 0
      ? obj.tier.trim().slice(0, 32)
      : null;
  const rawSummary =
    typeof obj.summary === "string"
      ? obj.summary
      : typeof obj.overall === "string"
        ? obj.overall
        : null;
  const summary =
    rawSummary && rawSummary.trim().length > 0
      ? rawSummary.trim().slice(0, 300)
      : null;
  const rawActions = Array.isArray(obj.topActions)
    ? obj.topActions
    : Array.isArray(obj.suggestions)
      ? obj.suggestions
      : Array.isArray(obj.actions)
        ? obj.actions
        : [];
  const topActions = rawActions
    .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
    .map((x) => x.trim().slice(0, 200))
    .slice(0, 5);

  const targetDefs = question.isEssay
    ? question.essayCriteria.map((c) => ({
        itemKind: "essay_criterion" as const,
        itemId: c.criterionId,
        label: c.label,
        normalizedLabel: normalizeLabelForMatch(c.label),
      }))
    : question.points.map((p) => ({
        itemKind: "point" as const,
        itemId: p.pointId,
        label: p.label,
        normalizedLabel: normalizeLabelForMatch(p.label),
      }));

  const byId = new Map(targetDefs.map((d) => [d.itemId, d]));
  const byIdLower = new Map(targetDefs.map((d) => [d.itemId.toLowerCase(), d]));
  const byLabel = new Map(targetDefs.map((d) => [d.label, d]));
  const byNormalizedLabel = new Map(
    targetDefs
      .filter((d) => d.normalizedLabel.length > 0)
      .map((d) => [d.normalizedLabel, d]),
  );

  // Suffix map (e.g. "p1" -> "q1-p1") only when suffix uniquely identifies one target
  const suffixCounts = new Map<string, number>();
  const bySuffixLower = new Map<string, (typeof targetDefs)[number]>();
  for (const def of targetDefs) {
    const suffix = def.itemId.split(/[-_:]/u).pop()?.toLowerCase();
    if (!suffix) continue;
    suffixCounts.set(suffix, (suffixCounts.get(suffix) ?? 0) + 1);
    bySuffixLower.set(suffix, def);
  }
  for (const [suffix, count] of suffixCounts) {
    if (count > 1) bySuffixLower.delete(suffix);
  }

  const items: ParsedAiReviewItem[] = [];
  const seenIds = new Set<string>();
  const rawItemList = Array.isArray(obj.items)
    ? obj.items
    : Array.isArray(obj.points)
      ? obj.points
      : Array.isArray(obj.criteria)
        ? obj.criteria
        : Array.isArray(obj.dimensions)
          ? obj.dimensions
          : Array.isArray(obj.results)
            ? obj.results
            : null;

  if (rawItemList) {
    // 预先判断整批序号是否采用 0-based（只要任一条含 0 号索引即按 0-based，否则按 1-based）
    const batchHasZeroIndex = rawItemList.some((rawItem) => {
      if (typeof rawItem !== "object" || rawItem === null) return false;
      const rec = rawItem as Record<string, unknown>;
      return extractRecordOrdinal(rec) === 0;
    });

    for (const rawItem of rawItemList) {
      if (typeof rawItem !== "object" || rawItem === null) continue;
      const rec = rawItem as Record<string, unknown>;

      const explicitIdStrings = [
        rec.itemId,
        rec.pointId,
        rec.criterionId,
        rec.id,
      ]
        .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
        .map((v) => v.trim());

      const labelStrings = [
        rec.label,
        rec.title,
        rec.name,
        rec.point,
        rec.dimension,
        ...explicitIdStrings,
      ]
        .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
        .map((v) => v.trim());

      // 1) 精确 ID / 大小写不敏感 ID / 唯一后缀 ID
      let def = explicitIdStrings
        .map(
          (c) =>
            byId.get(c) ??
            byIdLower.get(c.toLowerCase()) ??
            bySuffixLower.get(c.toLowerCase()),
        )
        .find(Boolean);

      // 2) 精确或归一化后的标题/标签匹配
      if (!def) {
        def = labelStrings
          .map(
            (c) =>
              byLabel.get(c) ??
              byNormalizedLabel.get(normalizeLabelForMatch(c)),
          )
          .find(Boolean);
      }

      // 3) 兼容数字或字符串序号（index / pointIndex / no / seq / id="01" / "第1点"），自动区分 0-based 与 1-based
      if (!def) {
        const ordinal = extractRecordOrdinal(rec);
        if (ordinal !== null) {
          const resolvedIdx =
            ordinal === 0 || batchHasZeroIndex ? ordinal : ordinal - 1;
          if (resolvedIdx >= 0 && resolvedIdx < targetDefs.length) {
            def = targetDefs[resolvedIdx];
          }
        }
      }

      // 4) 标题/标签模糊匹配（仅在尚未命中的条目里挑最高分，防误配）
      if (!def) {
        let bestDef: (typeof targetDefs)[number] | undefined;
        let bestScore = 0;
        for (const cand of labelStrings) {
          const normCand = normalizeLabelForMatch(cand);
          if (normCand.length < 2) continue;
          for (const target of targetDefs) {
            if (seenIds.has(target.itemId)) continue;
            const score = computeFuzzySimilarity(normCand, target.normalizedLabel);
            if (score > bestScore) {
              bestScore = score;
              bestDef = target;
            }
          }
        }
        if (bestDef && bestScore > 0) {
          def = bestDef;
        }
      }

      if (!def || seenIds.has(def.itemId)) continue;
      const status = normalizeStatus(
        rec.status ?? rec.verdict ?? rec.rating ?? rec.result ?? rec.level,
        question.isEssay,
        rec.hit ?? rec.covered,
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
            : typeof rec.reason === "string"
              ? rec.reason
              : typeof rec.feedback === "string"
                ? rec.feedback
                : typeof rec.suggestion === "string"
                  ? rec.suggestion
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
