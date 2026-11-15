import { cn } from "@/lib/cn";

/**
 * 重块懒加载占位（M38.1）
 *
 * 固定高度避免 CLS；骨架不播报（aria-hidden），加载态播报只会制造噪声。
 * 不在这里加 role="status" / aria-live。
 */
export function BlockSkeleton({
  height = 320,
  className,
}: {
  height?: number;
  className?: string;
}) {
  return (
    <div
      aria-hidden
      className={cn(
        "w-full animate-pulse rounded-card border border-line bg-surface-2 motion-reduce:animate-none",
        className,
      )}
      style={{ height }}
    />
  );
}
