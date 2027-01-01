import { io } from "next/cache";
import { TopbarMetaClient } from "@/components/topbar-meta-client";
import { withReader } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { resolveFreshness } from "@/lib/freshness";
import { readTopbarMeta, type TopbarMeta as TopbarMetaData } from "@/lib/queries/meta";
import { hasFenbiDbFile } from "@/lib/queries/user-exam-prefs";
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

export async function TopbarMeta() {
  await io();

  let meta: TopbarMetaData | null = null;
  if (hasFenbiDbFile()) {
    try {
      meta = withReader(readTopbarMeta);
    } catch {
      meta = null;
    }
  }

  if (meta === null) {
    return (
      <TopbarMetaClient
        mode="local"
        title="当前为本机模式：行测教程、申论工坊、独立题库与速算均可直接使用；点击前往设置绑定粉笔（可选）"
        ariaLabel="本机模式，点击前往设置绑定粉笔"
      />
    );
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
      <TopbarMetaClient
        mode="auth_error"
        stamp={stampText}
        title={`粉笔 Cookie 已失效，同步暂停（数据截至 ${stampText}）；${runNote}${errorNote}；点击前往设置页查看更新指引`}
        ariaLabel={`粉笔 Cookie 失效，点击前往设置页更新；数据截至 ${stampText}；${runNote}`}
      />
    );
  }

  if (meta.dataAsOf === null) {
    return (
      <TopbarMetaClient
        mode="no_data"
        toneLevel={tone.level}
        statusText={tone.statusText}
        statusToneClass={tone.toneClass ?? undefined}
        title={`数据截至 —，${tone.statusLong}；${runNote}${errorNote}`}
        ariaLabel={`数据截至 —，${tone.statusLong}；${runNote}`}
      />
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
    <TopbarMetaClient
      mode="active"
      stamp={stamp}
      toneLevel={tone.level}
      statusText={tone.statusText}
      statusToneClass={tone.toneClass ?? undefined}
      snapshotStale={snapshotStale}
      title={`${label}，${tone.statusLong}；${runNote}${snapshotNote}${wrongNote}${errorNote}；口径：最后一次成功的数据写入，不含汇总重算`}
      ariaLabel={`${label}，${tone.statusLong}；${runNote}`}
    />
  );
}
