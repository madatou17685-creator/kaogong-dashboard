"use server";

import { revalidatePath, updateTag } from "next/cache";
import { getExamPreset, isValidExamDate, setShenlunPref } from "@kg/db";
import type { BlueprintEditError } from "@kg/db";
import { withLearningWriter } from "@/lib/learning-db";
import { isReadonlySite } from "@/lib/readonly-site";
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
  revalidatePath("/shenlun", "layout");
  revalidatePath("/tutorials", "layout");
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
  if (isReadonlySite()) {
    return errorState("当前为只读展示部署，已禁用设置修改。");
  }
  const rows = new Map<
    string,
    { questionCount?: string; targetAccuracy?: string }
  >();

  for (const [key, value] of formData.entries()) {
    if (typeof value !== "string") continue;
    if (key.startsWith("questionCount:")) {
      const module = key.slice("questionCount:".length);
      const row = rows.get(module) ?? {};
      row.questionCount = value;
      rows.set(module, row);
    } else if (key.startsWith("targetAccuracy:")) {
      const module = key.slice("targetAccuracy:".length);
      const row = rows.get(module) ?? {};
      row.targetAccuracy = value;
      rows.set(module, row);
    }
  }

  if (rows.size === 0) {
    return errorState("没有收到任何蓝图模块，未保存");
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
      error instanceof Error ? error.message : String(error),
    );
  }
}

/** 只改考期；空字符串 → NULL（未设置） */
export async function saveExamDateAction(
  _prev: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  if (isReadonlySite()) {
    return errorState("当前为只读展示部署，已禁用设置修改。");
  }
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

  try {
    const result = await runSettingsWriter({
      action: "updateExamDate",
      examDate: examDate === "" ? null : examDate,
    });
    if (!result.ok) {
      return errorState(result.message, result.errors);
    }
    revalidateBlueprintPages();
    return {
      status: "success",
      message: examDate === "" ? "考期已清空。" : `考期已保存为 ${examDate}。`,
    };
  } catch (error) {
    return errorState(
      error instanceof Error ? error.message : String(error),
    );
  }
}

/** 一键切换省考/国考考情蓝图预设 */
export async function applyExamPresetAction(
  _prev: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  if (isReadonlySite()) {
    return errorState("当前为只读展示部署，已禁用设置修改。");
  }
  const raw = formData.get("presetId");
  const presetId = typeof raw === "string" ? raw.trim() : "";
  const preset = getExamPreset(presetId);
  if (!preset) {
    return errorState(`未知考情预设：${presetId || "(空)"}`);
  }

  try {
    const result = await runSettingsWriter({
      action: "applyPreset",
      presetId: preset.id,
    });
    if (!result.ok) {
      return errorState(result.message, result.errors);
    }
    try {
      withLearningWriter((db) => setShenlunPref(db, "province", preset.id));
    } catch {
      // learning.db 偏好同步失败不阻断考情预设切换
    }
    revalidateBlueprintPages();
    return {
      status: "success",
      message: `已切换为「${preset.name}（${preset.totalQuestions} 题 / ${preset.examMinutes} 分钟）」，侧栏与折算模型已同步更新。`,
    };
  } catch (error) {
    return errorState(
      error instanceof Error ? error.message : String(error),
    );
  }
}
