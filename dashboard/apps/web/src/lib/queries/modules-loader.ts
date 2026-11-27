import "server-only";

import { hasActiveBlueprint } from "@kg/db";
import { withReader } from "@/lib/db";
import type { LoadFailure } from "@/lib/queries/load-failure";
import {
  blueprintMissingFailure,
  toLoadFailure,
} from "@/lib/queries/load-failure";
import type { ModulesPageData } from "@/lib/queries/modules";
import { readModules } from "@/lib/queries/modules";

export type ModulesResult =
  | { ok: true; data: ModulesPageData }
  | LoadFailure;

export function loadModules(rawParams: {
  sort?: string | string[];
  dir?: string | string[];
  page?: string | string[];
  module?: string | string[];
  sample?: string | string[];
  gap?: string | string[];
  q?: string | string[];
}): ModulesResult {
  try {
    const data = withReader((db) => {
      if (!hasActiveBlueprint(db)) return null;
      return readModules(db, rawParams);
    });
    if (data === null) return blueprintMissingFailure();
    return { ok: true, data };
  } catch (error) {
    return toLoadFailure(error);
  }
}
