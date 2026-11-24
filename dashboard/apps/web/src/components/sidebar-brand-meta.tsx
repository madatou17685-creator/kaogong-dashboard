import { io } from "next/cache";
import { loadActiveBlueprint, resolveExamPresetByName, todayShanghai } from "@kg/db";
import { withReader } from "@/lib/db";

function computeDaysLeft(examDate: string | null, today: string): number | null {
  if (!examDate) return null;
  const a = Date.parse(`${today}T00:00:00Z`);
  const b = Date.parse(`${examDate}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.round((b - a) / 86_400_000);
}

export async function SidebarBrandMeta() {
  await io();

  try {
    const info = withReader((db) => {
      const bp = loadActiveBlueprint(db);
      const preset = resolveExamPresetByName(bp.name);
      const today = todayShanghai();
      const daysLeft = computeDaysLeft(bp.examDate, today);
      return { shortLabel: preset.shortLabel, daysLeft };
    });

    if (info.daysLeft !== null && info.daysLeft >= 0) {
      return (
        <span className="block truncate text-2xs num text-shell-muted">
          {info.shortLabel} · 距考 {info.daysLeft} 天
        </span>
      );
    }

    return (
      <span className="block truncate text-2xs text-shell-muted">
        {info.shortLabel} · 本机
      </span>
    );
  } catch {
    return (
      <span className="block truncate text-2xs text-shell-muted">
        备考看板 · 本机
      </span>
    );
  }
}
