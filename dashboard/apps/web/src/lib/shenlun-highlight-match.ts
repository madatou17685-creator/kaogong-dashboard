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

export interface HighlightPointGroup {
  pointId: string;
  hit: boolean;
  hitCandidates: ShenlunMethodCandidate[];
  otherCandidates: ShenlunMethodCandidate[];
  primaryCandidate: ShenlunMethodCandidate;
}

export interface HighlightMatchResult {
  /** 按独立采分点（pointId）汇总后的总采分点数（与审题 pointCountRange 一致） */
  totalPoints: number;
  /** 至少命中 1 条候选句的独立采分点数 */
  hitPointCount: number;
  /** 完全未命中的独立采分点数 */
  missedPointCount: number;
  /** 按独立采分点聚合后的明细（每点 1 组） */
  pointGroups: HighlightPointGroup[];
  /** 命中的正向候选句列表 */
  hitPointCandidates: ShenlunMethodCandidate[];
  /** 仅包含完全未命中采分点的代表句（每漏 1 个点展示 1 条，不再对已命中点的同点其他句报漏） */
  missedPointCandidates: ShenlunMethodCandidate[];
  hitTrapCandidates: ShenlunMethodCandidate[];
  gradedHighlights: GradedUserHighlight[];
  /** 按独立采分点口径计算的命中率（hitPointCount / totalPoints * 100） */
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
  const hitTrapCandidates = candidates.filter(
    (c) => (c.trap !== null || c.pointId === null) && hitTrapIds.has(c.candidateId),
  );

  // 按独立采分点（pointId）聚合计分，避免同点拆成多条原句导致分母虚高（如 35 条候选句 vs 6 个采分点）
  const groupedByPoint = new Map<string, ShenlunMethodCandidate[]>();
  for (const cand of pointCandidates) {
    const pid = cand.pointId!;
    const list = groupedByPoint.get(pid) ?? [];
    list.push(cand);
    groupedByPoint.set(pid, list);
  }

  const pointGroups: HighlightPointGroup[] = [];
  for (const [pointId, cands] of groupedByPoint.entries()) {
    const hitCands = cands.filter((c) => hitPointIds.has(c.candidateId));
    const otherCands = cands.filter((c) => !hitPointIds.has(c.candidateId));
    pointGroups.push({
      pointId,
      hit: hitCands.length > 0,
      hitCandidates: hitCands,
      otherCandidates: otherCands,
      primaryCandidate: hitCands[0] ?? cands[0]!,
    });
  }

  const hitPointCount = pointGroups.filter((g) => g.hit).length;
  const missedPointCount = pointGroups.length - hitPointCount;
  // 仅对「整点完全未命中」的采分点取 1 条代表句报漏，不对已命中采分点的同点其余句子误报漏点
  const missedPointCandidates = pointGroups
    .filter((g) => !g.hit)
    .map((g) => g.primaryCandidate);

  const totalPoints = pointGroups.length;
  const hitRate =
    totalPoints > 0 ? Math.round((hitPointCount / totalPoints) * 100) : 100;

  return {
    totalPoints,
    hitPointCount,
    missedPointCount,
    pointGroups,
    hitPointCandidates,
    missedPointCandidates,
    hitTrapCandidates,
    gradedHighlights,
    hitRate,
  };
}
