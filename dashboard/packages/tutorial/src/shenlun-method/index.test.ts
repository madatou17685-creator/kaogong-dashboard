import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  LEGACY_SLM_REDIRECT_MAP,
  PRIMARY_LESSON_FOR_ERROR_CAUSE,
  SHENLUN_CHEATSHEET_TABS,
  SHENLUN_METHOD_LESSONS,
  SHENLUN_METHOD_PARTS,
  getCheatsheetTabForQuestionType,
  getLessonsForErrorCause,
  getMicroPracticeBlocks,
  getShenlunMethodLesson,
  getShenlunMethodNeighbors,
  resolveShenlunMethodSlug,
  searchShenlunMethod,
} from "./index.ts";

describe("shenlun-method 2.0 curriculum invariants", () => {
  it("contains 4 parts and 15 unique lessons in sequential order", () => {
    assert.equal(SHENLUN_METHOD_PARTS.length, 4);
    assert.equal(SHENLUN_METHOD_LESSONS.length, 15);

    const slugs = new Set(SHENLUN_METHOD_LESSONS.map((l) => l.slug));
    assert.equal(slugs.size, 15);

    SHENLUN_METHOD_LESSONS.forEach((lesson, idx) => {
      assert.equal(lesson.code, String(idx + 1).padStart(2, "0"));
      assert.ok(lesson.keyTakeaways.length >= 2);
      assert.ok(lesson.relatedQuestions.length >= 2, `${lesson.slug} must link real questions`);
      for (const q of lesson.relatedQuestions) {
        assert.match(
          q.questionKey,
          /^(jiangsu-a|zhejiang-a|guangdong-(shishi|xianzhen))-\d{4}\/q[1-4]$/u,
        );
      }
    });
  });

  it("validates all micro-practice blocks have valid answers and unique option keys", () => {
    let totalPractice = 0;
    for (const lesson of SHENLUN_METHOD_LESSONS) {
      const blocks = getMicroPracticeBlocks(lesson);
      for (const mp of blocks) {
        totalPractice += 1;
        const keys = mp.options.map((o) => o.key);
        assert.equal(new Set(keys).size, keys.length, `${mp.id} duplicate option keys`);
        assert.ok(mp.answers.length >= 1, `${mp.id} missing answers`);
        for (const ans of mp.answers) {
          assert.ok(keys.includes(ans), `${mp.id} answer ${ans} not in options`);
        }
        if (mp.mode === "single") {
          assert.equal(mp.answers.length, 1, `${mp.id} single mode must have 1 answer`);
        }
      }
    }
    assert.ok(totalPractice >= 12);
  });

  it("maps every legacy slm-01..18 slug and every unified error cause to valid lessons", () => {
    for (let i = 1; i <= 18; i += 1) {
      const legacy = `slm-${String(i).padStart(2, "0")}`;
      assert.ok(LEGACY_SLM_REDIRECT_MAP[legacy], `missing legacy map for ${legacy}`);
      const resolved = resolveShenlunMethodSlug(legacy);
      assert.ok(resolved && getShenlunMethodLesson(resolved));
    }

    for (const [cause, slug] of Object.entries(PRIMARY_LESSON_FOR_ERROR_CAUSE)) {
      assert.ok(getShenlunMethodLesson(slug), `invalid primary lesson for ${cause}`);
      assert.ok(
        getLessonsForErrorCause(cause as keyof typeof PRIMARY_LESSON_FOR_ERROR_CAUSE).length >= 1,
      );
    }
  });

  it("provides 5 cheatsheet tabs, neighbor navigation, and search", () => {
    assert.equal(SHENLUN_CHEATSHEET_TABS.length, 5);
    assert.equal(getCheatsheetTabForQuestionType("公文写作"), "gongwen-format");
    assert.equal(getCheatsheetTabForQuestionType("综合写作"), "essay-skeleton");

    const first = getShenlunMethodNeighbors("01-audit-and-scoring");
    assert.equal(first.prev, null);
    assert.equal(first.next?.slug, "02-reading-and-signals");

    const hits = searchShenlunMethod("短评");
    assert.ok(hits.some((h) => h.slug === "08-zhejiang-short-review"));

    const gdHits = searchShenlunMethod("百千万");
    assert.ok(gdHits.some((h) => h.slug === "15-guangdong-exam-strategy"));
  });
});
