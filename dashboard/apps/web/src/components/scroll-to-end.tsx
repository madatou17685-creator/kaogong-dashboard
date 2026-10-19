"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * 横向滚动容器，首次渲染后滚到最右端。
 *
 * 热力图是全期数据（2022-03 起，243 周），必然超出视口。默认滚到最近，
 * 因为「最近有没有在学」是首要信息；历史往左滚。用 `useEffect` 而非
 * `scrollLeft` 内联，避免 SSR 与客户端不一致。
 */
export function ScrollToEnd({
  children,
  className,
  label,
}: {
  children: ReactNode;
  className?: string;
  label?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    node.scrollLeft = node.scrollWidth;
  }, []);

  return (
    <div
      ref={ref}
      className={cn("overflow-x-auto pb-1", className)}
      aria-label={label}
    >
      {children}
    </div>
  );
}
