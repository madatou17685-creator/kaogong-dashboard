import "server-only";

import { withReader } from "@/lib/db";
import type { ModulesPageData } from "@/lib/queries/modules";
import { readModules } from "@/lib/queries/modules";

export type ModulesResult =
  | { ok: true; data: ModulesPageData }
  | { ok: false; detail: string };

export function loadModules(rawParams: {
  sort?: string | string[];
  dir?: string | string[];
  page?: string | string[];
}): ModulesResult {
  try {
    return { ok: true, data: withReader((db) => readModules(db, rawParams)) };
  } catch (error) {
    return {
      ok: false,
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}
