"use client";

import { useState } from "react";
import { copyText } from "@/lib/clipboard";
import type { SuansuanSaveState } from "@/components/suansuan/use-suansuan-storage";

/** 保存状态的可见文案；正确/失败都不只靠颜色区分。 */
export function SuansuanSaveBadge({
  state,
  savedAt,
}: {
  state: SuansuanSaveState;
  savedAt: number | null;
}) {
  const label =
    state === "saving"
      ? "保存中…"
      : state === "saved"
        ? `已保存 ${formatClock(savedAt)}`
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
      data-suansuan-save-state={state}
      className={`inline-flex items-center rounded-[4px] border px-1.5 py-0.5 text-[10px] ${tone}`}
    >
      {label}
    </span>
  );
}

function formatClock(timestamp: number | null): string {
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

/**
 * 写失败提示：内存态保留、错误可见、可复制备份、可重试。
 * 只有 persist 成功才会切到 saved；这里不提供「已保存」措辞。
 */
export function SuansuanStorageErrorBanner({
  message,
  exportJson,
  onRetry,
  onDismiss,
}: {
  message: string;
  exportJson: () => string;
  onRetry: () => void;
  onDismiss: () => void;
}) {
  const [copied, setCopied] = useState<"idle" | "ok" | "fail">("idle");

  const onCopy = async (): Promise<void> => {
    const ok = await copyText(exportJson());
    setCopied(ok ? "ok" : "fail");
  };

  return (
    <div
      role="alert"
      className="rounded-[4px] border border-negative/40 bg-negative/10 px-3 py-2 text-[11px] leading-5 text-negative"
    >
      <p className="font-medium">保存失败</p>
      <p className="mt-0.5 break-words">{message}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onCopy}
          className="inline-flex min-h-11 items-center rounded-[4px] border border-negative/40 px-2.5 text-[11px] font-medium hover:bg-negative/10"
        >
          复制备份
        </button>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-11 items-center rounded-[4px] border border-line px-2.5 text-[11px] text-muted hover:text-ink"
        >
          重试保存
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="inline-flex min-h-11 items-center px-1 text-[11px] text-subtle hover:text-ink"
        >
          关闭提示
        </button>
        {copied === "ok" ? (
          <span role="status" className="text-positive">
            已复制到剪贴板
          </span>
        ) : copied === "fail" ? (
          <span role="status">复制失败，请手动选择文本</span>
        ) : null}
      </div>
    </div>
  );
}
