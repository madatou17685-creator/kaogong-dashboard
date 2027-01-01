import Link from "next/link";
import { io } from "next/cache";
import { formatExamCountdown } from "@/lib/exam-countdown";
import { readEffectiveExamPrefs } from "@/lib/queries/user-exam-prefs";

export async function SidebarBrandMeta() {
  await io();

  const prefs = readEffectiveExamPrefs();
  const countdown = formatExamCountdown(prefs.examDate, prefs.daysLeft);
  const metaText = `${prefs.preset.shortLabel} · ${countdown.label}`;

  return (
    <Link
      href="/settings#exam-preset"
      prefetch={false}
      className="group inline-flex max-w-full items-center gap-1 truncate rounded-control px-1 -mx-1 py-0.5 text-2xs num text-shell-muted transition-colors hover:bg-surface-2/80 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      title={`点击切换考区/考期（当前：${metaText}）`}
      aria-label={`当前考区 ${metaText}，点击切换考区或考期`}
    >
      <span className="truncate group-hover:underline group-hover:decoration-accent group-hover:underline-offset-2">
        {metaText}
      </span>
    </Link>
  );
}
