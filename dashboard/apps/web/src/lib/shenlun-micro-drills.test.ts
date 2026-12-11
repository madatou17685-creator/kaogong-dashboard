import assert from "node:assert/strict";
import test from "node:test";
import { readShenlunMethodModel, readShenlunMethodModelManifest } from "@kg/tutorial/shenlun-method-model-io";
import type { ShenlunMethodModel } from "@kg/tutorial/shenlun-method-model";
import {
  buildShenlunMicroDrillPool,
  pickMicroDrillBatch,
} from "./shenlun-micro-drills.ts";

test("buildShenlunMicroDrillPool generates 4 skills from real 44 method models", () => {
  const mm = readShenlunMethodModelManifest();
  assert.ok(mm.data);
  const models: ShenlunMethodModel[] = [];
  for (const entry of mm.data.models) {
    const loaded = readShenlunMethodModel(entry.paperId, entry.questionId);
    if (loaded.data) models.push(loaded.data.model);
  }
  assert.equal(models.length, 44);

  const pool = buildShenlunMicroDrillPool(models);
  assert.ok(pool.trapHunt.length >= 40);
  assert.ok(pool.compress.length >= 60);
  assert.ok(pool.grouping.length >= 30);
  assert.ok(pool.gongwenFormat.length >= 15);

  const gdTrap = pool.trapHunt.filter((x) =>
    x.questionKey.startsWith("guangdong-"),
  );
  const gdGrouping = pool.grouping.filter((x) =>
    x.questionKey.startsWith("guangdong-"),
  );
  const gdGongwen = pool.gongwenFormat.filter((x) =>
    x.questionKey.startsWith("guangdong-"),
  );
  const zjGongwen = pool.gongwenFormat.filter((x) =>
    x.questionKey.startsWith("zhejiang-"),
  );
  const jsGongwen = pool.gongwenFormat.filter((x) =>
    x.questionKey.startsWith("jiangsu-"),
  );
  assert.ok(gdTrap.length >= 16);
  assert.ok(gdGrouping.length >= 12);
  assert.ok(gdGongwen.length >= 6);
  assert.ok(zjGongwen.length >= 5);
  assert.ok(jsGongwen.length >= 8);
  const zj2026Q1 = zjGongwen.find((x) => x.questionKey === "zhejiang-a-2026/q1");
  assert.ok(zj2026Q1 && zj2026Q1.promptSnippet.includes("350字"));
  for (const item of gdGrouping) {
    assert.ok(
      item.correctLabel.length <= 12,
      `广东归并概括词过长: ${item.questionKey} -> ${item.correctLabel}`,
    );
  }

  const b1 = pickMicroDrillBatch(pool.trapHunt, 123, 5);
  const b2 = pickMicroDrillBatch(pool.trapHunt, 456, 5);
  assert.equal(b1.length, 5);
  assert.equal(b2.length, 5);
  assert.notDeepEqual(
    b1.map((x) => x.id),
    b2.map((x) => x.id),
  );
});
