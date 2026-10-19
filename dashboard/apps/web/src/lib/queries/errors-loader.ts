import "server-only";

import { withReader } from "@/lib/db";
import type { ErrorsPageData } from "@/lib/queries/errors";
import { readErrorsPage } from "@/lib/queries/errors";

export type ErrorsResult =
  | { ok: true; data: ErrorsPageData }
  | { ok: false; detail: string };

export function loadErrorsPage(now?: number): ErrorsResult {
  try {
    return {
      ok: true,
      data: withReader((db) => readErrorsPage(db, now)),
    };
  } catch (error) {
    return {
      ok: false,
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}
