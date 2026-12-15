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
    <div className="riso-sheet flex items-start gap-2.5 bg-surface-2/75 px-4 py-2.5 text-xs leading-6 text-muted">
      <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border border-line-sheet bg-riso-butter/85 text-riso-ink">
        <Info className="size-3" aria-hidden />
      </span>
      <p>
        <span className="font-semibold text-ink">{label}</span>
        <span className="mx-1.5 text-subtle">·</span>
        {children}
      </p>
    </div>
  );
}
