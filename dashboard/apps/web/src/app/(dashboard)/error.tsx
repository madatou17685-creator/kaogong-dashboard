"use client";

import Link from "next/link";
import { ErrorState } from "@/components/states";

/**
 * 页面级错误边界（M38.3）
 *
 * 放在 (dashboard) 下，AppShell / 侧栏不会被替换；
 * 只兜子段渲染错误，根布局崩溃由 app/global-error.tsx 兜。
 */
export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const detail = [
    error.message,
    error.digest ? `digest: ${error.digest}` : null,
  ]
    .filter((part): part is string => Boolean(part))
    .join("\n");

  return (
    <div className="space-y-4">
      <ErrorState
        title="页面出错了"
        titleAs="h1"
        message="这个页面渲染时出错；可以重试，或先回总览。"
        {...(detail ? { detail } : {})}
        retry={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => reset()}
              className="riso-pill tap-control inline-flex h-9 items-center bg-riso-butter px-4 text-xs font-bold text-riso-ink hover:bg-riso-coral"
            >
              重试
            </button>
            <Link
              href="/overview"
              className="riso-tool tap-control inline-flex h-9 items-center px-4 text-xs font-semibold text-ink hover:bg-surface-2"
            >
              回总览
            </Link>
          </div>
        }
      />
    </div>
  );
}
