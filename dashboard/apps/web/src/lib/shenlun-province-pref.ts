import "server-only";

import {
  getShenlunPref,
  loadActiveBlueprint,
  resolveExamPresetByName,
} from "@kg/db";
import { withReader } from "@/lib/db";
import { withLearningReader } from "@/lib/learning-db";
import {
  isShenlunTrackFilter,
  type ShenlunTrackFilter,
} from "@/lib/shenlun2-types";

/**
 * 统一解析申论各页面当前激活的省份筛选（优先级：URL param > learning.db shenlun_prefs.province > fenbi.db activeBlueprint 考情预设 > "all"）。
 */
export function resolveDefaultShenlunProvince(
  explicitParam?: unknown,
  storedPref?: unknown,
): ShenlunTrackFilter {
  if (isShenlunTrackFilter(explicitParam)) {
    return explicitParam;
  }
  if (isShenlunTrackFilter(storedPref)) {
    return storedPref;
  }
  const dbPref = withLearningReader(
    (db) => getShenlunPref(db, "province"),
    undefined,
  );
  if (isShenlunTrackFilter(dbPref)) {
    return dbPref;
  }
  try {
    const bp = withReader(loadActiveBlueprint);
    const preset = resolveExamPresetByName(bp.name);
    if (
      preset.id === "guangdong" ||
      preset.id === "jiangsu-a" ||
      preset.id === "zhejiang-a"
    ) {
      return preset.id;
    }
  } catch {
    // 无 fenbi.db 时退化为 all
  }
  return "all";
}

export function isActiveBlueprintGuokao(): boolean {
  try {
    const bp = withReader(loadActiveBlueprint);
    return resolveExamPresetByName(bp.name).id === "guokao";
  } catch {
    return false;
  }
}

export function resolveActiveExamBlueprintId():
  | "guokao"
  | "jiangsu-a"
  | "zhejiang-a"
  | "guangdong"
  | null {
  try {
    const bp = withReader(loadActiveBlueprint);
    const id = resolveExamPresetByName(bp.name).id;
    if (
      id === "guokao" ||
      id === "jiangsu-a" ||
      id === "zhejiang-a" ||
      id === "guangdong"
    ) {
      return id;
    }
  } catch {
    // 无 fenbi.db 时退化为 null
  }
  return null;
}
