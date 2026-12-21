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
 * 统一解析申论各页面当前激活的省份筛选（通用全题型均衡模式：仅在显式 URL param 或用户主动保存过 shenlun_prefs.province 时按省筛选，否则默认 "all"）。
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
