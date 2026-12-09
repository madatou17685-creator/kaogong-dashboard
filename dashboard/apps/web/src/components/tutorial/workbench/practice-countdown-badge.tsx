"use client";

import { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatSeconds } from "@/components/tutorial/workbench/practice-hub-helpers";

export function PracticeCountdownBadge({
  initialSeconds,
  running,
  resetKey,
}: {
  initialSeconds: number;
  running: boolean;
  resetKey: number;
}) {
  const [countdownSec, setCountdownSec] = useState(initialSeconds);
  const resetToken = `${initialSeconds}:${resetKey}`;
  const [prevToken, setPrevToken] = useState(resetToken);

  if (prevToken !== resetToken) {
    setPrevToken(resetToken);
    setCountdownSec(initialSeconds);
  }

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setCountdownSec((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running, resetKey]);

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-control border px-2 py-0.5",
        countdownSec <= 60
          ? "border-negative/40 bg-negative-soft text-negative"
          : "border-line bg-surface-2 text-ink",
      )}
    >
      <Clock className="size-3" aria-hidden />
      {formatSeconds(countdownSec)}
    </span>
  );
}
