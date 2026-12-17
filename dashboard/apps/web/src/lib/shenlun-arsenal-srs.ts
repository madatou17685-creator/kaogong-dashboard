export interface ArsenalSrsEntry {
  dueAt: number;
  intervalDays: number;
  level: number;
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
 * 评分后的下一张闪卡下标：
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
