import type { ReactNode } from "react";
import { ChevronDown, Info } from "lucide-react";

/**
 * 轻量可折叠口径说明条（B1 收敛版）：
 * 默认单行折叠，释放手机端首屏空间；点击展开完整统计口径。
 */
export function ScopeNotice({
  label = "口径说明",
  children,
}: {
  label?: string;
  children: ReactNode;
}) {
  return (
    <details className="group riso-sheet bg-surface-2/60 text-xs text-muted">
      <summary className="tap-control flex cursor-pointer list-none items-center gap-2 px-3.5 py-2 select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
        <span className="flex size-4 shrink-0 items-center justify-center rounded-full border border-line-sheet bg-riso-butter/85 text-riso-ink">
          <Info className="size-2.5" aria-hidden />
        </span>
        <span className="font-semibold text-ink">{label}</span>
        <span className="min-w-0 flex-1 truncate text-2xs text-subtle">
          点击展开统计与隔离口径
        </span>
        <ChevronDown
          className="size-3.5 shrink-0 text-subtle transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none"
          aria-hidden
        />
      </summary>
      <div className="border-t border-line px-3.5 py-2.5 leading-6 text-muted">
        {children}
      </div>
    </details>
  );
}
