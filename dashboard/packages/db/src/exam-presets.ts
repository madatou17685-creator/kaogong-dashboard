import type { DatabaseSync } from "node:sqlite";
import { withTransaction } from "./db.ts";
import { loadActiveBlueprint } from "./queries/priority.ts";
import {
  getExamPreset,
  type ExamPresetId,
} from "./exam-presets-pure.ts";

export * from "./exam-presets-pure.ts";

export interface AppliedExamPresetResult {
  presetId: ExamPresetId;
  blueprintId: number;
  name: string;
  totalQuestions: number;
  moduleCount: number;
}

/**
 * 单事务把当前 active 蓝图切换为目标考情预设，并用 loadActiveBlueprint 复核完整性。
 */
export function applyExamPreset(
  db: DatabaseSync,
  presetId: string,
): AppliedExamPresetResult {
  const preset = getExamPreset(presetId);
  if (!preset) {
    throw new Error(`未知考情预设：${presetId}`);
  }

  const current = loadActiveBlueprint(db);

  withTransaction(db, () => {
    const headResult = db
      .prepare(
        `UPDATE blueprints
            SET name = ?,
                total_questions = ?,
                duration_min = ?
          WHERE id = ? AND is_active = 1`,
      )
      .run(preset.name, preset.totalQuestions, preset.examMinutes, current.id);

    if (Number(headResult.changes) !== 1) {
      throw new Error(`更新蓝图头失败（changes=${headResult.changes}）`);
    }

    db.prepare(`DELETE FROM blueprint_modules WHERE blueprint_id = ?`).run(
      current.id,
    );

    const insertStmt = db.prepare(
      `INSERT INTO blueprint_modules (
         blueprint_id, module, parent_module, question_count, target_accuracy, note, sort_order
       ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );

    for (const mod of preset.modules) {
      insertStmt.run(
        current.id,
        mod.module,
        mod.parentModule,
        mod.questionCount,
        mod.targetAccuracy,
        mod.note,
        mod.sortOrder,
      );
    }

    const verified = loadActiveBlueprint(db);
    if (verified.totalQuestions !== preset.totalQuestions) {
      throw new Error("复核失败：total_questions 不匹配");
    }
    if (verified.modules.length !== preset.modules.length) {
      throw new Error("复核失败：模块行数不匹配");
    }
  });

  return {
    presetId: preset.id,
    blueprintId: current.id,
    name: preset.name,
    totalQuestions: preset.totalQuestions,
    moduleCount: preset.modules.length,
  };
}
