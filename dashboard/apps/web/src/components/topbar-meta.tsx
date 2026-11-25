import { io } from "next/cache";
import { cn } from "@/lib/cn";
import { withReader } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { resolveFreshness } from "@/lib/freshness";
import { readTopbarMeta } from "@/lib/queries/meta";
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
      className="inline-flex h-7 items-center gap-2 rounded-full border border-line bg-surface px-3 shadow-control"
      aria-hidden
    >
      <span className="size-1.5 rounded-full bg-surface-3" />
      <span className="skeleton-shimmer h-2.5 w-24 rounded-full sm:w-32" />
    </span>
  );
}

export function TopbarMetaError() {
  return (
    <span
      className="inline-flex h-7 min-w-0 items-center gap-2 rounded-full border border-negative/25 bg-negative-soft/80 px-3 text-2xs leading-none text-negative"
      title="数据库不可用"
    >
      <span
        className="size-1.5 shrink-0 rounded-full bg-negative ring-2 ring-negative/20"
        aria-hidden
      />
      <span className="truncate font-medium">数据库不可用</span>
    </span>
  );
}

export async function TopbarMeta() {
  await io();

  try {
    const meta = withReader(readTopbarMeta);
    const now = Date.now();
    const tone = resolveFreshness(meta.dataAsOf, now);
    const runNote = lastRunNote(meta.lastRun);
    const errorNote =
      meta.lastRun?.error
        ? `；错误：${meta.lastRun.error.slice(0, 80)}`
        : "";
    const sourceNote =
      meta.dataAsOfSource === "report_snapshots"
        ? "（无成功采集记录，回退报告快照时间）"
        : "";

    if (meta.dataAsOf === null) {
      const pillTone =
        tone.level === "stale"
          ? "border-negative/25 bg-negative-soft/75 text-negative"
          : "border-warning/30 bg-warning-soft/80 text-ink";

      return (
        <span
          className={cn(
            "inline-flex h-7 max-w-full min-w-0 items-center gap-2 rounded-full border px-3 text-2xs leading-none shadow-control transition-[border-color,background-color] duration-[160ms] hover:border-line-strong",
            pillTone,
          )}
          title={`数据截至 —，${tone.statusLong}；${runNote}${errorNote}`}
          aria-label={`数据截至 —，${tone.statusLong}；${runNote}`}
        >
          <span
            className={cn(
              "size-1.5 shrink-0 rounded-full ring-2",
              tone.dotClass,
              tone.level === "stale" ? "ring-negative/20" : "ring-warning/20",
            )}
            title={tone.statusLong}
            aria-hidden
          />
          <span className="truncate text-muted">
            <span className="hidden sm:inline">数据截至 </span>
            <span className="num text-ink">—</span>
            {tone.statusText ? (
              <span className={cn("ml-1.5 font-medium", tone.toneClass)}>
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
        ? "border-negative/25 bg-negative-soft/75 text-negative"
        : isWarningState
          ? "border-warning/30 bg-warning-soft/80 text-ink"
          : "border-line bg-surface text-muted shadow-control";

    const dotRingClass =
      tone.level === "stale"
        ? "ring-negative/20"
        : isWarningState
          ? "ring-warning/25"
          : "ring-positive/20";

    return (
      <span
        className={cn(
          "inline-flex h-7 max-w-full min-w-0 items-center gap-2 rounded-full border px-3 text-2xs leading-none transition-[border-color,background-color] duration-[160ms] hover:border-line-strong",
          pillClass,
        )}
        title={`${label}，${tone.statusLong}；${runNote}${snapshotNote}${wrongNote}${errorNote}；口径：最后一次成功的数据写入，不含汇总重算`}
        aria-label={`${label}，${tone.statusLong}；${runNote}`}
      >
        <span
          className={cn(
            "size-1.5 shrink-0 rounded-full ring-2",
            tone.level === "fresh" && snapshotStale ? "bg-warning" : tone.dotClass,
            dotRingClass,
          )}
          title={tone.statusLong}
          aria-hidden
        />
        <span className="truncate text-muted">
          <span className="hidden sm:inline">数据截至 </span>
          <span className="num text-ink">{stamp}</span>
          {tone.statusText ? (
            <span className={cn("ml-1.5 font-medium", tone.toneClass)}>
              · {tone.statusText}
            </span>
          ) : snapshotStale ? (
            <span className="ml-1.5 font-medium text-warning">
              · 快照待更新
            </span>
          ) : null}
        </span>
      </span>
    );
  } catch {
    return <TopbarMetaError />;
  }
}
