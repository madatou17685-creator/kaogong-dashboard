import { io } from "next/cache";
import { loadActiveBlueprint, resolveExamPresetByName, todayShanghai } from "@kg/db";
import { withReader } from "@/lib/db";
import { formatExamCountdown } from "@/lib/exam-countdown";

function computeDaysLeft(examDate: string | null, today: string): number | null {
  if (!examDate) return null;
  const a = Date.parse(`${today}T00:00:00Z`);
  const b = Date.parse(`${examDate}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.round((b - a) / 86_400_000);
}

export async function SidebarBrandMeta() {
  await io();

  let info: {
    shortLabel: string;
    examDate: string | null;
    daysLeft: number | null;
  } | null = null;
  try {
    info = withReader((db) => {
      const bp = loadActiveBlueprint(db);
      const preset = resolveExamPresetByName(bp.name);
      const today = todayShanghai();
      const daysLeft = computeDaysLeft(bp.examDate, today);
      return {
        shortLabel: preset.shortLabel,
        examDate: bp.examDate,
        daysLeft,
      };
    });
  } catch {
    info = null;
  }

  if (info === null) {
    return (
      <span className="block truncate text-2xs text-shell-muted">
        备考看板 · 本机
      </span>
    );
  }

  const countdown = formatExamCountdown(info.examDate, info.daysLeft);
  const metaText = `${info.shortLabel} · ${countdown.label}`;

  return (
    <span
      className="block truncate text-2xs num text-shell-muted"
      title={metaText}
    >
      {metaText}
    </span>
  );
}
