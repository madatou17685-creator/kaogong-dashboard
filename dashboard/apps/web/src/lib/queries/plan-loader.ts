import "server-only";

import { withReader } from "@/lib/db";
import type { PlanPageData } from "@/lib/queries/plan";
import { readPlan } from "@/lib/queries/plan";

export type PlanResult =
  | { ok: true; data: PlanPageData }
  | { ok: false; detail: string };

export function loadPlan(today?: string): PlanResult {
  try {
    return { ok: true, data: withReader((db) => readPlan(db, { today })) };
  } catch (error) {
    return {
      ok: false,
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}
