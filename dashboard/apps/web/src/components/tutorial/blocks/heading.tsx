import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** 块级标题：讲义层级用宋体；正文仍是系统无衬线。 */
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
        "font-display text-base tracking-tight text-ink",
        className,
      )}
    >
      {children}
    </h2>
  );
}
