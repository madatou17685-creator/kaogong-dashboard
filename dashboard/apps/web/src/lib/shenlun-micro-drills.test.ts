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
  assert.ok(pool.gongwenFormat.length >= 12);

  const b1 = pickMicroDrillBatch(pool.trapHunt, 123, 5);
  const b2 = pickMicroDrillBatch(pool.trapHunt, 456, 5);
  assert.equal(b1.length, 5);
  assert.equal(b2.length, 5);
  assert.notDeepEqual(
    b1.map((x) => x.id),
    b2.map((x) => x.id),
  );
});
