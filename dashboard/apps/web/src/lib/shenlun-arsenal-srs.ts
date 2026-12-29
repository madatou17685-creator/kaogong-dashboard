import {
  migrateLegacyArsenalToFsrsCard,
  roundFsrsMetric,
  scheduleArsenalFsrsCard,
  type FsrsRatingName,
  type SerializedFsrsCard,
} from "@kg/db/fsrs";

export type ArsenalSrsQuality = FsrsRatingName;

export interface ArsenalSrsEntry {
  dueAt: number;
  intervalDays: number;
  level: number;
  fsrs?: SerializedFsrsCard;
  stabilityDays?: number;
  difficulty?: number;
  lapses?: number;
}

const DAY_MS = 86_400_000;

/**
 * 读取卡片当前的记忆稳定度（单位：天）；旧格式记录自动按历史间隔平滑估算，零写入副作用。
 */
export function getArsenalCardStabilityDays(
  entry: ArsenalSrsEntry | undefined,
  nowTs: number,
): number | null {
  if (!entry) return null;
  if (
    typeof entry.stabilityDays === "number" &&
    Number.isFinite(entry.stabilityDays)
  ) {
    return roundFsrsMetric(entry.stabilityDays);
  }
  if (entry.fsrs && Number.isFinite(entry.fsrs.stability)) {
    return roundFsrsMetric(entry.fsrs.stability);
  }
  const migrated = migrateLegacyArsenalToFsrsCard(entry, nowTs);
  return roundFsrsMetric(migrated.stability);
}

/**
 * 预计距下次复习剩余天数（0 表示今日到期或生疏重测，null 表示尚未进入排期）。
 */
export function getArsenalCardDaysUntilDue(
  entry: ArsenalSrsEntry | undefined,
  nowTs: number,
): number | null {
  if (!entry) return null;
  if (entry.level === 0 || entry.dueAt <= nowTs) return 0;
  return Math.max(1, Math.ceil((entry.dueAt - nowTs) / DAY_MS));
}

/**
 * 统一判断一张卡片是否处于「已记牢」状态（消除 masteredSet 与 srsMap 分裂）：
 * - 若已有 SRS 记录：以 srsMap 为唯一真相，须达到 level >= 2（评过「记牢」）且尚未到期；
 * - 若尚无 SRS 记录：回退兼容历史手动勾选的 legacyMasteredSet。
 */
export function isArsenalCardMastered(
  id: string,
  srsMap: Readonly<Record<string, ArsenalSrsEntry | undefined>>,
  legacyMasteredSet: ReadonlySet<string>,
  nowTs: number,
): boolean {
  const entry = srsMap[id];
  if (entry) {
    return entry.level >= 2 && entry.dueAt > nowTs;
  }
  return legacyMasteredSet.has(id);
}

/**
 * 判断一张武器卡当前是否需要复习：
 * - 从未进过 SRS：未标记掌握即视为待背
 * - 已进过 SRS：level===0（标记“生疏”）或到期时间 <= nowTs 即视为到期
 */
export function isArsenalCardDue(
  id: string,
  srsMap: Readonly<Record<string, ArsenalSrsEntry | undefined>>,
  masteredSet: ReadonlySet<string>,
  nowTs: number,
): boolean {
  const entry = srsMap[id];
  if (!entry) return !masteredSet.has(id);
  return entry.level === 0 || entry.dueAt <= nowTs;
}

/** 使用 ts-fsrs 计算下一次间隔调度状态（向后兼容旧版无 fsrs 字段条目） */
export function computeNextSrsEntry(
  prev: ArsenalSrsEntry | undefined,
  quality: ArsenalSrsQuality,
  nowTs: number,
  options?: { examDate?: string | null },
): ArsenalSrsEntry {
  const scheduled = scheduleArsenalFsrsCard(prev, quality, nowTs, options);
  return {
    dueAt: scheduled.dueAt,
    intervalDays: scheduled.intervalDays,
    level: scheduled.level,
    fsrs: scheduled.fsrs,
    stabilityDays: scheduled.stabilityDays,
    difficulty: scheduled.difficulty,
    lapses: scheduled.lapses,
  };
}

/** 预览四档评分（生疏 / 模糊 / 记牢 / 秒背）在 FSRS 下的预计间隔与记忆稳定度 */
export function previewArsenalSrsIntervals(
  prev: ArsenalSrsEntry | undefined,
  nowTs: number,
  options?: { examDate?: string | null },
): Record<
  ArsenalSrsQuality,
  { intervalDays: number; stabilityDays: number }
