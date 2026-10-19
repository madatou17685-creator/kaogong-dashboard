import "server-only";

import { withReader } from "@/lib/db";
import type { SessionDetailData } from "@/lib/queries/session-detail";
import { readSessionDetail } from "@/lib/queries/session-detail";

export type SessionDetailResult =
  | { ok: true; data: SessionDetailData | null }
  | { ok: false; detail: string };

export function loadSessionDetail(exerciseId: number): SessionDetailResult {
  try {
    return {
      ok: true,
      data: withReader((db) => readSessionDetail(db, exerciseId)),
    };
  } catch (error) {
    return {
      ok: false,
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}
