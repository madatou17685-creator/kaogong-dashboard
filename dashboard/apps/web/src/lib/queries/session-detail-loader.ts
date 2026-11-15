import "server-only";

import { withReader } from "@/lib/db";
import type { SessionDetailData } from "@/lib/queries/session-detail";
import { readSessionDetail } from "@/lib/queries/session-detail";
import { toLoadFailure, type LoadFailure } from "@/lib/queries/load-failure";

export type SessionDetailResult =
  | { ok: true; data: SessionDetailData | null }
  | LoadFailure;

export function loadSessionDetail(exerciseId: number): SessionDetailResult {
  try {
    return {
      ok: true,
      data: withReader((db) => readSessionDetail(db, exerciseId)),
    };
  } catch (error) {
    return toLoadFailure(error);
  }
}
