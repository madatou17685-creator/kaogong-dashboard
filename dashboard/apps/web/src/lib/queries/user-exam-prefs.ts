import "server-only";

import { existsSync } from "node:fs";
import {
  getExamPreset,
  getUserExamPrefs,
  hasActiveBlueprint,
  loadActiveBlueprint,
  resolveExamPresetByName,
  todayShanghai,
  type ExamPreset,
  type ExamPresetId,
} from "@kg/db";
import { resolveDbPath, withReader } from "@/lib/db";
import { withLearningReader } from "@/lib/learning-db";

export interface EffectiveExamPrefs {
  preset: ExamPreset;
  presetId: ExamPresetId;
  examDate: string | null;
  targetScore: number | null;
  daysLeft: number | null;
  source: "learning" | "fenbi" | "default";
  hasFenbiDb: boolean;
}

function computeDaysLeft(examDate: string | null, today: string): number | null {
  if (!examDate) return null;
  const a = Date.parse(`${today}T00:00:00Z`);
  const b = Date.parse(`${examDate}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.round((b - a) / 86_400_000);
}

/**
 * 温和检查 fenbi.db 文件是否存在（不抛出 DbUnavailableError，不触发日志堆栈）。
 */
export function hasFenbiDbFile(): boolean {
  try {
    return existsSync(resolveDbPath());
  } catch {
    return false;
  }
}

/**
 * 读取当前生效的考情预设、考期与目标分：
 * - 若 learning.db `user_exam_prefs` 已配置，优先使用 learning.db；
 * - 若 learning.db 尚未配置，而 fenbi.db 已有 active 蓝图设置，优先继承 fenbi.db 既有配置（老用户配置绝不归零）；
 * - 若两库均未配置（全新冷启动），回退默认考情预设（不抛错）。
 */
export function readEffectiveExamPrefs(
  asOf: string = todayShanghai(),
): EffectiveExamPrefs {
  const learningPrefs = withLearningReader((db) => getUserExamPrefs(db), null);
  const fenbiExists = hasFenbiDbFile();

  let fenbiPreset: ExamPreset | null = null;
  let fenbiExamDate: string | null = null;
  if (fenbiExists) {
    try {
      withReader((db) => {
        if (!hasActiveBlueprint(db)) return;
        const bp = loadActiveBlueprint(db);
        fenbiPreset = resolveExamPresetByName(bp.name);
        fenbiExamDate = bp.examDate ?? null;
      });
    } catch {
      // fenbi.db 不可读时退化为冷启动，不抛错
    }
  }

  const presetFromLearning = learningPrefs?.presetKey
    ? getExamPreset(learningPrefs.presetKey)
    : undefined;
  const defaultPreset = resolveExamPresetByName(null);
  const preset = presetFromLearning ?? fenbiPreset ?? defaultPreset;

  const hasLearningRow = learningPrefs !== null;
  const examDate = hasLearningRow
    ? learningPrefs.examDate !== null
      ? learningPrefs.examDate
      : learningPrefs.presetKey === null && learningPrefs.targetScore === null
        ? fenbiExamDate
        : null
    : fenbiExamDate;

  const targetScore = learningPrefs?.targetScore ?? null;
  const source: EffectiveExamPrefs["source"] =
    presetFromLearning || learningPrefs?.examDate !== undefined
      ? hasLearningRow
        ? "learning"
        : fenbiPreset
          ? "fenbi"
          : "default"
      : fenbiPreset
        ? "fenbi"
        : "default";

  return {
    preset,
    presetId: preset.id,
    examDate,
    targetScore,
    daysLeft: computeDaysLeft(examDate, asOf),
    source,
    hasFenbiDb: fenbiExists,
  };
}
