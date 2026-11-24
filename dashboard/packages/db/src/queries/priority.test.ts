import test from "node:test";
import assert from "node:assert/strict";
import { openTestDb } from "../testing.ts";
import { getLeafPriority, getModulePriority, roiScore } from "./priority.ts";

const close = (actual: number, expected: number, eps = 1e-9): void => {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `${actual} != ${expected} (±${eps})`,
  );
};

test("roi: gap=0 返回 0", () => {
  assert.equal(roiScore(0, 15, 0.5, 100), 0);
  assert.equal(roiScore(-0.1, 15, 0.5, 100), 0);
});

test("roi: unans=0 时分母为 1", () => {
  close(roiScore(0.5, 10, 1, 0), 5);
});

test("roi: 线性——gap 翻倍 ROI 翻倍", () => {
  const a = roiScore(0.1, 10, 0.2, 50);
  const b = roiScore(0.2, 10, 0.2, 50);
  close(b, a * 2);
});

test("roi: 并列关系样本 0.0239489", () => {
  close(
    roiScore(0.1616568209918945, 15, 488 / 6948, 450),
    0.02394892839762703,
  );
});

test("priority: 使用蓝图 target_accuracy 且报告树含子模块时不重复扣除 effective_q", () => {
  const db = openTestDb();
  const now = 1_700_000_000_000;
  db.exec("DELETE FROM blueprint_modules; DELETE FROM blueprints;");
  db.prepare(
    `INSERT INTO blueprints (id, name, exam_date, total_questions, duration_min, is_active, created_at)
     VALUES (1, '测试省考', '2026-12-06', 20, 30, 1, ?)`,
  ).run(now);
  db.prepare(
    `INSERT INTO blueprint_modules (blueprint_id, module, parent_module, question_count, target_accuracy, sort_order)
     VALUES (1, '数量关系', NULL, 20, 80, 10),
            (1, '数字推理', '数量关系', 5, 90, 20)`,
  ).run();
  db.prepare(
    `INSERT INTO report_snapshots (id, captured_at, quiz_id, quiz_name, forecast_score, answer_count, correct_count)
     VALUES (1, ?, 31, '测试', 70, 100, 60)`,
  ).run(now);
  db.prepare(
    `INSERT INTO keypoint_stats (snapshot_id, keypoint_id, parent_id, name, path, depth, answer_count, correct_count, question_count, correct_ratio, target_ratio)
     VALUES (1, 1, NULL, '数量关系', '数量关系', 0, 100, 60, 1000, 60, 50),
            (1, 2, 1, '数字推理', '数量关系 > 数字推理', 1, 40, 30, 300, 75, 50)`,
  ).run();

  const mods = getModulePriority(db);
  assert.equal(mods[0]?.target, 0.8);
  assert.ok((mods[0]?.gap ?? 0) > 0.15);
  // 报告树已有「数字推理」直接子节点，不应把数量关系 effective_q 扣成 15
  assert.equal(mods[0]?.blueprintQ, 20);

  const leaves = getLeafPriority(db);
  assert.equal(leaves[0]?.target, 0.9);
  assert.equal(leaves[0]?.blueprintQ, 20);
  db.close();
});
