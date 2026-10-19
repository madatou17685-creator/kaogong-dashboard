import "server-only";

import { withReader } from "@/lib/db";
import type { SettingsPageData } from "@/lib/queries/settings";
import { readSettings } from "@/lib/queries/settings";

export type SettingsResult =
  | { ok: true; data: SettingsPageData }
  | { ok: false; detail: string };

export function loadSettings(): SettingsResult {
  try {
    return { ok: true, data: withReader((db) => readSettings(db)) };
  } catch (error) {
    return {
      ok: false,
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}
