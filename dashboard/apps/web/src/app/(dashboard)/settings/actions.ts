"use server";

import { revalidatePath, updateTag } from "next/cache";
import {
  getExamPreset,
  isValidExamDate,
  setShenlunPref,
  upsertUserExamPrefs,
} from "@kg/db";
import type { BlueprintEditError } from "@kg/db";
import { safeErrorMessage } from "@/lib/api-body";
import { withLearningWriter } from "@/lib/learning-db";
import { hasFenbiDbFile } from "@/lib/queries/user-exam-prefs";
import { runSettingsWriter } from "@/lib/settings-writer";
import type { SettingsActionState } from "@/lib/settings-action-state";

function revalidateBlueprintPages(): void {
  updateTag("blueprint");
  updateTag("plan");
  revalidatePath("/", "layout");
  revalidatePath("/settings");
  revalidatePath("/overview");
  revalidatePath("/modules");
  revalidatePath("/plan");
  revalidatePath("/speed");
  revalidatePath("/sessions");
  revalidatePath("/errors");
  revalidatePath("/shenlun", "layout");
  revalidatePath("/tutorials", "layout");
  revalidatePath("/qbank", "layout");
}

function errorState(
  message: string,
  errors?: BlueprintEditError[],
): SettingsActionState {
  return { status: "error", message, errors };
}

/**
 * 保存当前 active 蓝图的白名单模块行。只接受白名单里的模块行；具体校验由 collector writer
 * 再做一次（不信任 action 传来的值）。
 */
export async function saveBlueprintAction(
  _prev: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const rows = new Map<
    string,
    { questionCount?: string; targetAccuracy?: string }
  >();

  for (const [key, value] of formData.entries()) {
    if (typeof value !== "string") continue;
    if (key.startsWith("questionCount:")) {
      const moduleName = key.slice("questionCount:".length);
      const row = rows.get(moduleName) ?? {};
      row.questionCount = value;
      rows.set(moduleName, row);
    } else if (key.startsWith("targetAccuracy:")) {
      const moduleName = key.slice("targetAccuracy:".length);
      const row = rows.get(moduleName) ?? {};
      row.targetAccuracy = value;
      rows.set(moduleName, row);
    }
  }

  if (rows.size === 0) {
    return errorState("没有收到任何蓝图模块，未保存");
  }

  if (!hasFenbiDbFile()) {
    return errorState(
      "本机模式暂不支持自定义单模块题量，请使用上方考情预设卡片一键切换目标考区。",
    );
  }

  const modules = [...rows.entries()].map(([module, row]) => ({
    module,
    questionCount: row.questionCount ?? null,
    targetAccuracy: row.targetAccuracy ?? null,
  }));

  try {
    const result = await runSettingsWriter({
      action: "updateBlueprint",
      modules,
    });
    if (!result.ok) {
      return errorState(result.message, result.errors);
    }
    revalidateBlueprintPages();
    return {
      status: "success",
      message: "蓝图已保存；总览、模块、计划页已重新计算。",
    };
  } catch (error) {
    return errorState(
      safeErrorMessage(error, "保存蓝图失败，请查看服务端日志"),
    );
  }
}

/**
 * 保存考期（空字符串 → NULL 表示未设置）。
 * - 若 fenbi.db 存在：经 collector 写入 fenbi.db 并同步落盘 learning.db；
 * - 若 fenbi.db 不存在（冷启动）：直接写入 learning.db `user_exam_prefs` 立即生效！
 */
export async function saveExamDateAction(
  _prev: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const raw = formData.get("examDate");
  const examDate = typeof raw === "string" ? raw.trim() : "";

  if (!isValidExamDate(examDate)) {
    return errorState("考期格式不正确，未保存", [
      {
        module: "考期",
        field: "examDate",
        message: "考期必须是 YYYY-MM-DD，或留空表示未设置",
      },
    ]);
  }

  const normalized = examDate === "" ? null : examDate;

  try {
    if (hasFenbiDbFile()) {
      const result = await runSettingsWriter({
        action: "updateExamDate",
        examDate: normalized,
      });
      if (!result.ok) {
        return errorState(result.message, result.errors);
      }
    }

    withLearningWriter((db) =>
      upsertUserExamPrefs(db, {
        examDate: normalized,
      }),
    );

    revalidateBlueprintPages();
    return {
      status: "success",
      message: normalized === null ? "考期已清空。" : `考期已保存为 ${normalized}。`,
    };
  } catch (error) {
    return errorState(
      safeErrorMessage(error, "保存考期失败，请查看服务端日志"),
    );
  }
}

/**
 * 一键切换省考/国考考情蓝图预设。
 * - 若 fenbi.db 存在：经 collector 写入 fenbi.db 并同步落盘 learning.db（含 user_exam_prefs 与申论默认考区）；
 * - 若 fenbi.db 不存在（冷启动）：直接写入 learning.db 立即生效！
 */
export async function applyExamPresetAction(
  _prev: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const raw = formData.get("presetId");
  const presetId = typeof raw === "string" ? raw.trim() : "";
  const preset = getExamPreset(presetId);
  if (!preset) {
    return errorState(`未知考情预设：${presetId || "(空)"}`);
  }

  try {
    const fenbiPresent = hasFenbiDbFile();
    if (fenbiPresent) {
      const result = await runSettingsWriter({
        action: "applyPreset",
        presetId: preset.id,
      });
      if (!result.ok) {
        return errorState(result.message, result.errors);
      }
    }

    const shenlunProvince =
      preset.id === "jiangsu-a" ||
      preset.id === "zhejiang-a" ||
      preset.id === "guangdong"
        ? preset.id
        : "all";

    withLearningWriter((db) => {
      upsertUserExamPrefs(db, { presetKey: preset.id });
      setShenlunPref(db, "province", shenlunProvince);
    });

    revalidateBlueprintPages();
    return {
      status: "success",
      message: fenbiPresent
        ? `已切换为「${preset.name}（${preset.totalQuestions} 题 / ${preset.examMinutes} 分钟）」，侧栏与折算模型已同步更新。`
        : `已切换为「${preset.name}（${preset.totalQuestions} 题 / ${preset.examMinutes} 分钟）」，本机考情、侧栏与申论默认考区已生效。`,
    };
  } catch (error) {
    return errorState(
      safeErrorMessage(error, "切换考情预设失败，请查看服务端日志"),
    );
  }
}
