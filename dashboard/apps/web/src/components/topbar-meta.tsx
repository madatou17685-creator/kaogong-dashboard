import { io } from "next/cache";
import { cn } from "@/lib/cn";
import { withReader } from "@/lib/db";
import { readTopbarMeta } from "@/lib/queries/meta";
import type { SyncRunSummary } from "@/lib/sync-types";

const AS_OF_FORMATTER = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function formatAsOf(ms: number): { date: string; time: string } {
  const parts = AS_OF_FORMATTER.formatToParts(new Date(ms));
  const value = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return {
    date: `${value("month")}-${value("day")}`,
    time: `${value("hour")}:${value("minute")}`,
  };
}

function freshness(dataAsOf: number | null, now: number): {
  dot: string;
  title: string;
} {
  if (dataAsOf === null) {
    return { dot: "bg-warning", title: "从未成功同步" };
  }

  const age = now - dataAsOf;
  if (age < 6 * 60 * 60 * 1000) {
    return { dot: "bg-positive", title: "正常" };
  }
  if (age <= 24 * 60 * 60 * 1000) {
    return { dot: "bg-warning", title: "超过 6 小时未同步" };
  }
  return { dot: "bg-negative", title: "超过 24 小时未同步" };
}

/** 「上次 incremental ok · 10-20 05:14 · 12 请求 / 0 失败」 */
function lastRunNote(run: SyncRunSummary | null): string {
  if (run === null) return "尚无同步记录";

  const at = run.finishedAt ?? run.startedAt;
  let when = "—";
  if (at !== null) {
    const p = formatAsOf(at);
    when = `${p.date} ${p.time}`;
  }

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
    const tone = freshness(meta.dataAsOf, now);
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
          title={`数据截至 —，${tone.title}；${runNote}${errorNote}`}
          aria-label={`数据截至 —，${tone.title}；${runNote}`}
        >
          <span className="truncate">
            <span className="hidden sm:inline">数据截至 </span>
            <span>—</span>
          </span>
          <span
            className={cn("size-1.5 shrink-0 rounded-full", tone.dot)}
            title={tone.title}
            aria-hidden
          />
        </span>
      );
    }

    const { date, time } = formatAsOf(meta.dataAsOf);
    const label = `数据截至 ${date} ${time}${sourceNote}`;

    return (
      <span
        className="inline-flex min-w-0 items-center gap-2 rounded-full border border-line bg-surface px-2.5 py-1 text-2xs text-muted"
        title={`${label}，${tone.title}；${runNote}${errorNote}；口径：最后一次成功的数据写入，不含汇总重算`}
        aria-label={`${label}，${tone.title}；${runNote}`}
      >
        <span
          className={cn("size-1.5 shrink-0 rounded-full", tone.dot)}
          title={tone.title}
          aria-hidden
        />
        <span className="truncate">
          <span className="hidden sm:inline">数据截至 {date} </span>
          <span>{time}</span>
        </span>
      </span>
    );
  } catch {
    return <TopbarMetaError />;
  }
}
