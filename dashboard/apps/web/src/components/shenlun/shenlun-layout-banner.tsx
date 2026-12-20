"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ShenlunLegacyMigrator } from "@/components/shenlun/shenlun-legacy-migrator";

export interface ShenlunActiveExamSummary {
  paperId: string;
  paperTitle: string;
  firstQuestionId: string;
  startedAt: number;
  durationLimitSec: number;
}

function formatRemaining(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function ShenlunLayoutBanner({
  migratedKeys,
  activeExam,
}: {
  migratedKeys: readonly string[];
  activeExam: ShenlunActiveExamSummary | null;
}) {
  const pathname = usePathname();
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    if (!activeExam) return;
    const sync = () => setNowMs(Date.now());
    sync();
    const timer = window.setInterval(sync, 1000);
    return () => window.clearInterval(timer);
  }, [activeExam]);

  const inActiveExamWorkspace =
    activeExam !== null &&
    pathname.startsWith(`/shenlun/q/${activeExam.paperId}/`);

  const durationMinutes = activeExam
    ? Math.max(1, Math.round(activeExam.durationLimitSec / 60))
    : 150;

  const remainingSec =
    activeExam && nowMs !== null
      ? Math.max(
          0,
          activeExam.durationLimitSec -
            Math.floor((nowMs - activeExam.startedAt) / 1000),
        )
      : activeExam?.durationLimitSec ?? 0;

  return (
    <>
      <ShenlunLegacyMigrator migratedKeys={migratedKeys} />
      {activeExam && !inActiveExamWorkspace ? (
        <div
          role="status"
          className="riso-card-sm mb-5 flex flex-wrap items-center justify-between gap-3 bg-riso-butter px-4 py-2.5"
        >
          <div className="flex flex-wrap items-center gap-2 text-xs text-riso-ink">
            <span className="inline-flex items-center rounded-full border border-riso-ink/35 bg-surface px-2 py-0.5 font-mono text-[11px] font-bold text-ink">
              整卷模考进行中
            </span>
            <span className="font-semibold">{activeExam.paperTitle}</span>
            <span className="font-mono text-[11px] tabular-nums">
              {remainingSec === 0
                ? `已达 ${durationMinutes} 分钟限时，等待交卷`
                : `剩余 ${formatRemaining(remainingSec)}`}
            </span>
          </div>
          <Link
            href={`/shenlun/q/${activeExam.paperId}/${activeExam.firstQuestionId}?mode=exam`}
            prefetch={false}
            className="riso-pill tap-control bg-surface px-3.5 py-1.5 text-xs font-bold text-ink"
          >
            回到考场 →
          </Link>
        </div>
      ) : null}
    </>
  );
}
