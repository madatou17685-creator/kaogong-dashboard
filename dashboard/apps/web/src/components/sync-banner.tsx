import Link from "next/link";
import { AlertTriangle, Clock3 } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import type { SyncBannerState } from "@/lib/sync-banner";

/**
 * 总览页同步横幅。
 *
 * B1 收口策略：普通数据过期（stale，且有历史数据）已收口到顶栏胶囊，
 * 不在正文堆放全宽黄色条；仅 auth_error / 同步失败 / partial / 首次无数据时在正文提示。
 */
export function SyncBanner({ state }: { state: SyncBannerState | null }) {
  if (state === null) return null;

  // 普通已同步库的数据过期（stale 且 dataAsOf 非空）收口至顶栏状态胶囊，避免正文重复告警
  if (state.reason === "stale" && state.dataAsOf !== null) {
    return null;
  }

  const negative = state.tone === "negative";
  const isAuthError =
    state.reason === "failed" && state.run.status === "auth_error";
  const Icon = negative ? AlertTriangle : Clock3;

  let title: string;
  let detail: string;
  let extra: string | null = null;

  if (state.reason === "stale") {
    title = "还没有完成首次粉笔同步";
    detail =
      "粉笔历史库已就绪但暂无记录；可前往设置页按指引更新 Cookie 并拉取一次历史数据。";
  } else if (isAuthError) {
    title = "粉笔登录态已失效";
    detail = `同步已暂停（${formatDateTime(state.run.finishedAt ?? state.run.startedAt)}）；更新本机 Cookie 后即可恢复增量采集。`;
    extra = state.run.error;
  } else {
    title =
      state.reason === "partial" ? "上次同步部分失败" : "上次同步失败";
    detail =
      `${state.run.mode} · ${formatDateTime(state.run.finishedAt ?? state.run.startedAt)}` +
      ` · ${state.run.requests} 请求 / ${state.run.failed} 失败`;
    extra = state.run.error;
  }

  return (
    <section
      role="status"
      aria-live="polite"
      className={cn(
        "riso-sheet px-4 py-2.5 text-xs leading-5",
        negative
          ? "border-negative/45 bg-riso-coral/18 text-ink"
          : "border-warning/40 bg-riso-butter/25 text-ink",
      )}
    >
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line-strong px-2.5 py-0.5 font-semibold text-riso-ink",
            negative ? "bg-riso-coral" : "bg-riso-butter",
          )}
        >
          <Icon className="size-3.5 shrink-0" aria-hidden />
          {title}
        </span>
        <span className="min-w-0 text-muted">{detail}</span>
        <Link
          href={isAuthError ? "/settings#cookie-guide" : "/settings#fenbi-sync"}
          className="ml-auto shrink-0 font-semibold text-accent hover:underline"
        >
          {isAuthError ? "更新 Cookie 指引 →" : "查看同步状态"}
        </Link>
      </div>
      {extra ? (
        <p
          className="mt-1.5 line-clamp-2 break-all font-mono text-xs text-muted"
          title={extra}
        >
          {extra}
        </p>
      ) : null}
    </section>
  );
}
