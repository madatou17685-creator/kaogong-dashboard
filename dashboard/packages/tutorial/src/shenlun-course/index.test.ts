import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PRIMARY_LESSON_FOR_ERROR_CAUSE } from "../shenlun-method/index.ts";
import {
  SHENLUN_COURSE_LESSONS,
  getShenlunCourseLesson,
} from "./index.ts";

describe("shenlun-course 3.0 routing & error-cause invariants", () => {
  it("resolves every PRIMARY_LESSON_FOR_ERROR_CAUSE target to a real 3.0 course lesson", () => {
    const validSlugs = new Set(SHENLUN_COURSE_LESSONS.map((l) => l.slug));
    for (const [cause, legacySlug] of Object.entries(PRIMARY_LESSON_FOR_ERROR_CAUSE)) {
      const resolved = getShenlunCourseLesson(legacySlug);
      assert.ok(
        resolved !== null && validSlugs.has(resolved.slug),
        `错因 ${cause} 对应的 ${legacySlug} 未能解析到有效新课节`,
      );
    }
  });
});
