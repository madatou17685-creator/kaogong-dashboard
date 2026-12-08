"use client";

import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { cn } from "@/lib/cn";

/**
 * 独立计时显示组件：把每秒 tick 隔离在最小子树内，避免引发编辑区与材料区全树重渲染。
 */
export function ShenlunElapsedTimer({
  initialSec,
  running,
  resetToken = 0,
  elapsedSecRef,
  prefix = "用时 ",
  className,
}: {
  initialSec: number;
  running: boolean;
  resetToken?: number;
  elapsedSecRef: MutableRefObject<number>;
  prefix?: string;
  className?: string;
}) {
  const [displaySec, setDisplaySec] = useState<number>(initialSec);
  const prevResetRef = useRef<number>(resetToken);

  useEffect(() => {
    elapsedSecRef.current = initialSec;
    setDisplaySec(initialSec);
  }, [elapsedSecRef, initialSec]);

  useEffect(() => {
    if (prevResetRef.current !== resetToken) {
      prevResetRef.current = resetToken;
      elapsedSecRef.current = 0;
      setDisplaySec(0);
    }
  }, [elapsedSecRef, resetToken]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      elapsedSecRef.current += 1;
      setDisplaySec(elapsedSecRef.current);
    }, 1000);
    return () => window.clearInterval(id);
  }, [elapsedSecRef, running]);

  const safe = Math.max(0, Math.floor(displaySec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;

  return (
    <span className={cn("tabular-nums", className)}>
      {prefix}
      {mins}:{String(secs).padStart(2, "0")}
    </span>
  );
}