> {
  const qualities: readonly ArsenalSrsQuality[] = [
    "again",
    "hard",
    "good",
    "easy",
  ];
  const out = {} as Record<
    ArsenalSrsQuality,
    { intervalDays: number; stabilityDays: number }
  >;
  for (const q of qualities) {
    const next = computeNextSrsEntry(prev, q, nowTs, options);
    out[q] = {
      intervalDays: next.intervalDays,
      stabilityDays: next.stabilityDays ?? 0,
    };
  }
  return out;
}

/**
 * 闪卡队列排序：
 * 1. 已到期复习卡（含“生疏”重背卡）优先，桶内按 dueAt 升序（越久未背越靠前）；
 * 2. 未背过的新卡次之，保留原编排顺序；
 * 3. 尚未到期的未来复习卡垫后，桶内按 dueAt 升序。
 */
export function sortArsenalFlashcardDeck<T extends { id: string }>(
  cards: readonly T[],
  srsMap: Readonly<Record<string, ArsenalSrsEntry | undefined>>,
  nowTs: number,
): T[] {
  return cards
    .map((card, origIdx) => {
      const entry = srsMap[card.id];
      let bucket: number;
      let sortKey: number;
      if (entry && (entry.level === 0 || entry.dueAt <= nowTs)) {
        bucket = 0;
        sortKey = entry.dueAt;
      } else if (!entry) {
        bucket = 1;
        sortKey = origIdx;
      } else {
        bucket = 2;
        sortKey = entry.dueAt;
      }
      return { card, bucket, sortKey, origIdx };
    })
    .sort(
      (a, b) =>
        a.bucket - b.bucket || a.sortKey - b.sortKey || a.origIdx - b.origIdx,
    )
    .map((item) => item.card);
}

/**
 * 会话显式队列推进（彻底根治评「忘了」后跳题不重测 / 下标漂移问题）：
 * - 评「again（生疏）」：插回队列后第 2–3 位，确保短间隔内必重测，且不立即连弹同一张；
 * - 评「hard / good」：仅背待复习模式从本轮移出，浏览全部模式移至队尾。
 */
export function advanceSessionQueue(
  queue: readonly string[],
  currentId: string,
  quality: ArsenalSrsQuality,
  keepInQueue = false,
): string[] {
  const rest = queue.filter((id) => id !== currentId);
  if (quality === "again") {
    const reinsertAt = Math.min(rest.length, 2);
    return [
      ...rest.slice(0, reinsertAt),
      currentId,
      ...rest.slice(reinsertAt),
    ];
  }
  if (keepInQueue) {
    return [...rest, currentId];
  }
  return rest;
}

/**
 * 评分后的下一张闪卡下标（兼容旧调用方）：
 * - 当当前卡因评「模糊/记牢」从到期队列移除时，原下一张卡已前移至 currentIndex，不再 +1 以避免跳卡；
 * - 当当前卡保留在队列中（评「生疏」或全量浏览）时，推进到下一张。
 */
export function nextFlashcardIndexAfterRate(params: {
  currentIndex: number;
  deckLengthBefore: number;
  removedFromDeck: boolean;
}): number {
  const { currentIndex, deckLengthBefore, removedFromDeck } = params;
  if (deckLengthBefore <= 1) return 0;
  if (removedFromDeck) {
    const nextLen = deckLengthBefore - 1;
    return currentIndex >= nextLen ? 0 : currentIndex;
  }
  return (currentIndex + 1) % deckLengthBefore;
}

/**
 * 安全生成挖空自测文本：
 * - 保护原有【...】结构占位符不被切片或双重嵌套；
 * - 优先挖空引号内 2–14 字核心术语；无引号时隔句遮蔽非占位短语中段。
 */
export function buildClozeText(text: string): string {
  const placeholders: string[] = [];
  const protectedText = text.replace(/【[^】]*】/gu, (match) => {
    const token = `\uE000${placeholders.length}\uE001`;
    placeholders.push(match);
    return token;
  });

  let masked = protectedText.replace(/“([^”\uE000\uE001]{2,14})”/gu, "“ ____ ”");
  masked = masked.replace(/「([^」\uE000\uE001]{2,14})」/gu, "「 ____ 」");

  if (masked === protectedText) {
    const segs = protectedText.split(/([，。；、！？\n])/u);
    let idx = 0;
    masked = segs
      .map((seg) => {
        if (
          seg.length >= 6 &&
          !/^[，。；、！？\n]$/u.test(seg) &&
          !seg.includes("\uE000")
        ) {
          idx += 1;
          if (idx % 2 === 0) {
            return `${seg.slice(0, 2)} ____ ${seg.slice(-2)}`;
          }
        }
        return seg;
      })
      .join("");
  }

  return masked.replace(/\uE000(\d+)\uE001/gu, (_, i: string) => {
    return placeholders[Number(i)] ?? "";
  });
}

