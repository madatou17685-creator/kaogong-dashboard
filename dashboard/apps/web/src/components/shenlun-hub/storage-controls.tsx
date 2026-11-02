"use client";

import { useState } from "react";
import { copyText } from "@/lib/clipboard";
import type { ShenlunHubSaveState } from "@/components/shenlun-hub/use-shenlun-hub-storage";

export function formatShenlunHubClock(timestamp: number | null): string {
  if (timestamp === null || !Number.isFinite(timestamp) || timestamp <= 0) {
    return "—";
  }
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(new Date(timestamp));
}

export function formatShenlunHubDateTime(timestamp: number | null): string {
  if (timestamp === null || !Number.isFinite(timestamp) || timestamp <= 0) {
    return "—";
  }
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(timestamp));
}

export function HubSaveStatus({
  state,
  savedAt,
}: {
  state: ShenlunHubSaveState;
  savedAt: number | null;
}) {
  const label =
    state === "saving"
      ? "保存中…"
      : state === "saved"
        ? `已保存 ${formatShenlunHubClock(savedAt)}`
        : state === "error"
          ? "保存失败"
          : "已载入";
  const tone =
    state === "error"
      ? "border-negative/40 bg-negative/10 text-negative"
      : state === "saved"
        ? "border-positive/30 bg-positive/10 text-positive"
        : "border-line bg-surface-2 text-muted";

  return (
    <span
      aria-live="polite"
      data-shenlun-hub-save-state={state}
      className={`inline-flex items-center rounded-[4px] border px-1.5 py-0.5 text-[10px] ${tone}`}
    >
      {label}
    </span>
  );
}

export function HubStorageError({
  message,
  onRetry,
  onDismiss,
}: {
  message: string;
  onRetry: () => void;
  onDismiss: () => void;
}) {
  return (
    <div
      role="alert"
      className="mt-3 rounded-[4px] border border-negative/40 bg-negative/10 px-2.5 py-2 text-[11px] leading-5 text-negative"
    >
      <p>{message}</p>
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onRetry}
          className="rounded-[4px] border border-negative/40 px-2 py-0.5 text-[10px] hover:bg-negative/10"
        >
          重试保存
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-[4px] border border-line px-2 py-0.5 text-[10px] text-muted hover:text-ink"
        >
          收起
        </button>
      </div>
    </div>
  );
}

export function CopyBackupButton({
  getText,
  onBefore,
  label = "复制备份",
}: {
  getText: () => string;
  onBefore?: () => void;
  label?: string;
}) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  return (
    <button
      type="button"
      onClick={() => {
        onBefore?.();
        void copyText(getText()).then((ok) => {
          setState(ok ? "copied" : "failed");
        });
      }}
      className="rounded-[4px] border border-line bg-surface-2 px-2 py-0.5 text-[10px] text-muted hover:text-ink"
    >
      {state === "copied" ? "已复制" : state === "failed" ? "复制失败" : label}
    </button>
  );
}
