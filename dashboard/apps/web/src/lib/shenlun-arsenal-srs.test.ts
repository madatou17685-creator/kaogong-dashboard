import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isArsenalCardDue,
  nextFlashcardIndexAfterRate,
  sortArsenalFlashcardDeck,
  type ArsenalSrsEntry,
} from "./shenlun-arsenal-srs.ts";

describe("shenlun-arsenal SRS flashcard scheduling", () => {
  const now = 1_800_000_000_000;
  const dayMs = 86_400_000;

  it("keeps 'again' (level=0) cards due even if dueAt is slightly newer than nowTs", () => {
    const srsMap: Record<string, ArsenalSrsEntry> = {
      a1: { dueAt: now + 5_000, intervalDays: 0, level: 0 },
      a2: { dueAt: now + 2 * dayMs, intervalDays: 2, level: 1 },
      a3: { dueAt: now - 10_000, intervalDays: 4, level: 2 },
    };
    const mastered = new Set<string>(["m1"]);

    assert.equal(isArsenalCardDue("a1", srsMap, mastered, now), true);
    assert.equal(isArsenalCardDue("a2", srsMap, mastered, now), false);
    assert.equal(isArsenalCardDue("a3", srsMap, mastered, now), true);
    assert.equal(isArsenalCardDue("new1", srsMap, mastered, now), true);
    assert.equal(isArsenalCardDue("m1", srsMap, mastered, now), false);
  });

  it("prioritizes due review cards ahead of unseen cards and future cards last", () => {
    const cards = [
      { id: "new-1" },
      { id: "future-1" },
      { id: "due-newer" },
      { id: "new-2" },
      { id: "due-older" },
    ];
    const srsMap: Record<string, ArsenalSrsEntry> = {
      "future-1": { dueAt: now + 3 * dayMs, intervalDays: 3, level: 1 },
      "due-newer": { dueAt: now - 1_000, intervalDays: 2, level: 1 },
      "due-older": { dueAt: now - 2 * dayMs, intervalDays: 4, level: 2 },
    };
    const sorted = sortArsenalFlashcardDeck(cards, srsMap, now).map((c) => c.id);
    assert.deepEqual(sorted, [
      "due-older",
      "due-newer",
      "new-1",
      "new-2",
      "future-1",
    ]);
  });

  it("does not skip the next card when rating hard/good removes the current card", () => {
    // 5 cards in due deck, currently at index 1, rated good -> removed, next card shifts to index 1
    assert.equal(
      nextFlashcardIndexAfterRate({
        currentIndex: 1,
        deckLengthBefore: 5,
        removedFromDeck: true,
      }),
      1,
    );
    // Last card in due deck removed -> wraps cleanly to 0
    assert.equal(
      nextFlashcardIndexAfterRate({
        currentIndex: 4,
        deckLengthBefore: 5,
        removedFromDeck: true,
      }),
      0,
    );
    // Rated 'again' (stays in deck) -> advances to next card
    assert.equal(
      nextFlashcardIndexAfterRate({
        currentIndex: 1,
        deckLengthBefore: 5,
        removedFromDeck: false,
      }),
      2,
    );
  });
});
