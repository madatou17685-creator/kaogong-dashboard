import type { ReactNode } from "react";
import { Info } from "lucide-react";

/** 常驻口径 / 写路径提示条 */
export function ScopeNotice({
  label = "口径",
  children,
}: {
  label?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 rounded-card border-2 border-line-strong bg-surface-2 px-4 py-3 text-xs leading-6 text-muted shadow-card-sm">
      <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border-[1.5px] border-line-strong bg-riso-butter text-riso-ink">
        <Info className="size-3.5" aria-hidden />
      </span>
      <p>
        <span className="font-bold text-ink">{label}</span>
        <span className="mx-2 text-subtle">·</span>
        {children}
      </p>
    </div>
  );
}
