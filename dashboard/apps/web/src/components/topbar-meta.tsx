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
      className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-2.5 py-1"
      aria-hidden
    >
      <span className="h-2.5 w-24 animate-pulse rounded bg-line sm:w-32" />
      <span className="size-1.5 rounded-full bg-line" />
    </span>
  );
}

export function TopbarMetaError() {
  return (
    <span
      className="inline-flex min-w-0 items-center gap-2 rounded-full border border-negative/30 bg-negative-soft px-2.5 py-1 text-2xs text-negative"
      title="数据库不可用"
    >
      <span className="size-1.5 shrink-0 rounded-full bg-negative" aria-hidden />
      <span className="truncate">数据库不可用</span>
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
      return (
        <span
          className="inline-flex min-w-0 items-center gap-2 rounded-full border border-line bg-surface px-2.5 py-1 text-2xs text-muted"
          title={`数据截至 —，${tone.statusLong}；${runNote}${errorNote}`}
          aria-label={`数据截至 —，${tone.statusLong}；${runNote}`}
        >
          <span
            className={cn("size-1.5 shrink-0 rounded-full", tone.dotClass)}
            title={tone.statusLong}
            aria-hidden
          />
          <span className="truncate">
            <span className="hidden sm:inline">数据截至 </span>
            <span>—</span>
            {tone.statusText ? (
              <span className={cn("ml-1", tone.toneClass)}>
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

    return (
      <span
        className="inline-flex min-w-0 items-center gap-2 rounded-full border border-line bg-surface px-2.5 py-1 text-2xs text-muted"
        title={`${label}，${tone.statusLong}；${runNote}${snapshotNote}${wrongNote}${errorNote}；口径：最后一次成功的数据写入，不含汇总重算`}
        aria-label={`${label}，${tone.statusLong}；${runNote}`}
      >
        <span
          className={cn(
            "size-1.5 shrink-0 rounded-full",
            tone.level === "fresh" && snapshotStale ? "bg-warning" : tone.dotClass,
          )}
          title={tone.statusLong}
          aria-hidden
        />
        <span className="truncate">
          <span className="hidden sm:inline">数据截至 </span>
          <span className="num">{stamp}</span>
          {tone.statusText ? (
            <span className={cn("ml-1", tone.toneClass)}>
              · {tone.statusText}
            </span>
          ) : snapshotStale ? (
            <span className="ml-1 text-warning">· 快照待更新</span>
          ) : null}
        </span>
      </span>
    );
  } catch {
    return <TopbarMetaError />;
  }
}
