import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  advanceSessionQueue,
  buildClozeText,
  computeNextSrsEntry,
  evaluatePhraseRecall,
  getArsenalCardDaysUntilDue,
  getArsenalCardStabilityDays,
  isArsenalCardDue,
  isArsenalCardMastered,
  isFlashcardBackDuplicateOfInsert,
  nextFlashcardIndexAfterRate,
  previewArsenalSrsIntervals,
  sortArsenalFlashcardDeck,
  type ArsenalSrsEntry,
} from "./shenlun-arsenal-srs.ts";
import { SHENLUN_ARSENAL_CARDS } from "@kg/tutorial/shenlun-arsenal";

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

  it("unifies mastery truth with srsMap without split-brain", () => {
    const srsMap: Record<string, ArsenalSrsEntry> = {
      strong: { dueAt: now + 4 * dayMs, intervalDays: 4, level: 2 },
      hard: { dueAt: now + 2 * dayMs, intervalDays: 2, level: 1 },
      expired: { dueAt: now - 1000, intervalDays: 4, level: 2 },
      again: { dueAt: now, intervalDays: 0, level: 0 },
    };
    const legacy = new Set<string>(["legacy-only", "again", "hard"]);

    assert.equal(isArsenalCardMastered("strong", srsMap, legacy, now), true);
    assert.equal(isArsenalCardMastered("hard", srsMap, legacy, now), false);
    assert.equal(isArsenalCardMastered("expired", srsMap, legacy, now), false);
    assert.equal(isArsenalCardMastered("again", srsMap, legacy, now), false);
    assert.equal(isArsenalCardMastered("legacy-only", srsMap, legacy, now), true);

    const gAgain = computeNextSrsEntry(undefined, "again", now);
    const gHard = computeNextSrsEntry(undefined, "hard", now);
    const g1 = computeNextSrsEntry(undefined, "good", now);
    const gEasy = computeNextSrsEntry(undefined, "easy", now);
    assert.equal(gAgain.intervalDays, 0);
    assert.equal(gAgain.level, 0);
    assert.ok(gHard.intervalDays >= 1);
    assert.ok(g1.intervalDays >= gHard.intervalDays);
    assert.ok(gEasy.intervalDays > g1.intervalDays);
    assert.equal(g1.level, 2);
    assert.ok(g1.fsrs);
    assert.ok((g1.stabilityDays ?? 0) > 0);

    // 按期二次评「记牢」，间隔与记忆稳定度严格增长
    const g2 = computeNextSrsEntry(g1, "good", now + g1.intervalDays * dayMs);
    assert.ok(g2.intervalDays > g1.intervalDays);
    assert.ok((g2.stabilityDays ?? 0) > (g1.stabilityDays ?? 0));
    assert.equal(g2.level, 3);
  });

  it("migrates legacy entries without fsrs field and clamps intervals near exam date", () => {
    const legacyEntry: ArsenalSrsEntry = {
      dueAt: now + 8 * dayMs,
      intervalDays: 8,
      level: 3,
    };
    assert.equal(getArsenalCardStabilityDays(legacyEntry, now), 8);
    assert.equal(getArsenalCardDaysUntilDue(legacyEntry, now), 8);

    const nextFromLegacy = computeNextSrsEntry(
      legacyEntry,
      "good",
      now + 8 * dayMs,
    );
    assert.ok(nextFromLegacy.fsrs);
    assert.ok(nextFromLegacy.intervalDays > 8);

    const examIso = new Date(now + 10 * dayMs).toISOString().slice(0, 10);
    const clamped = computeNextSrsEntry(legacyEntry, "easy", now, {
      examDate: examIso,
    });
    assert.ok(clamped.intervalDays < 10);
    const previews = previewArsenalSrsIntervals(legacyEntry, now, {
      examDate: examIso,
    });
    assert.equal(previews.again.intervalDays, 0);
    assert.ok(previews.easy.intervalDays < 10);
    assert.ok(previews.good.intervalDays <= previews.easy.intervalDays);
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

  it("re-queues 'again' cards 2 slots ahead without losing them or looping immediately", () => {
    assert.deepEqual(
      advanceSessionQueue(["c1", "c2", "c3", "c4"], "c1", "again", false),
      ["c2", "c3", "c1", "c4"],
    );
    assert.deepEqual(
      advanceSessionQueue(["c1", "c2"], "c1", "again", false),
      ["c2", "c1"],
    );
    assert.deepEqual(
      advanceSessionQueue(["c1", "c2", "c3"], "c1", "good", false),
      ["c2", "c3"],
    );
    assert.deepEqual(
      advanceSessionQueue(["c1", "c2", "c3"], "c1", "good", true),
      ["c2", "c3", "c1"],
    );
    assert.deepEqual(
      advanceSessionQueue(["c1", "c2", "c3"], "c1", "easy", false),
      ["c2", "c3"],
    );
  });

  it("never mangles 【...】 placeholders in buildClozeText and scores active phrase recall", () => {
    const sample = "【首句切入：浓缩材料】推动“两业融合”落地，筑牢【核心主题】根基。";
    const clozed = buildClozeText(sample);
    assert.ok(clozed.includes("【首句切入：浓缩材料】"));
    assert.ok(clozed.includes("【核心主题】"));
    assert.ok(!clozed.includes("【【"));
    assert.ok(clozed.includes("“ ____ ”"));

    const evalRes = evaluatePhraseRecall(
      "打破数据壁垒，实现政务服务一网通办",
      "打破数据壁垒、推动业务协同，实现政务服务“一网通办”",
    );
    assert.ok(evalRes.matchedTokens.length >= 2);
    assert.ok(evalRes.ratio >= 0.5);
  });

  it("does not skip the next card when rating hard/good removes the current card", () => {
    assert.equal(
      nextFlashcardIndexAfterRate({
        currentIndex: 1,
        deckLengthBefore: 5,
        removedFromDeck: true,
      }),
      1,
    );
    assert.equal(
      nextFlashcardIndexAfterRate({
        currentIndex: 4,
        deckLengthBefore: 5,
        removedFromDeck: true,
      }),
      0,
    );
    assert.equal(
      nextFlashcardIndexAfterRate({
        currentIndex: 1,
        deckLengthBefore: 5,
        removedFromDeck: false,
      }),
      2,
    );
  });

  it("upgrades all 56 non-gongwen phrase cards with distinct demo & shorter before/after contrast and deduplicates flipped cards (P1-9)", () => {
    const phraseSrsCards = SHENLUN_ARSENAL_CARDS.filter(
      (c) => c.category === "phrase-convert" && c.srsEligible === true,
    );
    assert.equal(phraseSrsCards.length, 56);
    for (const card of phraseSrsCards) {
      assert.ok(
        card.examSentenceDemo && card.examSentenceDemo.trim().length >= 16,
        `${card.id} missing examSentenceDemo`,
      );
      assert.ok(card.beforeAfterContrast, `${card.id} missing beforeAfterContrast`);
      const bLen = card.beforeAfterContrast.bloated.replace(/\s+/gu, "").length;
      const cLen = card.beforeAfterContrast.compact.replace(/\s+/gu, "").length;
      assert.ok(
        cLen < bLen,
        `${card.id} beforeAfterContrast compact (${cLen}) should be shorter than bloated (${bLen})`,
      );
    }

    // 任意没有 examSentenceDemo 的卡片，不应同时展示重复的 flashcardBack 与 insertText
    const remainingDupes = SHENLUN_ARSENAL_CARDS.filter(
      (c) =>
        !c.beforeAfterContrast &&
        !c.examSentenceDemo &&
        isFlashcardBackDuplicateOfInsert(c.flashcardBack, c.insertText),
    );
    // 24 组公文/短评衔接卡在渲染层会被去重 helper 跳过第二框
    assert.ok(
      remainingDupes.every((c) => c.category === "phrase-convert"),
      `Unexpected duplicate non-phrase cards: ${remainingDupes.map((c) => c.id).join(", ")}`,
    );
    assert.equal(
      isFlashcardBackDuplicateOfInsert(
        "推动两业融合（适用：产业转型题）",
        "推动两业融合",
      ),
      true,
    );
    assert.equal(
      isFlashcardBackDuplicateOfInsert(
        "关键改刀：\n• 删去举例数字",
        "构建全生命周期接力式金融服务体系。",
      ),
      false,
    );
  });
});
