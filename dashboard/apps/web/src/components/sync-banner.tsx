import Link from "next/link";
import { AlertTriangle, Clock3 } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import type { SyncBannerState } from "@/lib/sync-banner";

/**
 * 总览页同步横幅。
 *
 * 服务端渲染，不轮询；T5.2 手动刷新成功后由 router.refresh() 重新计算。
 * role="status" 让读屏在页面加载后能读到这条状态，而不是只靠颜色。
 */
export function SyncBanner({ state }: { state: SyncBannerState | null }) {
  if (state === null) return null;

  const negative = state.tone === "negative";
  const Icon = negative ? AlertTriangle : Clock3;

  let title: string;
  let detail: string;
  let extra: string | null = null;

  if (state.reason === "stale") {
    // 空库首次必须走全量：--incremental 的 history 每次最多 3 页（90 条），
    // 375 场一次跑不完；这里不能引导用户先跑增量。
    title =
      state.dataAsOf === null
        ? "还没有成功同步过数据"
        : "数据已超过 24 小时未更新";
    detail =
      state.dataAsOf === null
        ? "dataAsOf 为空；先按下方引导跑一次全量采集（history → reports → details）。"
        : `数据截至 ${formatDateTime(state.dataAsOf)}；可点右上角刷新，或运行 npm run sync -- --incremental。`;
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
          href="/settings"
          className="ml-auto shrink-0 font-semibold text-accent hover:underline"
        >
          查看同步状态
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
