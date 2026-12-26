import Link from "next/link";
import { io } from "next/cache";
import { cn } from "@/lib/cn";
import { withReader } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { resolveFreshness } from "@/lib/freshness";
import { readTopbarMeta, type TopbarMeta as TopbarMetaData } from "@/lib/queries/meta";
import type { SyncRunSummary } from "@/lib/sync-types";

/** 「上次 incremental ok · 10-20 05:14 · 12 请求 / 0 失败」 */
function lastRunNote(run: SyncRunSummary | null): string {
  if (run === null) return "尚无同步记录";

  const at = run.finishedAt ?? run.startedAt;
  const when = at === null ? "—" : formatDateTime(at);

  return `上次 ${run.mode} ${run.status} · ${when} · ${run.requests} 请求 / ${run.failed} 失败`;
}

export function TopbarMetaSkeleton() {
  return (
    <span
      className="inline-flex h-8 items-center gap-2 rounded-full border-[1.5px] border-line-sheet bg-surface px-3"
      aria-hidden
    >
      <span className="size-2 rounded-full border border-line-strong bg-surface-3" />
      <span className="skeleton-shimmer h-2.5 w-24 rounded-full sm:w-32" />
    </span>
  );
}

function TopbarMetaError() {
  return (
    <span
      className="inline-flex h-8 min-w-0 items-center gap-2 rounded-full border-[1.5px] border-line-strong bg-riso-coral/35 px-3 text-2xs leading-none text-ink"
      title="数据库不可用"
    >
      <span
        className="size-2.5 shrink-0 rounded-full border border-line-strong bg-riso-coral"
        aria-hidden
      />
      <span className="truncate font-semibold">数据库不可用</span>
    </span>
  );
}

export async function TopbarMeta() {
  await io();

  let meta: TopbarMetaData | null = null;
  try {
    meta = withReader(readTopbarMeta);
  } catch {
    meta = null;
  }

  if (meta === null) {
    return <TopbarMetaError />;
  }

  const now = meta.readAt;
  const tone = resolveFreshness(meta.dataAsOf, now);
  const isAuthError = meta.lastRun?.status === "auth_error";
  const runNote = lastRunNote(meta.lastRun);
  const errorNote =
    meta.lastRun?.error
      ? `；错误：${meta.lastRun.error.slice(0, 80)}`
      : "";
  const sourceNote =
    meta.dataAsOfSource === "report_snapshots"
      ? "（无成功采集记录，回退报告快照时间）"
      : "";

  if (isAuthError) {
    const stampText = meta.dataAsOf === null ? "—" : formatDateTime(meta.dataAsOf);
    return (
      <Link
        href="/settings#cookie-guide"
        prefetch={false}
        data-topbar-auth-error="true"
        className="tap-expand inline-flex h-8 max-w-full min-w-0 items-center gap-2 rounded-full border-[1.5px] border-line-strong bg-riso-coral/25 px-3 text-2xs leading-none text-ink transition-colors hover:bg-riso-coral/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        title={`粉笔 Cookie 已失效，同步暂停（数据截至 ${stampText}）；${runNote}${errorNote}；点击前往设置页查看更新指引`}
        aria-label={`粉笔 Cookie 失效，点击前往设置页更新；数据截至 ${stampText}；${runNote}`}
      >
        <span
          className="size-2.5 shrink-0 rounded-full border border-line-strong bg-riso-coral"
          aria-hidden
        />
        <span className="truncate">
          <span className="font-bold text-negative">Cookie 失效</span>
          <span className="ml-1.5 hidden text-ink sm:inline">
            · 点此更新
          </span>
        </span>
      </Link>
    );
  }

  if (meta.dataAsOf === null) {
    const pillTone =
      tone.level === "stale"
        ? "bg-riso-coral/14 text-ink"
        : "bg-riso-butter/22 text-ink";

    return (
      <span
        className={cn(
          "inline-flex h-8 max-w-full min-w-0 items-center gap-2 rounded-full border-[1.5px] border-line-sheet px-3 text-2xs leading-none",
          pillTone,
        )}
        title={`数据截至 —，${tone.statusLong}；${runNote}${errorNote}`}
        aria-label={`数据截至 —，${tone.statusLong}；${runNote}`}
      >
        <span
          className={cn(
            "size-2.5 shrink-0 rounded-full border border-line-strong",
            tone.level === "stale" ? "bg-riso-coral" : "bg-riso-butter",
          )}
          title={tone.statusLong}
          aria-hidden
        />
        <span className="truncate text-muted">
          <span className="hidden sm:inline">数据截至 </span>
          <span className="font-mono font-medium num text-ink">—</span>
          {tone.statusText ? (
            <span className={cn("ml-1.5 font-semibold", tone.toneClass)}>
              · {tone.statusText}
            </span>
          ) : null}
        </span>
      </span>
    );
  }

  const stamp = formatDateTime(meta.dataAsOf);
  const label = `数据截至 ${stamp}${sourceNote}`;
  const snapshotStale =
    meta.reportSnapshotAt === null ||
    now - meta.reportSnapshotAt > 24 * 60 * 60 * 1000;
  const snapshotNote =
    meta.reportSnapshotAt === null
      ? "；报告快照：尚未采集"
      : `；报告快照：${formatDateTime(meta.reportSnapshotAt)}${snapshotStale ? "（已超 24h，建议点右侧同步）" : ""}`;
  const wrongNote =
    meta.wrongSyncAt === null
      ? "；错题本：尚未同步"
      : `；错题本：${formatDateTime(meta.wrongSyncAt)}`;

  const isWarningState =
    tone.level === "warning" ||
    tone.level === "unknown" ||
    (tone.level === "fresh" && snapshotStale);

  const pillClass =
    tone.level === "stale"
      ? "bg-riso-coral/14 text-ink"
      : isWarningState
        ? "bg-riso-butter/22 text-ink"
        : "bg-surface text-muted";

  const dotFillClass =
    tone.level === "stale"
      ? "bg-riso-coral"
      : isWarningState
        ? "bg-riso-butter"
        : "bg-riso-mint";

  return (
    <span
      className={cn(
        "inline-flex h-8 max-w-full min-w-0 items-center gap-2 rounded-full border-[1.5px] border-line-sheet px-3 text-2xs leading-none",
        pillClass,
      )}
      title={`${label}，${tone.statusLong}；${runNote}${snapshotNote}${wrongNote}${errorNote}；口径：最后一次成功的数据写入，不含汇总重算`}
      aria-label={`${label}，${tone.statusLong}；${runNote}`}
    >
      <span
        className={cn(
          "size-2.5 shrink-0 rounded-full border border-line-strong",
          dotFillClass,
        )}
        title={tone.statusLong}
        aria-hidden
      />
      <span className="truncate text-muted">
        <span className="hidden sm:inline">数据截至 </span>
        <span className="font-mono font-medium num text-ink">{stamp}</span>
        {tone.statusText ? (
          <span className={cn("ml-1.5 font-semibold", tone.toneClass)}>
            · {tone.statusText}
          </span>
        ) : snapshotStale ? (
          <span className="ml-1.5 font-semibold text-warning">
            · 快照待更新
          </span>
        ) : null}
      </span>
    </span>
  );
}
