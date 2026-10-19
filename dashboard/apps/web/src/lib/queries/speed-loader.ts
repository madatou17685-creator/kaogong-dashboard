import "server-only";

import { withReader } from "@/lib/db";
import type { SpeedPageData } from "@/lib/queries/speed";
import { readSpeed } from "@/lib/queries/speed";

export type SpeedResult =
  | { ok: true; data: SpeedPageData }
  | { ok: false; detail: string };

export function loadSpeed(
  rawWindow: string | string[] | undefined,
): SpeedResult {
  try {
    return { ok: true, data: withReader((db) => readSpeed(db, rawWindow)) };
  } catch (error) {
    return {
      ok: false,
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}
