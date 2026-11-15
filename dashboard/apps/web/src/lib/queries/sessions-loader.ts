import "server-only";

import { withReader } from "@/lib/db";
import type { SessionsPageData } from "@/lib/queries/sessions";
import { readSessions } from "@/lib/queries/sessions";
import { toLoadFailure, type LoadFailure } from "@/lib/queries/load-failure";

export type SessionsResult =
  | { ok: true; data: SessionsPageData }
  | LoadFailure;

export function loadSessions(rawParams: {
  view?: string | string[];
  sort?: string | string[];
  dir?: string | string[];
  page?: string | string[];
}): SessionsResult {
  try {
    return { ok: true, data: withReader((db) => readSessions(db, rawParams)) };
  } catch (error) {
    return toLoadFailure(error);
  }
}