const PHRASE_STOP_FRAGMENTS = new Set([
  "推动",
  "推进",
  "实现",
  "坚持",
  "健全",
  "完善",
  "加强",
  "强化",
  "提升",
  "提高",
  "深化",
  "加快",
  "着力",
  "全面",
  "持续",
  "有效",
  "促进",
  "助力",
  "打造",
  "构建",
  "建立",
  "开展",
  "鼓励",
  "支持",
  "引导",
  "服务",
  "发展",
  "建设",
  "工作",
  "机制",
  "体系",
  "模式",
  "能力",
  "水平",
]);

/** 提取规范词中的实质采分短语（用于大白话→规范词主动默写即时核对） */
export function extractFormalKeyTokens(formal: string): string[] {
  const cleaned = formal
    .replace(/[（(][^）)]*[）)]/gu, " ")
    .replace(/[“”「」《》：:、，。；！？\s]+/gu, " ")
    .trim();
  const clauses = cleaned.split(" ").filter((c) => c.length >= 2);
  const tokens: string[] = [];
  const seen = new Set<string>();

  for (const clause of clauses) {
    const subParts = clause
      .split(/[与和及向从以在把让使为的之并而]/u)
      .filter((s) => s.length >= 2);
    const sourceParts = subParts.length > 0 ? subParts : [clause];
    for (const part of sourceParts) {
      const candidate = part.length <= 6 ? part : part.slice(0, 4);
      if (candidate.length >= 2 && !PHRASE_STOP_FRAGMENTS.has(candidate) && !seen.has(candidate)) {
        seen.add(candidate);
        tokens.push(candidate);
      }
    }
  }
  if (tokens.length === 0 && clauses.length > 0) {
    return clauses.slice(0, 3);
  }
  return tokens.slice(0, 5);
}

export interface PhraseRecallEvaluation {
  matchedTokens: string[];
  missingTokens: string[];
  totalTokens: number;
  ratio: number;
}

export function evaluatePhraseRecall(
  input: string,
  targetFormal: string,
): PhraseRecallEvaluation {
  const tokens = extractFormalKeyTokens(targetFormal);
  const normalizedInput = input.replace(/\s+/gu, "");
  const matchedTokens: string[] = [];
  const missingTokens: string[] = [];

  for (const token of tokens) {
    // 完整命中或 2 字核心词根命中（兼容同义词序如「降本增效」命中「降本」）
    const directHit = normalizedInput.includes(token);
    const stemHit =
      !directHit &&
      token.length >= 4 &&
      (normalizedInput.includes(token.slice(0, 2)) ||
        normalizedInput.includes(token.slice(-2)));
    if (directHit || stemHit) {
      matchedTokens.push(token);
    } else {
      missingTokens.push(token);
    }
  }

  return {
    matchedTokens,
    missingTokens,
    totalTokens: tokens.length,
    ratio: tokens.length > 0 ? matchedTokens.length / tokens.length : 0,
  };
}

/**
 * 渲染层去重（P1-9）：判断闪卡背面核心答案与「考场落地示范」是否高度重复，
 * 避免翻面后上下两张框堆叠几乎相同的一句话。
 */
export function isFlashcardBackDuplicateOfInsert(
  flashcardBack: string,
  insertText: string,
): boolean {
  const clean = (raw: string) =>
    raw
      .replace(/（(?:适用|出处)[：:][^）]*）/gu, "")
      .replace(/^(?:速记|示范|标准)[：:]/u, "")
      .replace(/[\s，。；：、！？“”‘’「」『』（）()·—\-…]/gu, "")
      .trim()
      .toLowerCase();

  const a = clean(flashcardBack);
  const b = clean(insertText);
  if (!a || !b) return true;
  if (a === b) return true;

  const shorter = Math.min(a.length, b.length);
  const longer = Math.max(a.length, b.length);
  if ((a.includes(b) || b.includes(a)) && shorter / longer >= 0.72) {
    return true;
  }

  if (shorter < 2) return false;
  const bigramsOf = (s: string) => {
    const out = new Set<string>();
    for (let i = 0; i <= s.length - 2; i += 1) out.add(s.slice(i, i + 2));
    return out;
  };
  const ga = bigramsOf(a);
  const gb = bigramsOf(b);
  let overlap = 0;
  for (const g of ga) {
    if (gb.has(g)) overlap += 1;
  }
  const dice = (2 * overlap) / (ga.size + gb.size);
  return dice >= 0.85;
}
