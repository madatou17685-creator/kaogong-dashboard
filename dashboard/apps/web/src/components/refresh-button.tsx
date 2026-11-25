"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, RefreshCw, TriangleAlert, X } from "lucide-react";
import { cn } from "@/lib/cn";

type ToastTone = "positive" | "warning" | "negative";

interface ToastState {
  tone: ToastTone;
  text: string;
}

interface SyncApiResponse {
  ok?: boolean;
  status?: string;
  requests?: number;
  failed?: number;
  durationMs?: number;
  error?: string | null;
  reason?: string;
  retryAfterMs?: number;
}

const REASON_LABEL: Record<string, string> = {
  forbidden: "来源校验失败",
  busy: "同步正在进行",
  locked: "同步正在进行",
  timeout: "同步超时",
  collector_failed: "采集器失败",
  db_unavailable: "数据库不可用",
  auth_error: "登录已失效",
  failed: "同步失败",
};

function reasonText(reason: string | undefined, error: string | undefined, status: number): string {
  const key = reason ?? `http_${status}`;
  const label = REASON_LABEL[key] ?? "同步请求失败";
  const detail = error?.trim();
  return `${label}（${key}）${detail ? `：${detail}` : ""}`;
}

/**
 * 手动刷新按钮。
 *
 * 只在用户点击时 POST；页面轮询由 AutoRefresh 用 router.refresh() 完成，
 * 这里不参与任何定时器。
 */
export function RefreshButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  useEffect(() => {
    if (toast === null) return;
    const timer = setTimeout(() => setToast(null), 8_000);
    return () => clearTimeout(timer);
  }, [toast]);

  async function onClick(): Promise<void> {
    if (pending) return;
    setPending(true);

    try {
      const response = await fetch("/api/sync", {
        method: "POST",
        headers: { Accept: "application/json" },
      });

      let body: SyncApiResponse | null = null;
      try {
        body = (await response.json()) as SyncApiResponse;
      } catch {
        body = null;
      }

      if (response.status === 409 || response.status === 429) {
        const retryAfterMs =
          typeof body?.retryAfterMs === "number" ? body.retryAfterMs : 5_000;
        setToast({
          tone: "warning",
          text:
            response.status === 409 || retryAfterMs <= 10_000
              ? "同步正在进行"
              : `刚刚同步过，还需 ${Math.ceil(retryAfterMs / 1000)} 秒`,
        });
        return;
      }

      if (!response.ok) {
        setToast({
          tone: "negative",
          text: reasonText(body?.reason, body?.error ?? undefined, response.status),
        });
        return;
      }

      if (body?.ok === true) {
        const requests = typeof body.requests === "number" ? body.requests : 0;
        const durationMs =
          typeof body.durationMs === "number" ? body.durationMs : 0;
        setToast({
          tone: "positive",
          text: `同步完成 · ${requests} 请求 · ${(durationMs / 1000).toFixed(1)}s`,
        });
        router.refresh();
        return;
      }

      setToast({
        tone: "negative",
        text: body?.error ?? `同步失败（${body?.status ?? "unknown"}）`,
      });
    } catch (error) {
      setToast({
        tone: "negative",
        text: `同步请求失败：${error instanceof Error ? error.message : String(error)}`,
      });
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={onClick}
        disabled={pending}
        aria-busy={pending ? "true" : undefined}
        aria-label={pending ? "正在同步" : "立即同步"}
        title={pending ? "正在同步…" : "立即增量同步（约 30 秒）"}
        data-sync-button
        className="tap-control group inline-flex size-9 items-center justify-center rounded-control border border-line bg-surface text-muted shadow-control transition-[color,background-color,border-color,transform] duration-[160ms] ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-line-strong hover:bg-surface-2 hover:text-ink active:scale-[0.97] disabled:cursor-wait disabled:opacity-60 motion-reduce:transition-none motion-reduce:transform-none"
      >
        <RefreshCw
          className={cn(
            "size-4 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
            pending ? "animate-spin motion-reduce:hidden" : "group-hover:rotate-45",
          )}
          aria-hidden
        />
        {pending ? (
          <span className="hidden whitespace-nowrap text-2xs motion-reduce:inline">
            同步中
          </span>
        ) : null}
      </button>

      {toast ? (
        <div
          data-sync-toast
          data-tone={toast.tone}
          role={toast.tone === "negative" ? "alert" : "status"}
          className={cn(
            "fixed bottom-4 left-4 right-4 z-[60] flex items-start gap-2.5 rounded-card border px-4 py-3 text-xs leading-5 shadow-card-hover sm:left-auto sm:w-[380px]",
            toast.tone === "positive" &&
              "border-positive/30 bg-surface text-positive",
            toast.tone === "warning" &&
              "border-warning/30 bg-surface text-warning",
            toast.tone === "negative" &&
              "border-negative/30 bg-surface text-negative",
          )}
        >
          {toast.tone === "positive" ? (
            <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          ) : (
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          )}
          <p className="min-w-0 flex-1 break-words">{toast.text}</p>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="关闭提示"
            className="shrink-0 rounded-control p-1 text-subtle transition-colors duration-[140ms] hover:bg-surface-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <X className="size-3.5" aria-hidden />
          </button>
        </div>
      ) : null}
    </>
  );
}
