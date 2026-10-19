import "server-only";

import { withReader } from "@/lib/db";
import type { SessionsPageData } from "@/lib/queries/sessions";
import { readSessions } from "@/lib/queries/sessions";

export type SessionsResult =
  | { ok: true; data: SessionsPageData }
  | { ok: false; detail: string };

export function loadSessions(rawParams: {
  view?: string | string[];
  sort?: string | string[];
  dir?: string | string[];
  page?: string | string[];
}): SessionsResult {
  try {
    return { ok: true, data: withReader((db) => readSessions(db, rawParams)) };
  } catch (error) {
    return {
      ok: false,
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}
