import type { ShenlunMethodCandidate } from "@kg/tutorial/shenlun-method-model";

export interface HighlightMaterialLike {
  materialId: string;
  paragraphs: ReadonlyArray<{
    paragraphId: string;
    text: string;
  }>;
}

export interface UserMaterialHighlight {
  id: string;
  materialId: string;
  paragraphId: string;
  start: number;
  end: number;
  quote: string;
}

export interface CandidateSpan {
  start: number;
  end: number;
  candidate: ShenlunMethodCandidate;
}

export type GradedHighlightKind = "hit" | "trap" | "neutral";

export interface GradedUserHighlight {
  highlight: UserMaterialHighlight;
  kind: GradedHighlightKind;
  matchedCandidateId: string | null;
  note: string | null;
}

export interface HighlightMatchResult {
  totalPoints: number;
  hitPointCandidates: ShenlunMethodCandidate[];
  missedPointCandidates: ShenlunMethodCandidate[];
  hitTrapCandidates: ShenlunMethodCandidate[];
  gradedHighlights: GradedUserHighlight[];
  hitRate: number;
}

/**
 * 在段落原文中定位候选取证句的起止下标：
 * 优先精确 indexOf；若因空白字符差异未命中，再做去空白索引映射回原字符串位置。
 */
export function findCandidateSpanInParagraph(
  paragraphText: string,
  quote: string,
): { start: number; end: number } | null {
  const trimmed = quote.trim();
  if (!trimmed) return null;

  const exactIdx = paragraphText.indexOf(trimmed);
  if (exactIdx >= 0) {
    return { start: exactIdx, end: exactIdx + trimmed.length };
  }

  // 去空白映射回退
  const compactChars: string[] = [];
  const origIndices: number[] = [];
  for (let i = 0; i < paragraphText.length; i += 1) {
    const ch = paragraphText[i]!;
    if (!/\s/u.test(ch)) {
      compactChars.push(ch);
      origIndices.push(i);
    }
  }
  const compactPara = compactChars.join("");
  const compactQuote = trimmed.replace(/\s+/gu, "");
  if (!compactQuote) return null;

  const compactIdx = compactPara.indexOf(compactQuote);
  if (compactIdx < 0) return null;

  const start = origIndices[compactIdx]!;
  const end = origIndices[compactIdx + compactQuote.length - 1]! + 1;
  return { start, end };
}

function spansOverlapMatch(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number,
): number {
  const overlap = Math.min(aEnd, bEnd) - Math.max(aStart, bStart);
  if (overlap <= 0) return 0;
  const minLen = Math.max(1, Math.min(aEnd - aStart, bEnd - bStart));
  const threshold = Math.min(3, Math.max(1, Math.ceil(minLen * 0.5)));
  if (overlap >= threshold || overlap / minLen >= 0.3) {
    return overlap;
  }
  return 0;
}

/**
 * 申论「纯白原文自由划线找点」字符重叠比对引擎（零选择题、零模型依赖）
 * 将用户在给定资料段落中手动划出的高亮区间，与句级方法模型中的有效采分句与陷阱句做区间重合判别。
 */
export function matchUserHighlightsToModel(
  userHighlights: readonly UserMaterialHighlight[],
  materials: readonly HighlightMaterialLike[],
  candidates: readonly ShenlunMethodCandidate[],
): HighlightMatchResult {
  const paraTextMap = new Map<string, string>();
  for (const mat of materials) {
    for (const para of mat.paragraphs) {
      paraTextMap.set(`${mat.materialId}:${para.paragraphId}`, para.text);
    }
  }

  const candidateSpansByPara = new Map<string, CandidateSpan[]>();
  const pointCandidates: ShenlunMethodCandidate[] = [];

  for (const cand of candidates) {
    const isPoint = cand.pointId !== null && cand.trap === null;
    if (isPoint) pointCandidates.push(cand);

    const key = `${cand.materialId}:${cand.paragraphId}`;
    const paraText = paraTextMap.get(key);
    if (!paraText) continue;
    const span = findCandidateSpanInParagraph(paraText, cand.quote);
    if (!span) continue;
    const list = candidateSpansByPara.get(key) ?? [];
    list.push({ start: span.start, end: span.end, candidate: cand });
    candidateSpansByPara.set(key, list);
  }

  const hitPointIds = new Set<string>();
  const hitTrapIds = new Set<string>();
  const gradedHighlights: GradedUserHighlight[] = [];

  for (const h of userHighlights) {
    const key = `${h.materialId}:${h.paragraphId}`;
    const spans = candidateSpansByPara.get(key) ?? [];

    let bestPointMatch: { cand: ShenlunMethodCandidate; overlap: number } | null =
      null;
    let bestTrapMatch: { cand: ShenlunMethodCandidate; overlap: number } | null =
      null;

    for (const sp of spans) {
      const ov = spansOverlapMatch(h.start, h.end, sp.start, sp.end);
      if (ov <= 0) continue;
      const isPoint = sp.candidate.pointId !== null && sp.candidate.trap === null;
      if (isPoint) {
        hitPointIds.add(sp.candidate.candidateId);
        if (!bestPointMatch || ov > bestPointMatch.overlap) {
          bestPointMatch = { cand: sp.candidate, overlap: ov };
        }
      } else {
        hitTrapIds.add(sp.candidate.candidateId);
        if (!bestTrapMatch || ov > bestTrapMatch.overlap) {
          bestTrapMatch = { cand: sp.candidate, overlap: ov };
        }
      }
    }

    if (bestPointMatch) {
      gradedHighlights.push({
        highlight: h,
        kind: "hit",
        matchedCandidateId: bestPointMatch.cand.candidateId,
        note: bestPointMatch.cand.note,
      });
    } else if (bestTrapMatch) {
      gradedHighlights.push({
        highlight: h,
        kind: "trap",
        matchedCandidateId: bestTrapMatch.cand.candidateId,
        note: bestTrapMatch.cand.note,
      });
    } else {
      gradedHighlights.push({
        highlight: h,
        kind: "neutral",
        matchedCandidateId: null,
        note: null,
      });
    }
  }

  const hitPointCandidates = pointCandidates.filter((c) =>
    hitPointIds.has(c.candidateId),
  );
  const missedPointCandidates = pointCandidates.filter(
    (c) => !hitPointIds.has(c.candidateId),
  );
  const hitTrapCandidates = candidates.filter(
    (c) => (c.trap !== null || c.pointId === null) && hitTrapIds.has(c.candidateId),
  );

  const totalPoints = pointCandidates.length;
  const hitRate =
    totalPoints > 0
      ? Math.round((hitPointCandidates.length / totalPoints) * 100)
      : 100;

  return {
    totalPoints,
    hitPointCandidates,
    missedPointCandidates,
    hitTrapCandidates,
    gradedHighlights,
    hitRate,
  };
}
