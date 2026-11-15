import "server-only";

import { withReader } from "@/lib/db";
import type { ErrorsPageData } from "@/lib/queries/errors";
import { readErrorsPage } from "@/lib/queries/errors";
import { toLoadFailure, type LoadFailure } from "@/lib/queries/load-failure";

export type ErrorsResult = { ok: true; data: ErrorsPageData } | LoadFailure;

export function loadErrorsPage(now?: number): ErrorsResult {
  try {
    return {
      ok: true,
      data: withReader((db) => readErrorsPage(db, now)),
    };
  } catch (error) {
    return toLoadFailure(error);
  }
}
