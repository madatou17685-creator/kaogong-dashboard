import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** 块级标题：统一字号与层级，避免每个块各写一套 */
export function BlockHeading({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <h2
      className={cn(
        "text-base font-semibold tracking-tight text-ink",
        className,
      )}
    >
      {children}
    </h2>
  );
}
