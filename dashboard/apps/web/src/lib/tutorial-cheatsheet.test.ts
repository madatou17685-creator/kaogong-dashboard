import test from "node:test";
import assert from "node:assert/strict";
import { getTutorialCheatsheet } from "./tutorial-cheatsheet.ts";

test("tuxing 速查：7 节，每节都有非空行", () => {
  const sections = getTutorialCheatsheet("tuxing");
  assert.equal(sections.length, 7);
  for (const section of sections) {
    assert.ok(section.id.length > 0);
    assert.ok(section.title.length > 0);
    assert.ok(section.rows.length > 0, `${section.id} rows 为空`);
    for (const row of section.rows) {
      assert.ok(row.left.trim().length > 0, `${section.id} left 为空`);
      assert.ok(row.right.trim().length > 0, `${section.id} right 为空`);
    }
  }
});

test("未知教程速查返回空数组", () => {
  assert.deepEqual(getTutorialCheatsheet("not-a-tutorial"), []);
});
