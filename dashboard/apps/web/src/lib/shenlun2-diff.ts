/**
 * 申论一稿 vs 二稿逐字 Diff 引擎（纯 TypeScript，零外部依赖）
 *
 * 按中文字符与连续拉丁/数字 token 切分，用 Myers/LCS 计算最小编辑序列，
 * 合并相邻同类型片段，输出可直接渲染的高亮段及字数压缩统计。
 */

export type ShenlunDiffKind = "equal" | "insert" | "delete";

export interface ShenlunDiffSegment {
  kind: ShenlunDiffKind;
  text: string;
}

export interface ShenlunDiffResult {
  segments: ShenlunDiffSegment[];
  beforeChars: number;
  afterChars: number;
  charDelta: number;
  insertedChars: number;
  deletedChars: number;
}

function tokenize(text: string): string[] {
  const tokens: string[] = [];
  const pattern = /[A-Za-z0-9.%]+|\s+|[\s\S]/gu;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    tokens.push(match[0]);
  }
  return tokens;
}

function nonSpaceLength(text: string): number {
  return text.replace(/\s+/g, "").length;
}

function pushSegment(
  segments: ShenlunDiffSegment[],
  kind: ShenlunDiffKind,
  text: string,
): void {
  if (!text) return;
  const prev = segments[segments.length - 1];
  if (prev && prev.kind === kind) {
    prev.text += text;
  } else {
    segments.push({ kind, text });
  }
}

function splitSentences(text: string): string[] {
  const units: string[] = [];
  const pattern = /[^\n。！？；]+[。！？；]?|\n+/gu;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    units.push(match[0]);
  }
  return units;
}

function lcsDiffTokens(
  tokensA: readonly string[],
  tokensB: readonly string[],
  segments: ShenlunDiffSegment[],
): void {
  const m = tokensA.length;
  const n = tokensB.length;
  if (m === 0 && n === 0) return;

  const dp: Int32Array[] = Array.from(
    { length: m + 1 },
    () => new Int32Array(n + 1),
  );
  for (let i = m - 1; i >= 0; i -= 1) {
    const row = dp[i]!;
    const nextRow = dp[i + 1]!;
    const tokenA = tokensA[i];
    for (let j = n - 1; j >= 0; j -= 1) {
      if (tokenA === tokensB[j]) {
        row[j] = (nextRow[j + 1] ?? 0) + 1;
      } else {
        const down = nextRow[j] ?? 0;
        const right = row[j + 1] ?? 0;
        row[j] = down >= right ? down : right;
      }
    }
  }

  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (tokensA[i] === tokensB[j]) {
      pushSegment(segments, "equal", tokensA[i]!);
      i += 1;
      j += 1;
    } else if ((dp[i + 1]?.[j] ?? 0) >= (dp[i]?.[j + 1] ?? 0)) {
      pushSegment(segments, "delete", tokensA[i]!);
      i += 1;
    } else {
      pushSegment(segments, "insert", tokensB[j]!);
      j += 1;
    }
  }
  while (i < m) {
    pushSegment(segments, "delete", tokensA[i]!);
    i += 1;
  }
  while (j < n) {
    pushSegment(segments, "insert", tokensB[j]!);
    j += 1;
  }
}

export function diffShenlunDrafts(
  before: string,
  after: string,
): ShenlunDiffResult {
  const a = tokenize(before);
  const b = tokenize(after);

  // 裁剪公共前后缀，显著缩小长文（1200字大作文）DP 矩阵
  let prefix = 0;
  const minLen = Math.min(a.length, b.length);
  while (prefix < minLen && a[prefix] === b[prefix]) {
    prefix += 1;
  }
  let suffix = 0;
  while (
    suffix < minLen - prefix &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  ) {
    suffix += 1;
  }

  const midA = a.slice(prefix, a.length - suffix);
  const midB = b.slice(prefix, b.length - suffix);

  const segments: ShenlunDiffSegment[] = [];
  if (prefix > 0) {
    pushSegment(segments, "equal", a.slice(0, prefix).join(""));
  }

  const m = midA.length;
  const n = midB.length;

  // 极端长文保护：若中间差异超过阈值，按句/行级切分运行 LCS，避免整段全删全增或 O(mn) 卡顿
  if (m * n > 4_000_000) {
    const sentA = splitSentences(midA.join(""));
    const sentB = splitSentences(midB.join(""));
    if (sentA.length * sentB.length <= 4_000_000) {
      lcsDiffTokens(sentA, sentB, segments);
    } else {
      if (m > 0) pushSegment(segments, "delete", midA.join(""));
      if (n > 0) pushSegment(segments, "insert", midB.join(""));
    }
  } else if (m > 0 || n > 0) {
    lcsDiffTokens(midA, midB, segments);
  }

  if (suffix > 0) {
    pushSegment(segments, "equal", a.slice(a.length - suffix).join(""));
  }

  let insertedChars = 0;
  let deletedChars = 0;
  for (const seg of segments) {
    if (seg.kind === "insert") insertedChars += nonSpaceLength(seg.text);
    if (seg.kind === "delete") deletedChars += nonSpaceLength(seg.text);
  }

  const beforeChars = nonSpaceLength(before);
  const afterChars = nonSpaceLength(after);

  return {
    segments,
    beforeChars,
    afterChars,
    charDelta: afterChars - beforeChars,
    insertedChars,
    deletedChars,
  };
}

