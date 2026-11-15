import "server-only";

import { withReader } from "@/lib/db";
import type { SpeedPageData } from "@/lib/queries/speed";
import { readSpeed } from "@/lib/queries/speed";
import { toLoadFailure, type LoadFailure } from "@/lib/queries/load-failure";

export type SpeedResult = { ok: true; data: SpeedPageData } | LoadFailure;

export function loadSpeed(
  rawWindow: string | string[] | undefined,
): SpeedResult {
  try {
    return { ok: true, data: withReader((db) => readSpeed(db, rawWindow)) };
  } catch (error) {
    return toLoadFailure(error);
  }
}
