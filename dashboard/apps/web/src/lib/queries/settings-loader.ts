import "server-only";

import { hasActiveBlueprint } from "@kg/db";
import { withReader } from "@/lib/db";
import type { LoadFailure } from "@/lib/queries/load-failure";
import {
  blueprintMissingFailure,
  toLoadFailure,
} from "@/lib/queries/load-failure";
import type { SettingsPageData } from "@/lib/queries/settings";
import { readSettings } from "@/lib/queries/settings";

export type SettingsResult =
  | { ok: true; data: SettingsPageData }
  | LoadFailure;

export function loadSettings(): SettingsResult {
  try {
    const data = withReader((db) => {
      if (!hasActiveBlueprint(db)) return null;
      return readSettings(db);
    });
    if (data === null) return blueprintMissingFailure();
    return { ok: true, data };
  } catch (error) {
    return toLoadFailure(error);
  }
}
