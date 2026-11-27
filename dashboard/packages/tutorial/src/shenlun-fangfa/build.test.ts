import assert from "node:assert/strict";
import test from "node:test";
import {
  buildShenlunFangfaContent,
  validateShenlunFangfaContent,
} from "./build.ts";

test("申论 2.0 方法手册：4 章 18 页、零旧交互块、含江浙粤高频专题", () => {
  const { pages, outline } = buildShenlunFangfaContent();
  const problems = validateShenlunFangfaContent({ pages, outline });
  assert.deepEqual(problems, []);
  assert.equal(pages.length, 18);
  assert.equal(outline.toc.length, 4);
  assert.equal(outline.defaultPageId, "slm-01");

  const retired = new Set([
    "shenlun-guided",
    "shenlun-workbench",
    "shenlun-error-checklist",
    "shenlun-plan-checklist",
  ]);
  for (const page of pages) {
    for (const block of page.blocks) {
      assert.equal(
        retired.has(block.type),
        false,
        `${page.id} 不应再包含已退场块 ${block.type}`,
      );
    }
  }

  const p16 = pages.find((p) => p.id === "slm-16");
  const p17 = pages.find((p) => p.id === "slm-17");
  const p18 = pages.find((p) => p.id === "slm-18");
  assert.ok(p16?.title.includes("短评"));
  assert.ok(p17?.title.includes("一段话"));
  assert.ok(p18?.title.includes("广东"));
});