export type RevisionRedLineStatus =
  | "recovered"
  | "stayed-ok"
  | "still-over"
  | "newly-over"
  | "none";

export interface RevisionEvolutionSummary {
  beforeChars: number;
  afterChars: number;
  charDelta: number;
  beforeCells: number;
  afterCells: number;
  cellsDelta: number;
  wordLimitMax: number | null;
  redLineStatus: RevisionRedLineStatus;
  beforeHitCount: number;
  afterHitCount: number;
  totalItems: number;
  coverageSource: "reviewed" | "clue-preview" | "none";
  beforeCoveragePct: number | null;
  afterCoveragePct: number | null;
  coverageDeltaPct: number | null;
  beforeAiScore: number | null;
  afterAiScore: number | null;
  aiScoreDelta: number | null;
}

/**
 * 计算一稿 → 二稿「命中率 + 压字控格」双维进化统计（跃迁 #3）。
 */
export function computeRevisionEvolution(input: {
  beforeAttempt: { charCount: number; gridCells: number };
  afterAttempt: { charCount: number; gridCells: number };
  wordLimitMax: number | null;
  totalItems: number;
  beforeReviewed?: ReadonlyArray<{ status: string }>;
  afterReviewed?: ReadonlyArray<{ status: string }>;
  beforeClueHitCount?: number | null;
  afterClueHitCount?: number | null;
  beforeAiScore?: number | null;
  afterAiScore?: number | null;
}): RevisionEvolutionSummary {
  const beforeChars = Math.max(0, input.beforeAttempt.charCount);
  const afterChars = Math.max(0, input.afterAttempt.charCount);
  const beforeCells = Math.max(0, input.beforeAttempt.gridCells || beforeChars);
  const afterCells = Math.max(0, input.afterAttempt.gridCells || afterChars);
  const limit = input.wordLimitMax && input.wordLimitMax > 0 ? input.wordLimitMax : null;

  let redLineStatus: RevisionRedLineStatus = "none";
  if (limit !== null) {
    const beforeOver = beforeCells > limit;
    const afterOver = afterCells > limit;
    if (beforeOver && !afterOver) redLineStatus = "recovered";
    else if (!beforeOver && !afterOver) redLineStatus = "stayed-ok";
    else if (beforeOver && afterOver) redLineStatus = "still-over";
    else redLineStatus = "newly-over";
  }

  const countHits = (rows: ReadonlyArray<{ status: string }>) =>
    rows.filter((r) => r.status === "covered" || r.status === "strong").length;

  let coverageSource: RevisionEvolutionSummary["coverageSource"] = "none";
  let beforeHitCount = 0;
  let afterHitCount = 0;
  const totalItems = Math.max(0, input.totalItems);

  if (
    totalItems > 0 &&
    input.beforeReviewed &&
    input.beforeReviewed.length > 0 &&
    input.afterReviewed &&
    input.afterReviewed.length > 0
  ) {
    coverageSource = "reviewed";
    beforeHitCount = countHits(input.beforeReviewed);
    afterHitCount = countHits(input.afterReviewed);
  } else if (
    totalItems > 0 &&
    typeof input.beforeClueHitCount === "number" &&
    typeof input.afterClueHitCount === "number"
  ) {
    coverageSource = "clue-preview";
    beforeHitCount = input.beforeClueHitCount;
    afterHitCount = input.afterClueHitCount;
  }

  const beforeCoveragePct =
    coverageSource !== "none" && totalItems > 0
      ? Math.round((beforeHitCount / totalItems) * 100)
      : null;
  const afterCoveragePct =
    coverageSource !== "none" && totalItems > 0
      ? Math.round((afterHitCount / totalItems) * 100)
      : null;
  const coverageDeltaPct =
    beforeCoveragePct !== null && afterCoveragePct !== null
      ? afterCoveragePct - beforeCoveragePct
      : null;

  const beforeAiScore =
    typeof input.beforeAiScore === "number" && Number.isFinite(input.beforeAiScore)
      ? input.beforeAiScore
      : null;
  const afterAiScore =
    typeof input.afterAiScore === "number" && Number.isFinite(input.afterAiScore)
      ? input.afterAiScore
      : null;

  return {
    beforeChars,
    afterChars,
    charDelta: afterChars - beforeChars,
    beforeCells,
    afterCells,
    cellsDelta: afterCells - beforeCells,
    wordLimitMax: limit,
    redLineStatus,
    beforeHitCount,
    afterHitCount,
    totalItems,
    coverageSource,
    beforeCoveragePct,
    afterCoveragePct,
    coverageDeltaPct,
    beforeAiScore,
    afterAiScore,
    aiScoreDelta:
      beforeAiScore !== null && afterAiScore !== null
        ? Math.round((afterAiScore - beforeAiScore) * 10) / 10
        : null,
  };
}
